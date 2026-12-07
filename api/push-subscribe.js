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

  const lib = await import('./_lib/push.mjs');

  const action = (req.query && req.query.action) ||
    new URL(req.url || '/api/push-subscribe', 'http://localhost').searchParams.get('action');

  if (req.method === 'GET' && action === 'key') {
    const vapid = lib.getVapidConfig();
    if (!vapid.publicKey) {
      return res.status(503).json({
        ok: false,
        configured: false,
        error: 'Máy chủ chưa cấu hình VAPID_PUBLIC_KEY. Hãy thêm khóa VAPID trong Environment Variables của Vercel.'
      });
    }
    return res.status(200).json({
      ok: true,
      configured: vapid.configured,
      publicKey: vapid.publicKey
    });
  }

  if (req.method !== 'POST' && req.method !== 'DELETE') {
    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const redis = lib.getRedisConfig();
  if (!redis.configured) {
    return res.status(503).json({
      ok: false,
      error: 'Cloud Sync chưa được gắn database. Hãy kết nối Upstash Redis trong tab Storage của Vercel.'
    });
  }

  const body = parseRequestBody(req) || {};
  const authLib = await import('./_lib/auth.mjs');
  const session = authLib.getAuthenticatedSession(req);

  let redisKey = '';
  let pushHashKey = '';
  if (session && session.wk) {
    redisKey = session.wk;
    pushHashKey = lib.buildPushHashKeyFromRedisKey(session.wk);
  } else {
    const syncKey = lib.validateSyncKey(body.syncKey || req.headers['x-sync-key']);
    if (!syncKey) {
      return res.status(400).json({
        ok: false,
        error: 'Vui lòng đăng nhập tài khoản hoặc nhập Mã đồng bộ cá nhân (6–128 ký tự).'
      });
    }
    redisKey = lib.buildRedisKey(syncKey);
    pushHashKey = lib.buildPushHashKeyFromSyncKey(syncKey);
  }

  try {
    if (req.method === 'POST') {
      const postAction = action || body.action;
      if (postAction === 'test') {
        const appUrl = (lib.resolvePublicBaseUrl(req) || '') + '/';
        const sendRes = await lib.sendWebPushToSubscriber(
          redis,
          redisKey,
          {
            title: '🔔 Nhịp Ngày đã bật thông báo trên iPhone!',
            body: 'Thông báo đẩy hoạt động tốt. Bạn sẽ được nhắc trước mỗi việc trong lịch kể cả khi đóng app.',
            icon: '/icons/icon-192.png',
            tag: 'nhip-ngay-test',
            data: { url: appUrl }
          },
          { urgency: 'high', TTL: 300 }
        );

        if (sendRes.total === 0) {
          return res.status(404).json({
            ok: false,
            error: 'Chưa có thiết bị nào đăng ký nhận thông báo cho Mã đồng bộ này. Hãy bấm "Bật thông báo" trước.'
          });
        }

        return res.status(200).json({
          ok: sendRes.sent > 0,
          sent: sendRes.sent,
          failed: sendRes.failed,
          removed: sendRes.removed
        });
      }

      const cleanSub = lib.validatePushSubscription(body.subscription);
      if (!cleanSub) {
        return res.status(400).json({
          ok: false,
          error: 'Push subscription không hợp lệ (endpoint phải là HTTPS công khai và có đủ khóa p256dh, auth).'
        });
      }

      const fieldHash = lib.hashEndpoint(cleanSub.endpoint);
      const record = JSON.stringify({
        ...cleanSub,
        updatedAt: Date.now()
      });

      await lib.runRedisCommand(redis, ['HSET', pushHashKey, fieldHash, record]);
      await lib.runRedisCommand(redis, ['SADD', lib.PUSH_SUBSCRIBERS_SET_KEY, redisKey]);

      return res.status(200).json({
        ok: true,
        endpointHash: fieldHash
      });
    }

    if (req.method === 'DELETE') {
      const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
      if (!lib.isSafeHttpsUrl(endpoint)) {
        return res.status(400).json({
          ok: false,
          error: 'Endpoint cần xóa phải là địa chỉ HTTPS hợp lệ.'
        });
      }

      const fieldHash = lib.hashEndpoint(endpoint);
      await lib.runRedisCommand(redis, ['HDEL', pushHashKey, fieldHash]);

      const remaining = await lib.runRedisCommand(redis, ['HLEN', pushHashKey]);
      if (!remaining || Number(remaining) === 0) {
        await lib.runRedisCommand(redis, ['SREM', lib.PUSH_SUBSCRIBERS_SET_KEY, redisKey]);
      }

      return res.status(200).json({
        ok: true,
        remaining: Number(remaining) || 0
      });
    }
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err && err.message ? err.message : 'Lỗi máy chủ khi xử lý đăng ký Web Push.'
    });
  }
};
