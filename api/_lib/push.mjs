import crypto from 'node:crypto';
import * as webpush from 'web-push';
import { Client, Receiver } from '@upstash/qstash';

export const PUSH_SUBSCRIBERS_SET_KEY = 'nhipngay:v2:push_subscribers';
export const VN_OFFSET_MS = 7 * 60 * 60 * 1000; // Asia/Ho_Chi_Minh (UTC+7, no DST)
export const MAX_PUSH_BATCH_SIZE = 35;

export const CATEGORY_NAMES = {
  work: 'Công việc',
  study: 'Học tập',
  personal: 'Cá nhân',
  daily_routine: 'Sinh hoạt cá nhân',
  health: 'Sức khỏe',
  rest: 'Nghỉ ngơi',
  sleep: 'Giấc ngủ'
};

export function getRedisConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return {
    configured: Boolean(url && token),
    url: url.replace(/\/+$/, ''),
    token
  };
}

export async function runRedisCommand(config, commandArray) {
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

export function computeSyncDigest(syncKey) {
  const salt = process.env.SYNC_SECRET || 'nhip-ngay-default-salt-v2';
  return crypto
    .createHash('sha256')
    .update(`${salt}:${syncKey}`)
    .digest('hex')
    .slice(0, 40);
}

export function buildRedisKey(syncKey) {
  return `nhipngay:v2:${computeSyncDigest(syncKey)}`;
}

export function buildPushHashKeyFromSyncKey(syncKey) {
  return `nhipngay:v2:push:${computeSyncDigest(syncKey)}`;
}

export function buildPushHashKeyFromRedisKey(redisKey) {
  const prefix = 'nhipngay:v2:';
  const digest = String(redisKey || '').startsWith(prefix)
    ? String(redisKey).slice(prefix.length)
    : String(redisKey || '');
  return `nhipngay:v2:push:${digest}`;
}

export function hashEndpoint(endpoint) {
  return crypto
    .createHash('sha256')
    .update(String(endpoint || '').trim())
    .digest('hex')
    .slice(0, 32);
}

export function validateSyncKey(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 6 || trimmed.length > 128) return null;
  return trimmed;
}

export function isSafeHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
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

export function validatePushSubscription(sub) {
  if (!sub || typeof sub !== 'object') return null;
  if (!isSafeHttpsUrl(sub.endpoint)) return null;
  if (!sub.keys || typeof sub.keys !== 'object') return null;
  const p256dh = typeof sub.keys.p256dh === 'string' ? sub.keys.p256dh.trim() : '';
  const auth = typeof sub.keys.auth === 'string' ? sub.keys.auth.trim() : '';
  if (!p256dh || !auth) return null;
  return {
    endpoint: sub.endpoint.trim(),
    expirationTime: sub.expirationTime || null,
    keys: { p256dh, auth }
  };
}

export function parseHgetallEntries(raw) {
  const entries = [];
  if (!raw) return entries;
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i += 2) {
      if (raw[i] != null && raw[i + 1] != null) {
        entries.push([String(raw[i]), raw[i + 1]]);
      }
    }
  } else if (typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw)) {
      entries.push([k, v]);
    }
  }
  return entries;
}

export function getVapidConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  let subject = (process.env.VAPID_SUBJECT || 'mailto:admin@nhipngay.app').trim();
  if (subject && !subject.startsWith('mailto:') && !subject.startsWith('https://')) {
    subject = `mailto:${subject}`;
  }
  return {
    configured: Boolean(publicKey && privateKey && subject),
    publicKey,
    privateKey,
    subject
  };
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function getVietnamDateKey(offsetDays = 0, baseNowMs = Date.now()) {
  const shifted = new Date(baseNowMs + VN_OFFSET_MS + offsetDays * 86400000);
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

export function vietnamDateTimeToUtcMs(dateKey, hhmm) {
  if (typeof dateKey !== 'string' || typeof hhmm !== 'string') return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  if ([y, m, d, hh, mm].some(Number.isNaN)) return null;
  return Date.UTC(y, m - 1, d, hh, mm, 0, 0) - VN_OFFSET_MS;
}

export function formatDurationCompact(mins) {
  const total = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}p`;
  if (m === 0) return `${h}g`;
  return `${h}g ${m}p`;
}

export function formatEndTime(startTime, duration) {
  const [hh, mm] = startTime.split(':').map(Number);
  const rawEnd = hh * 60 + mm + (Number(duration) || 30);
  if (rawEnd === 1440) return '24:00';
  const wrapped = rawEnd % 1440;
  const endStr = `${pad2(Math.floor(wrapped / 60))}:${pad2(wrapped % 60)}`;
  return rawEnd > 1440 ? `${endStr} (+1)` : endStr;
}

export function resolvePublicBaseUrl(req) {
  const envAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (isSafeHttpsUrl(envAppUrl)) {
    return envAppUrl;
  }

  if (req && req.headers) {
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const rawProto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    if (rawHost && rawProto === 'https') {
      const candidate = `https://${rawHost}`;
      if (isSafeHttpsUrl(candidate)) {
        return candidate;
      }
    }
  }

  const prodHost = (process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (prodHost && isSafeHttpsUrl(`https://${prodHost}`)) {
    return `https://${prodHost}`;
  }

  const deployHost = (process.env.VERCEL_URL || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (deployHost && isSafeHttpsUrl(`https://${deployHost}`)) {
    return `https://${deployHost}`;
  }

  return null;
}

export function buildTaskPushNotification(task, dateKey, leadMinutes, appUrl = '/') {
  const lead = Number.isFinite(Number(leadMinutes)) && Number(leadMinutes) >= 0
    ? Number(leadMinutes)
    : 5;
  const isSleep = task.category === 'sleep' || task.seriesId === 's_daily_sleep';
  const isHighPriority = !isSleep && (task.priority === 'high' || Boolean(task.highlight));
  const endLabel = formatEndTime(task.startTime, task.duration);
  const durLabel = formatDurationCompact(task.duration);
  const catName = CATEGORY_NAMES[task.category] || 'Công việc';

  let title;
  if (isSleep) {
    title = lead > 0
      ? `🌙 Chuẩn bị đi ngủ (còn ${lead}p)`
      : `🌙 Đến giờ đi ngủ (${task.startTime} → dậy ${endLabel})`;
  } else if (isHighPriority) {
    title = lead > 0
      ? `⭐ Còn ${lead}p: ${task.title}`
      : `⭐ Đến giờ: ${task.title}`;
  } else {
    title = lead > 0
      ? `⏰ Còn ${lead}p: ${task.title}`
      : `⏰ Đến giờ: ${task.title}`;
  }

  const body = isSleep
    ? `Khung ngủ ${task.startTime}–${endLabel} (${durLabel}). ${task.notes || 'Hạn chế màn hình để ngủ đủ giấc nhé!'}`
    : `${task.startTime}–${endLabel} (${durLabel}) • ${catName}` + (task.notes ? `\n${task.notes}` : '');

  return {
    payload: {
      title,
      body,
      icon: '/icons/icon-192.png',
      tag: `nhipngay-${task.id}-${dateKey}`,
      data: {
        url: appUrl
      }
    },
    urgency: (isSleep || isHighPriority) ? 'high' : 'normal'
  };
}

export async function sendWebPushToSubscriber(redis, redisKey, notificationPayload, options = {}) {
  const vapid = getVapidConfig();
  if (!vapid.configured) {
    throw new Error('Máy chủ chưa cấu hình VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY.');
  }

  const pushHashKey = buildPushHashKeyFromRedisKey(redisKey);
  const rawHash = await runRedisCommand(redis, ['HGETALL', pushHashKey]);
  const entries = parseHgetallEntries(rawHash);

  if (entries.length === 0) {
    await runRedisCommand(redis, ['SREM', PUSH_SUBSCRIBERS_SET_KEY, redisKey]).catch(() => {});
    return { sent: 0, failed: 0, removed: 0, total: 0 };
  }

  const payloadString = JSON.stringify(notificationPayload);
  let sent = 0;
  let failed = 0;
  let removed = 0;

  for (const [fieldHash, rawSub] of entries) {
    let sub = null;
    try {
      sub = typeof rawSub === 'string' ? JSON.parse(rawSub) : rawSub;
    } catch (_) {
      sub = null;
    }

    if (!sub || !sub.endpoint || !sub.keys) {
      await runRedisCommand(redis, ['HDEL', pushHashKey, fieldHash]).catch(() => {});
      removed++;
      continue;
    }

    try {
      await webpush.sendNotification(sub, payloadString, {
        vapidDetails: {
          subject: vapid.subject,
          publicKey: vapid.publicKey,
          privateKey: vapid.privateKey
        },
        TTL: options.TTL || 3600,
        urgency: options.urgency || 'normal'
      });
      sent++;
    } catch (err) {
      failed++;
      const statusCode = err && Number(err.statusCode);
      if (statusCode === 404 || statusCode === 410) {
        await runRedisCommand(redis, ['HDEL', pushHashKey, fieldHash]).catch(() => {});
        removed++;
      }
    }
  }

  if (removed > 0 && sent === 0) {
    const remaining = await runRedisCommand(redis, ['HLEN', pushHashKey]).catch(() => 0);
    if (!remaining || Number(remaining) === 0) {
      await runRedisCommand(redis, ['SREM', PUSH_SUBSCRIBERS_SET_KEY, redisKey]).catch(() => {});
    }
  }

  return { sent, failed, removed, total: entries.length };
}

/**
 * Schedule a QStash delayed message to /api/push-fire for a specific task.
 * Note: QStash rejects Upstash-Deduplication-Id containing ':' or spaces, so ':' in HH:MM
 * is sanitized to '-' in the QStash header while keeping the full fingerprint structure.
 */
export async function schedulePushForTask(redisKey, task, dateKey, leadMinutes, options = {}) {
  if (!redisKey || !task || !task.id || !task.startTime || task.completed) {
    return { scheduled: false, reason: 'unscheduled-or-completed' };
  }
  if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return { scheduled: false, reason: 'invalid-date' };
  }

  const lead = Number.isFinite(Number(leadMinutes)) && Number(leadMinutes) >= 0
    ? Number(leadMinutes)
    : 5;

  const startUtcMs = vietnamDateTimeToUtcMs(dateKey, task.startTime);
  if (!startUtcMs) {
    return { scheduled: false, reason: 'invalid-start-time' };
  }

  const fireMs = startUtcMs - lead * 60000;
  const nowMs = Date.now();
  const maxWindowMs = options.maxWindowMs || (nowMs + 6 * 86400 * 1000); // Within QStash 7-day limit

  if (fireMs <= nowMs + 3000) {
    return { scheduled: false, reason: 'past-fire-time' };
  }
  if (fireMs > maxWindowMs) {
    return { scheduled: false, reason: 'beyond-window' };
  }

  const rawFingerprint = `${task.id}|${dateKey}|${task.startTime}|${task.duration}|${lead}`;
  const deduplicationId = rawFingerprint.replace(/[:\s]+/g, '-');

  const redis = options.redis || getRedisConfig();
  const queuedSetKey = `nhipngay:v2:push_queued:${redisKey}:${dateKey}`;

  if (redis && redis.configured) {
    const alreadyQueued = await runRedisCommand(redis, ['SISMEMBER', queuedSetKey, rawFingerprint]);
    if (alreadyQueued) {
      return { scheduled: false, alreadyScheduled: true, deduplicationId };
    }
  }

  const qstashToken = (process.env.QSTASH_TOKEN || '').trim();
  if (!qstashToken) {
    throw new Error('Máy chủ chưa cấu hình QSTASH_TOKEN trên Vercel.');
  }

  const baseUrl = options.baseUrl || resolvePublicBaseUrl(options.req);
  if (!baseUrl) {
    return {
      scheduled: false,
      reason: 'no-public-https-url',
      error: 'QStash cần địa chỉ HTTPS công khai (deploy trên Vercel hoặc đặt APP_URL).'
    };
  }

  const clientConfig = { token: qstashToken };
  if (process.env.QSTASH_URL && process.env.QSTASH_URL.trim()) {
    clientConfig.baseUrl = process.env.QSTASH_URL.trim();
  }
  const qstash = new Client(clientConfig);
  const notBefore = Math.floor(fireMs / 1000);

  const publishRes = await qstash.publishJSON({
    url: `${baseUrl}/api/push-fire`,
    body: {
      redisKey,
      taskId: task.id,
      date: dateKey,
      startTime: task.startTime,
      leadMinutes: lead
    },
    notBefore,
    deduplicationId
  });

  if (redis && redis.configured) {
    await runRedisCommand(redis, ['SADD', queuedSetKey, rawFingerprint]);
    await runRedisCommand(redis, ['EXPIRE', queuedSetKey, '259200']);
  }

  return {
    scheduled: true,
    messageId: (publishRes && publishRes.messageId) || null,
    notBefore,
    deduplicationId
  };
}

export async function verifyQStashRequestSignature(signature, rawBody) {
  const currentSigningKey = (process.env.QSTASH_CURRENT_SIGNING_KEY || '').trim();
  const nextSigningKey = (process.env.QSTASH_NEXT_SIGNING_KEY || '').trim();
  if (!currentSigningKey || !nextSigningKey) {
    return { configured: false, valid: false };
  }
  if (!signature || typeof signature !== 'string') {
    return { configured: true, valid: false };
  }

  const receiver = new Receiver({
    currentSigningKey,
    nextSigningKey,
    devMode: false
  });

  try {
    const valid = await receiver.verify({
      signature,
      body: rawBody
    });
    return { configured: true, valid: Boolean(valid) };
  } catch (_) {
    return { configured: true, valid: false };
  }
}
