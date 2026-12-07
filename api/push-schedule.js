'use strict';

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

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const lib = await import('./_lib/push.mjs');
  const redis = lib.getRedisConfig();

  if (!redis.configured) {
    return res.status(503).json({
      ok: false,
      error: 'Cloud Sync chưa được gắn database Upstash Redis.'
    });
  }

  if (!(process.env.QSTASH_TOKEN || '').trim()) {
    return res.status(503).json({
      ok: false,
      error: 'Máy chủ chưa cấu hình QSTASH_TOKEN trên Vercel.'
    });
  }

  const body = parseRequestBody(req);
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ ok: false, error: 'Dữ liệu gửi lên không hợp lệ.' });
  }

  const authLib = await import('./_lib/auth.mjs');
  const session = authLib.getAuthenticatedSession(req);

  let redisKey = '';
  if (session && session.wk) {
    redisKey = session.wk;
  } else {
    const syncKey = lib.validateSyncKey(body.syncKey || req.headers['x-sync-key']);
    if (!syncKey) {
      return res.status(400).json({
        ok: false,
        error: 'Vui lòng đăng nhập tài khoản hoặc nhập Mã đồng bộ cá nhân (6–128 ký tự).'
      });
    }
    redisKey = lib.buildRedisKey(syncKey);
  }

  const tasks = Array.isArray(body.tasks) ? body.tasks : null;
  if (!tasks) {
    return res.status(400).json({ ok: false, error: 'Danh sách tasks không hợp lệ.' });
  }
  if (tasks.length === 0) {
    return res.status(200).json({ ok: true, scheduled: 0, skipped: 0, results: [] });
  }
  if (tasks.length > lib.MAX_PUSH_BATCH_SIZE) {
    return res.status(400).json({
      ok: false,
      error: `Tối đa ${lib.MAX_PUSH_BATCH_SIZE} công việc mỗi lần hẹn thông báo.`
    });
  }

  try {
    let leadMinutes = Number(body.leadMinutes);
    if (!Number.isFinite(leadMinutes) || leadMinutes < 0) {
      leadMinutes = 5;
      const stored = await lib.runRedisCommand(redis, ['GET', redisKey]);
      if (stored) {
        const parsed = typeof stored === 'string' ? JSON.parse(stored) : stored;
        const data = parsed.data || parsed;
        const cfgLead = Number(data && data.settings && data.settings.webPush && data.settings.webPush.leadMinutes);
        if (Number.isFinite(cfgLead) && cfgLead >= 0) {
          leadMinutes = cfgLead;
        }
      }
    }

    const baseUrl = lib.resolvePublicBaseUrl(req);
    if (!baseUrl) {
      return res.status(200).json({
        ok: false,
        scheduled: 0,
        skipped: tasks.length,
        reason: 'no-public-https-url',
        error: 'QStash chỉ gọi lại được địa chỉ HTTPS công khai (khi chạy trên Vercel hoặc cấu hình APP_URL).'
      });
    }

    let scheduled = 0;
    let skipped = 0;
    const results = [];

    for (const rawTask of tasks) {
      if (!rawTask || typeof rawTask !== 'object') {
        skipped++;
        continue;
      }
      const dateKey = typeof rawTask.date === 'string' ? rawTask.date.trim() : '';
      const out = await lib.schedulePushForTask(redisKey, rawTask, dateKey, leadMinutes, {
        req,
        redis,
        baseUrl
      });

      if (out.scheduled) {
        scheduled++;
      } else {
        skipped++;
      }
      results.push({
        taskId: rawTask.id || null,
        date: dateKey || null,
        ...out
      });
    }

    return res.status(200).json({
      ok: true,
      scheduled,
      skipped,
      results
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err && err.message ? err.message : 'Lỗi máy chủ khi hẹn giờ thông báo QStash.'
    });
  }
};
