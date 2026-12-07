'use strict';

async function readRawBody(req) {
  if (req && req.readable && !req.readableEnded) {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
    }
    if (chunks.length > 0) {
      return Buffer.concat(chunks).toString('utf8');
    }
  }
  if (typeof req.rawBody === 'string') return req.rawBody;
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody.toString('utf8');
  if (typeof req.body === 'string') return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body);
  return '';
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const lib = await import('./_lib/push.mjs');
  const rawBody = await readRawBody(req);
  const signatureHeader = req.headers['upstash-signature'];
  const signature = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;

  const verification = await lib.verifyQStashRequestSignature(signature, rawBody);
  if (!verification.valid) {
    return res.status(401).json({
      ok: false,
      error: verification.configured
        ? 'Chữ ký QStash không hợp lệ.'
        : 'Chưa cấu hình QSTASH_CURRENT_SIGNING_KEY / QSTASH_NEXT_SIGNING_KEY để xác thực chữ ký.'
    });
  }

  let body = null;
  try {
    body = rawBody ? JSON.parse(rawBody) : null;
  } catch (_) {
    body = null;
  }

  if (!body || typeof body !== 'object') {
    return res.status(400).json({ ok: false, error: 'Payload JSON không hợp lệ.' });
  }

  const redisKey = typeof body.redisKey === 'string' ? body.redisKey.trim() : '';
  const taskId = typeof body.taskId === 'string' ? body.taskId.trim() : '';
  const date = typeof body.date === 'string' ? body.date.trim() : '';
  const startTime = typeof body.startTime === 'string' ? body.startTime.trim() : '';
  const leadMinutes = Number.isFinite(Number(body.leadMinutes)) && Number(body.leadMinutes) >= 0
    ? Number(body.leadMinutes)
    : 5;

  if (
    !redisKey.startsWith('nhipngay:v2:') ||
    !taskId ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^\d{2}:\d{2}$/.test(startTime)
  ) {
    return res.status(400).json({ ok: false, error: 'Thiếu thông tin định danh công việc.' });
  }

  const redis = lib.getRedisConfig();
  if (!redis.configured) {
    return res.status(503).json({ ok: false, error: 'Upstash Redis chưa được cấu hình.' });
  }

  try {
    const stored = await lib.runRedisCommand(redis, ['GET', redisKey]);
    if (!stored) {
      return res.status(200).json({ ok: true, skipped: true, reason: 'workspace-not-found' });
    }

    const parsed = typeof stored === 'string' ? JSON.parse(stored) : stored;
    const data = parsed.data || parsed;

    if (data && data.settings && data.settings.webPush && data.settings.webPush.enabled === false) {
      return res.status(200).json({ ok: true, skipped: true, reason: 'webpush-disabled' });
    }

    const dayTasks = (data && data.tasksByDate && Array.isArray(data.tasksByDate[date]))
      ? data.tasksByDate[date]
      : [];
    const task = dayTasks.find(t => t && t.id === taskId);

    // Re-check latest state: task must still exist, match scheduled startTime, and not be completed
    if (!task) {
      return res.status(200).json({ ok: true, skipped: true, reason: 'task-deleted' });
    }
    if (task.startTime !== startTime) {
      return res.status(200).json({ ok: true, skipped: true, reason: 'task-time-changed' });
    }
    if (task.completed) {
      return res.status(200).json({ ok: true, skipped: true, reason: 'task-completed' });
    }
    if (
      data.settings &&
      data.settings.webPush &&
      data.settings.webPush.leadMinutes != null &&
      body.leadMinutes != null &&
      Number(data.settings.webPush.leadMinutes) !== leadMinutes
    ) {
      return res.status(200).json({ ok: true, skipped: true, reason: 'lead-minutes-changed' });
    }

    // Delivery idempotency guard against QStash at-least-once duplicate deliveries
    const firedLockKey = `nhipngay:v2:push_fired:${redisKey}:${taskId}:${date}:${startTime}:${leadMinutes}`;
    const acquired = await lib.runRedisCommand(redis, ['SET', firedLockKey, '1', 'EX', '172800', 'NX']);
    if (!acquired) {
      return res.status(200).json({ ok: true, skipped: true, reason: 'already-fired' });
    }

    const baseUrl = lib.resolvePublicBaseUrl(req);
    const appUrl = baseUrl ? `${baseUrl}/` : '/';
    const built = lib.buildTaskPushNotification(task, date, leadMinutes, appUrl);

    const sendRes = await lib.sendWebPushToSubscriber(redis, redisKey, built.payload, {
      urgency: built.urgency,
      TTL: 3600
    });

    // If all endpoints failed transiently (not 404/410), release lock and return 502 so QStash retries
    if (sendRes.total > 0 && sendRes.sent === 0 && sendRes.removed < sendRes.total) {
      await lib.runRedisCommand(redis, ['DEL', firedLockKey]).catch(() => {});
      return res.status(502).json({
        ok: false,
        error: 'Gửi Web Push thất bại tạm thời, chờ QStash thử lại.'
      });
    }

    return res.status(200).json({
      ok: true,
      sent: sendRes.sent,
      failed: sendRes.failed,
      removed: sendRes.removed
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err && err.message ? err.message : 'Lỗi máy chủ khi phát thông báo Web Push.'
    });
  }
};
