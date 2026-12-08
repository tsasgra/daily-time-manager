import { handleSchedule } from '@vercel/schedules';
import {
  PUSH_SUBSCRIBERS_SET_KEY,
  buildPushHashKeyFromRedisKey,
  schedulePushForTask
} from './_lib/push.mjs';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000; // Asia/Ho_Chi_Minh (UTC+7, no DST)
const WINDOW_HOURS = 26; // Covers full 24h day + 2h buffer across midnight Hobby jitter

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

  // =========================================================================
  // NATIVE WEB PUSH SUBSCRIBERS LOOP (Upstash QStash -> /api/push-fire)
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
    `[daily-notify] Completed for ${todayKey} (+${tomorrowKey} buffer): webPush=${totalWebPushScheduled}.`
  );
});
