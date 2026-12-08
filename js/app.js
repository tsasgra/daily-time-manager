(function (global) {
  'use strict';

  const U = global.NhipNgayUtils;
  const S = global.NhipNgayStorage;

  // =========================================================================
  // APPLICATION STATE
  // =========================================================================
  let state = null;
  let selectedDate = U.getTodayKey();
  const initialDateObj = U.parseDateKey(selectedDate);
  let calViewYear = initialDateObj.getFullYear();
  let calViewMonth = initialDateObj.getMonth();

  let categoryFilter = 'all';
  let statusFilter = 'all';
  let searchQuery = '';
  let sortBy = 'time';

  // Smart Proposal & Undo runtime state
  let activeProposal = null;
  let proposalAutoHideTimer = null;
  let proposalHovered = false;
  let lastUndoSnapshot = null;
  let seriesSpanMap = new Map();
  let editingHabitStats = null;
  let modalLastDurationMins = 60;

  // Cloud Sync runtime state
  const cloudStatus = {
    checked: false,
    available: false,
    cloudConfigured: false,
    provider: 'none',
    state: 'local', // 'local' | 'syncing' | 'synced' | 'error'
    lastSyncedAt: null
  };
  let cloudSyncTimer = null;
  let startupCloudPullOk = false;
  let authUser = null;

  // Timeline spacing / zoom presets (all divisible by 12 five-minute slots per hour)
  const TIMELINE_ZOOM_LEVELS = [
    { px: 120, label: 'Gọn' },
    { px: 192, label: 'Vừa' },
    { px: 288, label: '12 ô' },
    { px: 360, label: 'Rộng' }
  ];

  // Pomodoro runtime state
  const POMO_CIRCUMFERENCE = 2 * Math.PI * 62; // ~389.56
  const DAILY_RING_CIRCUMFERENCE = 2 * Math.PI * 31; // ~194.78
  const pomo = {
    mode: 'focus',
    totalSeconds: 25 * 60,
    remainingSeconds: 25 * 60,
    running: false,
    intervalId: null,
    linkedTaskId: ''
  };

  let noteDebounceTimer = null;
  let deferredInstallPrompt = null;
  let swRegistrationPromise = null;

  // =========================================================================
  // DOM REFERENCES
  // =========================================================================
  const $ = (id) => document.getElementById(id);

  const els = {
    sidebar: $('sidebar'),
    sidebarBackdrop: $('sidebarBackdrop'),
    openSidebarBtn: $('openSidebarBtn'),
    closeSidebarBtn: $('closeSidebarBtn'),

    sidebarLoginBtn: $('sidebarLoginBtn'),
    sidebarUserCard: $('sidebarUserCard'),
    sidebarUserMenuBtn: $('sidebarUserMenuBtn'),
    sidebarUserAvatar: $('sidebarUserAvatar'),
    sidebarUserName: $('sidebarUserName'),
    sidebarUserSub: $('sidebarUserSub'),
    sidebarUserMenu: $('sidebarUserMenu'),
    userMenuChangePassBtn: $('userMenuChangePassBtn'),
    userMenuLogoutBtn: $('userMenuLogoutBtn'),

    miniCalMonthLabel: $('miniCalMonthLabel'),
    miniCalGrid: $('miniCalGrid'),
    prevMonthBtn: $('prevMonthBtn'),
    nextMonthBtn: $('nextMonthBtn'),

    dailyRingFill: $('dailyRingFill'),
    dailyPercentLabel: $('dailyPercentLabel'),
    completedCountLabel: $('completedCountLabel'),
    plannedHoursLabel: $('plannedHoursLabel'),
    focusedMinutesLabel: $('focusedMinutesLabel'),
    sleepMetricLabel: $('sleepMetricLabel'),

    categoryFilterList: $('categoryFilterList'),
    installAppBtn: $('installAppBtn'),
    openNotifyModalBtn: $('openNotifyModalBtn'),
    sidebarNotifyPill: $('sidebarNotifyPill'),
    openSleepModalBtn: $('openSleepModalBtn'),
    sidebarSleepPill: $('sidebarSleepPill'),
    openYearMapBtn: $('openYearMapBtn'),
    yearProgressPill: $('yearProgressPill'),
    openPropagateBtn: $('openPropagateBtn'),
    openTemplatesBtn: $('openTemplatesBtn'),
    rolloverBtn: $('rolloverBtn'),
    openAnalyticsBtn: $('openAnalyticsBtn'),
    openSyncModalBtn: $('openSyncModalBtn'),
    sidebarSyncDot: $('sidebarSyncDot'),
    sidebarSyncLabel: $('sidebarSyncLabel'),
    exportDataBtn: $('exportDataBtn'),
    importDataBtn: $('importDataBtn'),
    importFileInput: $('importFileInput'),

    currentDateTitle: $('currentDateTitle'),
    todayBadge: $('todayBadge'),
    dateSubtitle: $('dateSubtitle'),
    prevDayBtn: $('prevDayBtn'),
    goTodayBtn: $('goTodayBtn'),
    nextDayBtn: $('nextDayBtn'),
    soundToggleBtn: $('soundToggleBtn'),
    themeToggleBtn: $('themeToggleBtn'),
    topbarNotifyBtn: $('topbarNotifyBtn'),
    topbarSleepBtn: $('topbarSleepBtn'),
    topbarPropagateBtn: $('topbarPropagateBtn'),
    newTaskBtn: $('newTaskBtn'),

    weekStrip: $('weekStrip'),

    liveClock: $('liveClock'),
    timelineZoomOutBtn: $('timelineZoomOutBtn'),
    timelineZoomLabel: $('timelineZoomLabel'),
    timelineZoomInBtn: $('timelineZoomInBtn'),
    scrollToNowBtn: $('scrollToNowBtn'),
    timelineScroll: $('timelineScroll'),
    timelineCanvas: $('timelineCanvas'),
    timelineHours: $('timelineHours'),
    timelineBlocksLayer: $('timelineBlocksLayer'),
    nowIndicator: $('nowIndicator'),
    dropGhost: $('dropGhost'),
    dropGhostTime: $('dropGhostTime'),

    taskTotalBadge: $('taskTotalBadge'),
    taskStatusFilter: $('taskStatusFilter'),
    quickAddForm: $('quickAddForm'),
    quickAddInput: $('quickAddInput'),
    taskSearchInput: $('taskSearchInput'),
    taskSortSelect: $('taskSortSelect'),
    taskListContainer: $('taskListContainer'),
    catBarTotalText: $('catBarTotalText'),
    dailyCategoryBar: $('dailyCategoryBar'),
    dailyCategoryLegend: $('dailyCategoryLegend'),

    pomoSessionCount: $('pomoSessionCount'),
    pomoRingFill: $('pomoRingFill'),
    pomoTimeDisplay: $('pomoTimeDisplay'),
    pomoStatusText: $('pomoStatusText'),
    pomoTaskSelect: $('pomoTaskSelect'),
    pomoStartPauseBtn: $('pomoStartPauseBtn'),
    pomoResetBtn: $('pomoResetBtn'),

    noteSaveIndicator: $('noteSaveIndicator'),
    moodButtons: $('moodButtons'),
    dailyIntentionInput: $('dailyIntentionInput'),
    dailyReflectionInput: $('dailyReflectionInput'),

    // Task Modal
    taskModalOverlay: $('taskModalOverlay'),
    taskModalTitle: $('taskModalTitle'),
    closeTaskModalBtn: $('closeTaskModalBtn'),
    cancelTaskModalBtn: $('cancelTaskModalBtn'),
    deleteTaskBtn: $('deleteTaskBtn'),
    taskForm: $('taskForm'),
    taskIdInput: $('taskIdInput'),
    taskTitleInput: $('taskTitleInput'),
    taskDateInput: $('taskDateInput'),
    taskCategoryInput: $('taskCategoryInput'),
    taskScheduledCheck: $('taskScheduledCheck'),
    timeFieldsRow: $('timeFieldsRow'),
    taskStartInput: $('taskStartInput'),
    taskEndInput: $('taskEndInput'),
    taskQuickDurationBar: $('taskQuickDurationBar'),
    taskCalculatedDurationLabel: $('taskCalculatedDurationLabel'),
    taskQuickDurationChips: $('taskQuickDurationChips'),
    taskTimeSpanHint: $('taskTimeSpanHint'),
    taskPriorityInput: $('taskPriorityInput'),
    taskHighlightInput: $('taskHighlightInput'),
    taskNotesInput: $('taskNotesInput'),
    taskHabitStatus: $('taskHabitStatus'),
    taskScopeSelect: $('taskScopeSelect'),
    taskWeekIntervalWrap: $('taskWeekIntervalWrap'),
    taskWeekIntervalSlider: $('taskWeekIntervalSlider'),
    taskWeekIntervalNumber: $('taskWeekIntervalNumber'),
    taskWeekIntervalChips: $('taskWeekIntervalChips'),
    taskHabitDaysSlider: $('taskHabitDaysSlider'),
    taskHabitDaysNumber: $('taskHabitDaysNumber'),
    taskHabitMilestones: $('taskHabitMilestones'),
    taskTrimBeyondRow: $('taskTrimBeyondRow'),
    taskTrimBeyondCheck: $('taskTrimBeyondCheck'),
    taskTrimBeyondLabel: $('taskTrimBeyondLabel'),
    taskScopeHint: $('taskScopeHint'),

    // Templates Modal
    templatesModalOverlay: $('templatesModalOverlay'),
    closeTemplatesModalBtn: $('closeTemplatesModalBtn'),
    templateTargetDate: $('templateTargetDate'),
    templateGrid: $('templateGrid'),
    copyYesterdayScheduleBtn: $('copyYesterdayScheduleBtn'),
    clearDayTasksBtn: $('clearDayTasksBtn'),

    // Analytics Modal
    analyticsModalOverlay: $('analyticsModalOverlay'),
    closeAnalyticsModalBtn: $('closeAnalyticsModalBtn'),
    analyticsContent: $('analyticsContent'),

    // Propagate Full Day Modal
    propagateModalOverlay: $('propagateModalOverlay'),
    closePropagateModalBtn: $('closePropagateModalBtn'),
    cancelPropagateModalBtn: $('cancelPropagateModalBtn'),
    propagateForm: $('propagateForm'),
    propagateSourceDateLabel: $('propagateSourceDateLabel'),
    propagateSourceCountLabel: $('propagateSourceCountLabel'),
    propagateScopeSelect: $('propagateScopeSelect'),
    propagateEndDateInput: $('propagateEndDateInput'),
    propagateWeekIntervalWrap: $('propagateWeekIntervalWrap'),
    propagateWeekIntervalSlider: $('propagateWeekIntervalSlider'),
    propagateWeekIntervalNumber: $('propagateWeekIntervalNumber'),
    propagateWeekIntervalChips: $('propagateWeekIntervalChips'),
    propagatePreviewBox: $('propagatePreviewBox'),
    confirmPropagateBtn: $('confirmPropagateBtn'),

    // 365-Day Year Overview Modal
    yearMapModalOverlay: $('yearMapModalOverlay'),
    closeYearMapModalBtn: $('closeYearMapModalBtn'),
    cycleStartDateInput: $('cycleStartDateInput'),
    fillYearFromCurrentBtn: $('fillYearFromCurrentBtn'),
    yearKpiGrid: $('yearKpiGrid'),
    yearMonthsGrid: $('yearMonthsGrid'),

    // Storage & Vercel Cloud Sync Modal
    syncModalOverlay: $('syncModalOverlay'),
    closeSyncModalBtn: $('closeSyncModalBtn'),
    syncStatusSummary: $('syncStatusSummary'),
    syncAccountLoggedIn: $('syncAccountLoggedIn'),
    syncAccountNameLabel: $('syncAccountNameLabel'),
    accountCloudPushBtn: $('accountCloudPushBtn'),
    accountCloudPullBtn: $('accountCloudPullBtn'),
    syncChangePassBtn: $('syncChangePassBtn'),
    syncLogoutBtn: $('syncLogoutBtn'),
    syncAccountLoggedOut: $('syncAccountLoggedOut'),
    syncOpenLoginBtn: $('syncOpenLoginBtn'),
    syncOpenRegisterBtn: $('syncOpenRegisterBtn'),
    syncLegacyDetails: $('syncLegacyDetails'),
    syncKeyInput: $('syncKeyInput'),
    autoSyncCheck: $('autoSyncCheck'),
    saveSyncKeyBtn: $('saveSyncKeyBtn'),
    cloudPushBtn: $('cloudPushBtn'),
    cloudPullBtn: $('cloudPullBtn'),
    vercelSetupGuide: $('vercelSetupGuide'),

    // Account Auth Modal
    authModalOverlay: $('authModalOverlay'),
    authModalTitle: $('authModalTitle'),
    closeAuthModalBtn: $('closeAuthModalBtn'),
    authGuestView: $('authGuestView'),
    authTabLoginBtn: $('authTabLoginBtn'),
    authTabRegisterBtn: $('authTabRegisterBtn'),
    authLoginForm: $('authLoginForm'),
    authLoginUsername: $('authLoginUsername'),
    authLoginPassword: $('authLoginPassword'),
    authLoginError: $('authLoginError'),
    authLoginSubmitBtn: $('authLoginSubmitBtn'),
    authRegisterForm: $('authRegisterForm'),
    authRegDisplayName: $('authRegDisplayName'),
    authRegUsername: $('authRegUsername'),
    authRegPassword: $('authRegPassword'),
    authRegPasswordConfirm: $('authRegPasswordConfirm'),
    authRegisterError: $('authRegisterError'),
    authRegisterSubmitBtn: $('authRegisterSubmitBtn'),
    authChangePassForm: $('authChangePassForm'),
    authChangePassUserLabel: $('authChangePassUserLabel'),
    authCurrentPassword: $('authCurrentPassword'),
    authNewPassword: $('authNewPassword'),
    authNewPasswordConfirm: $('authNewPasswordConfirm'),
    authChangePassError: $('authChangePassError'),
    cancelChangePassBtn: $('cancelChangePassBtn'),
    authChangePassSubmitBtn: $('authChangePassSubmitBtn'),

    // iPhone Notification Modal (Web Push + ntfy)
    notifyModalOverlay: $('notifyModalOverlay'),
    closeNotifyModalBtn: $('closeNotifyModalBtn'),
    webPushSection: $('webPushSection'),
    webPushStatusBadge: $('webPushStatusBadge'),
    webPushPrereqBox: $('webPushPrereqBox'),
    webPushLeadSelect: $('webPushLeadSelect'),
    webPushEnableBtn: $('webPushEnableBtn'),
    webPushTestBtn: $('webPushTestBtn'),
    webPushDisableBtn: $('webPushDisableBtn'),
    ntfyAltDetails: $('ntfyAltDetails'),
    ntfyAltSummaryNote: $('ntfyAltSummaryNote'),
    ntfyTopicInput: $('ntfyTopicInput'),
    ntfyGenerateTopicBtn: $('ntfyGenerateTopicBtn'),
    ntfyCopyTopicBtn: $('ntfyCopyTopicBtn'),
    ntfyLeadSelect: $('ntfyLeadSelect'),
    ntfyRangeSelect: $('ntfyRangeSelect'),
    ntfyAutoDailyBanner: $('ntfyAutoDailyBanner'),
    ntfyPomodoroCheck: $('ntfyPomodoroCheck'),
    ntfyAutoEditCheck: $('ntfyAutoEditCheck'),
    notifyQueueCount: $('notifyQueueCount'),
    notifyPreviewList: $('notifyPreviewList'),
    ntfyTestBtn: $('ntfyTestBtn'),
    ntfySaveOnlyBtn: $('ntfySaveOnlyBtn'),
    ntfyScheduleAllBtn: $('ntfyScheduleAllBtn'),

    // Install PWA Guide Modal
    installGuideModalOverlay: $('installGuideModalOverlay'),
    closeInstallGuideModalBtn: $('closeInstallGuideModalBtn'),
    gotItInstallGuideBtn: $('gotItInstallGuideBtn'),

    // Sleep Schedule Modal
    sleepModalOverlay: $('sleepModalOverlay'),
    closeSleepModalBtn: $('closeSleepModalBtn'),
    cancelSleepModalBtn: $('cancelSleepModalBtn'),
    sleepForm: $('sleepForm'),
    sleepSourceDateLabel: $('sleepSourceDateLabel'),
    sleepBedtimeInput: $('sleepBedtimeInput'),
    sleepDurationSelect: $('sleepDurationSelect'),
    sleepPresets: $('sleepPresets'),
    sleepSummaryPreview: $('sleepSummaryPreview'),
    sleepNotesInput: $('sleepNotesInput'),
    sleepScopeSelect: $('sleepScopeSelect'),
    sleepScopeHint: $('sleepScopeHint'),
    deleteSleepBtn: $('deleteSleepBtn'),

    // Floating Smart Proposal Banner
    proposalBanner: $('proposalBanner'),
    proposalText: $('proposalText'),
    proposalApplyAllBtn: $('proposalApplyAllBtn'),
    proposalApplyWeekdayBtn: $('proposalApplyWeekdayBtn'),
    proposalOpenFullDayBtn: $('proposalOpenFullDayBtn'),
    proposalDismissBtn: $('proposalDismissBtn'),

    toastContainer: $('toastContainer')
  };

  // =========================================================================
  // PERSISTENCE, UNDO & CLOUD SYNC SCHEDULING
  // =========================================================================
  function getActiveSyncKey() {
    if (authUser) return '';
    return (state && state.settings && typeof state.settings.syncKey === 'string')
      ? state.settings.syncKey.trim()
      : '';
  }

  function hasCloudIdentity() {
    if (authUser) return true;
    const k = (state && state.settings && typeof state.settings.syncKey === 'string')
      ? state.settings.syncKey.trim()
      : '';
    return k.length >= 6;
  }

  function isAutoSyncEffective() {
    return Boolean(authUser || (state && state.settings && state.settings.autoSync));
  }

  function persist(skipAutoCloud) {
    if (!state) return;
    S.saveStateAsync(state);
    updateYearProgressPill();
    if (!skipAutoCloud && cloudStatus.cloudConfigured && hasCloudIdentity() && isAutoSyncEffective()) {
      scheduleCloudPush();
    }
  }

  function pushUndoSnapshot() {
    lastUndoSnapshot = U.deepClone(state.tasksByDate);
  }

  function performUndo() {
    if (!lastUndoSnapshot) return;
    state.tasksByDate = U.deepClone(lastUndoSnapshot);
    lastUndoSnapshot = null;
    persist();
    renderAll();
    showToast('Đã hoàn tác thay đổi hàng loạt thành công.');
    runSilentAutoWebPushSchedule();
  }

  function showToast(message, options) {
    const opts = options || {};
    const toast = document.createElement('div');
    toast.className = 'toast';

    const span = document.createElement('span');
    span.textContent = message;
    toast.appendChild(span);

    if (opts.undo && lastUndoSnapshot) {
      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'toast-undo-btn';
      undoBtn.textContent = 'Hoàn tác';
      undoBtn.addEventListener('click', () => {
        toast.remove();
        performUndo();
      });
      toast.appendChild(undoBtn);
    }

    els.toastContainer.appendChild(toast);
    const duration = opts.undo ? 6500 : 2800;
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
      toast.style.transition = 'opacity 0.2s, transform 0.2s';
      setTimeout(() => toast.remove(), 220);
    }, duration);
  }

  function scheduleCloudPush() {
    if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
    if (!hasCloudIdentity() || !isAutoSyncEffective()) return;
    cloudStatus.state = 'syncing';
    renderSyncBadge();
    cloudSyncTimer = setTimeout(async () => {
      cloudSyncTimer = null;
      if (!hasCloudIdentity() || !isAutoSyncEffective()) return;
      try {
        await S.pushToCloud(state, getActiveSyncKey(), Boolean(authUser));
        cloudStatus.state = 'synced';
        cloudStatus.lastSyncedAt = Date.now();
      } catch (_) {
        cloudStatus.state = 'error';
      }
      renderSyncBadge();
    }, 1500);
  }

  /** Push state to Cloud immediately (bypassing 1.5s debounce) so push-fire sees fresh task times */
  async function flushCloudPushNow() {
    if (
      !state ||
      !isAutoSyncEffective() ||
      !startupCloudPullOk ||
      !hasCloudIdentity()
    ) {
      return false;
    }
    if (cloudStatus.checked && !cloudStatus.cloudConfigured) {
      return false;
    }
    if (cloudSyncTimer) {
      clearTimeout(cloudSyncTimer);
      cloudSyncTimer = null;
    }
    cloudStatus.state = 'syncing';
    renderSyncBadge();
    try {
      await S.pushToCloud(state, getActiveSyncKey(), Boolean(authUser));
      cloudStatus.state = 'synced';
      cloudStatus.lastSyncedAt = Date.now();
      cloudStatus.available = true;
      cloudStatus.cloudConfigured = true;
      renderSyncBadge();
      return true;
    } catch (_) {
      cloudStatus.state = 'error';
      renderSyncBadge();
      return false;
    }
  }

  function renderSyncBadge() {
    if (!state) return;
    els.sidebarSyncDot.className = 'sync-dot';
    if (cloudStatus.cloudConfigured && hasCloudIdentity()) {
      if (cloudStatus.state === 'syncing') {
        els.sidebarSyncDot.classList.add('syncing');
        els.sidebarSyncLabel.textContent = 'Đang đồng bộ Cloud...';
      } else if (cloudStatus.state === 'error') {
        els.sidebarSyncDot.classList.add('error');
        els.sidebarSyncLabel.textContent = 'Lỗi đồng bộ Cloud';
      } else {
        els.sidebarSyncDot.classList.add('synced');
        els.sidebarSyncLabel.textContent = authUser ? 'Đã đồng bộ tài khoản' : 'Cloud Vercel đã bật';
      }
    } else {
      const modeLabel = S.getStorageEngineMode() === 'indexeddb' ? 'IndexedDB' : 'Local';
      els.sidebarSyncLabel.textContent = `Lưu 365 ngày (${modeLabel})`;
    }
  }

  function updateYearProgressPill() {
    if (!state) return;
    const stats = S.computeStorageStats(state);
    els.yearProgressPill.textContent = `${stats.plannedDaysInCycle}/${stats.daysCount}`;
  }

  // =========================================================================
  // DATA ACCESS HELPERS
  // =========================================================================
  function getTasksForDate(dateKey) {
    return S.getTasksForDate(state, dateKey);
  }

  function findTaskById(taskId) {
    // Hot path: check selectedDate first
    const curList = getTasksForDate(selectedDate);
    const inCur = curList.find(t => t.id === taskId);
    if (inCur) return { task: inCur, dateKey: selectedDate };

    for (const [dateKey, list] of Object.entries(state.tasksByDate)) {
      const found = list.find(t => t.id === taskId);
      if (found) return { task: found, dateKey };
    }
    return null;
  }

  function getCategory(catId) {
    return S.CATEGORY_MAP[catId] || S.CATEGORIES[0];
  }

  function getPriorityWeight(p) {
    if (p === 'high') return 0;
    if (p === 'medium') return 1;
    return 2;
  }

  function getPriorityLabel(p) {
    if (p === 'high') return 'Ưu tiên cao';
    if (p === 'medium') return 'Trung bình';
    return 'Ưu tiên thấp';
  }

  function applyTheme() {
    const isDark = state.settings.theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    els.themeToggleBtn.querySelector('.icon-sun').hidden = isDark;
    els.themeToggleBtn.querySelector('.icon-moon').hidden = !isDark;
  }

  function applySoundIcon() {
    const on = state.settings.soundEnabled !== false;
    els.soundToggleBtn.querySelector('.icon-sound-on').hidden = !on;
    els.soundToggleBtn.querySelector('.icon-sound-off').hidden = on;
    els.soundToggleBtn.classList.toggle('muted', !on);
  }

  function populateCategorySelect() {
    els.taskCategoryInput.innerHTML = S.CATEGORIES.map(
      c => `<option value="${c.id}">${U.escapeHtml(c.name)}</option>`
    ).join('');
  }

  // =========================================================================
  // HABIT SPAN TRACKER (SERIES STATS ACROSS ALL 365 DAYS)
  // =========================================================================
  function rebuildSeriesSpanIndex() {
    seriesSpanMap = new Map();
    if (!state || !state.tasksByDate) return;

    for (const [dateKey, list] of Object.entries(state.tasksByDate)) {
      if (!Array.isArray(list)) continue;
      for (const t of list) {
        if (!t || !t.seriesId) continue;
        let entry = seriesSpanMap.get(t.seriesId);
        if (!entry) {
          entry = { count: 0, doneCount: 0, firstDate: dateKey, lastDate: dateKey, dates: [] };
          seriesSpanMap.set(t.seriesId, entry);
        }
        entry.count++;
        if (t.completed) entry.doneCount++;
        if (dateKey < entry.firstDate) entry.firstDate = dateKey;
        if (dateKey > entry.lastDate) entry.lastDate = dateKey;
        entry.dates.push(dateKey);
      }
    }
    seriesSpanMap.forEach(entry => entry.dates.sort());
  }

  function computeTaskHabitStats(task) {
    if (!task) return null;
    if (task.seriesId && seriesSpanMap.has(task.seriesId)) {
      return seriesSpanMap.get(task.seriesId);
    }
    const titleLower = (task.title || '').trim().toLowerCase();
    if (!titleLower) return null;
    const dates = [];
    let doneCount = 0;
    for (const [dateKey, list] of Object.entries(state.tasksByDate)) {
      if (!Array.isArray(list)) continue;
      const match = list.find(t => t && t.title.trim().toLowerCase() === titleLower);
      if (match) {
        dates.push(dateKey);
        if (match.completed) doneCount++;
      }
    }
    dates.sort();
    return {
      count: dates.length,
      doneCount,
      firstDate: dates[0] || task.date,
      lastDate: dates[dates.length - 1] || task.date,
      dates
    };
  }

  function getHabitMilestoneBadge(totalDays) {
    if (totalDays === 21) return '✨ Mốc 21 ngày hình thành thói quen';
    if (totalDays === 30) return '📅 Tròn 1 tháng duy trì';
    if (totalDays === 66) return '🔥 Mốc 66 ngày thói quen tự động bền vững';
    if (totalDays === 90) return '🚀 Tròn 1 quý (90 ngày)';
    if (totalDays === 180) return '⭐ Nửa năm kỷ luật (180 ngày)';
    if (totalDays >= 365) return '🏆 Trọn 1 năm (365 ngày)';
    return '';
  }

  // =========================================================================
  // PROPAGATION ENGINE (APPLY 1 DAY'S EDITS TO FOLLOWING DAYS IN 365-DAY CYCLE)
  // =========================================================================
  function getFutureDatesForScope(sourceDate, scope, customEndDate, customTotalDays, weekInterval) {
    const nextDay = U.addDays(sourceDate, 1);
    let endDate = customEndDate || S.getPropagationEndDate(state, sourceDate);

    if (scope === 'next-7') {
      endDate = U.addDays(sourceDate, 7);
    } else if (scope === 'next-30') {
      endDate = U.addDays(sourceDate, 30);
    } else if (scope === 'custom-days') {
      const total = Math.max(1, Math.min(365, Number(customTotalDays) || 1));
      if (total <= 1) return [];
      endDate = U.addDays(sourceDate, total - 1);
    } else if (scope === 'same-weekday' && customTotalDays != null) {
      const total = Math.max(1, Math.min(365, Number(customTotalDays) || 365));
      if (total <= 1) return [];
      endDate = U.addDays(sourceDate, total - 1);
    }

    if (nextDay > endDate) return [];

    if (scope === 'same-weekday') {
      const stepWeeks = Math.max(1, Math.min(12, Math.round(Number(weekInterval) || 1)));
      const stepDays = stepWeeks * 7;
      const results = [];
      let cur = U.addDays(sourceDate, stepDays);
      let guard = 0;
      while (cur <= endDate && guard < 600) {
        results.push(cur);
        cur = U.addDays(cur, stepDays);
        guard++;
      }
      return results;
    }

    const allDates = U.getDateRange(nextDay, endDate, null);

    if (scope === 'weekdays') {
      return allDates.filter(d => {
        const dow = U.parseDateKey(d).getDay();
        return dow >= 1 && dow <= 5;
      });
    }
    if (scope === 'weekends') {
      return allDates.filter(d => {
        const dow = U.parseDateKey(d).getDay();
        return dow === 0 || dow === 6;
      });
    }
    return allDates;
  }

  /**
   * Propagate a single created/edited/moved/resized task to target future dates.
   * Matches by seriesId first, then by previous title so renamed series still update cleanly.
   */
  function propagateTaskUpsert(sourceTask, matchInfo, scope, customEndDate, skipUndo, customTotalDays, weekInterval) {
    const targetDates = getFutureDatesForScope(sourceTask.date, scope, customEndDate, customTotalDays, weekInterval);
    if (targetDates.length === 0) return 0;

    if (!skipUndo) {
      pushUndoSnapshot();
    }

    if (!sourceTask.seriesId) {
      sourceTask.seriesId = U.generateId('s');
    }

    const repeatWeeksVal = scope === 'same-weekday'
      ? Math.max(1, Math.min(12, Math.round(Number(weekInterval) || 1)))
      : null;
    sourceTask.repeatWeeks = repeatWeeksVal;

    const matchSeriesId = (matchInfo && matchInfo.seriesId) || sourceTask.seriesId;
    const matchTitleLower = ((matchInfo && matchInfo.title) || sourceTask.title).trim().toLowerCase();

    targetDates.forEach(dateKey => {
      const list = state.tasksByDate[dateKey] ? [...state.tasksByDate[dateKey]] : [];
      const existingIdx = list.findIndex(t =>
        (matchSeriesId && t.seriesId === matchSeriesId) ||
        t.title.trim().toLowerCase() === matchTitleLower
      );

      if (existingIdx !== -1) {
        const existing = list[existingIdx];
        list[existingIdx] = {
          ...existing,
          seriesId: sourceTask.seriesId,
          title: sourceTask.title,
          category: sourceTask.category,
          startTime: sourceTask.startTime,
          duration: sourceTask.duration,
          priority: sourceTask.priority,
          highlight: sourceTask.highlight,
          notes: sourceTask.notes,
          repeatWeeks: repeatWeeksVal
        };
      } else {
        list.push({
          id: U.generateId('t'),
          seriesId: sourceTask.seriesId,
          date: dateKey,
          title: sourceTask.title,
          category: sourceTask.category,
          startTime: sourceTask.startTime,
          duration: sourceTask.duration,
          priority: sourceTask.priority,
          completed: false,
          highlight: sourceTask.highlight,
          notes: sourceTask.notes,
          repeatWeeks: repeatWeeksVal,
          createdAt: Date.now()
        });
      }

      S.setTasksForDate(state, dateKey, list);
    });

    persist();
    return targetDates.length;
  }

  /** Remove future instances of a habit after sourceDate that are NOT in allowedFutureDateSet */
  function trimHabitOutsideFutureDates(task, matchInfo, sourceDate, allowedFutureDateSet) {
    const matchSeriesId = (matchInfo && matchInfo.seriesId) || task.seriesId;
    const matchTitleLower = ((matchInfo && matchInfo.title) || task.title).trim().toLowerCase();
    let trimmed = 0;

    for (const dateKey of Object.keys(state.tasksByDate)) {
      if (dateKey <= sourceDate) continue;
      if (allowedFutureDateSet && allowedFutureDateSet.has(dateKey)) continue;
      const list = state.tasksByDate[dateKey];
      if (!Array.isArray(list) || list.length === 0) continue;
      const filtered = list.filter(t => {
        const isMatch = (matchSeriesId && t.seriesId === matchSeriesId) ||
          t.title.trim().toLowerCase() === matchTitleLower;
        if (isMatch) trimmed++;
        return !isMatch;
      });
      if (filtered.length !== list.length) {
        S.setTasksForDate(state, dateKey, filtered);
      }
    }
    return trimmed;
  }

  /** Propagate a single task deletion to matching tasks on future dates */
  function propagateTaskDelete(deletedTask, scope, customEndDate) {
    const targetDates = getFutureDatesForScope(deletedTask.date, scope, customEndDate);
    if (targetDates.length === 0) return { daysTouched: 0, removedCount: 0 };

    pushUndoSnapshot();

    const matchSeriesId = deletedTask.seriesId;
    const matchTitleLower = deletedTask.title.trim().toLowerCase();
    let daysTouched = 0;
    let removedCount = 0;

    targetDates.forEach(dateKey => {
      const list = state.tasksByDate[dateKey];
      if (!list || list.length === 0) return;

      const filtered = list.filter(t => {
        const isMatch = (matchSeriesId && t.seriesId === matchSeriesId) ||
          t.title.trim().toLowerCase() === matchTitleLower;
        if (isMatch) removedCount++;
        return !isMatch;
      });

      if (filtered.length !== list.length) {
        daysTouched++;
        S.setTasksForDate(state, dateKey, filtered);
      }
    });

    persist();
    return { daysTouched, removedCount };
  }

  /** Propagate ALL tasks of sourceDate to future dates ('overwrite' or 'smart-merge') */
  function propagateFullDaySchedule(sourceDate, scope, endDate, mode, weekInterval) {
    const sourceTasks = getTasksForDate(sourceDate);
    const targetDates = getFutureDatesForScope(sourceDate, scope, endDate, null, weekInterval);
    if (targetDates.length === 0) return 0;

    pushUndoSnapshot();

    // Ensure every source task has a seriesId so subsequent single-task edits stay linked
    sourceTasks.forEach(t => {
      if (!t.seriesId) t.seriesId = U.generateId('s');
    });

    targetDates.forEach(dateKey => {
      if (mode === 'overwrite') {
        const cloned = sourceTasks.map(t => ({
          id: U.generateId('t'),
          seriesId: t.seriesId,
          date: dateKey,
          title: t.title,
          category: t.category,
          startTime: t.startTime,
          duration: t.duration,
          priority: t.priority,
          completed: false,
          highlight: t.highlight,
          notes: t.notes,
          createdAt: t.createdAt
        }));
        S.setTasksForDate(state, dateKey, cloned);
      } else {
        // Smart merge: update matching series/title, add missing, preserve unique tasks on targetDate
        const list = state.tasksByDate[dateKey] ? [...state.tasksByDate[dateKey]] : [];
        sourceTasks.forEach(src => {
          const titleLower = src.title.trim().toLowerCase();
          const idx = list.findIndex(t =>
            (src.seriesId && t.seriesId === src.seriesId) ||
            t.title.trim().toLowerCase() === titleLower
          );
          if (idx !== -1) {
            list[idx] = {
              ...list[idx],
              seriesId: src.seriesId,
              title: src.title,
              category: src.category,
              startTime: src.startTime,
              duration: src.duration,
              priority: src.priority,
              highlight: src.highlight,
              notes: src.notes
            };
          } else {
            list.push({
              id: U.generateId('t'),
              seriesId: src.seriesId,
              date: dateKey,
              title: src.title,
              category: src.category,
              startTime: src.startTime,
              duration: src.duration,
              priority: src.priority,
              completed: false,
              highlight: src.highlight,
              notes: src.notes,
              createdAt: Date.now()
            });
          }
        });
        S.setTasksForDate(state, dateKey, list);
      }
    });

    persist();
    return targetDates.length;
  }

  // =========================================================================
  // FLOATING SMART PROPOSAL BANNER (Triggered after editing 1 day)
  // =========================================================================
  function showProposalBanner(proposal) {
    activeProposal = proposal;
    const allFollowingCount = getFutureDatesForScope(proposal.date, 'all-following').length;
    const sameWeekdayCount = getFutureDatesForScope(proposal.date, 'same-weekday').length;
    const weekdayName = U.getWeekdayFull(proposal.date);

    els.proposalText.textContent = proposal.message;

    if (proposal.type === 'delete') {
      els.proposalApplyAllBtn.textContent = `Xóa ở ${allFollowingCount} ngày tiếp theo`;
      els.proposalApplyWeekdayBtn.textContent = `Xóa các ${weekdayName} tới (${sameWeekdayCount})`;
    } else {
      els.proposalApplyAllBtn.textContent = `Áp dụng ${allFollowingCount} ngày tiếp theo`;
      els.proposalApplyWeekdayBtn.textContent = `Chỉ các ${weekdayName} tới (${sameWeekdayCount})`;
    }

    els.proposalBanner.hidden = false;
    resetProposalAutoHide();
  }

  function hideProposalBanner() {
    activeProposal = null;
    els.proposalBanner.hidden = true;
    if (proposalAutoHideTimer) {
      clearTimeout(proposalAutoHideTimer);
      proposalAutoHideTimer = null;
    }
  }

  function resetProposalAutoHide() {
    if (proposalAutoHideTimer) clearTimeout(proposalAutoHideTimer);
    proposalAutoHideTimer = setTimeout(() => {
      if (!proposalHovered) hideProposalBanner();
    }, 15000);
  }

  function executeProposal(scope) {
    if (!activeProposal) return;
    const prop = activeProposal;
    hideProposalBanner();

    if (prop.type === 'delete') {
      const { daysTouched, removedCount } = propagateTaskDelete(prop.task, scope);
      renderAll();
      if (removedCount > 0) {
        showToast(`Đã xóa "${prop.task.title}" khỏi ${daysTouched} ngày tiếp theo.`, { undo: true });
        if (getWebPushSettings().enabled) flushCloudPushNow();
      } else {
        showToast(`Không tìm thấy "${prop.task.title}" ở các ngày tiếp theo.`);
      }
    } else {
      const count = propagateTaskUpsert(prop.task, prop.prevMatch, scope);
      renderAll();
      const scopeLabel = scope === 'same-weekday'
        ? `${count} ngày ${U.getWeekdayFull(prop.date)} tiếp theo`
        : `${count} ngày tiếp theo`;
      showToast(`Đã áp dụng "${prop.task.title}" cho ${scopeLabel}.`, { undo: true });
      runSilentAutoWebPushSchedule();
    }
  }

  // =========================================================================
  // DATE SELECTION
  // =========================================================================
  function selectDate(dateKey) {
    selectedDate = dateKey;
    const dt = U.parseDateKey(dateKey);
    calViewYear = dt.getFullYear();
    calViewMonth = dt.getMonth();
    closeMobileSidebar();
    renderAll();
    if (selectedDate === U.getTodayKey()) {
      updateNowIndicator();
    }
  }

  // =========================================================================
  // RENDERING: HEADER & WEEK STRIP & MINI CALENDAR
  // =========================================================================
  function renderHeader() {
    const today = U.getTodayKey();
    els.currentDateTitle.textContent = U.formatFullVietnameseDate(selectedDate);
    els.todayBadge.hidden = selectedDate !== today;

    const dayTasks = getTasksForDate(selectedDate);
    const done = dayTasks.filter(t => t.completed).length;
    const total = dayTasks.length;

    if (total === 0) {
      els.dateSubtitle.textContent = 'Chưa có công việc nào — thêm việc hoặc chọn mẫu lịch trình để bắt đầu.';
    } else if (done === total) {
      els.dateSubtitle.textContent = `Tuyệt vời! Bạn đã hoàn thành toàn bộ ${total} công việc trong ngày.`;
    } else {
      const remaining = total - done;
      els.dateSubtitle.textContent = `Còn ${remaining} công việc chưa xong • Đã hoàn thành ${done}/${total}.`;
    }
  }

  function renderWeekStrip() {
    const weekKeys = U.getWeekDateKeys(selectedDate);
    const today = U.getTodayKey();

    els.weekStrip.innerHTML = weekKeys.map(key => {
      const dt = U.parseDateKey(key);
      const tasks = getTasksForDate(key);
      const total = tasks.length;
      const done = tasks.filter(t => t.completed).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      const classes = ['week-day-pill'];
      if (key === today) classes.push('is-today');
      if (key === selectedDate) classes.push('is-selected');

      return `
        <button class="${classes.join(' ')}" data-date="${key}" type="button">
          <div class="week-pill-left">
            <span class="week-pill-dow">${U.getWeekdayShort(key)}</span>
            <span class="week-pill-date">${U.pad2(dt.getDate())}</span>
          </div>
          <div class="week-pill-right">
            <span class="week-pill-count">${total > 0 ? `${done}/${total}` : '—'}</span>
            <div class="week-pill-bar">
              <div class="week-pill-bar-fill" style="width:${pct}%"></div>
            </div>
          </div>
        </button>
      `;
    }).join('');
  }

  function renderMiniCalendar() {
    els.miniCalMonthLabel.textContent = U.formatMonthYear(calViewYear, calViewMonth);
    const firstOfMonth = new Date(calViewYear, calViewMonth, 1);
    const jsDay = firstOfMonth.getDay();
    const startOffset = jsDay === 0 ? 6 : jsDay - 1;
    const startDate = new Date(calViewYear, calViewMonth, 1 - startOffset);

    const today = U.getTodayKey();
    const cells = [];

    for (let i = 0; i < 42; i++) {
      const cur = new Date(startDate);
      cur.setDate(startDate.getDate() + i);
      const key = U.toDateKey(cur);
      const inCurrentMonth = cur.getMonth() === calViewMonth;
      const tasks = getTasksForDate(key);
      const hasTasks = tasks.length > 0;
      const allDone = hasTasks && tasks.every(t => t.completed);

      const cls = ['cal-day'];
      if (!inCurrentMonth) cls.push('other-month');
      if (key === today) cls.push('is-today');
      if (key === selectedDate) cls.push('is-selected');
      if (allDone) cls.push('all-done');

      cells.push(`
        <button type="button" class="${cls.join(' ')}" data-cal-date="${key}">
          <span>${cur.getDate()}</span>
          ${hasTasks ? '<span class="cal-dot"></span>' : ''}
        </button>
      `);
    }

    els.miniCalGrid.innerHTML = cells.join('');
  }

  // =========================================================================
  // RENDERING: SIDEBAR METRICS & CATEGORY FILTERS
  // =========================================================================
  function findSleepTaskForDate(dateKey) {
    const list = getTasksForDate(dateKey);
    return (
      list.find(t => t.seriesId === 's_daily_sleep') ||
      list.find(t => t.category === 'sleep') ||
      list.find(t => /ngủ|sleep/i.test(t.title || '') && (Number(t.duration) || 0) >= 180) ||
      null
    );
  }

  function renderSidebarMetrics() {
    const dayTasks = getTasksForDate(selectedDate);
    const total = dayTasks.length;
    const done = dayTasks.filter(t => t.completed).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    const scheduledMins = dayTasks
      .filter(t => t.startTime)
      .reduce((sum, t) => sum + (Number(t.duration) || 30), 0);

    const meta = S.getDayMeta(state, selectedDate);
    const sleepTask = findSleepTaskForDate(selectedDate);

    els.dailyPercentLabel.textContent = `${pct}%`;
    els.completedCountLabel.textContent = `${done} / ${total}`;
    els.plannedHoursLabel.textContent = scheduledMins > 0 ? U.formatDurationCompact(scheduledMins) : '0p';
    els.focusedMinutesLabel.textContent = `${meta.focusMinutes || 0} phút`;

    if (sleepTask) {
      const evalRes = U.evaluateSleepDuration(sleepTask.duration, state.settings.sleepTargetHours);
      els.sleepMetricLabel.textContent = `${U.formatDurationCompact(sleepTask.duration)} ${evalRes.icon}`;
      els.sidebarSleepPill.textContent = sleepTask.startTime
        ? `${sleepTask.startTime} • ${U.formatDurationCompact(sleepTask.duration)}`
        : U.formatDurationCompact(sleepTask.duration);
    } else {
      els.sleepMetricLabel.textContent = 'Chưa đặt';
      els.sidebarSleepPill.textContent = 'Đặt giờ';
    }

    const offset = DAILY_RING_CIRCUMFERENCE * (1 - pct / 100);
    els.dailyRingFill.style.strokeDasharray = String(DAILY_RING_CIRCUMFERENCE);
    els.dailyRingFill.style.strokeDashoffset = String(offset);
    els.dailyRingFill.style.stroke = pct === 100 && total > 0 ? 'var(--success)' : 'var(--accent)';

    const counts = { all: total };
    S.CATEGORIES.forEach(c => { counts[c.id] = 0; });
    dayTasks.forEach(t => {
      if (counts[t.category] != null) counts[t.category]++;
    });

    const rows = [
      `<button type="button" class="cat-filter-btn ${categoryFilter === 'all' ? 'active' : ''}" data-cat="all">
        <span class="cat-filter-left">
          <span class="cat-swatch" style="background:var(--text-primary)"></span>
          <span>Tất cả danh mục</span>
        </span>
        <span class="cat-count">${counts.all}</span>
      </button>`
    ];

    S.CATEGORIES.forEach(c => {
      rows.push(`
        <button type="button" class="cat-filter-btn ${categoryFilter === c.id ? 'active' : ''}" data-cat="${c.id}">
          <span class="cat-filter-left">
            <span class="cat-swatch" style="background:${c.color}"></span>
            <span>${U.escapeHtml(c.name)}</span>
          </span>
          <span class="cat-count">${counts[c.id]}</span>
        </button>
      `);
    });

    els.categoryFilterList.innerHTML = rows.join('');
    updateYearProgressPill();
    updateNotifySidebarPill();
    renderSyncBadge();
  }

  // =========================================================================
  // RENDERING: TIMELINE GRID, SPACING ZOOM & BLOCKS
  // =========================================================================
  function getHourHeight() {
    const val = Number(state && state.settings && state.settings.timelineHourHeight);
    return TIMELINE_ZOOM_LEVELS.some(z => z.px === val) ? val : U.HOUR_HEIGHT;
  }

  function applyTimelineZoomUI() {
    const px = getHourHeight();
    document.documentElement.style.setProperty('--hour-height', `${px}px`);
    const idx = TIMELINE_ZOOM_LEVELS.findIndex(z => z.px === px);
    const cur = TIMELINE_ZOOM_LEVELS[idx] || TIMELINE_ZOOM_LEVELS[2];
    els.timelineZoomLabel.textContent = cur.label;
    els.timelineZoomOutBtn.disabled = idx <= 0;
    els.timelineZoomInBtn.disabled = idx >= TIMELINE_ZOOM_LEVELS.length - 1;
    buildTimelineGrid();
  }

  function stepTimelineZoom(delta) {
    const curPx = getHourHeight();
    const curIdx = TIMELINE_ZOOM_LEVELS.findIndex(z => z.px === curPx);
    const nextIdx = Math.max(0, Math.min(TIMELINE_ZOOM_LEVELS.length - 1, (curIdx === -1 ? 2 : curIdx) + delta));
    const nextPx = TIMELINE_ZOOM_LEVELS[nextIdx].px;
    if (nextPx === curPx) return;

    // Keep the currently centered time in view while zooming
    const viewMidPx = els.timelineScroll.scrollTop + els.timelineScroll.clientHeight / 2;
    const centerMins = (viewMidPx / curPx) * 60;

    state.settings.timelineHourHeight = nextPx;
    persist();
    applyTimelineZoomUI();
    renderTimelineBlocks();
    updateNowIndicator();

    const newMidPx = (centerMins / nextPx) * 60;
    els.timelineScroll.scrollTop = Math.max(0, newMidPx - els.timelineScroll.clientHeight / 2);
  }

  function buildTimelineGrid() {
    const px = getHourHeight();
    const totalHours = U.TIMELINE_END_HOUR - U.TIMELINE_START_HOUR;
    els.timelineCanvas.style.height = `${totalHours * px}px`;
    const show12Slots = px >= 192;
    const showHalfLabel = px >= 192;
    const showQuarterLabels = px >= 288;

    const html = [];
    for (let h = U.TIMELINE_START_HOUR; h < U.TIMELINE_END_HOUR; h++) {
      const hh = U.pad2(h);
      html.push(`
        <div class="hour-row ${show12Slots ? 'has-12-slots' : ''}" data-hour="${h}">
          ${show12Slots ? '<span class="hour-slots-bg"></span>' : ''}
          <span class="hour-label">${hh}:00</span>
          ${showQuarterLabels ? `<span class="sub-time-label t-15">${hh}:15</span>` : ''}
          ${showHalfLabel ? `<span class="sub-time-label t-30">${hh}:30</span>` : ''}
          ${showQuarterLabels ? `<span class="sub-time-label t-45">${hh}:45</span>` : ''}
          <span class="quarter-line q1"></span>
          <span class="quarter-line q3"></span>
          <span class="hour-add-hint">+ Nhấp để thêm lịch</span>
        </div>
      `);
    }
    els.timelineHours.innerHTML = html.join('');
  }

  function minsToTopPx(mins) {
    const startBase = U.TIMELINE_START_HOUR * 60;
    return ((mins - startBase) / 60) * getHourHeight();
  }

  function pxToSnappedMins(yPx) {
    const px = getHourHeight();
    const startBase = U.TIMELINE_START_HOUR * 60;
    const rawMins = startBase + (yPx / px) * 60;
    const step = px >= 192 ? 5 : 15;
    const snapped = U.snapToStep(rawMins, step);
    return Math.max(startBase, Math.min(U.TIMELINE_END_HOUR * 60 - 5, snapped));
  }

  function renderTimelineBlocks() {
    const hourHeight = getHourHeight();
    let dayTasks = getTasksForDate(selectedDate).filter(t => t.startTime);
    if (categoryFilter !== 'all') {
      dayTasks = dayTasks.filter(t => t.category === categoryFilter);
    }

    // Include morning carry-over segments from yesterday's overnight blocks (e.g. Sleep 23:30 -> 07:30)
    const prevDateKey = U.addDays(selectedDate, -1);
    let prevOvernight = getTasksForDate(prevDateKey).filter(t => U.isOvernightTask(t));
    if (categoryFilter !== 'all') {
      prevOvernight = prevOvernight.filter(t => t.category === categoryFilter);
    }

    const segments = [
      ...prevOvernight.map(task => ({
        task,
        startMins: 0,
        endMins: U.getOvernightCarryoverMinutes(task),
        isContinuation: true,
        isOvernightHead: false
      })),
      ...dayTasks
    ];

    const laidOut = U.layoutTimelineBlocks(segments, hourHeight);
    const isDark = state.settings.theme === 'dark';

    const html = laidOut.map(item => {
      const { task, startMins, endMins, col, colCount, isContinuation, isOvernightHead } = item;
      const cat = getCategory(task.category);

      const clampedStart = Math.max(U.TIMELINE_START_HOUR * 60, startMins);
      const clampedEnd = Math.max(clampedStart + 5, Math.min(U.TIMELINE_END_HOUR * 60, endMins));
      const top = minsToTopPx(clampedStart);
      const height = Math.max(U.MIN_BLOCK_PX, ((clampedEnd - clampedStart) / 60) * hourHeight - 3);

      const widthPct = 100 / colCount;
      const leftPct = col * widthPct;
      const bgTint = U.hexToRgba(cat.color, isDark ? (isContinuation ? 0.16 : 0.22) : (isContinuation ? 0.09 : 0.12));
      const borderTint = U.hexToRgba(cat.color, isDark ? 0.45 : 0.3);

      const timeRange = `${task.startTime}–${U.formatEndTime(task.startTime, task.duration)}`;
      const compact = height < 44;
      const showNotes = height >= 68 && task.notes && task.notes.trim().length > 0;

      const blockClasses = ['time-block'];
      if (task.completed) blockClasses.push('is-done');
      if (compact) blockClasses.push('is-compact');
      if (isOvernightHead) blockClasses.push('is-overnight-head');
      if (isContinuation) blockClasses.push('is-overnight-cont');

      const overnightBadge = isContinuation
        ? `<span class="overnight-badge">🌙 Từ tối qua • dậy ${U.minutesToTime(endMins)}</span>`
        : (isOvernightHead ? `<span class="overnight-badge">🌙 Qua đêm → ${U.minutesToTime((U.timeToMinutes(task.startTime) + Number(task.duration)) % 1440)}</span>` : '');

      return `
        <div
          class="${blockClasses.join(' ')}"
          data-task-id="${task.id}"
          data-continuation="${isContinuation ? '1' : '0'}"
          style="
            top:${top}px;
            height:${height}px;
            left:calc(${leftPct}% + 3px);
            width:calc(${widthPct}% - 6px);
            background:${bgTint};
            border-color:${borderTint};
            border-left-color:${cat.color};
            color:${cat.color};
          "
        >
          <div class="block-top">
            <div class="block-title-wrap">
              ${!isContinuation ? `
                <button
                  type="button"
                  class="block-check ${task.completed ? 'checked' : ''}"
                  data-action="toggle-done"
                  data-task-id="${task.id}"
                  title="${task.completed ? 'Đánh dấu chưa xong' : 'Đánh dấu hoàn thành'}"
                  style="color:${cat.color}"
                >
                  ${task.completed ? '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
                </button>
              ` : '<span title="Tiếp nối từ hôm qua">🌙</span>'}
              ${task.highlight ? '<span class="block-mit-star" title="Việc trọng tâm">★</span>' : ''}
              <span class="block-title">${U.escapeHtml(task.title)}</span>
              ${compact ? `<span class="block-inline-meta">${timeRange} • ${U.formatDurationCompact(task.duration)}</span>` : ''}
            </div>
            ${!isContinuation ? `
              <div class="block-actions">
                <button type="button" class="block-action-btn" data-action="focus-task" data-task-id="${task.id}" title="Tập trung với Pomodoro">⏱</button>
                <button type="button" class="block-action-btn" data-action="unschedule" data-task-id="${task.id}" title="Bỏ khỏi lịch giờ">↩</button>
              </div>
            ` : ''}
          </div>
          ${!compact ? `<div class="block-meta"><span>${timeRange}</span><span>•</span><span>${U.formatDurationCompact(task.duration)}</span>${overnightBadge ? `<span>${overnightBadge}</span>` : ''}</div>` : ''}
          ${showNotes ? `<div class="block-notes-preview">${U.escapeHtml(task.notes)}</div>` : ''}
          ${!isContinuation ? `<div class="block-resize-handle" data-resize-id="${task.id}" title="Kéo để thay đổi thời lượng"></div>` : ''}
        </div>
      `;
    }).join('');

    els.timelineBlocksLayer.innerHTML = html;
  }

  function updateNowIndicator() {
    const now = new Date();
    const clockStr = `${U.pad2(now.getHours())}:${U.pad2(now.getMinutes())}`;
    els.liveClock.textContent = clockStr;

    const isToday = selectedDate === U.getTodayKey();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const minBound = U.TIMELINE_START_HOUR * 60;
    const maxBound = U.TIMELINE_END_HOUR * 60;

    if (!isToday || nowMins < minBound || nowMins > maxBound) {
      els.nowIndicator.hidden = true;
      return;
    }
    els.nowIndicator.hidden = false;
    els.nowIndicator.style.top = `${minsToTopPx(nowMins)}px`;
  }

  function scrollToCurrentOrMorning(forceNow) {
    const now = new Date();
    const isToday = selectedDate === U.getTodayKey();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const leadOffset = getHourHeight() >= 240 ? 40 : 90;
    let targetMins = 6 * 60 + 45;
    if (forceNow || (isToday && nowMins >= 6 * 60)) {
      targetMins = Math.max(0, nowMins - leadOffset);
    }
    const topPx = minsToTopPx(targetMins);
    els.timelineScroll.scrollTo({ top: Math.max(0, topPx), behavior: 'smooth' });
  }

  // =========================================================================
  // RENDERING: TASK LIST & CATEGORY BREAKDOWN BAR
  // =========================================================================
  function renderTaskList() {
    let tasks = [...getTasksForDate(selectedDate)];
    els.taskTotalBadge.textContent = String(tasks.length);

    if (categoryFilter !== 'all') {
      tasks = tasks.filter(t => t.category === categoryFilter);
    }
    if (statusFilter === 'todo') {
      tasks = tasks.filter(t => !t.completed);
    } else if (statusFilter === 'done') {
      tasks = tasks.filter(t => t.completed);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      tasks = tasks.filter(t =>
        t.title.toLowerCase().includes(q) ||
        (t.notes && t.notes.toLowerCase().includes(q))
      );
    }

    const sortFn = (a, b) => {
      if (sortBy === 'priority') {
        const diff = getPriorityWeight(a.priority) - getPriorityWeight(b.priority);
        if (diff !== 0) return diff;
      } else if (sortBy === 'status') {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
      }
      if (sortBy !== 'time' && a.highlight !== b.highlight) return a.highlight ? -1 : 1;
      const ta = U.timeToMinutes(a.startTime);
      const tb = U.timeToMinutes(b.startTime);
      if (ta !== null && tb !== null && ta !== tb) return ta - tb;
      if (ta !== null && tb === null) return -1;
      if (ta === null && tb !== null) return 1;
      return (a.createdAt || 0) - (b.createdAt || 0);
    };

    const unscheduled = tasks.filter(t => !t.startTime).sort(sortFn);
    const scheduled = tasks.filter(t => t.startTime).sort(sortFn);

    if (tasks.length === 0) {
      els.taskListContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">📋</div>
          <strong>Không có công việc nào phù hợp</strong>
          <p>Nhập công việc mới ở ô phía trên hoặc nhấp trực tiếp vào một khung giờ trên lịch.</p>
        </div>
      `;
    } else {
      const sections = [];

      if (unscheduled.length > 0) {
        sections.push(`
          <div class="task-group">
            <div class="task-group-header">
              <span class="task-group-title">Chưa xếp giờ (${unscheduled.length}) • Kéo sang lịch</span>
            </div>
            ${unscheduled.map(renderTaskCard).join('')}
          </div>
        `);
      }

      if (scheduled.length > 0) {
        sections.push(`
          <div class="task-group">
            <div class="task-group-header">
              <span class="task-group-title">Đã xếp khung giờ (${scheduled.length})</span>
            </div>
            ${scheduled.map(renderTaskCard).join('')}
          </div>
        `);
      }

      els.taskListContainer.innerHTML = sections.join('');
    }

    renderDailyCategoryBar();
    renderPomoTaskOptions();
  }

  function renderTaskCard(task) {
    const cat = getCategory(task.category);
    const timeChip = task.startTime
      ? `<span class="meta-chip time-chip">${task.startTime}–${U.formatEndTime(task.startTime, task.duration)}</span>`
      : `<span class="meta-chip unscheduled-chip">Chưa xếp giờ</span>`;

    const span = task.seriesId ? seriesSpanMap.get(task.seriesId) : null;
    const weekTag = task.repeatWeeks && task.repeatWeeks >= 2 ? `${task.repeatWeeks}t/lần • ` : '';
    const habitChip = (span && span.count >= 2)
      ? `<span class="meta-chip habit-span-chip" title="Thói quen${task.repeatWeeks && task.repeatWeeks >= 2 ? ` lặp mỗi ${task.repeatWeeks} tuần` : ''}, tổng ${span.count} ngày (${U.formatShortDate(span.firstDate)} → ${U.formatShortDate(span.lastDate)})">🔁 ${weekTag}${span.count} ngày</span>`
      : '';

    return `
      <article
        class="task-card ${task.completed ? 'is-done' : ''} ${task.highlight ? 'is-mit' : ''}"
        draggable="true"
        data-task-id="${task.id}"
      >
        <button
          type="button"
          class="task-checkbox ${task.completed ? 'checked' : ''}"
          data-action="toggle-done"
          data-task-id="${task.id}"
          aria-label="${task.completed ? 'Đánh dấu chưa xong' : 'Đánh dấu hoàn thành'}"
        >
          ${task.completed ? '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
        </button>

        <div class="task-card-body" data-action="edit-task" data-task-id="${task.id}">
          <div class="task-card-title">
            ${task.highlight ? '<span class="block-mit-star" title="Việc trọng tâm">★ </span>' : ''}${U.escapeHtml(task.title)}
          </div>
          <div class="task-card-meta">
            ${timeChip}
            <span class="meta-chip">
              <span class="cat-swatch" style="background:${cat.color};width:7px;height:7px"></span>
              ${U.escapeHtml(cat.name)}
            </span>
            <span class="meta-chip" title="${getPriorityLabel(task.priority)}">
              <span class="priority-dot priority-${task.priority}"></span>
              ${U.formatDurationCompact(task.duration)}
            </span>
            ${habitChip}
          </div>
        </div>

        <div class="task-card-actions">
          <button type="button" class="task-icon-action" data-action="focus-task" data-task-id="${task.id}" title="Tập trung vào việc này">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
          </button>
          <button type="button" class="task-icon-action" data-action="edit-task" data-task-id="${task.id}" title="Chỉnh sửa">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button type="button" class="task-icon-action delete" data-action="delete-task" data-task-id="${task.id}" title="Xóa">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
          </button>
        </div>
      </article>
    `;
  }

  function renderDailyCategoryBar() {
    const dayTasks = getTasksForDate(selectedDate);
    const minsByCat = {};
    let totalMins = 0;

    dayTasks.forEach(t => {
      const m = Number(t.duration) || 30;
      minsByCat[t.category] = (minsByCat[t.category] || 0) + m;
      totalMins += m;
    });

    els.catBarTotalText.textContent = totalMins > 0 ? U.formatDuration(totalMins) : '0 phút';

    if (totalMins === 0) {
      els.dailyCategoryBar.innerHTML = '';
      els.dailyCategoryLegend.innerHTML = '<span style="color:var(--text-muted)">Chưa có dữ liệu phân bổ thời gian.</span>';
      return;
    }

    const activeCats = S.CATEGORIES.filter(c => minsByCat[c.id] > 0);
    els.dailyCategoryBar.innerHTML = activeCats.map(c => {
      const pct = (minsByCat[c.id] / totalMins) * 100;
      return `<div class="stacked-seg" style="width:${pct.toFixed(1)}%;background:${c.color}" title="${c.name}: ${U.formatDuration(minsByCat[c.id])}"></div>`;
    }).join('');

    els.dailyCategoryLegend.innerHTML = activeCats.map(c => `
      <span class="legend-item">
        <span class="cat-swatch" style="background:${c.color};width:7px;height:7px"></span>
        <span>${U.escapeHtml(c.name)} (${U.formatDurationCompact(minsByCat[c.id])})</span>
      </span>
    `).join('');
  }

  // =========================================================================
  // RENDERING: DAILY REFLECTION & POMODORO UI
  // =========================================================================
  function renderDailyReflection() {
    const meta = S.getDayMeta(state, selectedDate);
    els.dailyIntentionInput.value = meta.intention || '';
    els.dailyReflectionInput.value = meta.reflection || '';
    els.pomoSessionCount.textContent = `${meta.pomoSessions || 0} phiên hôm nay`;

    els.moodButtons.querySelectorAll('.mood-btn').forEach(btn => {
      const val = Number(btn.dataset.mood);
      btn.classList.toggle('active', val === Number(meta.mood));
    });
  }

  function renderPomoTaskOptions() {
    const dayTasks = getTasksForDate(selectedDate).filter(t => !t.completed);
    const currentVal = pomo.linkedTaskId;
    const opts = ['<option value="">— Chọn công việc (tùy chọn) —</option>'];
    dayTasks.forEach(t => {
      const prefix = t.startTime ? `[${t.startTime}] ` : '';
      opts.push(`<option value="${t.id}" ${t.id === currentVal ? 'selected' : ''}>${U.escapeHtml(prefix + t.title)}</option>`);
    });
    els.pomoTaskSelect.innerHTML = opts.join('');
    if (!dayTasks.some(t => t.id === currentVal)) {
      pomo.linkedTaskId = '';
    }
  }

  function renderPomoDisplay() {
    const mins = Math.floor(pomo.remainingSeconds / 60);
    const secs = pomo.remainingSeconds % 60;
    const str = `${U.pad2(mins)}:${U.pad2(secs)}`;
    els.pomoTimeDisplay.textContent = str;

    const progress = pomo.totalSeconds > 0 ? pomo.remainingSeconds / pomo.totalSeconds : 1;
    const offset = POMO_CIRCUMFERENCE * (1 - progress);
    els.pomoRingFill.style.strokeDasharray = String(POMO_CIRCUMFERENCE);
    els.pomoRingFill.style.strokeDashoffset = String(offset);

    const isBreak = pomo.mode === 'short' || pomo.mode === 'long';
    els.pomoRingFill.classList.toggle('is-break', isBreak);
    els.pomoStartPauseBtn.textContent = pomo.running ? 'Tạm dừng' : (pomo.remainingSeconds < pomo.totalSeconds ? 'Tiếp tục' : 'Bắt đầu');

    if (pomo.running) {
      els.pomoStatusText.textContent = isBreak ? 'Đang nghỉ ngơi...' : 'Đang tập trung cao độ...';
      document.title = `${str} • Nhịp Ngày`;
    } else if (pomo.remainingSeconds === 0) {
      els.pomoStatusText.textContent = 'Hoàn thành phiên!';
      document.title = 'Nhịp Ngày — Quản lý thời gian từng ngày';
    } else if (pomo.remainingSeconds < pomo.totalSeconds) {
      els.pomoStatusText.textContent = 'Đã tạm dừng';
      document.title = 'Nhịp Ngày — Quản lý thời gian từng ngày';
    } else {
      els.pomoStatusText.textContent = isBreak ? 'Sẵn sàng nghỉ giải lao' : 'Sẵn sàng bắt đầu';
      document.title = 'Nhịp Ngày — Quản lý thời gian từng ngày';
    }
  }

  function renderAll() {
    if (!state) return;
    rebuildSeriesSpanIndex();
    renderHeader();
    renderWeekStrip();
    renderMiniCalendar();
    renderSidebarMetrics();
    renderTimelineBlocks();
    renderTaskList();
    renderDailyReflection();
    updateNowIndicator();
  }

  // =========================================================================
  // CRUD OPERATIONS FOR TASKS (WITH SMART PROPOSAL FOR FOLLOWING DAYS)
  // =========================================================================
  function toggleTaskDone(taskId) {
    const found = findTaskById(taskId);
    if (!found) return;
    found.task.completed = !found.task.completed;
    persist();
    if (found.task.completed) {
      U.playChime('complete', state.settings.soundEnabled);
    }
    renderAll();
    if (found.task.completed) {
      if (getWebPushSettings().enabled) flushCloudPushNow();
    } else if (found.task.startTime) {
      maybeAutoScheduleTaskWebPush(found.task);
    }
  }

  function deleteTask(taskId) {
    const found = findTaskById(taskId);
    if (!found) return;
    const list = [...getTasksForDate(found.dateKey)];
    const idx = list.findIndex(t => t.id === taskId);
    if (idx === -1) return;

    const removed = list.splice(idx, 1)[0];
    S.setTasksForDate(state, found.dateKey, list);
    persist();
    renderAll();
    if (getWebPushSettings().enabled) flushCloudPushNow();

    showToast(`Đã xóa "${removed.title}" ở ngày ${U.formatShortDate(found.dateKey)}`);
    showProposalBanner({
      type: 'delete',
      date: found.dateKey,
      task: removed,
      message: `Bạn vừa xóa "${removed.title}" ở ngày ${U.formatShortDate(found.dateKey)}. Xóa luôn công việc này ở các ngày tiếp theo?`
    });
  }

  function unscheduleTask(taskId) {
    const found = findTaskById(taskId);
    if (!found) return;
    const prevMatch = { seriesId: found.task.seriesId, title: found.task.title };
    found.task.startTime = null;
    persist();
    renderAll();
    if (getWebPushSettings().enabled) flushCloudPushNow();

    showToast('Đã chuyển công việc về danh sách chưa xếp giờ');
    showProposalBanner({
      type: 'upsert',
      date: found.dateKey,
      task: found.task,
      prevMatch,
      message: `Bạn vừa bỏ khung giờ của "${found.task.title}" (${U.formatShortDate(found.dateKey)}). Áp dụng cho các ngày tiếp theo?`
    });
  }

  function focusTaskInPomodoro(taskId) {
    const found = findTaskById(taskId);
    if (!found) return;
    pomo.linkedTaskId = found.task.id;
    renderPomoTaskOptions();
    els.pomoTaskSelect.value = found.task.id;
    if (window.innerWidth <= 780) {
      switchMobileTab('focus');
    }
    showToast(`Đã chọn tập trung: "${found.task.title}"`);
  }

  // =========================================================================
  // TASK MODAL (WITH SCOPE SELECTOR & HABIT DURATION SLIDER 1 -> 365 DAYS)
  // =========================================================================
  function setHabitSliderValue(days) {
    const clamped = Math.max(1, Math.min(365, Math.round(Number(days) || 1)));
    els.taskHabitDaysSlider.value = String(clamped);
    els.taskHabitDaysNumber.value = String(clamped);
    els.taskHabitMilestones.querySelectorAll('.habit-chip').forEach(chip => {
      chip.classList.toggle('active', Number(chip.dataset.days) === clamped);
    });
  }

  function setTaskWeekIntervalValue(weeks) {
    const clamped = Math.max(1, Math.min(12, Math.round(Number(weeks) || 1)));
    els.taskWeekIntervalSlider.value = String(clamped);
    els.taskWeekIntervalNumber.value = String(clamped);
    els.taskWeekIntervalChips.querySelectorAll('.habit-chip').forEach(chip => {
      chip.classList.toggle('active', Number(chip.dataset.weeks) === clamped);
    });
  }

  function handleTaskWeekIntervalChanged(rawWeeks) {
    setTaskWeekIntervalValue(rawWeeks);
    if (els.taskScopeSelect.value !== 'same-weekday') {
      els.taskScopeSelect.value = 'same-weekday';
    }
    if (Number(els.taskHabitDaysSlider.value) <= 1) {
      const dateKey = els.taskDateInput.value || selectedDate;
      const rem = getFutureDatesForScope(dateKey, 'all-following').length + 1;
      setHabitSliderValue(Math.min(365, rem));
    }
    updateTaskScopeHint();
  }

  function syncSliderFromScopeSelect() {
    const scope = els.taskScopeSelect.value;
    const dateKey = els.taskDateInput.value || selectedDate;
    if (scope === 'single') {
      setHabitSliderValue(1);
    } else if (scope === 'next-7') {
      setHabitSliderValue(8);
    } else if (scope === 'next-30') {
      setHabitSliderValue(31);
    } else if (scope === 'all-following') {
      const rem = getFutureDatesForScope(dateKey, 'all-following').length + 1;
      setHabitSliderValue(Math.min(365, rem));
    } else if (scope === 'same-weekday') {
      if (Number(els.taskHabitDaysSlider.value) <= 1) {
        const rem = getFutureDatesForScope(dateKey, 'all-following').length + 1;
        setHabitSliderValue(Math.min(365, rem));
      }
    } else if (scope === 'custom-days') {
      if (Number(els.taskHabitDaysSlider.value) <= 1) {
        setHabitSliderValue(21);
      }
    }
    updateTaskScopeHint();
  }

  function handleHabitSliderChanged(rawDays) {
    const days = Math.max(1, Math.min(365, Math.round(Number(rawDays) || 1)));
    setHabitSliderValue(days);
    if (days <= 1) {
      els.taskScopeSelect.value = 'single';
    } else if (els.taskScopeSelect.value !== 'same-weekday') {
      els.taskScopeSelect.value = 'custom-days';
    }
    updateTaskScopeHint();
  }

  function updateTaskScopeHint() {
    const scope = els.taskScopeSelect.value;
    const dateKey = els.taskDateInput.value || selectedDate;
    const sliderDays = Math.max(1, Math.min(365, Number(els.taskHabitDaysSlider.value) || 1));
    const weekInterval = Math.max(1, Math.min(12, Number(els.taskWeekIntervalSlider.value) || 1));

    els.taskWeekIntervalWrap.hidden = scope !== 'same-weekday';

    if (scope === 'single') {
      els.taskScopeHint.textContent = `Chỉ lưu cho ngày ${U.formatShortDate(dateKey)} (1 ngày), không làm thay đổi các ngày khác.`;
      els.taskTrimBeyondRow.hidden = true;
      els.taskTrimBeyondCheck.checked = false;
      return;
    }

    const customDaysArg = (scope === 'custom-days' || scope === 'same-weekday') ? sliderDays : null;
    const futureDates = getFutureDatesForScope(dateKey, scope, null, customDaysArg, weekInterval);
    const totalDays = futureDates.length + 1;
    const lastDate = futureDates.length > 0 ? futureDates[futureDates.length - 1] : dateKey;
    const spanEnd = (scope === 'custom-days' || scope === 'same-weekday')
      ? U.addDays(dateKey, sliderDays - 1)
      : lastDate;
    const milestone = getHabitMilestoneBadge(scope === 'same-weekday' ? sliderDays : totalDays);

    if (scope === 'same-weekday') {
      const sampleDates = futureDates.slice(0, 4).map(d => {
        const dt = U.parseDateKey(d);
        return `${U.pad2(dt.getDate())}/${U.pad2(dt.getMonth() + 1)}`;
      });
      const sampleStr = sampleDates.length > 0
        ? ` • Kế tiếp: ${sampleDates.join(', ')}${futureDates.length > 4 ? '…' : ''}`
        : '';
      const freqText = weekInterval === 1 ? 'mỗi tuần 1 lần' : `mỗi ${weekInterval} tuần 1 lần`;
      els.taskScopeHint.textContent = `Lặp ${freqText} vào ${U.getWeekdayFull(dateKey)} — tổng ${totalDays} lần trong ${sliderDays} ngày (${U.formatShortDate(dateKey)} → ${U.formatShortDate(spanEnd)})${sampleStr}.`;
    } else {
      els.taskScopeHint.textContent = `Sẽ áp dụng & duy trì trong ${totalDays} ngày liên tiếp (${U.formatShortDate(dateKey)} → ${U.formatShortDate(lastDate)}).${milestone ? ' ' + milestone : ''}`;
    }

    // Show optional cleanup checkbox if editing an existing habit that has future dates outside the new target set
    if (editingHabitStats && editingHabitStats.dates && editingHabitStats.dates.length > 1) {
      const targetSet = new Set(futureDates);
      const excessCount = editingHabitStats.dates.filter(d => d > dateKey && !targetSet.has(d)).length;
      if (excessCount > 0) {
        els.taskTrimBeyondLabel.textContent = scope === 'same-weekday'
          ? `Xóa ${excessCount} ngày cũ không thuộc chu kỳ mỗi ${weekInterval} tuần mới`
          : `Cắt bớt ${excessCount} ngày dư sau ${U.formatShortDate(spanEnd)}`;
        els.taskTrimBeyondRow.hidden = false;
      } else {
        els.taskTrimBeyondRow.hidden = true;
        els.taskTrimBeyondCheck.checked = false;
      }
    } else {
      els.taskTrimBeyondRow.hidden = true;
      els.taskTrimBeyondCheck.checked = false;
    }
  }

  function computeEndTimeInputValue(startTime, durationMins) {
    const startMins = U.timeToMinutes(startTime);
    if (startMins === null) return '10:00';
    const endMins = (startMins + Math.max(1, Number(durationMins) || 60)) % (24 * 60);
    return U.minutesToTime(endMins);
  }

  function computeDurationFromStartEnd(startTime, endTime) {
    const startMins = U.timeToMinutes(startTime);
    const endMins = U.timeToMinutes(endTime);
    if (startMins === null || endMins === null) {
      return { duration: 60, crossesMidnight: false, invalid: true };
    }
    if (endMins === startMins) {
      return { duration: 0, crossesMidnight: false, invalid: true };
    }
    if (endMins > startMins) {
      return { duration: endMins - startMins, crossesMidnight: false, invalid: false };
    }
    // End earlier than start -> automatically wraps overnight into next morning!
    return {
      duration: (24 * 60 - startMins) + endMins,
      crossesMidnight: true,
      invalid: false
    };
  }

  function handleTaskStartInputChange() {
    const startTime = els.taskStartInput.value;
    if (startTime && modalLastDurationMins > 0) {
      // Preserve existing block length smoothly when moving start time
      els.taskEndInput.value = computeEndTimeInputValue(startTime, modalLastDurationMins);
    }
    updateTaskTimeSpanHint();
  }

  function handleTaskEndInputChange() {
    const res = computeDurationFromStartEnd(els.taskStartInput.value, els.taskEndInput.value);
    if (!res.invalid && res.duration > 0) {
      modalLastDurationMins = res.duration;
    }
    updateTaskTimeSpanHint();
  }

  function applyQuickDurationOffset(mins) {
    const startTime = els.taskStartInput.value || '09:00';
    if (!els.taskScheduledCheck.checked) {
      els.taskScheduledCheck.checked = true;
      syncTimeFieldsVisibility();
    }
    modalLastDurationMins = Math.max(1, Number(mins) || 60);
    els.taskEndInput.value = computeEndTimeInputValue(startTime, modalLastDurationMins);
    updateTaskTimeSpanHint();
  }

  function updateTaskTimeSpanHint() {
    const isScheduled = els.taskScheduledCheck.checked;
    const startTime = els.taskStartInput.value;
    const endTime = els.taskEndInput.value;
    const cat = els.taskCategoryInput.value;
    const title = els.taskTitleInput.value || '';
    const isSleepLike = cat === 'sleep' || /ngủ|sleep/i.test(title);

    if (!isScheduled || !startTime || !endTime) {
      els.taskCalculatedDurationLabel.textContent = `⏱ ${U.formatDuration(modalLastDurationMins || 60)}`;
      els.taskCalculatedDurationLabel.classList.remove('is-invalid');
      els.taskTimeSpanHint.hidden = true;
      els.taskTimeSpanHint.classList.remove('is-error');
      els.taskQuickDurationChips.querySelectorAll('.quick-dur-chip').forEach(btn => {
        btn.classList.toggle('active', Number(btn.dataset.mins) === modalLastDurationMins);
      });
      return;
    }

    const res = computeDurationFromStartEnd(startTime, endTime);

    els.taskQuickDurationChips.querySelectorAll('.quick-dur-chip').forEach(btn => {
      btn.classList.toggle('active', !res.invalid && Number(btn.dataset.mins) === res.duration);
    });

    if (res.invalid) {
      els.taskCalculatedDurationLabel.textContent = '⚠️ Chưa hợp lệ';
      els.taskCalculatedDurationLabel.classList.add('is-invalid');
      els.taskTimeSpanHint.classList.add('is-error');
      els.taskTimeSpanHint.innerHTML = '<span>⚠️ Giờ kết thúc đang trùng với giờ bắt đầu. Hãy chọn giờ kết thúc khác hoặc bấm một mốc nhanh bên trên.</span>';
      els.taskTimeSpanHint.hidden = false;
      return;
    }

    els.taskCalculatedDurationLabel.classList.remove('is-invalid');
    els.taskTimeSpanHint.classList.remove('is-error');
    els.taskCalculatedDurationLabel.textContent = res.crossesMidnight
      ? `🌙 ${U.formatDuration(res.duration)} (+1 ngày)`
      : `⏱ ${U.formatDuration(res.duration)}`;

    if (!res.crossesMidnight && !isSleepLike) {
      els.taskTimeSpanHint.hidden = true;
      return;
    }

    const endLabel = res.crossesMidnight ? `${endTime} sáng hôm sau` : endTime;
    const parts = [];
    if (res.crossesMidnight) {
      parts.push(`<span>🌙 <strong>Xuyên qua nửa đêm:</strong> ${startTime} → ${endLabel} (${U.formatDuration(res.duration)})</span>`);
    } else {
      parts.push(`<span>🌙 <strong>Khung giấc ngủ:</strong> ${startTime} → ${endLabel} (${U.formatDuration(res.duration)})</span>`);
    }

    if (isSleepLike) {
      const evalRes = U.evaluateSleepDuration(res.duration, state.settings.sleepTargetHours);
      parts.push(`<span>${evalRes.icon} ${evalRes.label}</span>`);
    }

    els.taskTimeSpanHint.innerHTML = parts.join('');
    els.taskTimeSpanHint.hidden = false;
  }

  function openTaskModal(options = {}) {
    const { task = null, defaultStartTime = null } = options;

    if (task) {
      els.taskModalTitle.textContent = 'Chỉnh sửa công việc';
      els.taskIdInput.value = task.id;
      els.taskTitleInput.value = task.title;
      els.taskDateInput.value = task.date;
      els.taskCategoryInput.value = task.category;
      els.taskScheduledCheck.checked = Boolean(task.startTime);
      const startVal = task.startTime || '09:00';
      const dur = Math.max(1, Number(task.duration) || 60);
      modalLastDurationMins = dur;
      els.taskStartInput.value = startVal;
      els.taskEndInput.value = computeEndTimeInputValue(startVal, dur);
      els.taskPriorityInput.value = task.priority || 'medium';
      els.taskHighlightInput.checked = Boolean(task.highlight);
      els.taskNotesInput.value = task.notes || '';
      els.deleteTaskBtn.hidden = false;

      editingHabitStats = computeTaskHabitStats(task);
      if (editingHabitStats && editingHabitStats.count > 1) {
        els.taskHabitStatus.innerHTML = `
          <span>🔁 Đang duy trì <strong>${editingHabitStats.count} ngày</strong> (${U.formatShortDate(editingHabitStats.firstDate)} → ${U.formatShortDate(editingHabitStats.lastDate)})</span>
          <span>Đã xong <strong>${editingHabitStats.doneCount}/${editingHabitStats.count}</strong></span>
        `;
        els.taskHabitStatus.hidden = false;
      } else {
        els.taskHabitStatus.hidden = true;
      }
    } else {
      els.taskModalTitle.textContent = 'Thêm công việc mới';
      els.taskIdInput.value = '';
      els.taskTitleInput.value = '';
      els.taskDateInput.value = selectedDate;
      els.taskCategoryInput.value = categoryFilter !== 'all' ? categoryFilter : 'work';
      const hasDefaultTime = Boolean(defaultStartTime);
      els.taskScheduledCheck.checked = hasDefaultTime;
      const startVal = defaultStartTime || '09:00';
      modalLastDurationMins = 60;
      els.taskStartInput.value = startVal;
      els.taskEndInput.value = computeEndTimeInputValue(startVal, 60);
      els.taskPriorityInput.value = 'medium';
      els.taskHighlightInput.checked = false;
      els.taskNotesInput.value = '';
      els.deleteTaskBtn.hidden = true;
      editingHabitStats = null;
      els.taskHabitStatus.hidden = true;
    }

    els.taskScopeSelect.value = 'single';
    els.taskTrimBeyondCheck.checked = false;
    setHabitSliderValue(1);
    setTaskWeekIntervalValue((task && task.repeatWeeks) || 1);
    syncTimeFieldsVisibility();
    updateTaskScopeHint();
    updateTaskTimeSpanHint();

    els.taskModalOverlay.hidden = false;
    els.taskModalOverlay.setAttribute('aria-hidden', 'false');
    setTimeout(() => els.taskTitleInput.focus(), 30);
  }

  function closeTaskModal() {
    els.taskModalOverlay.hidden = true;
    els.taskModalOverlay.setAttribute('aria-hidden', 'true');
  }

  function syncTimeFieldsVisibility() {
    const show = els.taskScheduledCheck.checked;
    els.timeFieldsRow.style.opacity = show ? '1' : '0.45';
    els.taskQuickDurationBar.style.opacity = show ? '1' : '0.45';
    els.taskStartInput.disabled = !show;
    els.taskEndInput.disabled = !show;
  }

  function handleTaskFormSubmit(e) {
    e.preventDefault();
    const title = els.taskTitleInput.value.trim();
    if (!title) return;

    const id = els.taskIdInput.value;
    const isScheduled = els.taskScheduledCheck.checked;
    const targetDate = els.taskDateInput.value || selectedDate;
    const scope = els.taskScopeSelect.value || 'single';
    const sliderDays = Math.max(1, Math.min(365, Number(els.taskHabitDaysSlider.value) || 1));
    const weekInterval = Math.max(1, Math.min(12, Number(els.taskWeekIntervalSlider.value) || 1));
    const shouldTrimBeyond = !els.taskTrimBeyondRow.hidden && els.taskTrimBeyondCheck.checked;

    let finalStart = null;
    let finalDuration = Math.max(1, modalLastDurationMins || 60);

    if (isScheduled) {
      finalStart = els.taskStartInput.value || '09:00';
      const endVal = els.taskEndInput.value || computeEndTimeInputValue(finalStart, 60);
      const calc = computeDurationFromStartEnd(finalStart, endVal);
      if (calc.invalid) {
        updateTaskTimeSpanHint();
        showToast('Giờ kết thúc phải khác giờ bắt đầu.');
        els.taskEndInput.focus();
        return;
      }
      finalDuration = calc.duration;
    }

    const payload = {
      date: targetDate,
      title,
      category: els.taskCategoryInput.value || 'work',
      startTime: finalStart,
      duration: finalDuration,
      priority: els.taskPriorityInput.value || 'medium',
      highlight: els.taskHighlightInput.checked,
      notes: els.taskNotesInput.value.trim()
    };

    let savedTask = null;
    let prevMatch = null;
    let wasEdit = false;

    if (scope !== 'single') {
      pushUndoSnapshot();
    }

    if (id) {
      const found = findTaskById(id);
      if (found) {
        wasEdit = true;
        prevMatch = { seriesId: found.task.seriesId, title: found.task.title };
        if (found.dateKey !== targetDate) {
          // Move task from old date array to new date array
          const oldList = getTasksForDate(found.dateKey).filter(t => t.id !== id);
          S.setTasksForDate(state, found.dateKey, oldList);
          Object.assign(found.task, payload);
          const newList = [...getTasksForDate(targetDate), found.task];
          S.setTasksForDate(state, targetDate, newList);
        } else {
          Object.assign(found.task, payload);
        }
        savedTask = found.task;
      }
    }

    if (!savedTask) {
      savedTask = {
        id: U.generateId('t'),
        seriesId: scope !== 'single' ? U.generateId('s') : null,
        ...payload,
        completed: false,
        createdAt: Date.now()
      };
      const list = [...getTasksForDate(targetDate), savedTask];
      S.setTasksForDate(state, targetDate, list);
      prevMatch = { seriesId: savedTask.seriesId, title: savedTask.title };
    }

    let propagatedCount = 0;
    let trimmedCount = 0;
    if (scope !== 'single') {
      const customDaysArg = (scope === 'custom-days' || scope === 'same-weekday') ? sliderDays : null;
      const targetFutureDates = getFutureDatesForScope(targetDate, scope, null, customDaysArg, weekInterval);
      propagatedCount = propagateTaskUpsert(savedTask, prevMatch, scope, null, true, customDaysArg, weekInterval);
      if (shouldTrimBeyond) {
        trimmedCount = trimHabitOutsideFutureDates(savedTask, prevMatch, targetDate, new Set(targetFutureDates));
        persist();
      }
      hideProposalBanner();
    } else {
      persist();
    }

    closeTaskModal();
    if (targetDate !== selectedDate) {
      selectDate(targetDate);
    } else {
      renderAll();
    }

    if (propagatedCount > 0 || trimmedCount > 0) {
      const weekMsg = scope === 'same-weekday' && weekInterval > 1 ? ` (mỗi ${weekInterval} tuần/lần)` : '';
      const trimMsg = trimmedCount > 0 ? ` và xóa ${trimmedCount} ngày cũ` : '';
      showToast(
        `Đã lưu "${savedTask.title}" cho ${propagatedCount + 1} ngày${weekMsg}${trimMsg}.`,
        { undo: true }
      );
    } else {
      showToast(wasEdit ? 'Đã cập nhật công việc' : 'Đã thêm công việc mới');
      showProposalBanner({
        type: 'upsert',
        date: savedTask.date,
        task: savedTask,
        prevMatch,
        message: wasEdit
          ? `Bạn vừa chỉnh "${savedTask.title}" (${U.formatShortDate(savedTask.date)}). Áp dụng chỉnh sửa này cho tất cả các ngày tiếp theo?`
          : `Bạn vừa thêm "${savedTask.title}" vào ngày ${U.formatShortDate(savedTask.date)}. Thêm luôn vào các ngày tiếp theo?`
      });
    }

    maybeAutoScheduleTaskToIphone(savedTask);
    if (propagatedCount > 0) {
      runSilentAutoWebPushSchedule();
    } else {
      maybeAutoScheduleTaskWebPush(savedTask);
    }
  }

  // =========================================================================
  // QUICK ADD (supports optional leading HH:MM time like "09:30 Họp dự án")
  // =========================================================================
  function handleQuickAdd(e) {
    e.preventDefault();
    const raw = els.quickAddInput.value.trim();
    if (!raw) return;

    let title = raw;
    let startTime = null;
    const timeMatch = raw.match(/^(\d{1,2}):(\d{2})\s+(.+)$/);
    if (timeMatch) {
      const h = parseInt(timeMatch[1], 10);
      const m = parseInt(timeMatch[2], 10);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        startTime = `${U.pad2(h)}:${U.pad2(m)}`;
        title = timeMatch[3].trim();
      }
    }

    const newTask = {
      id: U.generateId('t'),
      seriesId: null,
      date: selectedDate,
      title,
      category: categoryFilter !== 'all' ? categoryFilter : 'work',
      startTime,
      duration: 60,
      priority: 'medium',
      completed: false,
      highlight: false,
      notes: '',
      createdAt: Date.now()
    };

    const list = [...getTasksForDate(selectedDate), newTask];
    S.setTasksForDate(state, selectedDate, list);

    els.quickAddInput.value = '';
    persist();
    renderAll();

    showToast(startTime ? `Đã xếp lịch lúc ${startTime}` : 'Đã thêm vào danh sách chưa xếp giờ');
    showProposalBanner({
      type: 'upsert',
      date: selectedDate,
      task: newTask,
      prevMatch: { seriesId: null, title: newTask.title },
      message: `Bạn vừa thêm "${newTask.title}"${startTime ? ` lúc ${startTime}` : ''} cho ngày ${U.formatShortDate(selectedDate)}. Áp dụng cho các ngày tiếp theo?`
    });

    if (startTime) {
      maybeAutoScheduleTaskToIphone(newTask);
      maybeAutoScheduleTaskWebPush(newTask);
    }
  }

  // =========================================================================
  // TIMELINE INTERACTIONS: CLICK TO ADD, POINTER DRAG-TO-MOVE, POINTER RESIZE,
  // AND HTML5 DRAG-FROM-TASKLIST
  // =========================================================================
  function setupTimelineInteractions() {
    els.timelineHours.addEventListener('click', (e) => {
      const row = e.target.closest('.hour-row');
      if (!row) return;
      const hour = Number(row.dataset.hour);
      const rect = row.getBoundingClientRect();
      const clickOffset = Math.max(0, Math.min(rect.height - 1, e.clientY - rect.top));
      const slotStep = getHourHeight() >= 192 ? 5 : 15;
      const slotsPerHour = 60 / slotStep;
      const slotIdx = Math.min(slotsPerHour - 1, Math.floor((clickOffset / rect.height) * slotsPerHour));
      const mins = slotIdx * slotStep;
      const startTime = `${U.pad2(hour)}:${U.pad2(mins)}`;
      openTaskModal({ defaultStartTime: startTime });
    });

    els.timelineBlocksLayer.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('[data-action]')) return;

      const resizeHandle = e.target.closest('.block-resize-handle');
      const blockEl = e.target.closest('.time-block');
      if (!blockEl) return;

      const taskId = blockEl.dataset.taskId;
      const found = findTaskById(taskId);
      if (!found) return;

      // Clicking a morning carry-over slice from yesterday opens its editor directly
      if (blockEl.dataset.continuation === '1') {
        openTaskModal({ task: found.task });
        return;
      }

      if (resizeHandle) {
        startBlockResize(e, blockEl, found.task);
      } else {
        startBlockMoveOrClick(e, blockEl, found.task);
      }
    });

    els.timelineBlocksLayer.addEventListener('click', (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;
      e.stopPropagation();
      const action = actionBtn.dataset.action;
      const id = actionBtn.dataset.taskId;
      if (action === 'toggle-done') toggleTaskDone(id);
      else if (action === 'focus-task') focusTaskInPomodoro(id);
      else if (action === 'unschedule') unscheduleTask(id);
    });

    els.taskListContainer.addEventListener('dragstart', (e) => {
      const card = e.target.closest('.task-card');
      if (!card) return;
      e.dataTransfer.setData('text/plain', card.dataset.taskId);
      e.dataTransfer.effectAllowed = 'move';
      card.style.opacity = '0.55';
    });

    els.taskListContainer.addEventListener('dragend', (e) => {
      const card = e.target.closest('.task-card');
      if (card) card.style.opacity = '';
      els.dropGhost.hidden = true;
    });

    els.timelineCanvas.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const canvasRect = els.timelineCanvas.getBoundingClientRect();
      const y = e.clientY - canvasRect.top;
      const snappedMins = pxToSnappedMins(y);

      els.dropGhost.hidden = false;
      els.dropGhost.style.top = `${minsToTopPx(snappedMins)}px`;
      els.dropGhost.style.height = `${getHourHeight()}px`;
      els.dropGhostTime.textContent = U.minutesToTime(snappedMins);
    });

    els.timelineCanvas.addEventListener('dragleave', (e) => {
      if (!els.timelineCanvas.contains(e.relatedTarget)) {
        els.dropGhost.hidden = true;
      }
    });

    els.timelineCanvas.addEventListener('drop', (e) => {
      e.preventDefault();
      els.dropGhost.hidden = true;
      const taskId = e.dataTransfer.getData('text/plain');
      const found = findTaskById(taskId);
      if (!found) return;

      const canvasRect = els.timelineCanvas.getBoundingClientRect();
      const y = e.clientY - canvasRect.top;
      const snappedMins = pxToSnappedMins(y);
      const newStart = U.minutesToTime(snappedMins);
      const prevMatch = { seriesId: found.task.seriesId, title: found.task.title };

      found.task.startTime = newStart;
      persist();
      renderAll();

      showToast(`Đã xếp "${found.task.title}" vào lúc ${newStart}`);
      showProposalBanner({
        type: 'upsert',
        date: found.dateKey,
        task: found.task,
        prevMatch,
        message: `Bạn vừa xếp "${found.task.title}" lúc ${newStart} ngày ${U.formatShortDate(found.dateKey)}. Áp dụng khung giờ này cho các ngày tiếp theo?`
      });
      maybeAutoScheduleTaskToIphone(found.task);
      maybeAutoScheduleTaskWebPush(found.task);
    });
  }

  function startBlockMoveOrClick(e, blockEl, task) {
    const startY = e.clientY;
    const origTop = parseFloat(blockEl.style.top) || 0;
    const blockHeight = parseFloat(blockEl.style.height) || getHourHeight();
    const origStartMins = U.timeToMinutes(task.startTime) || 9 * 60;
    let moved = false;
    let newMins = origStartMins;

    const onPointerMove = (ev) => {
      const dy = ev.clientY - startY;
      if (!moved && Math.abs(dy) < 5) return;
      if (!moved) {
        moved = true;
        blockEl.classList.add('is-dragging');
        els.dropGhost.hidden = false;
        els.dropGhost.style.height = `${blockHeight}px`;
      }

      const rawTop = origTop + dy;
      newMins = pxToSnappedMins(rawTop);
      const maxStart = U.TIMELINE_END_HOUR * 60 - 15;
      newMins = Math.min(newMins, maxStart);

      const snappedTop = minsToTopPx(newMins);
      blockEl.style.top = `${snappedTop}px`;
      els.dropGhost.style.top = `${snappedTop}px`;
      els.dropGhostTime.textContent = `${U.minutesToTime(newMins)} – ${U.formatEndTime(U.minutesToTime(newMins), task.duration)}`;
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      blockEl.classList.remove('is-dragging');
      els.dropGhost.hidden = true;

      if (!moved) {
        openTaskModal({ task });
        return;
      }

      const newStartStr = U.minutesToTime(newMins);
      if (newStartStr !== task.startTime) {
        const prevMatch = { seriesId: task.seriesId, title: task.title };
        task.startTime = newStartStr;
        persist();
        renderAll();
        showToast(`Đã dời lịch sang ${newStartStr}`);
        showProposalBanner({
          type: 'upsert',
          date: task.date,
          task,
          prevMatch,
          message: `Bạn vừa dời "${task.title}" sang ${newStartStr} (${U.formatShortDate(task.date)}). Cập nhật giờ mới này cho tất cả các ngày tiếp theo?`
        });
        maybeAutoScheduleTaskToIphone(task);
        maybeAutoScheduleTaskWebPush(task);
      } else {
        renderTimelineBlocks();
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }

  function startBlockResize(e, blockEl, task) {
    e.preventDefault();
    e.stopPropagation();

    const startY = e.clientY;
    const origDuration = Number(task.duration) || 60;
    const startMins = U.timeToMinutes(task.startTime) || 9 * 60;
    let newDuration = origDuration;

    blockEl.classList.add('is-dragging');

    const onPointerMove = (ev) => {
      const hourHeight = getHourHeight();
      const dy = ev.clientY - startY;
      const deltaMins = (dy / hourHeight) * 60;
      const maxDur = 720;
      newDuration = Math.max(5, Math.min(maxDur, U.snapToStep(origDuration + deltaMins, 5)));
      const visualDur = Math.min(newDuration, U.TIMELINE_END_HOUR * 60 - startMins);
      const newHeight = Math.max(U.MIN_BLOCK_PX, (visualDur / 60) * hourHeight - 3);
      blockEl.style.height = `${newHeight}px`;

      const metaEl = blockEl.querySelector('.block-meta');
      if (metaEl) {
        metaEl.innerHTML = `<span>${task.startTime}–${U.formatEndTime(task.startTime, newDuration)}</span><span>•</span><span>${U.formatDurationCompact(newDuration)}</span>`;
      }
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      blockEl.classList.remove('is-dragging');

      if (newDuration !== origDuration) {
        const prevMatch = { seriesId: task.seriesId, title: task.title };
        task.duration = newDuration;
        persist();
        renderAll();
        showToast(`Đã đổi thời lượng thành ${U.formatDuration(newDuration)}`);
        showProposalBanner({
          type: 'upsert',
          date: task.date,
          task,
          prevMatch,
          message: `Bạn vừa đổi thời lượng "${task.title}" thành ${U.formatDuration(newDuration)} (${U.formatShortDate(task.date)}). Áp dụng cho các ngày tiếp theo?`
        });
        if (getWebPushSettings().enabled) flushCloudPushNow();
      } else {
        renderTimelineBlocks();
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }

  // =========================================================================
  // IPHONE PUSH NOTIFICATIONS VIA NTFY
  // =========================================================================
  function getNtfySettings() {
    if (!state.settings.ntfy || typeof state.settings.ntfy !== 'object') {
      state.settings.ntfy = {
        topic: '',
        serverUrl: 'https://ntfy.sh',
        leadMinutes: 5,
        rangeMode: 'auto',
        autoDailyServer: true,
        notifyPomodoro: true,
        autoNotifyOnEdit: true,
        scheduledKeys: {}
      };
    }
    return state.settings.ntfy;
  }

  function resolveRangeDaysFromMode(mode) {
    if (mode === 'auto') return 2; // Today + tomorrow buffer on client; server cron handles all 365 days at 00:00 VN
    return [1, 2, 3].includes(Number(mode)) ? Number(mode) : 2;
  }

  function updateNotifySidebarPill() {
    if (!state) return;
    const wp = getWebPushSettings();
    if (wp.enabled) {
      els.sidebarNotifyPill.textContent = 'Đã bật';
      return;
    }
    const cfg = getNtfySettings();
    if (!cfg.topic) {
      els.sidebarNotifyPill.textContent = 'Cài đặt';
      return;
    }
    const now = Date.now();
    const activeScheduled = Object.values(cfg.scheduledKeys || {}).filter(ts => Number(ts) > now).length;
    if (cfg.rangeMode === 'auto' && cloudStatus.cloudConfigured && hasCloudIdentity()) {
      els.sidebarNotifyPill.textContent = 'Tự động 365';
    } else {
      els.sidebarNotifyPill.textContent = activeScheduled > 0 ? `Đã hẹn ${activeScheduled}` : 'Tự động';
    }
  }

  // =========================================================================
  // PWA INSTALLABILITY & NATIVE IOS WEB PUSH
  // =========================================================================
  function isStandaloneMode() {
    return Boolean(
      (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) ||
      global.navigator.standalone === true
    );
  }

  function isIosDevice() {
    const ua = (global.navigator && global.navigator.userAgent) || '';
    if (/iPhone|iPad|iPod/i.test(ua)) return true;
    return Boolean(
      global.navigator &&
      global.navigator.platform === 'MacIntel' &&
      global.navigator.maxTouchPoints > 1
    );
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return null;
    if (!global.location || (global.location.protocol !== 'https:' && global.location.protocol !== 'http:')) {
      return null;
    }
    if (!swRegistrationPromise) {
      swRegistrationPromise = navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch((err) => {
          console.warn('[SW] Không thể đăng ký sw.js:', err);
          swRegistrationPromise = null;
          return null;
        });
    }
    return swRegistrationPromise;
  }

  function updateInstallButtonVisibility() {
    if (!els.installAppBtn) return;
    if (isStandaloneMode()) {
      els.installAppBtn.hidden = true;
      return;
    }
    els.installAppBtn.hidden = false;
  }

  function setupPwaInstallListeners() {
    updateInstallButtonVisibility();

    global.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      updateInstallButtonVisibility();
    });

    global.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      updateInstallButtonVisibility();
      showToast('Đã cài ứng dụng Nhịp Ngày thành công! 🎉');
    });

    if (global.matchMedia) {
      const mql = global.matchMedia('(display-mode: standalone)');
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', updateInstallButtonVisibility);
      }
    }
  }

  async function handleInstallAppClick() {
    closeMobileSidebar();
    if (deferredInstallPrompt) {
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      try {
        await promptEvent.prompt();
        await promptEvent.userChoice;
      } catch (_) {
        // Ignore user dismissal
      }
      updateInstallButtonVisibility();
      return;
    }
    openInstallGuideModal();
  }

  function openInstallGuideModal() {
    els.installGuideModalOverlay.hidden = false;
    els.installGuideModalOverlay.setAttribute('aria-hidden', 'false');
  }

  function closeInstallGuideModal() {
    els.installGuideModalOverlay.hidden = true;
    els.installGuideModalOverlay.setAttribute('aria-hidden', 'true');
  }

  function getWebPushSettings() {
    if (!state.settings.webPush || typeof state.settings.webPush !== 'object') {
      state.settings.webPush = {
        enabled: false,
        leadMinutes: 5
      };
    }
    return state.settings.webPush;
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = global.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  async function getLocalPushSubscription() {
    if (!('serviceWorker' in navigator) || !('PushManager' in global)) return null;
    if (!global.location || (global.location.protocol !== 'https:' && global.location.protocol !== 'http:')) {
      return null;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      if (!reg || !reg.pushManager) return null;
      return await reg.pushManager.getSubscription();
    } catch (_) {
      return null;
    }
  }

  let lastRenderedWebPushEnabled = null;

  function syncNtfyAltSection(updateOpen) {
    const wp = getWebPushSettings();
    const cfg = getNtfySettings();
    const isWebPushOn = Boolean(wp.enabled);
    const hasNtfyTopic = Boolean((cfg.topic || '').trim());

    if (els.ntfyAltSummaryNote) {
      els.ntfyAltSummaryNote.hidden = !isWebPushOn;
    }

    if (els.ntfyScheduleAllBtn) {
      els.ntfyScheduleAllBtn.classList.toggle('btn-primary', !isWebPushOn);
      els.ntfyScheduleAllBtn.classList.toggle('btn-subtle', isWebPushOn);
    }

    if (els.ntfyAltDetails && updateOpen) {
      els.ntfyAltDetails.open = !(isWebPushOn && !hasNtfyTopic);
    }
  }

  async function renderWebPushSection() {
    if (!els.webPushSection || !state) return;
    const wp = getWebPushSettings();
    els.webPushLeadSelect.value = String(wp.leadMinutes != null ? wp.leadMinutes : 5);

    const hasIdentity = hasCloudIdentity();
    const needsIosInstall = isIosDevice() && !isStandaloneMode();
    const localSub = await getLocalPushSubscription();

    if (wp.enabled && localSub) {
      els.webPushStatusBadge.textContent = 'Đang bật ✓';
      els.webPushStatusBadge.classList.add('is-active');
    } else if (wp.enabled) {
      els.webPushStatusBadge.textContent = 'Đã bật (Cloud) ✓';
      els.webPushStatusBadge.classList.add('is-active');
    } else {
      els.webPushStatusBadge.textContent = 'Chưa bật';
      els.webPushStatusBadge.classList.remove('is-active');
    }

    if (!hasIdentity) {
      els.webPushPrereqBox.hidden = false;
      els.webPushPrereqBox.innerHTML = `
        <span>⚠️ Cần <strong>Đăng nhập tài khoản</strong> (hoặc bật Đồng bộ Cloud) trước để máy chủ đọc lịch gửi thông báo đúng giờ.</span>
        <button type="button" class="btn-subtle sm" id="webPushOpenSyncBtn">Đăng nhập</button>
      `;
      const btn = $('webPushOpenSyncBtn');
      if (btn) {
        btn.addEventListener('click', () => {
          closeNotifyModal();
          openAuthModal('login');
        });
      }
    } else if (needsIosInstall) {
      els.webPushPrereqBox.hidden = false;
      els.webPushPrereqBox.innerHTML = `
        <span>📲 Trên iPhone, hãy <strong>Thêm vào MH chính</strong> rồi mở app từ icon để bật thông báo đẩy iOS.</span>
        <button type="button" class="btn-subtle sm" id="webPushOpenIosGuideBtn">Xem cách cài</button>
      `;
      const btn = $('webPushOpenIosGuideBtn');
      if (btn) {
        btn.addEventListener('click', () => {
          closeNotifyModal();
          openInstallGuideModal();
        });
      }
    } else if (wp.enabled && !isAutoSyncEffective()) {
      els.webPushPrereqBox.hidden = false;
      els.webPushPrereqBox.innerHTML = `
        <span>⚠️ Tự động đồng bộ đang tắt — thông báo có thể theo lịch cũ.</span>
        <button type="button" class="btn-subtle sm" id="webPushEnableAutoSyncBtn">Bật tự động đồng bộ</button>
      `;
      const btn = $('webPushEnableAutoSyncBtn');
      if (btn) {
        btn.addEventListener('click', () => {
          closeNotifyModal();
          openSyncModal();
        });
      }
    } else {
      els.webPushPrereqBox.hidden = true;
      els.webPushPrereqBox.innerHTML = '';
    }

    if (wp.enabled && localSub) {
      els.webPushEnableBtn.textContent = 'Đã bật thông báo ✓';
    } else if (wp.enabled && !localSub) {
      els.webPushEnableBtn.textContent = 'Bật thông báo trên máy này';
    } else {
      els.webPushEnableBtn.textContent = 'Bật thông báo';
    }

    els.webPushTestBtn.disabled = !hasIdentity || (!wp.enabled && !localSub);
    els.webPushDisableBtn.hidden = !wp.enabled && !localSub;

    const isWebPushOn = Boolean(wp.enabled);
    const webPushChanged = lastRenderedWebPushEnabled !== null && lastRenderedWebPushEnabled !== isWebPushOn;
    lastRenderedWebPushEnabled = isWebPushOn;
    syncNtfyAltSection(webPushChanged);
  }

  async function handleEnableWebPushClick() {
    if (!hasCloudIdentity()) {
      showToast('Cần đăng nhập tài khoản (hoặc bật đồng bộ Cloud) trước để máy chủ đọc lịch gửi thông báo.');
      closeNotifyModal();
      openAuthModal('login');
      return;
    }

    if (!isAutoSyncEffective()) {
      showToast('Cần bật Tự động đồng bộ Cloud trước để máy chủ luôn có lịch mới nhất');
      closeNotifyModal();
      openSyncModal();
      return;
    }

    if (isIosDevice() && !isStandaloneMode()) {
      closeNotifyModal();
      openInstallGuideModal();
      return;
    }

    if (!('Notification' in global) || !('serviceWorker' in navigator) || !('PushManager' in global)) {
      showToast('Thiết bị/trình duyệt này chưa hỗ trợ Web Push (iPhone cần iOS 16.4+ và mở từ icon MH chính).');
      return;
    }

    // Critical for iOS Safari: Notification.requestPermission() MUST run directly inside click gesture
    let permission;
    try {
      permission = await Notification.requestPermission();
    } catch (_) {
      showToast('Không thể yêu cầu quyền thông báo trên thiết bị này.');
      return;
    }

    if (permission !== 'granted') {
      showToast('Bạn chưa cho phép thông báo. Hãy bật quyền Thông báo trong Cài đặt thiết bị.');
      renderWebPushSection();
      return;
    }

    els.webPushEnableBtn.disabled = true;
    els.webPushEnableBtn.textContent = 'Đang bật...';

    try {
      let reg = await navigator.serviceWorker.getRegistration('/');
      if (!reg) {
        reg = await registerServiceWorker();
      }
      reg = await navigator.serviceWorker.ready;
      if (!reg || !reg.pushManager) {
        throw new Error('Service Worker chưa sẵn sàng cho thông báo đẩy.');
      }

      const vapidPublicKey = await S.fetchVapidPublicKey();
      const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);

      let subscription = null;
      try {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey
        });
      } catch (subErr) {
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          await existing.unsubscribe().catch(() => {});
          subscription = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey
          });
        } else {
          throw subErr;
        }
      }

      const wp = getWebPushSettings();
      const rawLead = Number(els.webPushLeadSelect.value);
      wp.enabled = true;
      wp.leadMinutes = [0, 5, 10, 15, 30].includes(rawLead) ? rawLead : 5;

      persist(true);
      await flushCloudPushNow();
      await S.saveWebPushSubscription(
        getActiveSyncKey(),
        typeof subscription.toJSON === 'function' ? subscription.toJSON() : subscription
      );

      updateNotifySidebarPill();
      await renderWebPushSection();
      showToast('Đã bật thông báo đẩy trực tiếp thành công! 🔔');

      runSilentAutoWebPushSchedule();
    } catch (err) {
      showToast(err && err.message ? err.message : 'Không thể bật thông báo đẩy.');
    } finally {
      els.webPushEnableBtn.disabled = false;
      await renderWebPushSection();
    }
  }

  async function handleWebPushTestClick() {
    if (!hasCloudIdentity()) {
      showToast('Vui lòng đăng nhập tài khoản hoặc đặt Mã đồng bộ Cloud trước.');
      return;
    }

    const origText = els.webPushTestBtn.textContent;
    els.webPushTestBtn.disabled = true;
    els.webPushTestBtn.textContent = 'Đang gửi...';
    try {
      const res = await S.sendWebPushTest(getActiveSyncKey());
      if (res.sent > 0) {
        showToast('Đã gửi thông báo đẩy thử! Kiểm tra màn hình khóa iPhone của bạn nhé 🔔');
      } else {
        showToast('Không có thiết bị nào nhận được thông báo thử. Hãy bấm "Bật thông báo" lại.');
      }
    } catch (err) {
      showToast(err && err.message ? err.message : 'Lỗi gửi thông báo thử.');
    } finally {
      els.webPushTestBtn.disabled = false;
      els.webPushTestBtn.textContent = origText;
      renderWebPushSection();
    }
  }

  async function handleWebPushDisableClick() {
    els.webPushDisableBtn.disabled = true;
    try {
      const localSub = await getLocalPushSubscription();
      if (localSub) {
        if (hasCloudIdentity() && localSub.endpoint) {
          await S.deleteWebPushSubscription(getActiveSyncKey(), localSub.endpoint).catch(() => {});
        }
        await localSub.unsubscribe().catch(() => {});
      }

      const wp = getWebPushSettings();
      wp.enabled = false;
      persist(true);
      if (hasCloudIdentity()) {
        await flushCloudPushNow();
      }
      updateNotifySidebarPill();
      await renderWebPushSection();
      showToast('Đã tắt thông báo đẩy trực tiếp.');
    } finally {
      els.webPushDisableBtn.disabled = false;
    }
  }

  async function handleWebPushLeadChange() {
    const wp = getWebPushSettings();
    const rawLead = Number(els.webPushLeadSelect.value);
    wp.leadMinutes = [0, 5, 10, 15, 30].includes(rawLead) ? rawLead : 5;
    persist(true);

    if (wp.enabled && hasCloudIdentity()) {
      await flushCloudPushNow();
      await runSilentAutoWebPushSchedule();
      showToast(`Đã cập nhật nhắc trước ${wp.leadMinutes === 0 ? 'đúng giờ' : wp.leadMinutes + ' phút'}.`);
    }
  }

  function collectUpcomingTasksForWebPush(rangeDays = 2) {
    const wp = getWebPushSettings();
    const lead = Number.isFinite(Number(wp.leadMinutes)) ? Number(wp.leadMinutes) : 5;
    const today = U.getTodayKey();
    const now = Date.now();
    const minFireMs = now + 3000;
    const maxFireMs = now + 6 * 86400 * 1000;
    const candidates = [];

    for (let offset = 0; offset < rangeDays; offset++) {
      const dateKey = U.addDays(today, offset);
      const dayTasks = getTasksForDate(dateKey);
      dayTasks.forEach(task => {
        if (!task || !task.startTime || task.completed) return;
        const fireMs = computeReminderFireMs(dateKey, task.startTime, lead);
        if (!fireMs || fireMs <= minFireMs || fireMs > maxFireMs) return;
        candidates.push({ fireMs, task: { ...task, date: dateKey } });
      });
    }

    candidates.sort((a, b) => a.fireMs - b.fireMs);
    return candidates.slice(0, 35).map(c => c.task);
  }

  async function runSilentAutoWebPushSchedule() {
    if (!state) return;
    const wp = getWebPushSettings();
    if (!wp.enabled || !hasCloudIdentity()) return;

    try {
      const pushed = await flushCloudPushNow();
      if (!pushed) return;

      const upcomingTasks = collectUpcomingTasksForWebPush(2);
      if (upcomingTasks.length === 0) return;

      await S.scheduleWebPushTasks(getActiveSyncKey(), upcomingTasks, wp.leadMinutes);
    } catch (_) {
      // Quiet fallback when offline or QStash not configured locally
    }
  }

  async function maybeAutoScheduleTaskWebPush(task) {
    if (!state || !task) return;
    const wp = getWebPushSettings();
    if (!wp.enabled || !hasCloudIdentity()) return;

    try {
      // Always push state immediately first so /api/push-fire sees the new time & skips any old time
      const pushed = await flushCloudPushNow();
      if (!pushed) return;

      if (!task.startTime || task.completed) return;
      const fireMs = computeReminderFireMs(task.date, task.startTime, wp.leadMinutes);
      const now = Date.now();
      if (!fireMs || fireMs <= now + 3000 || fireMs > now + 6 * 86400 * 1000) return;

      await S.scheduleWebPushTasks(getActiveSyncKey(), [task], wp.leadMinutes);
    } catch (_) {
      // Quiet fallback so editing stays instantaneous
    }
  }

  function buildReminderKey(task, leadMinutes) {
    return `${task.id}|${task.date}|${task.startTime}|${task.duration}|${leadMinutes}`;
  }

  function computeReminderFireMs(dateKey, startTime, leadMinutes) {
    const startMins = U.timeToMinutes(startTime);
    if (startMins === null) return null;
    const dt = U.parseDateKey(dateKey);
    dt.setHours(Math.floor(startMins / 60), startMins % 60, 0, 0);
    return dt.getTime() - (Number(leadMinutes) || 0) * 60000;
  }

  function getAppClickUrl() {
    if (global.location && global.location.protocol === 'https:') {
      return global.location.origin + '/';
    }
    return 'https://daily-time-manager-ashen.vercel.app/';
  }

  function buildNtfyPayloadForTask(task, leadMinutes, fireMs) {
    const cat = getCategory(task.category);
    const delaySeconds = Math.round((fireMs - Date.now()) / 1000);
    const isSleep = task.category === 'sleep' || task.seriesId === 's_daily_sleep';
    const endLabel = U.formatEndTime(task.startTime, task.duration);
    const durLabel = U.formatDurationCompact(task.duration);

    let title;
    let message;
    let tags;
    let priority;

    if (isSleep) {
      title = leadMinutes > 0
        ? `🌙 Chuẩn bị đi ngủ (còn ${leadMinutes}p)`
        : `🌙 Đến giờ đi ngủ (${task.startTime} → dậy ${endLabel})`;
      message = `Khung ngủ ${task.startTime}–${endLabel} (${durLabel}). ${task.notes || 'Hạn chế màn hình để ngủ đủ giấc nhé!'}`;
      tags = ['crescent_moon', 'alarm_clock'];
      priority = 4;
    } else {
      title = leadMinutes > 0
        ? `⏰ Còn ${leadMinutes}p: ${task.title}`
        : `⏰ Đến giờ: ${task.title}`;
      message = `${task.startTime}–${endLabel} (${durLabel}) • ${cat.name}` + (task.notes ? `\n${task.notes}` : '');
      tags = task.highlight ? ['star', 'alarm_clock'] : ['alarm_clock'];
      priority = (task.priority === 'high' || task.highlight) ? 4 : 3;
    }

    return {
      key: buildReminderKey(task, leadMinutes),
      fireMs,
      delaySeconds,
      task,
      title,
      message,
      priority,
      tags,
      click: getAppClickUrl()
    };
  }

  function collectUpcomingReminders(rangeDays, leadMinutes) {
    const today = U.getTodayKey();
    const now = Date.now();
    const minFireMs = now + 15000;        // >= 15s ahead
    const maxFireMs = now + 259000 * 1000; // <= 3 days (ntfy.sh limit)
    const cfg = getNtfySettings();
    const scheduledMap = cfg.scheduledKeys || {};

    const list = [];
    for (let offset = 0; offset < rangeDays; offset++) {
      const dateKey = U.addDays(today, offset);
      const tasks = getTasksForDate(dateKey).filter(t => t.startTime && !t.completed);
      tasks.forEach(task => {
        const fireMs = computeReminderFireMs(dateKey, task.startTime, leadMinutes);
        if (!fireMs || fireMs < minFireMs || fireMs > maxFireMs) return;
        const item = buildNtfyPayloadForTask(task, leadMinutes, fireMs);
        item.alreadyScheduled = Boolean(scheduledMap[item.key]);
        list.push(item);
      });
    }

    list.sort((a, b) => a.fireMs - b.fireMs);
    return list;
  }

  function openNotifyModal() {
    const cfg = getNtfySettings();
    els.ntfyTopicInput.value = cfg.topic || '';
    els.ntfyLeadSelect.value = String(cfg.leadMinutes != null ? cfg.leadMinutes : 5);
    els.ntfyRangeSelect.value = String(cfg.rangeMode || 'auto');
    els.ntfyPomodoroCheck.checked = cfg.notifyPomodoro !== false;
    els.ntfyAutoEditCheck.checked = cfg.autoNotifyOnEdit !== false;

    lastRenderedWebPushEnabled = Boolean(getWebPushSettings().enabled);
    syncNtfyAltSection(true);
    renderWebPushSection();
    renderAutoDailyBanner();
    renderNotifyPreviewList();
    els.notifyModalOverlay.hidden = false;
    els.notifyModalOverlay.setAttribute('aria-hidden', 'false');
  }

  function closeNotifyModal() {
    els.notifyModalOverlay.hidden = true;
    els.notifyModalOverlay.setAttribute('aria-hidden', 'true');
  }

  function renderAutoDailyBanner() {
    const mode = els.ntfyRangeSelect.value || 'auto';
    if (mode !== 'auto') {
      els.ntfyAutoDailyBanner.hidden = true;
      return;
    }

    els.ntfyAutoDailyBanner.hidden = false;
    const isCloudReady = cloudStatus.cloudConfigured && hasCloudIdentity();
    els.ntfyAutoDailyBanner.classList.toggle('is-cloud-active', isCloudReady);

    if (isCloudReady) {
      els.ntfyAutoDailyBanner.innerHTML = `
        <span>✅ <strong>Tự động 365 ngày đang chạy trên máy chủ Vercel:</strong> Đúng <strong>00:00 mỗi ngày (giờ VN)</strong>, máy chủ tự đọc lịch ngày mới từ Cloud và hẹn toàn bộ thông báo về iPhone — bạn không cần mở web!</span>
      `;
    } else {
      els.ntfyAutoDailyBanner.innerHTML = `
        <span>⚡ <strong>Tự động mỗi ngày:</strong> Mở web ngày nào tự động hẹn hết lịch ngày đó + ngày mai về iPhone. Muốn tự động 100% cả 365 ngày <em>kể cả khi không mở web</em>, hãy bật thêm <strong>Đồng bộ Cloud (Upstash Redis miễn phí trên Vercel)</strong>.</span>
        <button type="button" class="btn-subtle sm" id="jumpToCloudSyncBtn">Cài Cloud Sync</button>
      `;
      const jumpBtn = $('jumpToCloudSyncBtn');
      if (jumpBtn) {
        jumpBtn.addEventListener('click', () => {
          closeNotifyModal();
          openSyncModal();
        });
      }
    }
  }

  function renderNotifyPreviewList() {
    const lead = Number(els.ntfyLeadSelect.value) || 0;
    const mode = els.ntfyRangeSelect.value || 'auto';
    const range = resolveRangeDaysFromMode(mode);
    const items = collectUpcomingReminders(range, lead);
    const pendingCount = items.filter(it => !it.alreadyScheduled).length;

    els.notifyQueueCount.textContent = `${items.length} việc (${pendingCount} chưa hẹn)`;

    if (items.length === 0) {
      els.notifyPreviewList.innerHTML = `
        <div style="text-align:center;padding:16px;font-size:12px;color:var(--text-muted)">
          Không có công việc chưa xong nào có khung giờ sắp tới trong ${range} ngày tới.
        </div>
      `;
      els.ntfyScheduleAllBtn.disabled = true;
      els.ntfyScheduleAllBtn.textContent = 'Hẹn thông báo qua ntfy';
      return;
    }

    els.ntfyScheduleAllBtn.disabled = false;
    els.ntfyScheduleAllBtn.textContent = pendingCount > 0
      ? `Hẹn ${pendingCount} thông báo qua ntfy`
      : `Hẹn lại tất cả qua ntfy (${items.length} việc)`;

    const today = U.getTodayKey();
    const tomorrow = U.addDays(today, 1);

    els.notifyPreviewList.innerHTML = items.map(it => {
      const fireDt = new Date(it.fireMs);
      const fireTimeStr = `${U.pad2(fireDt.getHours())}:${U.pad2(fireDt.getMinutes())}`;
      const fireDateKey = U.toDateKey(fireDt);
      const dayTag = fireDateKey === today ? 'Hôm nay' : (fireDateKey === tomorrow ? 'Ngày mai' : U.formatShortDate(fireDateKey));

      return `
        <div class="notify-preview-item">
          <div class="notify-preview-left">
            <span class="notify-fire-time">${dayTag} ${fireTimeStr}</span>
            <span class="notify-item-title">${U.escapeHtml(it.task.title)}</span>
          </div>
          <span class="notify-status-tag ${it.alreadyScheduled ? 'done' : ''}">
            ${it.alreadyScheduled ? 'Đã hẹn ✓' : 'Chờ hẹn'}
          </span>
        </div>
      `;
    }).join('');
  }

  function saveNtfySettingsFromModal(silent) {
    const cfg = getNtfySettings();
    const rawTopic = els.ntfyTopicInput.value.trim();
    if (rawTopic && !/^[a-zA-Z0-9_-]{4,64}$/.test(rawTopic)) {
      showToast('Tên kênh ntfy chỉ gồm chữ không dấu, số, dấu - hoặc _ (4–64 ký tự).');
      return false;
    }
    cfg.topic = rawTopic;
    cfg.leadMinutes = Number(els.ntfyLeadSelect.value) || 0;
    cfg.rangeMode = els.ntfyRangeSelect.value || 'auto';
    cfg.autoDailyServer = cfg.rangeMode === 'auto';
    cfg.notifyPomodoro = els.ntfyPomodoroCheck.checked;
    cfg.autoNotifyOnEdit = els.ntfyAutoEditCheck.checked;
    persist();
    updateNotifySidebarPill();
    if (!silent) showToast('Đã lưu cài đặt thông báo iPhone (ntfy)');
    return true;
  }

  function generateRandomNtfyTopic() {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let suffix = '';
    for (let i = 0; i < 8; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const topic = `nhip-ngay-${suffix}`;
    els.ntfyTopicInput.value = topic;
    saveNtfySettingsFromModal(true);
    showToast(`Đã tạo tên kênh riêng: ${topic}`);
  }

  async function copyNtfyTopic() {
    const val = els.ntfyTopicInput.value.trim();
    if (!val) {
      showToast('Hãy nhập hoặc bấm "Tạo ngẫu nhiên" tên kênh trước.');
      return;
    }
    try {
      await navigator.clipboard.writeText(val);
      showToast(`Đã sao chép "${val}" — dán vào app ntfy trên iPhone nhé!`);
    } catch (_) {
      els.ntfyTopicInput.select();
      showToast('Hãy nhấn Ctrl+C để sao chép tên kênh.');
    }
  }

  async function handleSendNtfyTest() {
    if (!saveNtfySettingsFromModal(true)) return;
    const cfg = getNtfySettings();
    if (!cfg.topic) {
      showToast('Vui lòng nhập hoặc tạo tên kênh ntfy trước khi gửi thử.');
      els.ntfyTopicInput.focus();
      return;
    }

    const origText = els.ntfyTestBtn.textContent;
    els.ntfyTestBtn.disabled = true;
    els.ntfyTestBtn.textContent = 'Đang gửi thử...';
    try {
      const res = await S.sendNtfyNotifications(cfg.topic, cfg.serverUrl, [
        {
          title: '🔔 Nhịp Ngày đã kết nối iPhone!',
          message: 'Thông báo thử thành công. Bạn sẽ nhận được nhắc việc & nhắc giờ đi ngủ đúng giờ ngay trên màn hình khóa.',
          priority: 4,
          tags: ['tada', 'iphone'],
          click: getAppClickUrl()
        }
      ]);
      if (res.sent > 0) {
        showToast('Đã gửi thông báo thử! Kiểm tra iPhone của bạn ngay nhé 🔔');
      } else {
        showToast('Không gửi được thông báo thử. Hãy kiểm tra lại tên kênh.');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi gửi thông báo thử.');
    } finally {
      els.ntfyTestBtn.disabled = false;
      els.ntfyTestBtn.textContent = origText;
    }
  }

  async function handleScheduleAllToIphone() {
    if (!saveNtfySettingsFromModal(true)) return;
    const cfg = getNtfySettings();
    if (!cfg.topic) {
      showToast('Vui lòng nhập hoặc tạo tên kênh ntfy trước.');
      els.ntfyTopicInput.focus();
      return;
    }

    const rangeDays = resolveRangeDaysFromMode(cfg.rangeMode || 'auto');
    const allItems = collectUpcomingReminders(rangeDays, cfg.leadMinutes);
    if (allItems.length === 0) {
      showToast('Không có việc nào sắp tới để hẹn thông báo.');
      return;
    }

    const pendingItems = allItems.filter(it => !it.alreadyScheduled);
    const toSend = (pendingItems.length > 0 ? pendingItems : allItems).slice(0, 35);

    els.ntfyScheduleAllBtn.disabled = true;
    els.ntfyScheduleAllBtn.textContent = `Đang hẹn ${toSend.length} thông báo...`;
    try {
      const payloadItems = toSend.map(it => ({
        key: it.key,
        title: it.title,
        message: it.message,
        priority: it.priority,
        tags: it.tags,
        click: it.click,
        delaySeconds: it.delaySeconds
      }));

      const res = await S.sendNtfyNotifications(cfg.topic, cfg.serverUrl, payloadItems);
      const fireMap = {};
      toSend.forEach(it => { fireMap[it.key] = it.fireMs; });

      (res.results || []).forEach(r => {
        if (r.ok && r.key && fireMap[r.key]) {
          cfg.scheduledKeys[r.key] = fireMap[r.key];
        }
      });

      persist();
      updateNotifySidebarPill();
      renderNotifyPreviewList();

      if (res.sent > 0) {
        showToast(`Đã hẹn thành công ${res.sent} thông báo về iPhone (kể cả khi tắt web)! 🔔`);
      } else {
        showToast('Chưa hẹn được thông báo nào. Vui lòng thử lại sau ít giây.');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi khi hẹn thông báo về iPhone.');
      renderNotifyPreviewList();
    }
  }

  /** Silently auto-queues today's & tomorrow's unscheduled reminders whenever user opens the web */
  async function runSilentAutoDailySchedule() {
    const cfg = getNtfySettings();
    if (!cfg.topic || (cfg.rangeMode || 'auto') !== 'auto') return;

    const allItems = collectUpcomingReminders(2, cfg.leadMinutes);
    const pendingItems = allItems.filter(it => !it.alreadyScheduled).slice(0, 35);
    if (pendingItems.length === 0) return;

    try {
      const payloadItems = pendingItems.map(it => ({
        key: it.key,
        title: it.title,
        message: it.message,
        priority: it.priority,
        tags: it.tags,
        click: it.click,
        delaySeconds: it.delaySeconds
      }));
      const res = await S.sendNtfyNotifications(cfg.topic, cfg.serverUrl, payloadItems);
      const fireMap = {};
      pendingItems.forEach(it => { fireMap[it.key] = it.fireMs; });
      (res.results || []).forEach(r => {
        if (r.ok && r.key && fireMap[r.key]) {
          cfg.scheduledKeys[r.key] = fireMap[r.key];
        }
      });
      if (res.sent > 0) {
        persist();
        updateNotifySidebarPill();
        showToast(`🔔 Đã tự động hẹn ${res.sent} thông báo sắp tới về iPhone!`);
      }
    } catch (_) {
      // Stay quiet if offline
    }
  }

  async function maybeAutoScheduleTaskToIphone(task) {
    const cfg = getNtfySettings();
    if (!cfg.topic || !cfg.autoNotifyOnEdit || !task || !task.startTime || task.completed) return;
    const fireMs = computeReminderFireMs(task.date, task.startTime, cfg.leadMinutes);
    const now = Date.now();
    if (!fireMs || fireMs < now + 15000 || fireMs > now + 259000 * 1000) return;

    const item = buildNtfyPayloadForTask(task, cfg.leadMinutes, fireMs);
    if (cfg.scheduledKeys && cfg.scheduledKeys[item.key]) return;

    try {
      const res = await S.sendNtfyNotifications(cfg.topic, cfg.serverUrl, [
        {
          key: item.key,
          title: item.title,
          message: item.message,
          priority: item.priority,
          tags: item.tags,
          click: item.click,
          delaySeconds: item.delaySeconds
        }
      ]);
      if (res.sent > 0) {
        cfg.scheduledKeys[item.key] = item.fireMs;
        persist();
        updateNotifySidebarPill();
      }
    } catch (_) {
      // Silent fallback on auto-schedule so editing stays uninterrupted
    }
  }

  function pingPomodoroCompleteToIphone(isFocus, minsEarned) {
    const cfg = getNtfySettings();
    if (!cfg.topic || cfg.notifyPomodoro === false) return;
    const title = isFocus
      ? `🍅 Hoàn thành phiên tập trung ${minsEarned} phút!`
      : '⚡ Hết giờ nghỉ giải lao!';
    const message = isFocus
      ? 'Tuyệt vời! Hãy đứng dậy vươn vai và nghỉ ngắn vài phút nhé.'
      : 'Sẵn sàng quay lại nhịp làm việc tiếp theo trên Nhịp Ngày.';
    S.sendNtfyNotifications(cfg.topic, cfg.serverUrl, [
      {
        title,
        message,
        priority: 4,
        tags: isFocus ? ['tomato', 'white_check_mark'] : ['zap'],
        click: getAppClickUrl()
      }
    ]).catch(() => {});
  }

  // =========================================================================
  // SLEEP SCHEDULE & TARGET HOURS MODAL
  // =========================================================================
  function openSleepModal() {
    hideProposalBanner();
    const existing = findSleepTaskForDate(selectedDate);
    els.sleepSourceDateLabel.textContent = `${U.getWeekdayFull(selectedDate)}, ${U.formatShortDate(selectedDate)}`;

    const bedtime = (existing && existing.startTime) || state.settings.defaultBedtime || '23:00';
    const duration = (existing && Number(existing.duration)) || Math.round((state.settings.sleepTargetHours || 8) * 60);
    const notes = existing ? (existing.notes || '') : 'Đi ngủ đúng giờ, hạn chế màn hình trước 30 phút.';

    els.sleepBedtimeInput.value = bedtime;
    // Ensure duration exists in select
    const durStr = String(duration);
    if (!Array.from(els.sleepDurationSelect.options).some(o => o.value === durStr)) {
      const opt = document.createElement('option');
      opt.value = durStr;
      opt.textContent = U.formatDuration(duration);
      els.sleepDurationSelect.appendChild(opt);
    }
    els.sleepDurationSelect.value = durStr;
    els.sleepNotesInput.value = notes;
    els.sleepScopeSelect.value = 'all-following';
    els.deleteSleepBtn.hidden = !existing;

    syncSleepPresetActive();
    updateSleepPreview();
    updateSleepScopeHint();

    els.sleepModalOverlay.hidden = false;
    els.sleepModalOverlay.setAttribute('aria-hidden', 'false');
  }

  function closeSleepModal() {
    els.sleepModalOverlay.hidden = true;
    els.sleepModalOverlay.setAttribute('aria-hidden', 'true');
  }

  function syncSleepPresetActive() {
    const val = Number(els.sleepDurationSelect.value) || 480;
    els.sleepPresets.querySelectorAll('.sleep-preset-btn').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.mins) === val);
    });
  }

  function updateSleepScopeHint() {
    const scope = els.sleepScopeSelect.value;
    if (scope === 'single') {
      els.sleepScopeHint.textContent = `Chỉ áp dụng cho đêm ngày ${U.formatShortDate(selectedDate)}.`;
      return;
    }
    const futureDates = getFutureDatesForScope(selectedDate, scope);
    const totalDays = futureDates.length + 1;
    const lastDate = futureDates.length > 0 ? futureDates[futureDates.length - 1] : selectedDate;
    els.sleepScopeHint.textContent = `Sẽ đồng bộ lịch đi ngủ cho ${totalDays} ngày (từ ${U.formatShortDate(selectedDate)} đến ${U.formatShortDate(lastDate)}).`;
  }

  function updateSleepPreview() {
    const bedtime = els.sleepBedtimeInput.value || '23:00';
    const duration = Number(els.sleepDurationSelect.value) || 480;
    const startMins = U.timeToMinutes(bedtime);
    if (startMins === null) return;

    const rawEnd = startMins + duration;
    const crossesMidnight = rawEnd > 24 * 60;
    const wakeMins = rawEnd % (24 * 60);
    const wakeStr = rawEnd === 24 * 60 ? '24:00' : U.minutesToTime(wakeMins);
    const nextDateKey = U.addDays(selectedDate, 1);
    const wakeDayLabel = crossesMidnight
      ? `Sáng mai (${U.formatShortDate(nextDateKey)})`
      : `Cùng ngày (${U.formatShortDate(selectedDate)})`;

    const evalRes = U.evaluateSleepDuration(duration, state.settings.sleepTargetHours);
    const cycles = (duration / 90).toFixed(1).replace(/\.0$/, '');

    // Check morning conflict on next day (if crossing midnight)
    let conflictHtml = '';
    if (crossesMidnight) {
      const nextDayTasks = getTasksForDate(nextDateKey).filter(t =>
        t.startTime && t.category !== 'sleep' && t.seriesId !== 's_daily_sleep'
      );
      const earlyTask = nextDayTasks.find(t => {
        const tm = U.timeToMinutes(t.startTime);
        return tm !== null && tm < wakeMins;
      });
      if (earlyTask) {
        conflictHtml = `<div class="sleep-conflict-note">⚠️ Lưu ý: Ngày mai (${U.formatShortDate(nextDateKey)}) có việc <strong>"${U.escapeHtml(earlyTask.title)}"</strong> lúc <strong>${earlyTask.startTime}</strong>, sớm hơn giờ thức dậy <strong>${wakeStr}</strong>.</div>`;
      }
    }

    els.sleepSummaryPreview.innerHTML = `
      <div class="sleep-summary-times">
        <div class="sleep-time-col">
          <span class="sleep-time-label">Lên giường</span>
          <span class="sleep-time-val">${bedtime}</span>
          <span class="sleep-time-sub">${U.formatShortDate(selectedDate)}</span>
        </div>
        <div class="sleep-arrow">→ ${U.formatDurationCompact(duration)} →</div>
        <div class="sleep-time-col" style="text-align:right">
          <span class="sleep-time-label">Thức dậy dự kiến</span>
          <span class="sleep-time-val">${wakeStr}</span>
          <span class="sleep-time-sub">${wakeDayLabel}</span>
        </div>
      </div>
      <div class="sleep-health-line">${evalRes.icon} ${evalRes.label} • ~${cycles} chu kỳ ngủ (90p/chu kỳ)</div>
      ${conflictHtml}
    `;
  }

  function handleSleepFormSubmit(e) {
    e.preventDefault();
    const bedtime = els.sleepBedtimeInput.value || '23:00';
    const duration = Number(els.sleepDurationSelect.value) || 480;
    const notes = els.sleepNotesInput.value.trim();
    const scope = els.sleepScopeSelect.value || 'all-following';

    const title = `Đi ngủ (đủ ${U.formatDurationCompact(duration)})`;

    if (scope !== 'single') {
      pushUndoSnapshot();
    }

    state.settings.defaultBedtime = bedtime;
    state.settings.sleepTargetHours = Number((duration / 60).toFixed(2));

    const list = [...getTasksForDate(selectedDate)];
    let existing = findSleepTaskForDate(selectedDate);
    let prevMatch = { seriesId: 's_daily_sleep', title };

    if (existing) {
      prevMatch = { seriesId: existing.seriesId || 's_daily_sleep', title: existing.title };
      existing.seriesId = 's_daily_sleep';
      existing.title = title;
      existing.category = 'sleep';
      existing.startTime = bedtime;
      existing.duration = duration;
      existing.priority = 'high';
      existing.notes = notes;
    } else {
      existing = {
        id: U.generateId('t'),
        seriesId: 's_daily_sleep',
        date: selectedDate,
        title,
        category: 'sleep',
        startTime: bedtime,
        duration,
        priority: 'high',
        completed: false,
        highlight: false,
        notes,
        createdAt: Date.now()
      };
      list.push(existing);
      S.setTasksForDate(state, selectedDate, list);
    }

    let propagatedCount = 0;
    if (scope !== 'single') {
      propagatedCount = propagateTaskUpsert(existing, prevMatch, scope, null, true);
    } else {
      persist();
    }

    closeSleepModal();
    renderAll();

    const wakeStr = U.formatEndTime(bedtime, duration);
    if (propagatedCount > 0) {
      showToast(
        `Đã đặt lịch đi ngủ ${bedtime}–${wakeStr} (${U.formatDurationCompact(duration)}) cho ${propagatedCount + 1} ngày!`,
        { undo: true }
      );
    } else {
      showToast(`Đã đặt lịch đi ngủ ${bedtime}–${wakeStr} cho ngày ${U.formatShortDate(selectedDate)}`);
      showProposalBanner({
        type: 'upsert',
        date: selectedDate,
        task: existing,
        prevMatch,
        message: `Bạn vừa đặt giờ ngủ ${bedtime} (${U.formatDurationCompact(duration)}) ngày ${U.formatShortDate(selectedDate)}. Áp dụng cho tất cả các ngày tiếp theo?`
      });
    }

    maybeAutoScheduleTaskToIphone(existing);
    if (propagatedCount > 0) {
      runSilentAutoWebPushSchedule();
    } else {
      maybeAutoScheduleTaskWebPush(existing);
    }
  }

  function handleDeleteSleepFromModal() {
    const existing = findSleepTaskForDate(selectedDate);
    if (!existing) return;
    closeSleepModal();
    deleteTask(existing.id);
  }

  // =========================================================================
  // FULL-DAY PROPAGATION MODAL
  // =========================================================================
  function setPropagateWeekIntervalValue(weeks) {
    const clamped = Math.max(1, Math.min(12, Math.round(Number(weeks) || 1)));
    els.propagateWeekIntervalSlider.value = String(clamped);
    els.propagateWeekIntervalNumber.value = String(clamped);
    els.propagateWeekIntervalChips.querySelectorAll('.habit-chip').forEach(chip => {
      chip.classList.toggle('active', Number(chip.dataset.weeks) === clamped);
    });
  }

  function openPropagateModal() {
    hideProposalBanner();
    const dayTasks = getTasksForDate(selectedDate);
    els.propagateSourceDateLabel.textContent = `${U.getWeekdayFull(selectedDate)}, ${U.formatShortDate(selectedDate)}`;
    els.propagateSourceCountLabel.textContent = `${dayTasks.length} công việc`;

    const defaultEnd = S.getPropagationEndDate(state, selectedDate);
    els.propagateScopeSelect.value = 'all-following';
    els.propagateEndDateInput.min = U.addDays(selectedDate, 1);
    els.propagateEndDateInput.value = defaultEnd;
    setPropagateWeekIntervalValue(1);

    updatePropagatePreview();
    els.propagateModalOverlay.hidden = false;
    els.propagateModalOverlay.setAttribute('aria-hidden', 'false');
  }

  function closePropagateModal() {
    els.propagateModalOverlay.hidden = true;
    els.propagateModalOverlay.setAttribute('aria-hidden', 'true');
  }

  function updatePropagatePreview() {
    const scope = els.propagateScopeSelect.value;
    const endDate = els.propagateEndDateInput.value || S.getPropagationEndDate(state, selectedDate);
    const weekInterval = Math.max(1, Math.min(12, Number(els.propagateWeekIntervalSlider.value) || 1));
    els.propagateWeekIntervalWrap.hidden = scope !== 'same-weekday';

    const targetDates = getFutureDatesForScope(selectedDate, scope, endDate, null, weekInterval);
    const dayTasks = getTasksForDate(selectedDate);

    if (dayTasks.length === 0) {
      els.propagatePreviewBox.innerHTML = '⚠️ Ngày đang chọn chưa có công việc nào. Nếu chọn <strong>Ghi đè</strong>, các ngày tiếp theo sẽ bị xóa trắng lịch.';
    } else if (targetDates.length === 0) {
      els.propagatePreviewBox.innerHTML = '⚠️ Không có ngày đích nào hợp lệ. Hãy chọn <strong>Áp dụng đến ngày</strong> sau ngày hiện tại.';
    } else {
      const first = U.formatShortDate(targetDates[0]);
      const last = U.formatShortDate(targetDates[targetDates.length - 1]);
      const freqNote = scope === 'same-weekday'
        ? ` (<strong>mỗi ${weekInterval} tuần 1 lần</strong> vào ${U.getWeekdayFull(selectedDate)})`
        : '';
      els.propagatePreviewBox.innerHTML = `Sẽ áp dụng lịch trình <strong>${dayTasks.length} công việc</strong> cho <strong>${targetDates.length} ngày tiếp theo</strong>${freqNote} từ <strong>${first}</strong> đến <strong>${last}</strong>. Bạn luôn có thể bấm <em>Hoàn tác</em> ngay sau khi thực hiện.`;
    }
    els.confirmPropagateBtn.disabled = targetDates.length === 0;
  }

  function handlePropagateFormSubmit(e) {
    e.preventDefault();
    const scope = els.propagateScopeSelect.value;
    const endDate = els.propagateEndDateInput.value;
    const weekInterval = Math.max(1, Math.min(12, Number(els.propagateWeekIntervalSlider.value) || 1));
    const modeInput = els.propagateForm.querySelector('input[name="propagateMode"]:checked');
    const mode = modeInput ? modeInput.value : 'overwrite';

    const count = propagateFullDaySchedule(selectedDate, scope, endDate, mode, weekInterval);
    closePropagateModal();
    renderAll();

    if (count > 0) {
      const freqNote = scope === 'same-weekday' && weekInterval > 1 ? ` (mỗi ${weekInterval} tuần/lần)` : '';
      showToast(`Đã áp dụng lịch ngày ${U.formatShortDate(selectedDate)} cho ${count} ngày tiếp theo${freqNote}!`, { undo: true });
      runSilentAutoWebPushSchedule();
    }
  }

  // =========================================================================
  // 365-DAY YEAR OVERVIEW & HEATMAP MODAL
  // =========================================================================
  function openYearMapModal() {
    renderYearMapContent();
    els.yearMapModalOverlay.hidden = false;
    els.yearMapModalOverlay.setAttribute('aria-hidden', 'false');
  }

  function closeYearMapModal() {
    els.yearMapModalOverlay.hidden = true;
    els.yearMapModalOverlay.setAttribute('aria-hidden', 'true');
  }

  function renderYearMapContent() {
    const stats = S.computeStorageStats(state);
    els.cycleStartDateInput.value = stats.startDate;

    const pctYear = Math.round((stats.plannedDaysInCycle / stats.daysCount) * 100);

    els.yearKpiGrid.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Độ phủ chu kỳ 365 ngày</div>
        <div class="kpi-value">${stats.plannedDaysInCycle} / ${stats.daysCount}</div>
        <div class="kpi-sub">${pctYear}% số ngày đã có lịch (${U.formatShortDate(stats.startDate)} → ${U.formatShortDate(stats.endDate)})</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Tổng số công việc đã lưu</div>
        <div class="kpi-value">${stats.totalTasks.toLocaleString('vi-VN')}</div>
        <div class="kpi-sub">Trên tổng số ${stats.totalDaysWithTasks} ngày có dữ liệu</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Bộ nhớ lưu trữ (${stats.engine === 'indexeddb' ? 'IndexedDB' : 'Local'})</div>
        <div class="kpi-value">${U.formatBytes(stats.bytes)}</div>
        <div class="kpi-sub">${cloudStatus.cloudConfigured && hasCloudIdentity() ? 'Đã kết nối Cloud Vercel' : 'Lưu cục bộ tốc độ cao'}</div>
      </div>
    `;

    // Build month buckets spanning the 365 days starting at stats.startDate
    const monthBuckets = new Map();
    const startDt = U.parseDateKey(stats.startDate);
    for (let i = 0; i < stats.daysCount; i++) {
      const dt = new Date(startDt);
      dt.setDate(startDt.getDate() + i);
      const ymKey = `${dt.getFullYear()}-${U.pad2(dt.getMonth() + 1)}`;
      if (!monthBuckets.has(ymKey)) {
        monthBuckets.set(ymKey, {
          year: dt.getFullYear(),
          month: dt.getMonth(),
          dates: []
        });
      }
      monthBuckets.get(ymKey).dates.push(U.toDateKey(dt));
    }

    const today = U.getTodayKey();
    const monthCards = [];

    monthBuckets.forEach(bucket => {
      const firstDateObj = U.parseDateKey(bucket.dates[0]);
      const jsDay = firstDateObj.getDay();
      const padStart = jsDay === 0 ? 6 : jsDay - 1;

      let plannedInMonth = 0;
      const cellHtml = [];

      for (let p = 0; p < padStart; p++) {
        cellHtml.push('<span class="hm-cell empty-pad"></span>');
      }

      bucket.dates.forEach(dateKey => {
        const dt = U.parseDateKey(dateKey);
        const tasks = getTasksForDate(dateKey);
        const total = tasks.length;
        const done = tasks.filter(t => t.completed).length;

        let lv = 'lv0';
        if (total > 0) {
          plannedInMonth++;
          if (done === total) lv = 'lv-done';
          else if (total >= 7) lv = 'lv3';
          else if (total >= 4) lv = 'lv2';
          else lv = 'lv1';
        }

        const cls = ['hm-cell', lv];
        if (dateKey === selectedDate) cls.push('is-selected');
        if (dateKey === today) cls.push('is-today');

        cellHtml.push(`
          <button
            type="button"
            class="${cls.join(' ')}"
            data-year-date="${dateKey}"
            title="${U.formatShortDate(dateKey)}: ${total > 0 ? `${done}/${total} việc hoàn thành` : 'Chưa có lịch'}"
          >${dt.getDate()}</button>
        `);
      });

      monthCards.push(`
        <div class="year-month-card">
          <div class="year-month-title">
            <span>Tháng ${bucket.month + 1}/${bucket.year}</span>
            <span class="year-month-meta">${plannedInMonth}/${bucket.dates.length} ngày</span>
          </div>
          <div class="year-month-cells">${cellHtml.join('')}</div>
        </div>
      `);
    });

    els.yearMonthsGrid.innerHTML = monthCards.join('');
  }

  // =========================================================================
  // STORAGE & VERCEL CLOUD SYNC MODAL
  // =========================================================================
  async function openSyncModal() {
    els.syncModalOverlay.hidden = false;
    els.syncModalOverlay.setAttribute('aria-hidden', 'false');
    els.syncKeyInput.value = state.settings.syncKey || '';
    els.autoSyncCheck.checked = state.settings.autoSync !== false;
    renderSyncModalSummary();

    // Refresh cloud API probe when modal opens
    const res = await S.checkCloudStatus();
    cloudStatus.checked = true;
    cloudStatus.available = res.available;
    cloudStatus.cloudConfigured = res.cloudConfigured;
    cloudStatus.provider = res.provider || 'none';
    renderSyncBadge();
    renderSyncModalSummary();
  }

  function closeSyncModal() {
    els.syncModalOverlay.hidden = true;
    els.syncModalOverlay.setAttribute('aria-hidden', 'true');
  }

  function renderSyncModalSummary() {
    const stats = S.computeStorageStats(state);
    const cloudLabel = cloudStatus.cloudConfigured
      ? 'Sẵn sàng (Upstash Redis)'
      : (cloudStatus.available ? 'Chưa gắn Database' : 'Chế độ Offline / Cục bộ');

    els.syncStatusSummary.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Lưu trữ trình duyệt</div>
        <div class="kpi-value">${stats.engine === 'indexeddb' ? 'IndexedDB' : 'Local'}</div>
        <div class="kpi-sub">${U.formatBytes(stats.bytes)} • Hỗ trợ 365+ ngày</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Dữ liệu đã lưu</div>
        <div class="kpi-value">${stats.totalDaysWithTasks} ngày</div>
        <div class="kpi-sub">${stats.totalTasks.toLocaleString('vi-VN')} công việc</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Cloud Vercel (/api/sync)</div>
        <div class="kpi-value" style="font-size:15px">${cloudLabel}</div>
        <div class="kpi-sub">${cloudStatus.lastSyncedAt ? 'Đồng bộ gần nhất: ' + new Date(cloudStatus.lastSyncedAt).toLocaleTimeString('vi-VN') : 'Chưa đồng bộ phiên này'}</div>
      </div>
    `;

    const cloudReady = cloudStatus.cloudConfigured;
    els.cloudPushBtn.disabled = !cloudReady;
    els.cloudPullBtn.disabled = !cloudReady;

    if (els.syncAccountLoggedIn && els.syncAccountLoggedOut && els.syncLegacyDetails) {
      if (authUser) {
        els.syncAccountLoggedIn.hidden = false;
        els.syncAccountLoggedOut.hidden = true;
        els.syncLegacyDetails.hidden = true;
        els.syncAccountNameLabel.textContent = authUser.displayName || authUser.username;
        els.accountCloudPushBtn.disabled = !cloudReady;
        els.accountCloudPullBtn.disabled = !cloudReady;
      } else {
        els.syncAccountLoggedIn.hidden = true;
        els.syncAccountLoggedOut.hidden = false;
        els.syncLegacyDetails.hidden = false;
        // Auto-expand legacy section if user already has a saved legacy syncKey
        if (state && state.settings && state.settings.syncKey && state.settings.syncKey.trim().length >= 6) {
          els.syncLegacyDetails.open = true;
        }
      }
    }
  }

  async function handleSaveSyncSettings() {
    const key = els.syncKeyInput.value.trim();
    if (key && key.length < 6) {
      showToast('Mã đồng bộ cá nhân cần tối thiểu 6 ký tự.');
      return;
    }
    state.settings.syncKey = key;
    state.settings.autoSync = els.autoSyncCheck.checked;
    persist(true);
    renderSyncBadge();

    const res = await S.checkCloudStatus();
    cloudStatus.available = res.available;
    cloudStatus.cloudConfigured = res.cloudConfigured;
    renderSyncModalSummary();

    if (!res.cloudConfigured) {
      showToast('Đã lưu cài đặt. Hãy gắn Upstash Redis trên Vercel để kích hoạt Cloud Sync!');
      return;
    }
    if (key) {
      showToast('Kết nối Vercel Cloud sẵn sàng! Bạn có thể Đẩy hoặc Tải dữ liệu ngay.');
    } else {
      showToast('Đã tắt mã đồng bộ Cloud (chỉ lưu IndexedDB cục bộ).');
    }
  }

  async function handleManualCloudPush() {
    const useAccount = Boolean(authUser);
    let key = '';
    if (!useAccount) {
      key = els.syncKeyInput.value.trim();
      if (key.length < 6) {
        showToast('Vui lòng nhập Mã đồng bộ cá nhân (ít nhất 6 ký tự).');
        return;
      }
      state.settings.syncKey = key;
      state.settings.autoSync = els.autoSyncCheck.checked;
      persist(true);
    }

    cloudStatus.state = 'syncing';
    renderSyncBadge();
    try {
      await S.pushToCloud(state, key, useAccount);
      cloudStatus.state = 'synced';
      startupCloudPullOk = true;
      cloudStatus.lastSyncedAt = Date.now();
      renderSyncBadge();
      renderSyncModalSummary();
      showToast('Đã đẩy toàn bộ dữ liệu 365 ngày lên Cloud Vercel thành công!');
    } catch (err) {
      cloudStatus.state = 'error';
      renderSyncBadge();
      showToast(err.message || 'Không thể đẩy dữ liệu lên Cloud.');
    }
  }

  async function handleManualCloudPull() {
    const useAccount = Boolean(authUser);
    let key = '';
    if (!useAccount) {
      key = els.syncKeyInput.value.trim();
      if (key.length < 6) {
        showToast('Vui lòng nhập Mã đồng bộ cá nhân (ít nhất 6 ký tự).');
        return;
      }
      state.settings.syncKey = key;
      state.settings.autoSync = els.autoSyncCheck.checked;
    }

    cloudStatus.state = 'syncing';
    renderSyncBadge();
    try {
      const result = await S.pullFromCloud(key, useAccount);
      if (!result.found) {
        cloudStatus.state = 'synced';
        startupCloudPullOk = true;
        renderSyncBadge();
        showToast(useAccount ? 'Tài khoản này chưa có bản sao lưu nào trên Cloud.' : 'Chưa có bản sao lưu nào trên Cloud cho mã đồng bộ này.');
        return;
      }
      pushUndoSnapshot();
      state = result.state;
      if (useAccount) {
        state.settings.syncKey = '';
        state.settings.autoSync = true;
      } else {
        state.settings.syncKey = key;
        state.settings.autoSync = els.autoSyncCheck.checked;
      }
      await S.saveStateAsync(state);
      cloudStatus.state = 'synced';
      startupCloudPullOk = true;
      cloudStatus.lastSyncedAt = Date.now();
      applyTheme();
      applySoundIcon();
      applyTimelineZoomUI();
      renderAll();
      renderSyncModalSummary();
      updateNotifySidebarPill();
      showToast('Đã tải toàn bộ dữ liệu 365 ngày từ Cloud Vercel về máy!', { undo: true });
    } catch (err) {
      cloudStatus.state = 'error';
      renderSyncBadge();
      showToast(err.message || 'Không thể tải dữ liệu từ Cloud.');
    }
  }

  // =========================================================================
  // ACCOUNT AUTHENTICATION UI & DATA-SAFE FLOWS
  // =========================================================================
  function closeSidebarUserMenu() {
    if (!els.sidebarUserMenu || !els.sidebarUserMenuBtn) return;
    els.sidebarUserMenu.hidden = true;
    els.sidebarUserMenuBtn.setAttribute('aria-expanded', 'false');
  }

  function renderAuthUI() {
    if (!els.sidebarLoginBtn || !els.sidebarUserCard) return;
    closeSidebarUserMenu();
    if (authUser) {
      const name = authUser.displayName || authUser.username;
      els.sidebarLoginBtn.hidden = true;
      els.sidebarUserCard.hidden = false;
      els.sidebarUserAvatar.textContent = (name.trim().charAt(0) || 'U').toUpperCase();
      els.sidebarUserName.textContent = name;
      els.sidebarUserSub.textContent = authUser.username;
    } else {
      els.sidebarLoginBtn.hidden = false;
      els.sidebarUserCard.hidden = true;
    }
  }

  function clearAuthFormErrors() {
    if (els.authLoginError) { els.authLoginError.hidden = true; els.authLoginError.textContent = ''; }
    if (els.authRegisterError) { els.authRegisterError.hidden = true; els.authRegisterError.textContent = ''; }
    if (els.authChangePassError) { els.authChangePassError.hidden = true; els.authChangePassError.textContent = ''; }
  }

  function showAuthFormError(el, message) {
    if (!el) return;
    el.textContent = message || 'Đã xảy ra lỗi.';
    el.hidden = false;
  }

  function switchAuthTab(tab) {
    clearAuthFormErrors();
    const isRegister = tab === 'register';
    els.authTabLoginBtn.classList.toggle('active', !isRegister);
    els.authTabLoginBtn.setAttribute('aria-selected', String(!isRegister));
    els.authTabRegisterBtn.classList.toggle('active', isRegister);
    els.authTabRegisterBtn.setAttribute('aria-selected', String(isRegister));
    els.authLoginForm.hidden = isRegister;
    els.authRegisterForm.hidden = !isRegister;
    els.authModalTitle.textContent = isRegister ? 'Đăng ký tài khoản' : 'Đăng nhập Nhịp Ngày';
  }

  function openAuthModal(defaultTab = 'login') {
    closeSidebarUserMenu();
    clearAuthFormErrors();
    els.authGuestView.hidden = false;
    els.authChangePassForm.hidden = true;
    els.authLoginPassword.value = '';
    els.authRegPassword.value = '';
    els.authRegPasswordConfirm.value = '';
    switchAuthTab(defaultTab);
    els.authModalOverlay.hidden = false;
    els.authModalOverlay.setAttribute('aria-hidden', 'false');
    setTimeout(() => {
      const target = defaultTab === 'register' ? els.authRegUsername : els.authLoginUsername;
      if (target) target.focus();
    }, 30);
  }

  function openChangePasswordModal() {
    if (!authUser) {
      openAuthModal('login');
      return;
    }
    closeSidebarUserMenu();
    clearAuthFormErrors();
    els.authGuestView.hidden = true;
    els.authChangePassForm.hidden = false;
    els.authModalTitle.textContent = 'Đổi mật khẩu';
    els.authChangePassUserLabel.textContent = authUser.displayName || authUser.username;
    els.authCurrentPassword.value = '';
    els.authNewPassword.value = '';
    els.authNewPasswordConfirm.value = '';
    els.authModalOverlay.hidden = false;
    els.authModalOverlay.setAttribute('aria-hidden', 'false');
    setTimeout(() => els.authCurrentPassword.focus(), 30);
  }

  function closeAuthModal() {
    if (!els.authModalOverlay) return;
    els.authModalOverlay.hidden = true;
    els.authModalOverlay.setAttribute('aria-hidden', 'true');
    // Clear password fields immediately on close so secrets never linger in DOM
    if (els.authLoginPassword) els.authLoginPassword.value = '';
    if (els.authRegPassword) els.authRegPassword.value = '';
    if (els.authRegPasswordConfirm) els.authRegPasswordConfirm.value = '';
    if (els.authCurrentPassword) els.authCurrentPassword.value = '';
    if (els.authNewPassword) els.authNewPassword.value = '';
    if (els.authNewPasswordConfirm) els.authNewPasswordConfirm.value = '';
  }

  /** Before register/login, detach any Web Push subscription still registered under legacy syncKey */
  async function detachLegacySyncKeyWebPushIfNeeded() {
    const oldSyncKey = (state && state.settings && typeof state.settings.syncKey === 'string')
      ? state.settings.syncKey.trim()
      : '';
    const wp = getWebPushSettings();
    if (oldSyncKey.length < 6 || !wp.enabled) return null;

    const localSub = await getLocalPushSubscription();
    if (localSub && localSub.endpoint) {
      await S.deleteWebPushSubscription(oldSyncKey, localSub.endpoint).catch(() => {});
      return { oldSyncKey, localSub };
    }
    return null;
  }

  async function restoreLegacySyncKeyWebPushIfNeeded(detached) {
    if (!detached || !detached.oldSyncKey || !detached.localSub) return;
    await S.saveWebPushSubscription(
      detached.oldSyncKey,
      typeof detached.localSub.toJSON === 'function' ? detached.localSub.toJSON() : detached.localSub
    ).catch(() => {});
  }

  async function rebindLocalWebPushToAccount() {
    const localSub = await getLocalPushSubscription();
    if (!localSub) return;
    await S.saveWebPushSubscription(
      '',
      typeof localSub.toJSON === 'function' ? localSub.toJSON() : localSub
    ).catch(() => {});
  }

  async function handleAuthRegisterSubmit(e) {
    e.preventDefault();
    clearAuthFormErrors();

    const displayName = els.authRegDisplayName.value.trim();
    const username = els.authRegUsername.value.trim();
    const password = els.authRegPassword.value;
    const confirmPass = els.authRegPasswordConfirm.value;

    if (username.length < 3 || username.length > 64) {
      showAuthFormError(els.authRegisterError, 'Tên đăng nhập hoặc email phải từ 3 đến 64 ký tự.');
      return;
    }
    if (password.length < 6) {
      showAuthFormError(els.authRegisterError, 'Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (password !== confirmPass) {
      showAuthFormError(els.authRegisterError, 'Mật khẩu nhập lại không khớp.');
      return;
    }

    const origText = els.authRegisterSubmitBtn.textContent;
    els.authRegisterSubmitBtn.disabled = true;
    els.authRegisterSubmitBtn.textContent = 'Đang tạo tài khoản...';

    const prevSyncKey = state.settings.syncKey;
    let authOk = false;
    const detachedLegacy = await detachLegacySyncKeyWebPushIfNeeded();
    try {
      const regRes = await S.authRegister(username, password, displayName);
      authOk = true;
      authUser = regRes.user;
      const hadWebPush = Boolean(getWebPushSettings().enabled);

      // Push current 365-day local schedule into the newly created account
      state.settings.syncKey = '';
      state.settings.autoSync = true;
      await S.saveStateAsync(state);
      await S.pushToCloud(state, '', true);

      startupCloudPullOk = true;
      cloudStatus.available = true;
      cloudStatus.cloudConfigured = true;
      cloudStatus.state = 'synced';
      cloudStatus.lastSyncedAt = Date.now();

      if (hadWebPush) {
        await rebindLocalWebPushToAccount();
        runSilentAutoWebPushSchedule();
      }

      closeAuthModal();
      renderAuthUI();
      renderSyncBadge();
      renderSyncModalSummary();
      updateNotifySidebarPill();
      showToast(`Đã tạo tài khoản ${authUser.displayName} và lưu lịch 365 ngày lên Cloud!`);
    } catch (err) {
      if (authOk) {
        await S.authLogout().catch(() => {});
        authUser = null;
        startupCloudPullOk = false;
        state.settings.syncKey = prevSyncKey;
        await S.saveStateAsync(state);
        renderAuthUI();
      }
      await restoreLegacySyncKeyWebPushIfNeeded(detachedLegacy);
      const baseMsg = err && err.message ? err.message : 'Không thể đăng ký tài khoản.';
      showAuthFormError(
        els.authRegisterError,
        authOk ? `${baseMsg} Tài khoản đã được tạo, hãy thử Đăng nhập lại.` : baseMsg
      );
    } finally {
      els.authRegisterSubmitBtn.disabled = false;
      els.authRegisterSubmitBtn.textContent = origText;
    }
  }

  async function handleAuthLoginSubmit(e) {
    e.preventDefault();
    clearAuthFormErrors();

    const username = els.authLoginUsername.value.trim();
    const password = els.authLoginPassword.value;

    if (username.length < 3 || password.length < 6) {
      showAuthFormError(els.authLoginError, 'Vui lòng nhập đầy đủ tên đăng nhập/email và mật khẩu (tối thiểu 6 ký tự).');
      return;
    }

    const origText = els.authLoginSubmitBtn.textContent;
    els.authLoginSubmitBtn.disabled = true;
    els.authLoginSubmitBtn.textContent = 'Đang đăng nhập...';

    const prevSyncKey = state.settings.syncKey;
    let authOk = false;
    const detachedLegacy = await detachLegacySyncKeyWebPushIfNeeded();
    try {
      const loginRes = await S.authLogin(username, password);
      authOk = true;
      const localHadWebPush = Boolean(getWebPushSettings().enabled);
      const localSubBeforeLogin = localHadWebPush ? await getLocalPushSubscription() : null;

      // Pull account schedule from Cloud before deciding whether to replace or upload
      const remote = await S.pullFromCloud('', true);

      if (remote.found && remote.state) {
        const accepted = window.confirm(
          'Tài khoản đã có lịch. Thay lịch trên máy này bằng lịch của tài khoản? (Nên Xuất JSON trước nếu máy này có lịch riêng cần giữ)'
        );
        if (!accepted) {
          await S.authLogout().catch(() => {});
          await restoreLegacySyncKeyWebPushIfNeeded(detachedLegacy);
          authUser = null;
          showToast('Đã hủy đăng nhập — giữ nguyên lịch trên máy này.');
          return;
        }
        authUser = loginRes.user;
        state = remote.state;
        state.settings.syncKey = '';
        state.settings.autoSync = true;
        if (localHadWebPush) {
          getWebPushSettings().enabled = true;
        }
        await S.saveStateAsync(state);
      } else {
        // Account has no Cloud schedule yet -> push current device's schedule up
        authUser = loginRes.user;
        state.settings.syncKey = '';
        state.settings.autoSync = true;
        await S.saveStateAsync(state);
        await S.pushToCloud(state, '', true);
      }

      startupCloudPullOk = true;
      cloudStatus.available = true;
      cloudStatus.cloudConfigured = true;
      cloudStatus.state = 'synced';
      cloudStatus.lastSyncedAt = Date.now();

      applyTheme();
      applySoundIcon();
      applyTimelineZoomUI();
      renderAll();
      renderAuthUI();
      renderSyncBadge();
      renderSyncModalSummary();
      updateNotifySidebarPill();

      if (localHadWebPush || (localSubBeforeLogin && getWebPushSettings().enabled)) {
        await rebindLocalWebPushToAccount();
        runSilentAutoWebPushSchedule();
      }

      closeAuthModal();
      showToast(`Chào mừng ${authUser.displayName}! Đã đồng bộ lịch 365 ngày.`);
    } catch (err) {
      if (authOk) {
        await S.authLogout().catch(() => {});
        authUser = null;
        startupCloudPullOk = false;
        state.settings.syncKey = prevSyncKey;
        await S.saveStateAsync(state);
        renderAuthUI();
      }
      await restoreLegacySyncKeyWebPushIfNeeded(detachedLegacy);
      showAuthFormError(els.authLoginError, err && err.message ? err.message : 'Đăng nhập thất bại.');
    } finally {
      els.authLoginSubmitBtn.disabled = false;
      els.authLoginSubmitBtn.textContent = origText;
    }
  }

  async function handleAuthChangePassSubmit(e) {
    e.preventDefault();
    clearAuthFormErrors();

    const curPass = els.authCurrentPassword.value;
    const newPass = els.authNewPassword.value;
    const confirmNew = els.authNewPasswordConfirm.value;

    if (curPass.length < 6 || newPass.length < 6) {
      showAuthFormError(els.authChangePassError, 'Mật khẩu hiện tại và mật khẩu mới phải tối thiểu 6 ký tự.');
      return;
    }
    if (newPass !== confirmNew) {
      showAuthFormError(els.authChangePassError, 'Mật khẩu mới nhập lại không khớp.');
      return;
    }

    const origText = els.authChangePassSubmitBtn.textContent;
    els.authChangePassSubmitBtn.disabled = true;
    els.authChangePassSubmitBtn.textContent = 'Đang lưu...';
    try {
      await S.authChangePassword(curPass, newPass);
      closeAuthModal();
      showToast('Đã đổi mật khẩu thành công!');
    } catch (err) {
      showAuthFormError(els.authChangePassError, err && err.message ? err.message : 'Không thể đổi mật khẩu.');
    } finally {
      els.authChangePassSubmitBtn.disabled = false;
      els.authChangePassSubmitBtn.textContent = origText;
    }
  }

  async function handleAuthLogout() {
    closeSidebarUserMenu();

    // Cancel any debounced cloud push so logout never triggers a POST /api/sync
    if (cloudSyncTimer) {
      clearTimeout(cloudSyncTimer);
      cloudSyncTimer = null;
    }

    // While session cookie is still present, remove this device's push subscription from account
    try {
      const localSub = await getLocalPushSubscription();
      if (localSub) {
        if (localSub.endpoint) {
          await S.deleteWebPushSubscription('', localSub.endpoint).catch(() => {});
        }
        await localSub.unsubscribe().catch(() => {});
      }
    } catch (_) {
      // Ignore push cleanup error so logout always completes
    }

    try {
      await S.authLogout();
    } catch (_) {
      getWebPushSettings().enabled = false;
      await S.saveStateAsync(state);
      showToast('Chưa đăng xuất được — kiểm tra mạng rồi thử lại.');
      renderAuthUI();
      return;
    }

    authUser = null;
    startupCloudPullOk = false;
    getWebPushSettings().enabled = false;
    await S.saveStateAsync(state);

    const shouldWipeLocal = window.confirm('Xoá lịch trên máy này? (lịch vẫn còn trong tài khoản)');
    if (shouldWipeLocal) {
      state = S.createDefaultState();
      lastUndoSnapshot = null;
      await S.saveStateAsync(state);
      applyTheme();
      applySoundIcon();
      applyTimelineZoomUI();
    }

    cloudStatus.state = 'local';
    cloudStatus.lastSyncedAt = null;
    closeSyncModal();
    renderAll();
    renderAuthUI();
    renderSyncBadge();
    renderSyncModalSummary();
    updateNotifySidebarPill();
    showToast(
      shouldWipeLocal
        ? 'Đã đăng xuất và đưa lịch trên máy về mặc định.'
        : 'Đã đăng xuất — giữ nguyên lịch trên máy này.'
    );
  }

  // =========================================================================
  // POMODORO ENGINE
  // =========================================================================
  function setPomoMode(mode, minutes) {
    stopPomoInterval();
    pomo.mode = mode;
    pomo.totalSeconds = minutes * 60;
    pomo.remainingSeconds = minutes * 60;
    pomo.running = false;

    document.querySelectorAll('.pomo-mode-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    renderPomoDisplay();
  }

  function stopPomoInterval() {
    if (pomo.intervalId) {
      clearInterval(pomo.intervalId);
      pomo.intervalId = null;
    }
  }

  function togglePomoStartPause() {
    if (pomo.running) {
      stopPomoInterval();
      pomo.running = false;
      renderPomoDisplay();
      return;
    }

    if (pomo.remainingSeconds <= 0) {
      pomo.remainingSeconds = pomo.totalSeconds;
    }

    pomo.running = true;
    renderPomoDisplay();

    pomo.intervalId = setInterval(() => {
      pomo.remainingSeconds -= 1;
      if (pomo.remainingSeconds <= 0) {
        pomo.remainingSeconds = 0;
        stopPomoInterval();
        pomo.running = false;
        handlePomoComplete();
      }
      renderPomoDisplay();
    }, 1000);
  }

  function handlePomoComplete() {
    U.playChime('pomo', state.settings.soundEnabled);
    const isFocus = pomo.mode === 'focus' || pomo.mode === 'deep';

    if (isFocus) {
      const minsEarned = Math.round(pomo.totalSeconds / 60);
      const todayKey = U.getTodayKey();
      const meta = S.getDayMeta(state, todayKey);
      meta.pomoSessions = (meta.pomoSessions || 0) + 1;
      meta.focusMinutes = (meta.focusMinutes || 0) + minsEarned;
      persist();
      renderSidebarMetrics();
      renderDailyReflection();
      pingPomodoroCompleteToIphone(true, minsEarned);
      showToast(`Hoàn thành phiên tập trung ${minsEarned} phút! Hãy nghỉ ngắn nhé.`);
    } else {
      pingPomodoroCompleteToIphone(false, 0);
      showToast('Hết giờ nghỉ giải lao — sẵn sàng quay lại làm việc!');
    }
  }

  // =========================================================================
  // DAILY REFLECTION AUTO-SAVE
  // =========================================================================
  function scheduleReflectionSave() {
    els.noteSaveIndicator.textContent = 'Đang lưu...';
    if (noteDebounceTimer) clearTimeout(noteDebounceTimer);
    noteDebounceTimer = setTimeout(() => {
      const meta = S.getDayMeta(state, selectedDate);
      meta.intention = els.dailyIntentionInput.value.trim();
      meta.reflection = els.dailyReflectionInput.value;
      persist();
      els.noteSaveIndicator.textContent = 'Đã lưu';
    }, 350);
  }

  // =========================================================================
  // TEMPLATES, ROLLOVER & ANALYTICS MODALS
  // =========================================================================
  function openTemplatesModal() {
    els.templateTargetDate.textContent = U.formatShortDate(selectedDate);
    els.templateGrid.innerHTML = S.DAILY_TEMPLATES.map(tpl => `
      <div class="template-card">
        <div class="template-card-title">${U.escapeHtml(tpl.title)}</div>
        <div class="template-card-desc">${U.escapeHtml(tpl.desc)}</div>
        <div class="template-card-preview">
          ${tpl.items.slice(0, 3).map(it => `<span>${it.startTime} • ${U.escapeHtml(it.title.slice(0, 26))}${it.title.length > 26 ? '…' : ''}</span>`).join('')}
          <span>+ ${Math.max(0, tpl.items.length - 3)} khung giờ khác</span>
        </div>
        <button type="button" class="btn-primary sm" data-apply-template="${tpl.id}">Áp dụng mẫu này</button>
      </div>
    `).join('');

    els.templatesModalOverlay.hidden = false;
    els.templatesModalOverlay.setAttribute('aria-hidden', 'false');
  }

  function closeTemplatesModal() {
    els.templatesModalOverlay.hidden = true;
    els.templatesModalOverlay.setAttribute('aria-hidden', 'true');
  }

  function applyTemplate(templateId) {
    const tpl = S.DAILY_TEMPLATES.find(t => t.id === templateId);
    if (!tpl) return;

    const list = [...getTasksForDate(selectedDate)];
    const existingTitles = new Set(list.map(t => t.title.toLowerCase()));
    let added = 0;

    tpl.items.forEach((item, idx) => {
      if (existingTitles.has(item.title.toLowerCase())) return;
      list.push({
        id: U.generateId('t'),
        seriesId: item.seriesId || U.generateId('s'),
        date: selectedDate,
        title: item.title,
        category: item.category,
        startTime: item.startTime,
        duration: item.duration,
        priority: item.priority,
        completed: false,
        highlight: Boolean(item.highlight),
        notes: '',
        createdAt: Date.now() + idx
      });
      added++;
    });

    S.setTasksForDate(state, selectedDate, list);
    persist();
    closeTemplatesModal();
    renderAll();

    if (added > 0) {
      showToast(`Đã thêm ${added} khung giờ từ mẫu "${tpl.title}"`);
      runSilentAutoWebPushSchedule();
      // Propose propagating the entire newly applied day schedule to following days!
      openPropagatePromptAfterDayChange(`Bạn vừa áp dụng mẫu "${tpl.title}" cho ngày ${U.formatShortDate(selectedDate)}.`);
    } else {
      showToast('Các khung giờ trong mẫu này đã có trong ngày.');
    }
  }

  function openPropagatePromptAfterDayChange(prefixText) {
    const dayTasks = getTasksForDate(selectedDate);
    if (dayTasks.length === 0) return;
    // Reuse proposal banner in full-day mode via opening the propagate modal cleanly on click
    const allCount = getFutureDatesForScope(selectedDate, 'all-following').length;
    const wdCount = getFutureDatesForScope(selectedDate, 'same-weekday').length;
    activeProposal = {
      type: 'full-day',
      date: selectedDate,
      message: `${prefixText} Bạn muốn áp dụng toàn bộ lịch ngày này cho các ngày tiếp theo?`
    };
    els.proposalText.textContent = activeProposal.message;
    els.proposalApplyAllBtn.textContent = `Áp dụng cả ngày cho ${allCount} ngày sau`;
    els.proposalApplyWeekdayBtn.textContent = `Chỉ các ${U.getWeekdayFull(selectedDate)} tới (${wdCount})`;
    els.proposalBanner.hidden = false;
    resetProposalAutoHide();
  }

  function rolloverUnfinishedFromPreviousDay() {
    const prevDate = U.addDays(selectedDate, -1);
    const prevUnfinished = getTasksForDate(prevDate).filter(t => !t.completed);
    if (prevUnfinished.length === 0) {
      showToast(`Ngày ${U.formatShortDate(prevDate)} không còn việc nào dang dở!`);
      return;
    }

    const list = [...getTasksForDate(selectedDate)];
    const existingTitles = new Set(list.map(t => t.title.toLowerCase()));
    let moved = 0;

    prevUnfinished.forEach((t, idx) => {
      if (existingTitles.has(t.title.toLowerCase())) return;
      list.push({
        id: U.generateId('t'),
        seriesId: t.seriesId || null,
        date: selectedDate,
        title: t.title,
        category: t.category,
        startTime: t.startTime,
        duration: t.duration,
        priority: t.priority,
        completed: false,
        highlight: t.highlight,
        notes: t.notes,
        createdAt: Date.now() + idx
      });
      moved++;
    });

    S.setTasksForDate(state, selectedDate, list);
    persist();
    renderAll();
    showToast(moved > 0 ? `Đã chuyển ${moved} việc chưa xong từ ${U.formatShortDate(prevDate)}` : 'Các việc dang dở hôm qua đã có trong ngày này.');
    if (moved > 0) runSilentAutoWebPushSchedule();
  }

  function copyYesterdaySchedule() {
    const prevDate = U.addDays(selectedDate, -1);
    const prevTasks = getTasksForDate(prevDate);
    if (prevTasks.length === 0) {
      showToast(`Ngày ${U.formatShortDate(prevDate)} chưa có công việc nào để sao chép.`);
      return;
    }
    const list = [...getTasksForDate(selectedDate)];
    const existingTitles = new Set(list.map(t => t.title.toLowerCase()));
    let copied = 0;
    prevTasks.forEach((t, idx) => {
      if (existingTitles.has(t.title.toLowerCase())) return;
      list.push({
        id: U.generateId('t'),
        seriesId: t.seriesId || null,
        date: selectedDate,
        title: t.title,
        category: t.category,
        startTime: t.startTime,
        duration: t.duration,
        priority: t.priority,
        completed: false,
        highlight: t.highlight,
        notes: t.notes,
        createdAt: Date.now() + idx
      });
      copied++;
    });
    S.setTasksForDate(state, selectedDate, list);
    persist();
    closeTemplatesModal();
    renderAll();
    showToast(copied > 0 ? `Đã sao chép ${copied} công việc từ hôm qua` : 'Toàn bộ việc hôm qua đã có trong ngày này.');
    if (copied > 0) runSilentAutoWebPushSchedule();
  }

  function clearSelectedDayTasks() {
    const dayTasks = getTasksForDate(selectedDate);
    if (dayTasks.length === 0) {
      showToast('Ngày này hiện không có công việc nào.');
      return;
    }
    const confirmed = window.confirm(`Xóa toàn bộ ${dayTasks.length} công việc của ngày ${U.formatShortDate(selectedDate)}?`);
    if (!confirmed) return;
    pushUndoSnapshot();
    S.setTasksForDate(state, selectedDate, []);
    persist();
    closeTemplatesModal();
    renderAll();
    showToast('Đã xóa toàn bộ công việc trong ngày', { undo: true });
    if (getWebPushSettings().enabled) flushCloudPushNow();
  }

  function openAnalyticsModal() {
    const weekKeys = U.getWeekDateKeys(selectedDate);
    const today = U.getTodayKey();

    let weekTotalTasks = 0;
    let weekDoneTasks = 0;
    let weekPlannedMins = 0;
    let weekFocusMins = 0;
    let weekPomos = 0;
    const catMins = {};
    S.CATEGORIES.forEach(c => { catMins[c.id] = 0; });

    const dailyStats = weekKeys.map(key => {
      const tasks = getTasksForDate(key);
      const total = tasks.length;
      const done = tasks.filter(t => t.completed).length;
      const mins = tasks.reduce((s, t) => s + (Number(t.duration) || 30), 0);
      const meta = state.days[key] || { focusMinutes: 0, pomoSessions: 0 };

      weekTotalTasks += total;
      weekDoneTasks += done;
      weekPlannedMins += mins;
      weekFocusMins += meta.focusMinutes || 0;
      weekPomos += meta.pomoSessions || 0;

      tasks.forEach(t => {
        if (catMins[t.category] != null) catMins[t.category] += Number(t.duration) || 30;
      });

      return { key, total, done, mins };
    });

    const completionRate = weekTotalTasks > 0 ? Math.round((weekDoneTasks / weekTotalTasks) * 100) : 0;
    const maxTasksInDay = Math.max(4, ...dailyStats.map(d => d.total));
    const maxCatMins = Math.max(60, ...Object.values(catMins));
    const rangeLabel = `${U.formatShortDate(weekKeys[0])} – ${U.formatShortDate(weekKeys[6])}`;

    els.analyticsContent.innerHTML = `
      <p class="modal-desc">Tổng quan hiệu suất tuần <strong>${rangeLabel}</strong></p>
      <div class="stats-kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Tỷ lệ hoàn thành</div>
          <div class="kpi-value">${completionRate}%</div>
          <div class="kpi-sub">${weekDoneTasks} / ${weekTotalTasks} công việc</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Thời gian lên kế hoạch</div>
          <div class="kpi-value">${U.formatDurationCompact(weekPlannedMins)}</div>
          <div class="kpi-sub">Trung bình ${U.formatDurationCompact(Math.round(weekPlannedMins / 7))}/ngày</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Tập trung Pomodoro</div>
          <div class="kpi-value">${weekFocusMins}p</div>
          <div class="kpi-sub">${weekPomos} phiên đã hoàn thành</div>
        </div>
      </div>

      <div class="chart-card">
        <div class="chart-title">Công việc hoàn thành từng ngày trong tuần</div>
        <div class="weekly-bars">
          ${dailyStats.map(d => {
            const totalH = Math.round((d.total / maxTasksInDay) * 100);
            const dt = U.parseDateKey(d.key);
            return `
              <div class="weekly-bar-col">
                <span class="weekly-bar-val">${d.done}/${d.total}</span>
                <div class="weekly-bar-track" title="${U.formatShortDate(d.key)}: ${d.done}/${d.total} hoàn thành">
                  <div class="weekly-bar-fill" style="height:${totalH}%;opacity:0.25;position:absolute;bottom:0;left:0;right:0"></div>
                  <div class="weekly-bar-fill is-done-fill" style="height:${Math.round((d.done / maxTasksInDay) * 100)}%;position:relative;z-index:1"></div>
                </div>
                <span class="weekly-bar-day ${d.key === today ? 'is-today' : ''}">${U.getWeekdayShort(d.key)} ${dt.getDate()}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="chart-card">
        <div class="chart-title">Phân bổ thời gian theo danh mục</div>
        <div class="cat-breakdown-list">
          ${S.CATEGORIES.map(c => {
            const mins = catMins[c.id] || 0;
            const pct = Math.round((mins / maxCatMins) * 100);
            return `
              <div class="cat-breakdown-row">
                <span class="legend-item">
                  <span class="cat-swatch" style="background:${c.color}"></span>
                  <span>${U.escapeHtml(c.name)}</span>
                </span>
                <div class="cat-breakdown-bar-bg">
                  <div class="cat-breakdown-bar-fill" style="width:${pct}%;background:${c.color}"></div>
                </div>
                <span class="cat-breakdown-hours">${mins > 0 ? U.formatDurationCompact(mins) : '0p'}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    els.analyticsModalOverlay.hidden = false;
    els.analyticsModalOverlay.setAttribute('aria-hidden', 'false');
  }

  function closeAnalyticsModal() {
    els.analyticsModalOverlay.hidden = true;
    els.analyticsModalOverlay.setAttribute('aria-hidden', 'true');
  }

  // =========================================================================
  // EXPORT / IMPORT JSON BACKUP (FULL 365 DAYS)
  // =========================================================================
  function exportDataAsJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nhip-ngay-365-backup-${U.getTodayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Đã xuất file sao lưu toàn bộ 365 ngày (JSON)');
  }

  function handleImportFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const clean = S.normalizeState(parsed);
        if (!clean) {
          showToast('File JSON không đúng định dạng của Nhịp Ngày.');
          return;
        }
        pushUndoSnapshot();
        state = clean;
        persist();
        applyTheme();
        applySoundIcon();
        applyTimelineZoomUI();
        renderAll();
        const stats = S.computeStorageStats(state);
        showToast(`Đã khôi phục ${stats.totalTasks} công việc (${stats.totalDaysWithTasks} ngày)!`, { undo: true });
      } catch (_) {
        showToast('Không thể đọc file JSON. Vui lòng kiểm tra lại.');
      } finally {
        els.importFileInput.value = '';
      }
    };
    reader.readAsText(file);
  }

  // =========================================================================
  // MOBILE SIDEBAR & TABS
  // =========================================================================
  function openMobileSidebar() {
    els.sidebar.classList.add('open');
    els.sidebarBackdrop.classList.add('open');
  }

  function closeMobileSidebar() {
    els.sidebar.classList.remove('open');
    els.sidebarBackdrop.classList.remove('open');
  }

  function switchMobileTab(paneName) {
    document.querySelectorAll('.mobile-tab').forEach(tab => {
      const active = tab.dataset.pane === paneName;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('[data-pane-content]').forEach(panel => {
      panel.classList.toggle('active-pane', panel.dataset.paneContent === paneName);
    });
  }

  // =========================================================================
  // EVENT BINDINGS
  // =========================================================================
  function bindEvents() {
    els.openSidebarBtn.addEventListener('click', openMobileSidebar);
    els.closeSidebarBtn.addEventListener('click', closeMobileSidebar);
    els.sidebarBackdrop.addEventListener('click', closeMobileSidebar);

    els.prevMonthBtn.addEventListener('click', () => {
      calViewMonth -= 1;
      if (calViewMonth < 0) { calViewMonth = 11; calViewYear -= 1; }
      renderMiniCalendar();
    });
    els.nextMonthBtn.addEventListener('click', () => {
      calViewMonth += 1;
      if (calViewMonth > 11) { calViewMonth = 0; calViewYear += 1; }
      renderMiniCalendar();
    });
    els.miniCalGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cal-date]');
      if (btn) selectDate(btn.dataset.calDate);
    });

    els.categoryFilterList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      categoryFilter = btn.dataset.cat;
      renderSidebarMetrics();
      renderTimelineBlocks();
      renderTaskList();
    });

    els.prevDayBtn.addEventListener('click', () => selectDate(U.addDays(selectedDate, -1)));
    els.nextDayBtn.addEventListener('click', () => selectDate(U.addDays(selectedDate, 1)));
    els.goTodayBtn.addEventListener('click', () => {
      selectDate(U.getTodayKey());
      scrollToCurrentOrMorning();
    });

    els.weekStrip.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-date]');
      if (pill) selectDate(pill.dataset.date);
    });

    els.themeToggleBtn.addEventListener('click', () => {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      persist();
      applyTheme();
      renderTimelineBlocks();
    });

    els.soundToggleBtn.addEventListener('click', () => {
      state.settings.soundEnabled = state.settings.soundEnabled === false;
      persist();
      applySoundIcon();
      showToast(state.settings.soundEnabled ? 'Đã bật âm báo' : 'Đã tắt âm báo');
    });

    els.topbarNotifyBtn.addEventListener('click', openNotifyModal);
    els.topbarSleepBtn.addEventListener('click', openSleepModal);
    els.topbarPropagateBtn.addEventListener('click', openPropagateModal);
    els.newTaskBtn.addEventListener('click', () => openTaskModal());

    els.timelineZoomOutBtn.addEventListener('click', () => stepTimelineZoom(-1));
    els.timelineZoomInBtn.addEventListener('click', () => stepTimelineZoom(1));

    els.scrollToNowBtn.addEventListener('click', () => {
      if (selectedDate !== U.getTodayKey()) {
        selectDate(U.getTodayKey());
      }
      scrollToCurrentOrMorning(true);
    });

    els.quickAddForm.addEventListener('submit', handleQuickAdd);

    els.taskStatusFilter.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      statusFilter = btn.dataset.filter;
      els.taskStatusFilter.querySelectorAll('.seg-btn').forEach(b => {
        b.classList.toggle('active', b === btn);
      });
      renderTaskList();
    });

    els.taskSearchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderTaskList();
    });

    els.taskSortSelect.addEventListener('change', (e) => {
      sortBy = e.target.value;
      renderTaskList();
    });

    els.taskListContainer.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      const taskId = target.dataset.taskId;
      if (action === 'toggle-done') {
        toggleTaskDone(taskId);
      } else if (action === 'edit-task') {
        const found = findTaskById(taskId);
        if (found) openTaskModal({ task: found.task });
      } else if (action === 'delete-task') {
        deleteTask(taskId);
      } else if (action === 'focus-task') {
        focusTaskInPomodoro(taskId);
      }
    });

    // Task Modal events
    els.taskScheduledCheck.addEventListener('change', () => {
      syncTimeFieldsVisibility();
      updateTaskTimeSpanHint();
    });
    els.taskStartInput.addEventListener('input', handleTaskStartInputChange);
    els.taskEndInput.addEventListener('input', handleTaskEndInputChange);
    els.taskQuickDurationChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.quick-dur-chip');
      if (chip) applyQuickDurationOffset(chip.dataset.mins);
    });
    els.taskCategoryInput.addEventListener('change', updateTaskTimeSpanHint);
    els.taskTitleInput.addEventListener('input', updateTaskTimeSpanHint);
    els.taskScopeSelect.addEventListener('change', syncSliderFromScopeSelect);
    els.taskDateInput.addEventListener('change', updateTaskScopeHint);
    els.taskWeekIntervalSlider.addEventListener('input', (e) => handleTaskWeekIntervalChanged(e.target.value));
    els.taskWeekIntervalNumber.addEventListener('change', (e) => handleTaskWeekIntervalChanged(e.target.value));
    els.taskWeekIntervalChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.habit-chip');
      if (chip) handleTaskWeekIntervalChanged(chip.dataset.weeks);
    });
    els.taskHabitDaysSlider.addEventListener('input', (e) => handleHabitSliderChanged(e.target.value));
    els.taskHabitDaysNumber.addEventListener('change', (e) => handleHabitSliderChanged(e.target.value));
    els.taskHabitMilestones.addEventListener('click', (e) => {
      const chip = e.target.closest('.habit-chip');
      if (chip) handleHabitSliderChanged(chip.dataset.days);
    });
    els.taskForm.addEventListener('submit', handleTaskFormSubmit);
    els.closeTaskModalBtn.addEventListener('click', closeTaskModal);
    els.cancelTaskModalBtn.addEventListener('click', closeTaskModal);
    els.deleteTaskBtn.addEventListener('click', () => {
      const id = els.taskIdInput.value;
      if (id) {
        closeTaskModal();
        deleteTask(id);
      }
    });
    els.taskModalOverlay.addEventListener('click', (e) => {
      if (e.target === els.taskModalOverlay) closeTaskModal();
    });

    // Floating Smart Proposal Banner events
    els.proposalBanner.addEventListener('mouseenter', () => { proposalHovered = true; });
    els.proposalBanner.addEventListener('mouseleave', () => {
      proposalHovered = false;
      resetProposalAutoHide();
    });
    els.proposalApplyAllBtn.addEventListener('click', () => {
      if (activeProposal && activeProposal.type === 'full-day') {
        const date = activeProposal.date;
        hideProposalBanner();
        const count = propagateFullDaySchedule(date, 'all-following', S.getPropagationEndDate(state, date), 'overwrite');
        renderAll();
        showToast(`Đã áp dụng toàn bộ lịch ngày ${U.formatShortDate(date)} cho ${count} ngày tiếp theo!`, { undo: true });
        runSilentAutoWebPushSchedule();
      } else {
        executeProposal('all-following');
      }
    });
    els.proposalApplyWeekdayBtn.addEventListener('click', () => {
      if (activeProposal && activeProposal.type === 'full-day') {
        const date = activeProposal.date;
        hideProposalBanner();
        const count = propagateFullDaySchedule(date, 'same-weekday', S.getPropagationEndDate(state, date), 'overwrite');
        renderAll();
        showToast(`Đã áp dụng lịch ngày này cho ${count} ngày ${U.getWeekdayFull(date)} tiếp theo!`, { undo: true });
        runSilentAutoWebPushSchedule();
      } else {
        executeProposal('same-weekday');
      }
    });
    els.proposalOpenFullDayBtn.addEventListener('click', openPropagateModal);
    els.proposalDismissBtn.addEventListener('click', hideProposalBanner);

    // PWA Install Guide & Button events
    if (els.installAppBtn) {
      els.installAppBtn.addEventListener('click', handleInstallAppClick);
    }
    if (els.closeInstallGuideModalBtn) {
      els.closeInstallGuideModalBtn.addEventListener('click', closeInstallGuideModal);
    }
    if (els.gotItInstallGuideBtn) {
      els.gotItInstallGuideBtn.addEventListener('click', closeInstallGuideModal);
    }
    if (els.installGuideModalOverlay) {
      els.installGuideModalOverlay.addEventListener('click', (e) => {
        if (e.target === els.installGuideModalOverlay) closeInstallGuideModal();
      });
    }

    // iPhone Notification Modal (Web Push + ntfy) events
    els.openNotifyModalBtn.addEventListener('click', () => {
      closeMobileSidebar();
      openNotifyModal();
    });
    els.closeNotifyModalBtn.addEventListener('click', closeNotifyModal);
    els.notifyModalOverlay.addEventListener('click', (e) => {
      if (e.target === els.notifyModalOverlay) closeNotifyModal();
    });
    els.webPushEnableBtn.addEventListener('click', handleEnableWebPushClick);
    els.webPushTestBtn.addEventListener('click', handleWebPushTestClick);
    els.webPushDisableBtn.addEventListener('click', handleWebPushDisableClick);
    els.webPushLeadSelect.addEventListener('change', handleWebPushLeadChange);
    els.ntfyGenerateTopicBtn.addEventListener('click', generateRandomNtfyTopic);
    els.ntfyCopyTopicBtn.addEventListener('click', copyNtfyTopic);
    els.ntfyLeadSelect.addEventListener('change', renderNotifyPreviewList);
    els.ntfyRangeSelect.addEventListener('change', () => {
      renderAutoDailyBanner();
      renderNotifyPreviewList();
    });
    els.ntfyTestBtn.addEventListener('click', handleSendNtfyTest);
    els.ntfySaveOnlyBtn.addEventListener('click', () => saveNtfySettingsFromModal(false));
    els.ntfyScheduleAllBtn.addEventListener('click', handleScheduleAllToIphone);

    // Sleep Schedule Modal events
    els.openSleepModalBtn.addEventListener('click', () => {
      closeMobileSidebar();
      openSleepModal();
    });
    els.closeSleepModalBtn.addEventListener('click', closeSleepModal);
    els.cancelSleepModalBtn.addEventListener('click', closeSleepModal);
    els.sleepModalOverlay.addEventListener('click', (e) => {
      if (e.target === els.sleepModalOverlay) closeSleepModal();
    });
    els.sleepPresets.addEventListener('click', (e) => {
      const btn = e.target.closest('.sleep-preset-btn');
      if (!btn) return;
      els.sleepDurationSelect.value = btn.dataset.mins;
      syncSleepPresetActive();
      updateSleepPreview();
    });
    els.sleepBedtimeInput.addEventListener('input', updateSleepPreview);
    els.sleepDurationSelect.addEventListener('change', () => {
      syncSleepPresetActive();
      updateSleepPreview();
    });
    els.sleepScopeSelect.addEventListener('change', updateSleepScopeHint);
    els.sleepForm.addEventListener('submit', handleSleepFormSubmit);
    els.deleteSleepBtn.addEventListener('click', handleDeleteSleepFromModal);

    // Full-Day Propagate Modal events
    els.openPropagateBtn.addEventListener('click', () => {
      closeMobileSidebar();
      openPropagateModal();
    });
    els.closePropagateModalBtn.addEventListener('click', closePropagateModal);
    els.cancelPropagateModalBtn.addEventListener('click', closePropagateModal);
    els.propagateModalOverlay.addEventListener('click', (e) => {
      if (e.target === els.propagateModalOverlay) closePropagateModal();
    });
    els.propagateScopeSelect.addEventListener('change', updatePropagatePreview);
    els.propagateEndDateInput.addEventListener('change', updatePropagatePreview);
    els.propagateWeekIntervalSlider.addEventListener('input', (e) => {
      setPropagateWeekIntervalValue(e.target.value);
      updatePropagatePreview();
    });
    els.propagateWeekIntervalNumber.addEventListener('change', (e) => {
      setPropagateWeekIntervalValue(e.target.value);
      updatePropagatePreview();
    });
    els.propagateWeekIntervalChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.habit-chip');
      if (chip) {
        setPropagateWeekIntervalValue(chip.dataset.weeks);
        updatePropagatePreview();
      }
    });
    els.propagateForm.addEventListener('submit', handlePropagateFormSubmit);

    // 365-Day Year Overview Modal events
    els.openYearMapBtn.addEventListener('click', () => {
      closeMobileSidebar();
      openYearMapModal();
    });
    els.closeYearMapModalBtn.addEventListener('click', closeYearMapModal);
    els.yearMapModalOverlay.addEventListener('click', (e) => {
      if (e.target === els.yearMapModalOverlay) closeYearMapModal();
    });
    els.cycleStartDateInput.addEventListener('change', (e) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
        state.planCycle.startDate = e.target.value;
        persist();
        renderYearMapContent();
        showToast(`Đã đặt ngày bắt đầu chu kỳ 365 ngày là ${U.formatShortDate(e.target.value)}`);
      }
    });
    els.fillYearFromCurrentBtn.addEventListener('click', () => {
      closeYearMapModal();
      openPropagateModal();
    });
    els.yearMonthsGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-year-date]');
      if (!btn) return;
      closeYearMapModal();
      selectDate(btn.dataset.yearDate);
    });

    // Account Sidebar & Auth Modal events
    if (els.sidebarLoginBtn) {
      els.sidebarLoginBtn.addEventListener('click', () => {
        closeMobileSidebar();
        openAuthModal('login');
      });
    }
    if (els.sidebarUserMenuBtn) {
      els.sidebarUserMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextOpen = els.sidebarUserMenu.hidden;
        els.sidebarUserMenu.hidden = !nextOpen;
        els.sidebarUserMenuBtn.setAttribute('aria-expanded', String(nextOpen));
      });
    }
    if (els.userMenuChangePassBtn) {
      els.userMenuChangePassBtn.addEventListener('click', () => {
        closeMobileSidebar();
        openChangePasswordModal();
      });
    }
    if (els.userMenuLogoutBtn) {
      els.userMenuLogoutBtn.addEventListener('click', () => {
        closeMobileSidebar();
        handleAuthLogout();
      });
    }
    document.addEventListener('click', (e) => {
      if (els.sidebarUserCard && !els.sidebarUserCard.contains(e.target)) {
        closeSidebarUserMenu();
      }
    });
    if (els.closeAuthModalBtn) {
      els.closeAuthModalBtn.addEventListener('click', closeAuthModal);
    }
    if (els.cancelChangePassBtn) {
      els.cancelChangePassBtn.addEventListener('click', closeAuthModal);
    }
    if (els.authModalOverlay) {
      els.authModalOverlay.addEventListener('click', (e) => {
        if (e.target === els.authModalOverlay) closeAuthModal();
      });
    }
    if (els.authTabLoginBtn) {
      els.authTabLoginBtn.addEventListener('click', () => switchAuthTab('login'));
    }
    if (els.authTabRegisterBtn) {
      els.authTabRegisterBtn.addEventListener('click', () => switchAuthTab('register'));
    }
    if (els.authLoginForm) {
      els.authLoginForm.addEventListener('submit', handleAuthLoginSubmit);
    }
    if (els.authRegisterForm) {
      els.authRegisterForm.addEventListener('submit', handleAuthRegisterSubmit);
    }
    if (els.authChangePassForm) {
      els.authChangePassForm.addEventListener('submit', handleAuthChangePassSubmit);
    }

    // Storage & Vercel Cloud Sync Modal events
    els.openSyncModalBtn.addEventListener('click', () => {
      closeMobileSidebar();
      openSyncModal();
    });
    els.closeSyncModalBtn.addEventListener('click', closeSyncModal);
    els.syncModalOverlay.addEventListener('click', (e) => {
      if (e.target === els.syncModalOverlay) closeSyncModal();
    });
    if (els.syncOpenLoginBtn) {
      els.syncOpenLoginBtn.addEventListener('click', () => {
        closeSyncModal();
        openAuthModal('login');
      });
    }
    if (els.syncOpenRegisterBtn) {
      els.syncOpenRegisterBtn.addEventListener('click', () => {
        closeSyncModal();
        openAuthModal('register');
      });
    }
    if (els.accountCloudPushBtn) {
      els.accountCloudPushBtn.addEventListener('click', handleManualCloudPush);
    }
    if (els.accountCloudPullBtn) {
      els.accountCloudPullBtn.addEventListener('click', handleManualCloudPull);
    }
    if (els.syncChangePassBtn) {
      els.syncChangePassBtn.addEventListener('click', () => {
        closeSyncModal();
        openChangePasswordModal();
      });
    }
    if (els.syncLogoutBtn) {
      els.syncLogoutBtn.addEventListener('click', handleAuthLogout);
    }
    els.saveSyncKeyBtn.addEventListener('click', handleSaveSyncSettings);
    els.cloudPushBtn.addEventListener('click', handleManualCloudPush);
    els.cloudPullBtn.addEventListener('click', handleManualCloudPull);

    // Pomodoro events
    document.querySelectorAll('.pomo-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        setPomoMode(btn.dataset.mode, Number(btn.dataset.minutes));
      });
    });
    els.pomoStartPauseBtn.addEventListener('click', togglePomoStartPause);
    els.pomoResetBtn.addEventListener('click', () => {
      stopPomoInterval();
      pomo.running = false;
      pomo.remainingSeconds = pomo.totalSeconds;
      renderPomoDisplay();
    });
    els.pomoTaskSelect.addEventListener('change', (e) => {
      pomo.linkedTaskId = e.target.value;
    });

    // Daily Reflection events
    els.moodButtons.addEventListener('click', (e) => {
      const btn = e.target.closest('.mood-btn');
      if (!btn) return;
      const meta = S.getDayMeta(state, selectedDate);
      const val = Number(btn.dataset.mood);
      meta.mood = meta.mood === val ? 0 : val;
      persist();
      renderDailyReflection();
    });
    els.dailyIntentionInput.addEventListener('input', scheduleReflectionSave);
    els.dailyReflectionInput.addEventListener('input', scheduleReflectionSave);

    // Templates, Rollover, Analytics, Export/Import
    els.openTemplatesBtn.addEventListener('click', () => {
      closeMobileSidebar();
      openTemplatesModal();
    });
    els.closeTemplatesModalBtn.addEventListener('click', closeTemplatesModal);
    els.templatesModalOverlay.addEventListener('click', (e) => {
      if (e.target === els.templatesModalOverlay) closeTemplatesModal();
    });
    els.templateGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-apply-template]');
      if (btn) applyTemplate(btn.dataset.applyTemplate);
    });
    els.copyYesterdayScheduleBtn.addEventListener('click', copyYesterdaySchedule);
    els.clearDayTasksBtn.addEventListener('click', clearSelectedDayTasks);

    els.rolloverBtn.addEventListener('click', () => {
      closeMobileSidebar();
      rolloverUnfinishedFromPreviousDay();
    });

    els.openAnalyticsBtn.addEventListener('click', () => {
      closeMobileSidebar();
      openAnalyticsModal();
    });
    els.closeAnalyticsModalBtn.addEventListener('click', closeAnalyticsModal);
    els.analyticsModalOverlay.addEventListener('click', (e) => {
      if (e.target === els.analyticsModalOverlay) closeAnalyticsModal();
    });

    els.exportDataBtn.addEventListener('click', exportDataAsJson);
    els.importDataBtn.addEventListener('click', () => els.importFileInput.click());
    els.importFileInput.addEventListener('change', handleImportFile);

    document.querySelectorAll('.mobile-tab').forEach(tab => {
      tab.addEventListener('click', () => switchMobileTab(tab.dataset.pane));
    });

    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        closeTaskModal();
        closeNotifyModal();
        closeInstallGuideModal();
        closeAuthModal();
        closeSidebarUserMenu();
        closeSleepModal();
        closeTemplatesModal();
        closeAnalyticsModal();
        closePropagateModal();
        closeYearMapModal();
        closeSyncModal();
        closeMobileSidebar();
        hideProposalBanner();
        return;
      }

      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;

      const anyModalOpen =
        !els.taskModalOverlay.hidden ||
        !els.notifyModalOverlay.hidden ||
        !els.installGuideModalOverlay.hidden ||
        !els.authModalOverlay.hidden ||
        !els.sleepModalOverlay.hidden ||
        !els.templatesModalOverlay.hidden ||
        !els.analyticsModalOverlay.hidden ||
        !els.propagateModalOverlay.hidden ||
        !els.yearMapModalOverlay.hidden ||
        !els.syncModalOverlay.hidden;
      if (anyModalOpen) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        openTaskModal();
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        selectDate(U.getTodayKey());
        scrollToCurrentOrMorning();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        selectDate(U.addDays(selectedDate, -1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        selectDate(U.addDays(selectedDate, 1));
      }
    });
  }

  // =========================================================================
  // INITIALIZATION
  // =========================================================================
  async function init() {
    registerServiceWorker();
    setupPwaInstallListeners();
    populateCategorySelect();
    setupTimelineInteractions();
    bindEvents();

    state = await S.loadStateAsync();
    applyTheme();
    applySoundIcon();
    applyTimelineZoomUI();
    renderAll();
    renderPomoDisplay();

    requestAnimationFrame(() => scrollToCurrentOrMorning());
    setInterval(updateNowIndicator, 20000);

    // Probe optional Vercel Cloud Sync endpoint & current account session before auto-pull
    const [res, me] = await Promise.all([
      S.checkCloudStatus(),
      S.authGetMe()
    ]);
    cloudStatus.checked = true;
    cloudStatus.available = res.available;
    cloudStatus.cloudConfigured = res.cloudConfigured;
    cloudStatus.provider = res.provider || 'none';

    if (me.authenticated && me.user) {
      authUser = me.user;
      state.settings.autoSync = true;
    } else {
      authUser = null;
    }

    renderAuthUI();
    renderSyncBadge();
    updateNotifySidebarPill();

    // Auto-pull newer cloud snapshot on startup if logged in or legacy Cloud Sync enabled
    if (cloudStatus.cloudConfigured && hasCloudIdentity() && isAutoSyncEffective()) {
      try {
        const useAccount = Boolean(authUser);
        const remote = await S.pullFromCloud(getActiveSyncKey(), useAccount);
        if (remote.found && remote.state && remote.state.updatedAt > (state.updatedAt || 0)) {
          const keepKey = useAccount ? '' : state.settings.syncKey;
          const keepAuto = useAccount ? true : state.settings.autoSync;
          state = remote.state;
          state.settings.syncKey = keepKey;
          state.settings.autoSync = keepAuto;
          await S.saveStateAsync(state);
          applyTheme();
          applySoundIcon();
          applyTimelineZoomUI();
          renderAll();
          updateNotifySidebarPill();
          showToast('Đã tự động đồng bộ bản lịch mới nhất từ Cloud Vercel.');
        }
        startupCloudPullOk = true;
        cloudStatus.state = 'synced';
        cloudStatus.lastSyncedAt = Date.now();
        renderSyncBadge();
      } catch (_) {
        startupCloudPullOk = false;
        cloudStatus.state = 'error';
        renderSyncBadge();
      }
    }

    // Automatically queue today's & tomorrow's reminders whenever Auto-Daily / Web Push is enabled
    runSilentAutoDailySchedule();
    runSilentAutoWebPushSchedule();
  }

  init();
})(window);
