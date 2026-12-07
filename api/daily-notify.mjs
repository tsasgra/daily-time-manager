import { handleSchedule } from '@vercel/schedules';
import {
  PUSH_SUBSCRIBERS_SET_KEY,
  buildPushHashKeyFromRedisKey,
  schedulePushForTask
} from './_lib/push.mjs';

const SUBSCRIBERS_SET_KEY = 'nhipngay:v2:notify_subscribers';
const VN_OFFSET_MS = 7 * 60 * 60 * 1000; // Asia/Ho_Chi_Minh (UTC+7, no DST)
const MIN_DELAY_SEC = 15;
const WINDOW_HOURS = 26; // Covers full 24h day + 2h buffer across midnight Hobby jitter

const CATEGORY_NAMES = {
  work: 'Công việc',
  study: 'Học tập',
  personal: 'Cá nhân',
  daily_routine: 'Sinh hoạt cá nhân',
  health: 'Sức khỏe',
  rest: 'Nghỉ ngơi',
  sleep: 'Giấc ngủ'
};

function getRedisConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return {
    configured: Boolean(url && token),
    url: url.replace(/\/+$/, ''),
    token
  };
}

async function runRedis(config, commandArray) {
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

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getVietnamDateKey(offsetDays = 0, baseNowMs = Date.now()) {
  const shifted = new Date(baseNowMs + VN_OFFSET_MS + offsetDays * 86400000);
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

function vietnamDateTimeToUtcMs(dateKey, hhmm) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  if ([y, m, d, hh, mm].some(Number.isNaN)) return null;
  // Convert Asia/Ho_Chi_Minh wall time to UTC epoch ms
  return Date.UTC(y, m - 1, d, hh, mm, 0, 0) - VN_OFFSET_MS;
}

function formatDurationCompact(mins) {
  const total = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}p`;
  if (m === 0) return `${h}g`;
  return `${h}g ${m}p`;
}

function formatEndTime(startTime, duration) {
  const [hh, mm] = startTime.split(':').map(Number);
  const rawEnd = hh * 60 + mm + (Number(duration) || 30);
  if (rawEnd === 1440) return '24:00';
  const wrapped = rawEnd % 1440;
  const endStr = `${pad2(Math.floor(wrapped / 60))}:${pad2(wrapped % 60)}`;
  return rawEnd > 1440 ? `${endStr} (+1)` : endStr;
}

function isSafeHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return !(
      h === 'localhost' ||
      h === '0.0.0.0' ||
      h.endsWith('.local') ||
      /^127\.|^10\.|^192\.168\.|^169\.254\./.test(h) ||
      h.startsWith('[')
    );
  } catch (_) {
    return false;
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export const POST = handleSchedule(async (metadata) => {
  const redis = getRedisConfig();
  if (!redis.configured) {
    console.log('[daily-notify] Upstash Redis not configured yet — skipping.');
    return;
  }

  // Idempotency guard per schedule executionId (48h TTL)
  if (metadata && metadata.executionId) {
    const lockKey = `nhipngay:v2:exec:${metadata.executionId}`;
    const acquired = await runRedis(redis, ['SET', lockKey, '1', 'EX', '172800', 'NX']);
    if (!acquired) {
      console.log(`[daily-notify] Duplicate execution ${metadata.executionId} skipped.`);
      return;
    }
  }

  const nowMs = Date.now();
  const maxWindowMs = nowMs + WINDOW_HOURS * 3600000;
  const todayKey = getVietnamDateKey(0, nowMs);
  const tomorrowKey = getVietnamDateKey(1, nowMs);
  const appUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}/`
    : 'https://daily-time-manager-ashen.vercel.app/';

  // =========================================================================
  // 1. EXISTING NTFY SUBSCRIBERS LOOP (100% preserved)
  // =========================================================================
  const subscriberKeys = await runRedis(redis, ['SMEMBERS', SUBSCRIBERS_SET_KEY]);
  let totalNtfyScheduled = 0;

  if (Array.isArray(subscriberKeys) && subscriberKeys.length > 0) {
    for (const redisKey of subscriberKeys) {
      try {
        const raw = await runRedis(redis, ['GET', redisKey]);
        if (!raw) continue;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const data = parsed.data || parsed;
        const ntfy = data && data.settings && data.settings.ntfy;

        if (!ntfy || typeof ntfy.topic !== 'string' || !/^[a-zA-Z0-9_-]{4,64}$/.test(ntfy.topic.trim())) {
          continue;
        }
        if (ntfy.autoDailyServer === false) continue;

        const topic = ntfy.topic.trim();
        const serverUrl = isSafeHttpsUrl(ntfy.serverUrl)
          ? ntfy.serverUrl.trim().replace(/\/+$/, '')
          : 'https://ntfy.sh';
        const leadMinutes = Number(ntfy.leadMinutes);
        const lead = Number.isFinite(leadMinutes) && leadMinutes >= 0 ? leadMinutes : 5;
        const tasksByDate = (data && data.tasksByDate) || {};

        for (const dateKey of [todayKey, tomorrowKey]) {
          const dayTasks = Array.isArray(tasksByDate[dateKey]) ? tasksByDate[dateKey] : [];
          const sentSetKey = `nhipngay:v2:sent:${redisKey}:${dateKey}`;

          for (const task of dayTasks) {
            if (!task || !task.startTime || task.completed) continue;
            const startUtcMs = vietnamDateTimeToUtcMs(dateKey, task.startTime);
            if (!startUtcMs) continue;

            const fireMs = startUtcMs - lead * 60000;
            const delaySec = Math.round((fireMs - Date.now()) / 1000);
            if (delaySec < MIN_DELAY_SEC || fireMs > maxWindowMs) continue;

            const fingerprint = `${task.id}|${dateKey}|${task.startTime}|${task.duration}|${lead}`;
            const alreadySent = await runRedis(redis, ['SISMEMBER', sentSetKey, fingerprint]);
            if (alreadySent) continue;

            const isSleep = task.category === 'sleep' || task.seriesId === 's_daily_sleep';
            const endLabel = formatEndTime(task.startTime, task.duration);
            const durLabel = formatDurationCompact(task.duration);
            const catName = CATEGORY_NAMES[task.category] || 'Công việc';

            const payload = {
              topic,
              title: isSleep
                ? (lead > 0 ? `🌙 Chuẩn bị đi ngủ (còn ${lead}p)` : `🌙 Đến giờ đi ngủ (${task.startTime} → dậy ${endLabel})`)
                : (lead > 0 ? `⏰ Còn ${lead}p: ${task.title}` : `⏰ Đến giờ: ${task.title}`),
              message: isSleep
                ? `Khung ngủ ${task.startTime}–${endLabel} (${durLabel}). ${task.notes || 'Hạn chế màn hình để ngủ đủ giấc nhé!'}`
                : `${task.startTime}–${endLabel} (${durLabel}) • ${catName}` + (task.notes ? `\n${task.notes}` : ''),
              priority: (isSleep || task.priority === 'high' || task.highlight) ? 4 : 3,
              tags: isSleep ? ['crescent_moon', 'alarm_clock'] : (task.highlight ? ['star', 'alarm_clock'] : ['alarm_clock']),
              click: appUrl,
              delay: `${delaySec}s`
            };

            const resp = await fetch(`${serverUrl}/`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
              body: JSON.stringify(payload)
            });

            if (resp.ok) {
              totalNtfyScheduled++;
              await runRedis(redis, ['SADD', sentSetKey, fingerprint]);
              await runRedis(redis, ['EXPIRE', sentSetKey, '259200']);
            }
            await sleep(120);
          }
        }
      } catch (err) {
        console.error(`[daily-notify] Error processing ntfy ${redisKey}:`, err && err.message);
      }
    }
  }

  // =========================================================================
  // 2. NATIVE WEB PUSH SUBSCRIBERS LOOP (Upstash QStash -> /api/push-fire)
  // =========================================================================
  let totalWebPushScheduled = 0;
  const hasQStash = Boolean((process.env.QSTASH_TOKEN || '').trim());
  const pushSubscriberKeys = await runRedis(redis, ['SMEMBERS', PUSH_SUBSCRIBERS_SET_KEY]);

  if (Array.isArray(pushSubscriberKeys) && pushSubscriberKeys.length > 0) {
    if (!hasQStash) {
      console.log('[daily-notify] QSTASH_TOKEN not configured — skipping Web Push scheduling.');
    } else {
      for (const redisKey of pushSubscriberKeys) {
        try {
          const pushHashKey = buildPushHashKeyFromRedisKey(redisKey);
          const subCount = await runRedis(redis, ['HLEN', pushHashKey]);
          if (!subCount || Number(subCount) === 0) {
            await runRedis(redis, ['SREM', PUSH_SUBSCRIBERS_SET_KEY, redisKey]);
            continue;
          }

          const raw = await runRedis(redis, ['GET', redisKey]);
          if (!raw) continue;
          const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
          const data = parsed.data || parsed;
          const webPush = data && data.settings && data.settings.webPush;

          if (webPush && webPush.enabled === false) continue;

          const rawLead = Number(webPush && webPush.leadMinutes);
          const lead = Number.isFinite(rawLead) && rawLead >= 0 ? rawLead : 5;
          const tasksByDate = (data && data.tasksByDate) || {};

          for (const dateKey of [todayKey, tomorrowKey]) {
            const dayTasks = Array.isArray(tasksByDate[dateKey]) ? tasksByDate[dateKey] : [];
            for (const task of dayTasks) {
              if (!task || !task.startTime || task.completed) continue;
              const out = await schedulePushForTask(redisKey, task, dateKey, lead, {
                redis,
                maxWindowMs
              });
              if (out.scheduled) {
                totalWebPushScheduled++;
              }
            }
          }
        } catch (err) {
          console.error(`[daily-notify] Error processing Web Push ${redisKey}:`, err && err.message);
        }
      }
    }
  }

  console.log(
    `[daily-notify] Completed for ${todayKey} (+${tomorrowKey} buffer): ntfy=${totalNtfyScheduled}, webPush=${totalWebPushScheduled}.`
  );
});
