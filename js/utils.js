(function (global) {
  'use strict';

  const WEEKDAYS_FULL = [
    'Chủ Nhật',
    'Thứ Hai',
    'Thứ Ba',
    'Thứ Tư',
    'Thứ Năm',
    'Thứ Sáu',
    'Thứ Bảy'
  ];

  const WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

  const TIMELINE_START_HOUR = 0;  // 00:00 (full 24-hour support)
  const TIMELINE_END_HOUR = 24;   // 24:00 (end of day)
  const HOUR_HEIGHT = 288;        // default: 12 slots x 24px (each 5-min slot = 24px)
  const MIN_BLOCK_PX = 21;        // fits inside 1 five-minute slot (24px - 3px gap)

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  /** Format Date object to local YYYY-MM-DD (no UTC shift) */
  function toDateKey(date) {
    const y = date.getFullYear();
    const m = pad2(date.getMonth() + 1);
    const d = pad2(date.getDate());
    return `${y}-${m}-${d}`;
  }

  /** Parse YYYY-MM-DD into a local Date at 00:00:00 */
  function parseDateKey(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }

  function getTodayKey() {
    return toDateKey(new Date());
  }

  function addDays(dateKey, delta) {
    const dt = parseDateKey(dateKey);
    dt.setDate(dt.getDate() + delta);
    return toDateKey(dt);
  }

  /** Difference in calendar days: b - a */
  function diffDays(startKey, endKey) {
    const a = parseDateKey(startKey);
    const b = parseDateKey(endKey);
    const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcB - utcA) / 86400000);
  }

  /** Generate inclusive list of date keys between startKey and endKey with optional filter */
  function getDateRange(startKey, endKey, filterType) {
    if (startKey > endKey) return [];
    const results = [];
    const startDt = parseDateKey(startKey);
    const endDt = parseDateKey(endKey);
    const sourceDow = startDt.getDay();

    const cur = new Date(startDt);
    let guard = 0;
    while (cur <= endDt && guard < 1500) {
      const dow = cur.getDay();
      let include = true;
      if (filterType === 'same-weekday') {
        include = dow === sourceDow;
      } else if (filterType === 'weekdays') {
        include = dow >= 1 && dow <= 5;
      } else if (filterType === 'weekends') {
        include = dow === 0 || dow === 6;
      }
      if (include) {
        results.push(toDateKey(cur));
      }
      cur.setDate(cur.getDate() + 1);
      guard++;
    }
    return results;
  }

  /** Get Monday-to-Sunday 7 date keys for the week containing dateKey */
  function getWeekDateKeys(dateKey) {
    const dt = parseDateKey(dateKey);
    const jsDay = dt.getDay(); // 0=Sun..6=Sat
    const diffToMon = jsDay === 0 ? -6 : 1 - jsDay;
    const monday = new Date(dt);
    monday.setDate(dt.getDate() + diffToMon);
    const keys = [];
    for (let i = 0; i < 7; i++) {
      const cur = new Date(monday);
      cur.setDate(monday.getDate() + i);
      keys.push(toDateKey(cur));
    }
    return keys;
  }

  function formatFullVietnameseDate(dateKey) {
    const dt = parseDateKey(dateKey);
    const dow = WEEKDAYS_FULL[dt.getDay()];
    const day = pad2(dt.getDate());
    const month = dt.getMonth() + 1;
    const year = dt.getFullYear();
    return `${dow}, ${day} tháng ${month}, ${year}`;
  }

  function formatShortDate(dateKey) {
    const dt = parseDateKey(dateKey);
    return `${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}/${dt.getFullYear()}`;
  }

  function formatMonthYear(year, monthIndex) {
    return `Tháng ${monthIndex + 1}, ${year}`;
  }

  function getWeekdayFull(dateKey) {
    return WEEKDAYS_FULL[parseDateKey(dateKey).getDay()];
  }

  function getWeekdayShort(dateKey) {
    return WEEKDAYS_SHORT[parseDateKey(dateKey).getDay()];
  }

  /** Convert 'HH:MM' to minutes since midnight */
  function timeToMinutes(timeStr) {
    if (!timeStr || typeof timeStr !== 'string') return null;
    const parts = timeStr.split(':');
    if (parts.length < 2) return null;
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
  }

  /** Convert minutes since midnight to 'HH:MM' */
  function minutesToTime(totalMins) {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${pad2(h)}:${pad2(m)}`;
  }

  function snapToStep(mins, step) {
    return Math.round(mins / step) * step;
  }

  function formatDuration(mins) {
    const total = Math.max(0, Math.round(mins || 0));
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (h === 0) return `${m} phút`;
    if (m === 0) return `${h} giờ`;
    return `${h}g ${m}p`;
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
    const startMins = timeToMinutes(startTime);
    if (startMins === null) return '';
    const rawEnd = startMins + (duration || 30);
    if (rawEnd === 24 * 60) return '24:00';
    if (rawEnd > 24 * 60) {
      return `${minutesToTime(rawEnd % (24 * 60))} (+1)`;
    }
    return minutesToTime(rawEnd);
  }

  function isOvernightTask(task) {
    if (!task || !task.startTime) return false;
    const startMins = timeToMinutes(task.startTime);
    if (startMins === null) return false;
    return startMins + (Number(task.duration) || 30) > 24 * 60;
  }

  function getOvernightCarryoverMinutes(task) {
    if (!isOvernightTask(task)) return 0;
    const startMins = timeToMinutes(task.startTime);
    return Math.min(24 * 60, startMins + (Number(task.duration) || 30) - 24 * 60);
  }

  function evaluateSleepDuration(mins, targetHours) {
    const hours = (mins || 0) / 60;
    const target = Number(targetHours) || 8;
    if (hours < 6) {
      return { status: 'low', icon: '⚠️', label: `Thiếu ngủ (${formatDurationCompact(mins)} / mục tiêu ${target}g)` };
    }
    if (hours < Math.min(7, target)) {
      return { status: 'warn', icon: '🟡', label: `Hơi ít ngủ (${formatDurationCompact(mins)} / mục tiêu ${target}g)` };
    }
    if (hours <= 9.5) {
      return { status: 'good', icon: '✅', label: `Đủ giấc (${formatDurationCompact(mins)} — chuẩn 7–9g)` };
    }
    return { status: 'long', icon: '💤', label: `Ngủ phục hồi dài (${formatDurationCompact(mins)})` };
  }

  function formatBytes(bytes) {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function generateId(prefix) {
    const p = prefix || 't';
    return p + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** Convert hex color to rgba string */
  function hexToRgba(hex, alpha) {
    const clean = (hex || '#2563eb').replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map(c => c + c).join('')
      : clean;
    const num = parseInt(full, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  /** Deep clone plain JSON data safely */
  function deepClone(obj) {
    if (typeof structuredClone === 'function') {
      return structuredClone(obj);
    }
    return JSON.parse(JSON.stringify(obj));
  }

  /**
   * Compute side-by-side column layout for overlapping timeline segments.
   * Uses visual height (accounting for MIN_BLOCK_PX on short 5-10 min tasks) so
   * adjacent short blocks never visually collide with the next block's text.
   */
  function layoutTimelineBlocks(entries, hourHeight) {
    const pxPerHour = Number(hourHeight) || HOUR_HEIGHT;
    const minVisualMins = Math.ceil(((MIN_BLOCK_PX + 2) / pxPerHour) * 60);

    const items = entries
      .map(entry => {
        if (entry && entry.task && typeof entry.startMins === 'number' && typeof entry.endMins === 'number') {
          const visualEndMins = Math.max(entry.endMins, entry.startMins + minVisualMins);
          return {
            task: entry.task,
            startMins: entry.startMins,
            endMins: entry.endMins,
            visualEndMins,
            isContinuation: Boolean(entry.isContinuation),
            isOvernightHead: Boolean(entry.isOvernightHead),
            col: 0,
            colCount: 1
          };
        }
        const task = entry;
        const startMins = timeToMinutes(task.startTime);
        if (startMins === null) return null;
        const dur = Math.max(5, Number(task.duration) || 30);
        const crossesMidnight = startMins + dur > TIMELINE_END_HOUR * 60;
        const endMins = Math.min(TIMELINE_END_HOUR * 60, startMins + dur);
        const visualEndMins = Math.max(endMins, startMins + minVisualMins);
        return {
          task,
          startMins,
          endMins,
          visualEndMins,
          isContinuation: false,
          isOvernightHead: crossesMidnight,
          col: 0,
          colCount: 1
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.startMins - b.startMins || b.visualEndMins - a.visualEndMins);

    const clusters = [];
    let currentCluster = [];
    let clusterEnd = -1;

    for (const item of items) {
      if (currentCluster.length === 0 || item.startMins < clusterEnd) {
        currentCluster.push(item);
        clusterEnd = Math.max(clusterEnd, item.visualEndMins);
      } else {
        clusters.push(currentCluster);
        currentCluster = [item];
        clusterEnd = item.visualEndMins;
      }
    }
    if (currentCluster.length > 0) clusters.push(currentCluster);

    for (const cluster of clusters) {
      const colEnds = [];
      for (const item of cluster) {
        let placedCol = -1;
        for (let c = 0; c < colEnds.length; c++) {
          if (colEnds[c] <= item.startMins) {
            placedCol = c;
            colEnds[c] = item.visualEndMins;
            break;
          }
        }
        if (placedCol === -1) {
          placedCol = colEnds.length;
          colEnds.push(item.visualEndMins);
        }
        item.col = placedCol;
      }
      const totalCols = colEnds.length;
      for (const item of cluster) {
        item.colCount = totalCols;
      }
    }

    return items;
  }

  /** Subtle Web Audio API chimes (zero external audio files needed) */
  let audioCtx = null;
  function playChime(type, enabled) {
    if (!enabled) return;
    try {
      const AudioContextClass = global.AudioContext || global.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const notes = type === 'pomo'
        ? [523.25, 659.25, 783.99, 1046.5]
        : [587.33, 880];

      notes.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type === 'pomo' ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.11);

        gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(type === 'pomo' ? 0.14 : 0.08, now + idx * 0.11 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + (type === 'pomo' ? 0.45 : 0.22));

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + idx * 0.11);
        osc.stop(now + idx * 0.11 + 0.5);
      });
    } catch (_) {
      // Ignore audio errors when autoplay is blocked
    }
  }

  global.NhipNgayUtils = {
    TIMELINE_START_HOUR,
    TIMELINE_END_HOUR,
    HOUR_HEIGHT,
    MIN_BLOCK_PX,
    pad2,
    toDateKey,
    parseDateKey,
    getTodayKey,
    addDays,
    diffDays,
    getDateRange,
    getWeekDateKeys,
    formatFullVietnameseDate,
    formatShortDate,
    formatMonthYear,
    getWeekdayFull,
    getWeekdayShort,
    timeToMinutes,
    minutesToTime,
    snapToStep,
    formatDuration,
    formatDurationCompact,
    formatEndTime,
    isOvernightTask,
    getOvernightCarryoverMinutes,
    evaluateSleepDuration,
    formatBytes,
    generateId,
    escapeHtml,
    hexToRgba,
    deepClone,
    layoutTimelineBlocks,
    playChime
  };
})(window);
