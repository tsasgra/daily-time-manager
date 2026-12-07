'use strict';

const crypto = require('crypto');

const MAX_PAYLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (holds multiple years of 365-day schedules)

function getRedisConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return {
    configured: Boolean(url && token),
    url: url.replace(/\/+$/, ''),
    token
  };
}

function buildRedisKey(syncKey) {
  const salt = process.env.SYNC_SECRET || 'nhip-ngay-default-salt-v2';
  const digest = crypto
    .createHash('sha256')
    .update(`${salt}:${syncKey}`)
    .digest('hex')
    .slice(0, 40);
  return `nhipngay:v2:${digest}`;
}

async function runRedisCommand(config, commandArray) {
  const response = await fetch(config.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commandArray)
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.error) {
    throw new Error(payload.error || `Upstash Redis HTTP ${response.status}`);
  }
  return payload.result;
}

function parseRequestBody(req) {
  if (!req.body) return null;
  if (typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch (_) {
      return null;
    }
  }
  return null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const redis = getRedisConfig();

  // Status probe: GET /api/sync?action=status
  const action = (req.query && req.query.action) ||
    new URL(req.url || '/api/sync', 'http://localhost').searchParams.get('action');

  if (req.method === 'GET' && action === 'status') {
    return res.status(200).json({
      ok: true,
      cloudConfigured: redis.configured,
      provider: redis.configured ? 'upstash-redis' : 'none',
      requiresSecret: Boolean(process.env.SYNC_SECRET)
    });
  }

  if (!redis.configured) {
    return res.status(503).json({
      ok: false,
      error: 'Cloud Sync chưa được gắn database. Hãy kết nối Upstash Redis trong tab Storage của Vercel.'
    });
  }

  const authLib = await import('./_lib/auth.mjs');
  const session = authLib.getAuthenticatedSession(req);

  let redisKey = '';
  if (session && session.wk) {
    redisKey = session.wk;
  } else {
    const rawKey = req.headers['x-sync-key'];
    const syncKey = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (syncKey.length < 6 || syncKey.length > 128) {
      return res.status(400).json({
        ok: false,
        error: 'Vui lòng đăng nhập tài khoản hoặc nhập Mã đồng bộ cá nhân (6–128 ký tự).'
      });
    }
    redisKey = buildRedisKey(syncKey);
  }

  try {
    if (req.method === 'GET') {
      const stored = await runRedisCommand(redis, ['GET', redisKey]);
      if (!stored) {
        return res.status(200).json({ ok: true, data: null, syncedAt: null });
      }
      const parsed = typeof stored === 'string' ? JSON.parse(stored) : stored;
      return res.status(200).json({
        ok: true,
        data: parsed.data || parsed,
        syncedAt: parsed.syncedAt || null
      });
    }

    if (req.method === 'POST') {
      const body = parseRequestBody(req);
      if (!body || !body.data || typeof body.data !== 'object') {
        return res.status(400).json({ ok: false, error: 'Thiếu dữ liệu cần đồng bộ.' });
      }

      // Clone without storing raw syncKey inside the cloud JSON payload
      const safeData = {
        ...body.data,
        settings: {
          ...(body.data.settings || {}),
          syncKey: ''
        }
      };

      const record = {
        syncedAt: Date.now(),
        data: safeData
      };
      const serialized = JSON.stringify(record);
      const byteLength = Buffer.byteLength(serialized, 'utf8');

      if (byteLength > MAX_PAYLOAD_BYTES) {
        return res.status(413).json({
          ok: false,
          error: 'Dung lượng dữ liệu vượt giới hạn 4 MB mỗi lần đồng bộ.'
        });
      }

      await runRedisCommand(redis, ['SET', redisKey, serialized]);

      // Register or unregister this workspace for Vercel daily auto-notify schedule
      const ntfyCfg = safeData.settings && safeData.settings.ntfy;
      const hasValidTopic = ntfyCfg && typeof ntfyCfg.topic === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(ntfyCfg.topic.trim());
      if (hasValidTopic && ntfyCfg.autoDailyServer !== false) {
        await runRedisCommand(redis, ['SADD', 'nhipngay:v2:notify_subscribers', redisKey]);
      } else {
        await runRedisCommand(redis, ['SREM', 'nhipngay:v2:notify_subscribers', redisKey]);
      }

      return res.status(200).json({
        ok: true,
        bytes: byteLength,
        syncedAt: record.syncedAt,
        dailyAutoNotifyRegistered: Boolean(hasValidTopic && ntfyCfg.autoDailyServer !== false)
      });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err && err.message ? err.message : 'Lỗi máy chủ khi đồng bộ dữ liệu.'
    });
  }
};
