'use strict';

const MAX_BATCH_SIZE = 35;
const MIN_DELAY_SEC = 10;
const MAX_DELAY_SEC = 259200; // 3 days (ntfy.sh limit)

function isSafeHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    // Block loopback and private/internal hosts
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.startsWith('[')
    ) {
      return false;
    }
    return true;
  } catch (_) {
    return false;
  }
}

function parseBody(req) {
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

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      provider: 'ntfy',
      maxBatch: MAX_BATCH_SIZE,
      maxDelaySeconds: MAX_DELAY_SEC
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const body = parseBody(req);
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ ok: false, error: 'Dữ liệu gửi lên không hợp lệ.' });
  }

  const rawTopic = typeof body.topic === 'string' ? body.topic.trim() : '';
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(rawTopic)) {
    return res.status(400).json({
      ok: false,
      error: 'Tên kênh ntfy phải dài 4–64 ký tự và chỉ gồm chữ, số, dấu gạch ngang (-) hoặc gạch dưới (_).'
    });
  }

  const serverUrl = (typeof body.serverUrl === 'string' && body.serverUrl.trim())
    ? body.serverUrl.trim().replace(/\/+$/, '')
    : 'https://ntfy.sh';

  if (!isSafeHttpsUrl(serverUrl)) {
    return res.status(400).json({
      ok: false,
      error: 'Địa chỉ máy chủ ntfy phải là đường dẫn HTTPS công khai hợp lệ (mặc định: https://ntfy.sh).'
    });
  }

  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0) {
    return res.status(400).json({ ok: false, error: 'Không có thông báo nào cần gửi.' });
  }
  if (items.length > MAX_BATCH_SIZE) {
    return res.status(400).json({
      ok: false,
      error: `Tối đa ${MAX_BATCH_SIZE} thông báo mỗi lần hẹn để tránh giới hạn của ntfy.sh.`
    });
  }

  const results = [];
  let sentCount = 0;
  let failedCount = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i] || {};
    const payload = {
      topic: rawTopic,
      title: String(item.title || 'Nhịp Ngày').slice(0, 120),
      message: String(item.message || 'Đến giờ thực hiện công việc!').slice(0, 500),
      priority: Math.max(1, Math.min(5, Number(item.priority) || 3))
    };

    if (Array.isArray(item.tags) && item.tags.length > 0) {
      payload.tags = item.tags.slice(0, 5).map(t => String(t).slice(0, 32));
    }

    if (typeof item.click === 'string' && isSafeHttpsUrl(item.click)) {
      payload.click = item.click;
    }

    if (item.delaySeconds != null && Number(item.delaySeconds) > 0) {
      const sec = Math.round(Number(item.delaySeconds));
      if (sec < MIN_DELAY_SEC || sec > MAX_DELAY_SEC) {
        failedCount++;
        results.push({
          key: item.key || null,
          ok: false,
          error: 'Thời gian hẹn nằm ngoài phạm vi 10 giây – 3 ngày của ntfy.sh.'
        });
        continue;
      }
      payload.delay = `${sec}s`;
    }

    try {
      const resp = await fetch(`${serverUrl}/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(payload)
      });

      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        sentCount++;
        results.push({ key: item.key || null, ok: true, id: data.id || null });
      } else {
        const errText = await resp.text().catch(() => '');
        failedCount++;
        results.push({
          key: item.key || null,
          ok: false,
          status: resp.status,
          error: errText.slice(0, 140) || `HTTP ${resp.status}`
        });
      }
    } catch (err) {
      failedCount++;
      results.push({
        key: item.key || null,
        ok: false,
        error: err && err.message ? err.message : 'Lỗi kết nối tới máy chủ ntfy.'
      });
    }

    // Gentle spacing between batch calls to be kind to ntfy.sh rate limits
    if (i < items.length - 1) {
      await sleep(120);
    }
  }

  return res.status(200).json({
    ok: sentCount > 0,
    sent: sentCount,
    failed: failedCount,
    results
  });
};
