(function (global) {
  'use strict';

  const U = global.NhipNgayUtils;
  const LEGACY_LS_KEY = 'nhip_ngay_data_v1';
  const FALLBACK_LS_KEY = 'nhip_ngay_data_v2_fallback';
  const IDB_NAME = 'NhipNgay365DB';
  const IDB_VERSION = 1;
  const IDB_STORE = 'stateStore';
  const IDB_RECORD_KEY = 'workspace_v2';

  const CATEGORIES = [
    { id: 'work', name: 'Công việc', color: '#2563eb' },
    { id: 'study', name: 'Học tập', color: '#7c3aed' },
    { id: 'personal', name: 'Cá nhân', color: '#059669' },
    { id: 'daily_routine', name: 'Sinh hoạt cá nhân', color: '#0891b2' },
    { id: 'health', name: 'Sức khỏe', color: '#e11d48' },
    { id: 'rest', name: 'Nghỉ ngơi', color: '#d97706' },
    { id: 'sleep', name: 'Giấc ngủ', color: '#4f46e5' }
  ];

  const CATEGORY_MAP = CATEGORIES.reduce((acc, c) => {
    acc[c.id] = c;
    return acc;
  }, {});

  const DAILY_TEMPLATES = [
    {
      id: 'productive-workday',
      title: 'Ngày làm việc hiệu suất',
      desc: 'Cân bằng giữa Deep Work buổi sáng, họp hành đầu chiều và rèn luyện sức khỏe.',
      items: [
        { seriesId: 'tpl_morning', title: 'Khởi động sáng & lên kế hoạch ngày', category: 'personal', startTime: '07:00', duration: 30, priority: 'medium', highlight: false },
        { seriesId: 'tpl_deepwork', title: 'Deep Work: Xử lý nhiệm vụ trọng tâm nhất', category: 'work', startTime: '08:30', duration: 120, priority: 'high', highlight: true },
        { seriesId: 'tpl_comms', title: 'Kiểm tra email & trao đổi nhóm', category: 'work', startTime: '10:45', duration: 45, priority: 'medium', highlight: false },
        { seriesId: 'tpl_lunch', title: 'Ăn trưa & nghỉ ngơi tái tạo năng lượng', category: 'rest', startTime: '12:00', duration: 75, priority: 'low', highlight: false },
        { seriesId: 'tpl_collab', title: 'Họp dự án / công việc cộng tác', category: 'work', startTime: '13:30', duration: 90, priority: 'high', highlight: false },
        { seriesId: 'tpl_wrapup', title: 'Hoàn thiện các đầu việc còn tồn', category: 'work', startTime: '15:30', duration: 90, priority: 'medium', highlight: false },
        { seriesId: 'tpl_workout', title: 'Tập thể dục / chạy bộ cuối ngày', category: 'health', startTime: '17:30', duration: 45, priority: 'medium', highlight: false },
        { seriesId: 'tpl_reading', title: 'Đọc sách & tổng kết ngày', category: 'study', startTime: '21:00', duration: 45, priority: 'low', highlight: false }
      ]
    },
    {
      id: 'deep-study',
      title: 'Ngày học tập tập trung',
      desc: 'Lịch trình chia khối ôn luyện theo Pomodoro giúp tiếp thu kiến thức bền vững.',
      items: [
        { seriesId: 'tpl_s_rev', title: 'Ôn lại ghi chú bài học hôm qua', category: 'study', startTime: '07:30', duration: 45, priority: 'medium', highlight: false },
        { seriesId: 'tpl_s_core1', title: 'Khối học chính 1: Kiến thức nền tảng mới', category: 'study', startTime: '08:30', duration: 120, priority: 'high', highlight: true },
        { seriesId: 'tpl_s_walk', title: 'Giải lao & đi bộ ngắn', category: 'health', startTime: '10:30', duration: 30, priority: 'low', highlight: false },
        { seriesId: 'tpl_s_prac', title: 'Thực hành bài tập / làm dự án nhỏ', category: 'study', startTime: '14:00', duration: 120, priority: 'high', highlight: true },
        { seriesId: 'tpl_s_stretch', title: 'Tập thể dục giãn cơ', category: 'health', startTime: '17:00', duration: 45, priority: 'medium', highlight: false },
        { seriesId: 'tpl_s_flash', title: 'Tổng hợp flashcard & lập mục tiêu ngày mai', category: 'study', startTime: '20:00', duration: 60, priority: 'medium', highlight: false }
      ]
    },
    {
      id: 'balanced-weekend',
      title: 'Cuối tuần nạp năng lượng',
      desc: 'Nhẹ nhàng, vừa chăm sóc bản thân, dọn dẹp không gian, vừa chuẩn bị cho tuần mới.',
      items: [
        { seriesId: 'tpl_w_sport', title: 'Thể thao sáng ngoài trời', category: 'health', startTime: '07:30', duration: 60, priority: 'medium', highlight: false },
        { seriesId: 'tpl_w_tidy', title: 'Dọn dẹp nhà cửa & chuẩn bị đồ tuần mới', category: 'personal', startTime: '09:30', duration: 90, priority: 'medium', highlight: false },
        { seriesId: 'tpl_w_family', title: 'Thời gian cho gia đình / cà phê bạn bè', category: 'rest', startTime: '14:00', duration: 120, priority: 'low', highlight: false },
        { seriesId: 'tpl_w_hobby', title: 'Học kỹ năng sở thích cá nhân', category: 'study', startTime: '17:00', duration: 60, priority: 'low', highlight: false },
        { seriesId: 'tpl_w_plan', title: 'Lập kế hoạch cho tuần sắp tới', category: 'personal', startTime: '20:30', duration: 45, priority: 'high', highlight: true }
      ]
    }
  ];

  // =========================================================================
  // INDEXEDDB ENGINE (Supports 365+ days & tens of MB asynchronously)
  // =========================================================================
  let dbPromise = null;
  let storageEngineMode = 'indexeddb'; // 'indexeddb' | 'localstorage'
  let saveQueue = Promise.resolve();

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        storageEngineMode = 'localstorage';
        reject(new Error('IndexedDB not supported'));
        return;
      }
      try {
        const req = global.indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          storageEngineMode = 'localstorage';
          reject(req.error || new Error('IndexedDB open error'));
        };
      } catch (err) {
        storageEngineMode = 'localstorage';
        reject(err);
      }
    });
    return dbPromise;
  }

  async function idbGet(key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbSet(key, value) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.put(value, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbDelete(key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const req = tx.objectStore(IDB_STORE).delete(key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  // =========================================================================
  // BACKUPS ON THIS DEVICE (one per day + one before each data replace)
  // =========================================================================
  const BACKUP_INDEX_KEY = 'backup_index_v1';
  const MAX_DAILY_BACKUPS = 7;
  const MAX_OTHER_BACKUPS = 5;

  /** Copy of the state without what belongs to this device/account (sync code, push settings) */
  function toBackupState(state) {
    const copy = U.deepClone(state);
    copy.settings = { ...copy.settings, syncKey: '' };
    delete copy.settings.webPush;
    return copy;
  }

  /** Newest first: [{ id, at, dateKey, reason, tasks, days }] (each state is stored under 'backup_' + id) */
  async function listBackups() {
    const list = await idbGet(BACKUP_INDEX_KEY).catch(() => null);
    return Array.isArray(list) ? list : [];
  }

  async function getBackupState(id) {
    return idbGet('backup_' + id);
  }

  // Backups are written one at a time so two of them (e.g. daily + before-cloud at startup) never drop each other from the index
  let backupQueue = Promise.resolve();
  function queueBackupJob(job) {
    const run = backupQueue.then(job);
    backupQueue = run.catch(() => {});
    return run;
  }

  /** reason: 'daily' | 'before-restore' | 'before-cloud' */
  function addBackup(state, reason) {
    const copy = toBackupState(state); // cloned now: the caller may replace state right after
    return queueBackupJob(() => writeBackup(copy, reason));
  }

  async function writeBackup(copy, reason) {
    const stats = computeStorageStats(copy);
    const entry = {
      id: U.generateId('b'),
      at: Date.now(),
      dateKey: U.getTodayKey(),
      reason,
      tasks: stats.totalTasks,
      days: stats.totalDaysWithTasks
    };
    await idbSet('backup_' + entry.id, copy);
    const list = [entry, ...(await listBackups())];
    const keep = [
      ...list.filter(b => b.reason === 'daily').slice(0, MAX_DAILY_BACKUPS),
      ...list.filter(b => b.reason !== 'daily').slice(0, MAX_OTHER_BACKUPS)
    ].sort((a, b) => b.at - a.at);
    await idbSet(BACKUP_INDEX_KEY, keep);
    const keepIds = new Set(keep.map(b => b.id));
    await Promise.all(list.filter(b => !keepIds.has(b.id)).map(b => idbDelete('backup_' + b.id).catch(() => {})));
    return entry;
  }

  /** Delete every backup on this device and the old localStorage copies the app could load data back from */
  function clearAllBackups() {
    return queueBackupJob(async () => {
      const list = await listBackups();
      await Promise.all(list.map(b => idbDelete('backup_' + b.id).catch(() => {})));
      await idbDelete(BACKUP_INDEX_KEY);
      try {
        global.localStorage.removeItem(FALLBACK_LS_KEY);
        global.localStorage.removeItem(LEGACY_LS_KEY);
      } catch (_) { /* storage unavailable: nothing to remove */ }
    });
  }

  /** A state with no tasks, notes or habits (unlike createSeedState, which adds sample tasks) */
  function createEmptyState() {
    const empty = createSeedState();
    empty.tasksByDate = {};
    empty.days = {};
    return empty;
  }

  /** The first app open of each day keeps a copy of the schedule as it was before that day's edits */
  function addDailyBackupIfNeeded(state) {
    const copy = toBackupState(state);
    return queueBackupJob(async () => {
      const today = U.getTodayKey();
      const list = await listBackups();
      if (list.some(b => b.reason === 'daily' && b.dateKey === today)) return null;
      return writeBackup(copy, 'daily');
    });
  }

  function createDefaultWebPushSettings() {
    return {
      enabled: false,
      leadMinutes: 5
    };
  }

  function sanitizeWebPushSettings(raw) {
    const def = createDefaultWebPushSettings();
    if (!raw || typeof raw !== 'object') return def;
    return {
      enabled: Boolean(raw.enabled),
      leadMinutes: [0, 5, 10, 15, 30].includes(Number(raw.leadMinutes)) ? Number(raw.leadMinutes) : def.leadMinutes
    };
  }

  function createDefaultDayMeta() {
    return {
      intention: '',
      reflection: '',
      mood: 0,
      focusMinutes: 0,
      pomoSessions: 0
    };
  }

  function sanitizeTask(rawTask, fallbackDate) {
    const date = (typeof rawTask.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawTask.date))
      ? rawTask.date
      : fallbackDate;
    return {
      id: typeof rawTask.id === 'string' && rawTask.id ? rawTask.id : U.generateId('t'),
      seriesId: typeof rawTask.seriesId === 'string' && rawTask.seriesId ? rawTask.seriesId : null,
      date,
      title: String(rawTask.title || '').slice(0, 140),
      category: CATEGORY_MAP[rawTask.category] ? rawTask.category : 'work',
      startTime: (typeof rawTask.startTime === 'string' && /^\d{2}:\d{2}$/.test(rawTask.startTime))
        ? rawTask.startTime
        : null,
      duration: Math.max(1, Math.min(1435, Number(rawTask.duration) || 60)),
      priority: ['high', 'medium', 'low'].includes(rawTask.priority) ? rawTask.priority : 'medium',
      completed: Boolean(rawTask.completed),
      highlight: Boolean(rawTask.highlight),
      notes: typeof rawTask.notes === 'string' ? rawTask.notes : '',
      repeatWeeks: (Number(rawTask.repeatWeeks) >= 1 && Number(rawTask.repeatWeeks) <= 12)
        ? Math.round(Number(rawTask.repeatWeeks))
        : null,
      createdAt: Number(rawTask.createdAt) || Date.now()
    };
  }

  /** First-time seed state with realistic starter schedule + 365-day cycle ready */
  function createSeedState() {
    const today = U.getTodayKey();
    const yesterday = U.addDays(today, -1);
    const twoDaysAgo = U.addDays(today, -2);

    const baseTodayRoutine = [
      {
        seriesId: 's_morning_start',
        title: 'Uống nước, giãn cơ & xem nhanh mục tiêu ngày',
        category: 'health',
        startTime: '07:00',
        duration: 45,
        priority: 'medium',
        highlight: false,
        notes: 'Giữ nhịp sinh học ổn định trước khi mở điện thoại.'
      },
      {
        seriesId: 's_deep_work',
        title: 'Deep Work: Hoàn thiện hạng mục quan trọng nhất',
        category: 'work',
        startTime: '08:30',
        duration: 120,
        priority: 'high',
        highlight: true,
        notes: 'Tắt thông báo, chạy 2 phiên Pomodoro 50 phút liên tiếp.'
      },
      {
        seriesId: 's_comms',
        title: 'Phản hồi tin nhắn, email & rà soát tiến độ',
        category: 'work',
        startTime: '10:45',
        duration: 45,
        priority: 'medium',
        highlight: false,
        notes: 'Gom toàn bộ phản hồi vào 1 khung giờ tránh bị phân tâm.'
      },
      {
        seriesId: 's_lunch',
        title: 'Ăn trưa & chợp mắt 20 phút',
        category: 'rest',
        startTime: '12:00',
        duration: 75,
        priority: 'low',
        highlight: false,
        notes: ''
      },
      {
        seriesId: 's_study',
        title: 'Học nâng cao kỹ năng chuyên môn',
        category: 'study',
        startTime: '14:00',
        duration: 90,
        priority: 'high',
        highlight: true,
        notes: 'Ghi chú lại 3 ý chính có thể áp dụng ngay.'
      },
      {
        seriesId: 's_workout',
        title: 'Tập thể dục buổi chiều (30–45 phút)',
        category: 'health',
        startTime: '17:30',
        duration: 45,
        priority: 'medium',
        highlight: false,
        notes: 'Chạy bộ nhẹ hoặc tập tại nhà.'
      }
    ];

    const tasksByDate = {};
    const now = Date.now();

    // Seed today + next 6 days with the routine so the user can immediately test
    // editing one day and proposing edits to all following days!
    for (let offset = 0; offset < 7; offset++) {
      const dateKey = U.addDays(today, offset);
      tasksByDate[dateKey] = baseTodayRoutine.map((item, idx) => ({
        id: U.generateId('t'),
        seriesId: item.seriesId,
        date: dateKey,
        title: item.title,
        category: item.category,
        startTime: item.startTime,
        duration: item.duration,
        priority: item.priority,
        completed: offset === 0 && idx === 0,
        highlight: item.highlight,
        notes: item.notes,
        createdAt: now - (80000 - idx * 5000)
      }));
    }

    // Add 2 unscheduled tasks for today
    tasksByDate[today].push(
      {
        id: U.generateId('t'),
        seriesId: 's_evening_read',
        date: today,
        title: 'Đọc 20 trang sách buổi tối',
        category: 'study',
        startTime: null,
        duration: 30,
        priority: 'low',
        completed: false,
        highlight: false,
        notes: 'Kéo thả công việc này sang khung giờ bên trái để xếp lịch!',
        createdAt: now - 20000
      },
      {
        id: U.generateId('t'),
        seriesId: null,
        date: today,
        title: 'Sắp xếp lại bàn làm việc & thanh toán hóa đơn',
        category: 'personal',
        startTime: null,
        duration: 30,
        priority: 'medium',
        completed: false,
        highlight: false,
        notes: '',
        createdAt: now - 10000
      }
    );

    // Yesterday & two days ago sample for analytics & rollover
    tasksByDate[yesterday] = [
      {
        id: U.generateId('t'),
        seriesId: 's_deep_work',
        date: yesterday,
        title: 'Lập kế hoạch mục tiêu tuần này',
        category: 'work',
        startTime: '08:30',
        duration: 90,
        priority: 'high',
        completed: true,
        highlight: true,
        notes: '',
        createdAt: now - 900000
      },
      {
        id: U.generateId('t'),
        seriesId: 's_study',
        date: yesterday,
        title: 'Ôn tập ngoại ngữ 45 phút',
        category: 'study',
        startTime: '19:30',
        duration: 45,
        priority: 'medium',
        completed: true,
        highlight: false,
        notes: '',
        createdAt: now - 880000
      },
      {
        id: U.generateId('t'),
        seriesId: null,
        date: yesterday,
        title: 'Dọn dẹp thư mục tài liệu máy tính',
        category: 'personal',
        startTime: null,
        duration: 30,
        priority: 'low',
        completed: false,
        highlight: false,
        notes: 'Chưa kịp làm hôm qua — bạn có thể bấm "Chuyển việc dở từ hôm qua".',
        createdAt: now - 860000
      }
    ];

    tasksByDate[twoDaysAgo] = [
      {
        id: U.generateId('t'),
        seriesId: 's_workout',
        date: twoDaysAgo,
        title: 'Thể thao cuối tuần & đi chợ chuẩn bị đồ ăn',
        category: 'health',
        startTime: '08:00',
        duration: 90,
        priority: 'medium',
        completed: true,
        highlight: false,
        notes: '',
        createdAt: now - 1500000
      }
    ];

    const days = {};
    days[today] = {
      intention: 'Tập trung hoàn thành khối Deep Work buổi sáng mà không bị phân tâm.',
      reflection: '',
      mood: 4,
      focusMinutes: 25,
      pomoSessions: 1
    };
    days[yesterday] = {
      intention: 'Khởi đầu tuần mạch lạc và gọn gàng.',
      reflection: 'Buổi sáng làm việc rất tập trung, chiều cần nghỉ giải lao ngắn giữa các khối.',
      mood: 4,
      focusMinutes: 75,
      pomoSessions: 3
    };
    days[twoDaysAgo] = {
      intention: 'Nghỉ ngơi trọn vẹn để nạp năng lượng.',
      reflection: '',
      mood: 5,
      focusMinutes: 25,
      pomoSessions: 1
    };

    return {
      version: 2,
      updatedAt: now,
      planCycle: {
        startDate: today,
        daysCount: 365
      },
      tasksByDate,
      days,
      settings: {
        theme: 'light',
        soundEnabled: true,
        syncKey: '',
        autoSync: true,
        sleepTargetHours: 8,
        defaultBedtime: '23:00',
        timelineHourHeight: 288,
        webPush: createDefaultWebPushSettings()
      }
    };
  }

  /** Normalize/validate v1 (flat tasks[]) OR v2 (tasksByDate{}) into clean v2 state */
  function normalizeState(obj) {
    if (!obj || typeof obj !== 'object') return null;

    const tasksByDate = {};
    let foundValidTaskContainer = false;

    if (obj.tasksByDate && typeof obj.tasksByDate === 'object' && !Array.isArray(obj.tasksByDate)) {
      foundValidTaskContainer = true;
      for (const [dateKey, list] of Object.entries(obj.tasksByDate)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Array.isArray(list)) continue;
        const cleanList = list
          .filter(t => t && typeof t.title === 'string' && t.title.trim())
          .map(t => sanitizeTask(t, dateKey));
        if (cleanList.length > 0) {
          tasksByDate[dateKey] = cleanList;
        }
      }
    } else if (Array.isArray(obj.tasks)) {
      foundValidTaskContainer = true;
      obj.tasks.forEach(t => {
        if (!t || typeof t.title !== 'string' || typeof t.date !== 'string') return;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date)) return;
        if (!tasksByDate[t.date]) tasksByDate[t.date] = [];
        tasksByDate[t.date].push(sanitizeTask(t, t.date));
      });
    }

    if (!foundValidTaskContainer) return null;

    const cleanDays = {};
    if (obj.days && typeof obj.days === 'object') {
      for (const [k, v] of Object.entries(obj.days)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v === 'object') {
          cleanDays[k] = {
            intention: typeof v.intention === 'string' ? v.intention : '',
            reflection: typeof v.reflection === 'string' ? v.reflection : '',
            mood: Math.max(0, Math.min(5, Number(v.mood) || 0)),
            focusMinutes: Math.max(0, Number(v.focusMinutes) || 0),
            pomoSessions: Math.max(0, Number(v.pomoSessions) || 0)
          };
        }
      }
    }

    const today = U.getTodayKey();
    const startDate = (obj.planCycle && typeof obj.planCycle.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.planCycle.startDate))
      ? obj.planCycle.startDate
      : today;
    const daysCount = Math.max(30, Math.min(1095, Number(obj.planCycle?.daysCount) || 365));

    return {
      version: 2,
      updatedAt: Number(obj.updatedAt) || Date.now(),
      planCycle: { startDate, daysCount },
      tasksByDate,
      days: cleanDays,
      settings: {
        theme: obj.settings?.theme === 'dark' ? 'dark' : 'light',
        soundEnabled: obj.settings?.soundEnabled !== false,
        syncKey: typeof obj.settings?.syncKey === 'string' ? obj.settings.syncKey : '',
        autoSync: obj.settings?.autoSync !== false,
        sleepTargetHours: Math.max(4, Math.min(12, Number(obj.settings?.sleepTargetHours) || 8)),
        defaultBedtime: (typeof obj.settings?.defaultBedtime === 'string' && /^\d{2}:\d{2}$/.test(obj.settings.defaultBedtime))
          ? obj.settings.defaultBedtime
          : '23:00',
        timelineHourHeight: [120, 192, 288, 360].includes(Number(obj.settings?.timelineHourHeight))
          ? Number(obj.settings.timelineHourHeight)
          : 288,
        webPush: sanitizeWebPushSettings(obj.settings?.webPush),
        lastTaskRange: sanitizeTaskRange(obj.settings?.lastTaskRange)
      }
    };
  }

  /** The task modal's last used range (scope, days, weekdays, weeks), or null */
  function sanitizeTaskRange(r) {
    if (!r || typeof r !== 'object') return null;
    const weekdays = Array.isArray(r.weekdays)
      ? [...new Set(r.weekdays.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))]
      : [];
    return {
      scope: r.scope === 'same-weekday' ? 'same-weekday' : 'custom-days',
      days: Math.max(1, Math.min(365, Math.round(Number(r.days) || 1))),
      weekdays: weekdays.length ? weekdays : [0, 1, 2, 3, 4, 5, 6],
      weekInterval: Math.max(1, Math.min(12, Math.round(Number(r.weekInterval) || 1)))
    };
  }

  /** Async load from IndexedDB -> fallback localStorage v2 -> migrate v1 -> seed */
  async function loadStateAsync() {
    // 1. Try IndexedDB
    try {
      const stored = await idbGet(IDB_RECORD_KEY);
      if (stored) {
        const clean = normalizeState(stored);
        if (clean) {
          storageEngineMode = 'indexeddb';
          return clean;
        }
      }
    } catch (_) {
      storageEngineMode = 'localstorage';
    }

    // 2. Try v2 localStorage fallback
    try {
      const rawV2 = global.localStorage.getItem(FALLBACK_LS_KEY);
      if (rawV2) {
        const clean = normalizeState(JSON.parse(rawV2));
        if (clean) {
          await saveStateAsync(clean);
          return clean;
        }
      }
    } catch (_) { /* ignore */ }

    // 3. Migrate legacy v1 localStorage if present
    try {
      const rawV1 = global.localStorage.getItem(LEGACY_LS_KEY);
      if (rawV1) {
        const clean = normalizeState(JSON.parse(rawV1));
        if (clean) {
          await saveStateAsync(clean);
          return clean;
        }
      }
    } catch (_) { /* ignore */ }

    // 4. First-time seed
    const seeded = createSeedState();
    await saveStateAsync(seeded);
    return seeded;
  }

  /** Serialized async save to IndexedDB (with graceful localStorage fallback) */
  function saveStateAsync(state) {
    state.updatedAt = Date.now();
    // Clean empty date arrays to keep payload ultra-compact
    for (const key of Object.keys(state.tasksByDate)) {
      if (!Array.isArray(state.tasksByDate[key]) || state.tasksByDate[key].length === 0) {
        delete state.tasksByDate[key];
      }
    }

    const snapshot = U.deepClone(state);
    saveQueue = saveQueue.then(async () => {
      try {
        await idbSet(IDB_RECORD_KEY, snapshot);
        storageEngineMode = 'indexeddb';
        return true;
      } catch (_) {
        storageEngineMode = 'localstorage';
        try {
          global.localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(snapshot));
          return true;
        } catch (err) {
          return false;
        }
      }
    });
    return saveQueue;
  }

  function getStorageEngineMode() {
    return storageEngineMode;
  }

  function getDayMeta(state, dateKey) {
    if (!state.days[dateKey]) {
      state.days[dateKey] = createDefaultDayMeta();
    }
    return state.days[dateKey];
  }

  function getTasksForDate(state, dateKey) {
    return state.tasksByDate[dateKey] || [];
  }

  function setTasksForDate(state, dateKey, list) {
    if (!list || list.length === 0) {
      delete state.tasksByDate[dateKey];
    } else {
      state.tasksByDate[dateKey] = list;
    }
  }

  function getCycleEndDate(state) {
    const start = state.planCycle?.startDate || U.getTodayKey();
    const count = state.planCycle?.daysCount || 365;
    return U.addDays(start, count - 1);
  }

  function getPropagationEndDate(state, fromDate) {
    const cycleEnd = getCycleEndDate(state);
    return fromDate < cycleEnd ? cycleEnd : U.addDays(fromDate, 364);
  }

  function computeStorageStats(state) {
    const datesWithTasks = Object.keys(state.tasksByDate);
    let totalTasks = 0;
    datesWithTasks.forEach(d => { totalTasks += state.tasksByDate[d].length; });

    const start = state.planCycle?.startDate || U.getTodayKey();
    const end = getCycleEndDate(state);
    let plannedDaysInCycle = 0;
    datesWithTasks.forEach(d => {
      if (d >= start && d <= end && state.tasksByDate[d].length > 0) {
        plannedDaysInCycle++;
      }
    });

    const jsonBytes = new Blob([JSON.stringify(state)]).size;

    return {
      engine: storageEngineMode,
      totalDaysWithTasks: datesWithTasks.length,
      plannedDaysInCycle,
      daysCount: state.planCycle?.daysCount || 365,
      totalTasks,
      bytes: jsonBytes,
      startDate: start,
      endDate: end
    };
  }

  // =========================================================================
  // VERCEL CLOUD SYNC CLIENT (Works with /api/sync backed by Upstash Redis)
  // =========================================================================
  function canUseCloudApi() {
    return global.location && (global.location.protocol === 'http:' || global.location.protocol === 'https:');
  }

  async function checkCloudStatus() {
    if (!canUseCloudApi()) {
      return { available: false, cloudConfigured: false, reason: 'file-protocol' };
    }
    try {
      const res = await fetch('/api/sync?action=status', { method: 'GET', cache: 'no-store' });
      if (!res.ok) {
        return { available: false, cloudConfigured: false, reason: `http-${res.status}` };
      }
      const data = await res.json();
      return {
        available: true,
        cloudConfigured: Boolean(data.cloudConfigured),
        provider: data.provider || 'none',
        requiresSecret: Boolean(data.requiresSecret)
      };
    } catch (_) {
      return { available: false, cloudConfigured: false, reason: 'network' };
    }
  }

  async function pushToCloud(state, syncKey, useSession) {
    const cleanKey = typeof syncKey === 'string' ? syncKey.trim() : '';
    if (!useSession && !cleanKey) {
      throw new Error('Vui lòng đăng nhập tài khoản hoặc nhập Mã đồng bộ cá nhân trước.');
    }
    const headers = { 'Content-Type': 'application/json' };
    if (cleanKey) {
      headers['X-Sync-Key'] = cleanKey;
    }
    const sentAt = state.updatedAt;
    const res = await fetch('/api/sync', {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify({ data: state })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi đồng bộ (${res.status})`);
    }
    markCloudSynced(sentAt);
    return data;
  }

  // The local save time (state.updatedAt) this device last knew to match Cloud: a later local save
  // is a change Cloud does not have yet; a later Cloud save is one this device has not seen yet.
  const CLOUD_SYNCED_AT_KEY = 'nhip_ngay_cloud_synced_at';

  function markCloudSynced(updatedAt) {
    try {
      global.localStorage.setItem(CLOUD_SYNCED_AT_KEY, String(Number(updatedAt) || 0));
    } catch (_) { /* storage unavailable: falls back to comparing save times */ }
  }

  /** null when this device never recorded a sync (data from before this was tracked) */
  function getCloudSyncedAt() {
    try {
      const raw = global.localStorage.getItem(CLOUD_SYNCED_AT_KEY);
      return raw === null ? null : Number(raw) || 0;
    } catch (_) {
      return null;
    }
  }

  async function pullFromCloud(syncKey, useSession) {
    const cleanKey = typeof syncKey === 'string' ? syncKey.trim() : '';
    if (!useSession && !cleanKey) {
      throw new Error('Vui lòng đăng nhập tài khoản hoặc nhập Mã đồng bộ cá nhân trước.');
    }
    const headers = {};
    if (cleanKey) {
      headers['X-Sync-Key'] = cleanKey;
    }
    const res = await fetch('/api/sync', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload.error || `Lỗi tải dữ liệu (${res.status})`);
    }
    if (!payload.data) {
      return { found: false, state: null };
    }
    const clean = normalizeState(payload.data);
    if (!clean) {
      throw new Error('Dữ liệu trên Cloud không hợp lệ.');
    }
    return { found: true, state: clean, syncedAt: payload.syncedAt };
  }

  // =========================================================================
  // ACCOUNT AUTHENTICATION CLIENT (/api/auth — HttpOnly session cookie)
  // =========================================================================
  async function authGetMe() {
    if (!canUseCloudApi()) {
      return { available: false, cloudConfigured: false, authenticated: false, user: null };
    }
    try {
      const res = await fetch('/api/auth', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin'
      });
      if (!res.ok) {
        return { available: false, cloudConfigured: false, authenticated: false, user: null };
      }
      const data = await res.json().catch(() => ({}));
      return {
        available: true,
        cloudConfigured: Boolean(data.cloudConfigured),
        authenticated: Boolean(data.authenticated && data.user),
        user: data.user || null
      };
    } catch (_) {
      return { available: false, cloudConfigured: false, authenticated: false, user: null };
    }
  }

  async function authRegister(username, password, displayName) {
    const res = await fetch('/api/auth?action=register', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: String(username || '').trim(),
        password: String(password || ''),
        displayName: String(displayName || '').trim()
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi đăng ký tài khoản (${res.status})`);
    }
    return data;
  }

  async function authLogin(username, password) {
    const res = await fetch('/api/auth?action=login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: String(username || '').trim(),
        password: String(password || '')
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi đăng nhập (${res.status})`);
    }
    return data;
  }

  async function authLogout() {
    const res = await fetch('/api/auth?action=logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi đăng xuất (${res.status})`);
    }
    return data;
  }

  async function authChangePassword(currentPassword, newPassword) {
    const res = await fetch('/api/auth?action=change-password', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentPassword: String(currentPassword || ''),
        newPassword: String(newPassword || '')
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi đổi mật khẩu (${res.status})`);
    }
    return data;
  }

  // =========================================================================
  // NATIVE WEB PUSH CLIENT (/api/push-subscribe & /api/push-schedule)
  // =========================================================================
  async function fetchVapidPublicKey() {
    if (!canUseCloudApi()) {
      throw new Error('Web Push chỉ hoạt động khi chạy qua HTTPS (hoặc localhost).');
    }
    const res = await fetch('/api/push-subscribe?action=key', {
      method: 'GET',
      cache: 'no-store'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.publicKey) {
      throw new Error(data.error || 'Máy chủ chưa cấu hình VAPID_PUBLIC_KEY trên Vercel.');
    }
    return String(data.publicKey).trim();
  }

  async function saveWebPushSubscription(syncKey, subscription) {
    const payload = { subscription };
    const cleanKey = typeof syncKey === 'string' ? syncKey.trim() : '';
    if (cleanKey) payload.syncKey = cleanKey;
    const res = await fetch('/api/push-subscribe', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi đăng ký thông báo đẩy (${res.status})`);
    }
    return data;
  }

  async function deleteWebPushSubscription(syncKey, endpoint) {
    const payload = { endpoint };
    const cleanKey = typeof syncKey === 'string' ? syncKey.trim() : '';
    if (cleanKey) payload.syncKey = cleanKey;
    const res = await fetch('/api/push-subscribe', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi hủy đăng ký thông báo (${res.status})`);
    }
    return data;
  }

  async function sendWebPushTest(syncKey) {
    const payload = { action: 'test' };
    const cleanKey = typeof syncKey === 'string' ? syncKey.trim() : '';
    if (cleanKey) payload.syncKey = cleanKey;
    const res = await fetch('/api/push-subscribe?action=test', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi gửi thông báo thử (${res.status})`);
    }
    return data;
  }

  async function scheduleWebPushTasks(syncKey, tasks, leadMinutes) {
    if (!canUseCloudApi()) return { ok: false, skipped: true };
    const cleanTasks = Array.isArray(tasks) ? tasks.slice(0, 35) : [];
    if (cleanTasks.length === 0) return { ok: true, scheduled: 0 };
    const payload = { leadMinutes, tasks: cleanTasks };
    const cleanKey = typeof syncKey === 'string' ? syncKey.trim() : '';
    if (cleanKey) payload.syncKey = cleanKey;
    const res = await fetch('/api/push-schedule', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi hẹn giờ Web Push (${res.status})`);
    }
    return data;
  }

  global.NhipNgayStorage = {
    CATEGORIES,
    CATEGORY_MAP,
    DAILY_TEMPLATES,
    createDefaultState: createSeedState,
    loadStateAsync,
    saveStateAsync,
    normalizeState,
    getStorageEngineMode,
    getDayMeta,
    getTasksForDate,
    setTasksForDate,
    getCycleEndDate,
    getPropagationEndDate,
    computeStorageStats,
    toBackupState,
    listBackups,
    getBackupState,
    addBackup,
    addDailyBackupIfNeeded,
    clearAllBackups,
    createEmptyState,
    checkCloudStatus,
    pushToCloud,
    pullFromCloud,
    markCloudSynced,
    getCloudSyncedAt,
    authGetMe,
    authRegister,
    authLogin,
    authLogout,
    authChangePassword,
    fetchVapidPublicKey,
    saveWebPushSubscription,
    deleteWebPushSubscription,
    sendWebPushTest,
    scheduleWebPushTasks
  };
})(window);
