'use strict';

const STORAGE_KEY = 'daishu_fitness_v1';
const IDB_NAME = 'daishu_fitness_db';
const IDB_STORE = 'kv';
const IDB_KEY = 'state_v1';

const ICONS = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v4.5l3 2"/></svg>',
  plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  log: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="16" rx="3"/><path d="M3.5 9.5h17M8 2.5v4M16 2.5v4M9 14.5l2 2 4-4"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 010 7"/><path d="M18.5 5.5a9 9 0 010 13"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>'
};

const pad = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function shiftDay(key, delta) {
  const d = new Date(`${key}T12:00:00`);
  d.setDate(d.getDate() + delta);
  return todayKey(d);
}

function shortDate(key) {
  return `${Number(key.slice(5, 7))} 月 ${Number(key.slice(8, 10))} 日`;
}

function weekDayLabel(key) {
  return '日一二三四五六'[new Date(`${key}T12:00:00`).getDay()];
}

function formatClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

function getDayById(id) {
  return WORKOUT_PLAN.find((d) => d.id === id) || WORKOUT_PLAN[0];
}

function defaultBackupMeta() {
  return {
    lastExportAt: null,
    lastExportWeek: null,
    dismissedWeek: null
  };
}

function defaultState() {
  return {
    version: 1,
    sound: true,
    logs: [], // [{ date: 'YYYY-MM-DD', dayId: 'day1', completedAt: ts }]
    progress: {}, // { 'YYYY-MM-DD:day1': { warmup: bool, sets: { exId: [bool...] }, cardio: bool, cooldown: bool } }
    unlocks: [], // [{ id, name, done }]
    backupMeta: defaultBackupMeta()
  };
}

function normalizeState(parsed) {
  if (!parsed || parsed.version !== 1) return null;
  const bm = parsed.backupMeta && typeof parsed.backupMeta === 'object' ? parsed.backupMeta : {};
  return {
    version: 1,
    sound: parsed.sound !== false,
    logs: Array.isArray(parsed.logs) ? parsed.logs : [],
    progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {},
    unlocks: Array.isArray(parsed.unlocks) ? parsed.unlocks : [],
    backupMeta: {
      lastExportAt: typeof bm.lastExportAt === 'number' ? bm.lastExportAt : null,
      lastExportWeek: typeof bm.lastExportWeek === 'string' ? bm.lastExportWeek : null,
      dismissedWeek: typeof bm.dismissedWeek === 'string' ? bm.dismissedWeek : null
    }
  };
}

function hasAnyData(st) {
  if (!st) return false;
  return st.logs.length > 0 || st.unlocks.length > 0 || Object.keys(st.progress || {}).length > 0;
}

let hadLocalSnapshot = false;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const normalized = normalizeState(JSON.parse(raw));
    if (!normalized) return defaultState();
    hadLocalSnapshot = true;
    return normalized;
  } catch {
    return defaultState();
  }
}

/* IndexedDB mirror for extra iOS persistence resilience */
function openMirrorDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('no-idb'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPutState(snapshot) {
  try {
    const db = await openMirrorDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(snapshot, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {}
}

async function idbGetState() {
  try {
    const db = await openMirrorDb();
    const val = await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return normalizeState(val);
  } catch {
    return null;
  }
}

async function bootstrapStorage() {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => {});
    }
  } catch {}

  if (!hadLocalSnapshot || !hasAnyData(state)) {
    const mirrored = await idbGetState();
    if (mirrored && hasAnyData(mirrored)) {
      state = mirrored;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {}
      selectedDayId = recommendedDayId();
      render();
      showToast('已从本地镜像自动恢复记录');
      return;
    }
  }

  if (hasAnyData(state)) {
    idbPutState(state);
  }
}

let state = loadState();
let currentTab = 'today';
let selectedDayId = recommendedDayId();
let calCursor = new Date();
let activeTimer = null; // { endAt, totalSec, title, nextText, isTransition, lastTick }
let audioCtx = null;
let wakeLockSentinel = null;
let toastTimer = null;

const appEl = document.getElementById('app');
const tabbarEl = document.getElementById('tabbar');
const pillEl = document.getElementById('live-pill');
const sheetEl = document.getElementById('sheet');
const toastEl = document.getElementById('toast');

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    showToast('存储空间不足，暂未能保存');
  }
  idbPutState(state);
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

/* Recommended next day in 5-day loop */
function recommendedDayId() {
  const today = todayKey();
  const todayLog = state.logs.find((l) => l.date === today);
  if (todayLog) return todayLog.dayId;
  if (!state.logs.length) return WORKOUT_PLAN[0].id;
  const sorted = [...state.logs].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.completedAt || 0) - (a.completedAt || 0)));
  const lastIdx = WORKOUT_PLAN.findIndex((d) => d.id === sorted[0].dayId);
  return WORKOUT_PLAN[(lastIdx + 1) % WORKOUT_PLAN.length].id;
}

/* Consecutive workout days immediately preceding today */
function consecutivePriorDays() {
  const dates = new Set(state.logs.map((l) => l.date));
  let streak = 0;
  let cursor = shiftDay(todayKey(), -1);
  while (dates.has(cursor)) {
    streak++;
    cursor = shiftDay(cursor, -1);
  }
  return streak;
}

function currentWeekRange(now = new Date()) {
  const dow = (now.getDay() + 6) % 7; // Monday = 0, Sunday = 6
  const mon = shiftDay(todayKey(now), -dow);
  const sun = shiftDay(mon, 6);
  return { weekKey: mon, mon, sun, isSunday: dow === 6 };
}

function workoutsThisWeek(now = new Date()) {
  const { mon, sun } = currentWeekRange(now);
  const uniq = new Set(state.logs.filter((l) => l.date >= mon && l.date <= sun).map((l) => l.date));
  return uniq.size;
}

function workoutCountThisWeek(now = new Date()) {
  const { mon, sun } = currentWeekRange(now);
  return state.logs.filter((l) => l.date >= mon && l.date <= sun).length;
}

/* Weekly backup reminder:
 * - Trigger at most once per Mon–Sun natural week (never stacked)
 * - Rule 1: Reached 5 workouts this week -> remind once
 * - Rule 2: Did not reach 5 workouts, but Sunday (day 7 of week) arrived -> remind once
 * - If already backed up or dismissed this week, stay silent for the rest of the week */
function getBackupReminder(now = new Date()) {
  if (!state.logs.length) return null;
  const { weekKey, isSunday } = currentWeekRange(now);
  const bm = state.backupMeta || defaultBackupMeta();
  if (bm.lastExportWeek === weekKey || bm.dismissedWeek === weekKey) {
    return null;
  }
  const count = workoutCountThisWeek(now);
  if (count >= 5) {
    return {
      weekKey,
      reason: 'five',
      title: '本周已练满 5 次，顺手存一份备份',
      desc: '存到 iPhone「文件 / iCloud 云盘」，清缓存或换机都不怕丢记录。'
    };
  }
  if (isSunday && (count >= 1 || !bm.lastExportAt)) {
    return {
      weekKey,
      reason: 'sunday',
      title: '本周收官，顺手留一份记录备份',
      desc: '存到 iPhone「文件 / iCloud 云盘」，清缓存或换机都不怕丢记录。'
    };
  }
  return null;
}

function renderBackupReminderHtml() {
  const rem = getBackupReminder();
  if (!rem) return '';
  return `
    <div class="notice-bar backup-notice glass" data-reminder-reason="${rem.reason}">
      <div>
        <div class="backup-notice-title">${esc(rem.title)}</div>
        <div class="backup-notice-desc">${esc(rem.desc)}</div>
      </div>
      <div class="backup-notice-actions">
        <button type="button" class="backup-pill-btn" data-action="export-backup">备份到文件</button>
        <button type="button" class="text-btn" data-action="dismiss-backup-reminder">本周不再提醒</button>
      </div>
    </div>
  `;
}

async function performExportBackup() {
  const filename = `戴鼠健身-备份-${todayKey()}.json`;
  const jsonText = JSON.stringify(state, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json' });

  let exported = false;
  try {
    if (typeof File !== 'undefined' && navigator.canShare && typeof navigator.share === 'function') {
      const file = new File([blob], filename, { type: 'application/json' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: '戴鼠健身记录备份' });
        exported = true;
      }
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return;
    }
  }

  if (!exported) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  state.backupMeta = state.backupMeta || defaultBackupMeta();
  state.backupMeta.lastExportAt = Date.now();
  state.backupMeta.lastExportWeek = currentWeekRange().weekKey;
  saveState();
  render();
  showToast('备份已保存，本周不再重复提醒');
}

function progressKey(date, dayId) {
  return `${date}:${dayId}`;
}

function getDayProgress(date, dayObj) {
  const k = progressKey(date, dayObj.id);
  if (!state.progress[k]) {
    const sets = {};
    for (const ex of dayObj.exercises) sets[ex.id] = Array(ex.sets).fill(false);
    state.progress[k] = { warmup: false, sets, cardio: false, cooldown: false };
  }
  const p = state.progress[k];
  for (const ex of dayObj.exercises) {
    if (!Array.isArray(p.sets[ex.id]) || p.sets[ex.id].length !== ex.sets) {
      p.sets[ex.id] = Array(ex.sets).fill(false);
    }
  }
  return p;
}

function countDayItems(dayObj, prog) {
  let total = 3; // warmup + cardio + cooldown
  let done = (prog.warmup ? 1 : 0) + (prog.cardio ? 1 : 0) + (prog.cooldown ? 1 : 0);
  for (const ex of dayObj.exercises) {
    total += ex.sets;
    done += (prog.sets[ex.id] || []).filter(Boolean).length;
  }
  return { done, total };
}

/* Soft Apple-like Web Audio cues */
function ensureAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(freq, durationMs, delaySec = 0, gainPeak = 0.22) {
  if (!state.sound) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationMs / 1000 + 0.02);
  } catch {}
}

function playTickCue() {
  playTone(880, 90, 0, 0.16);
}

function playFinishCue() {
  playTone(1046.5, 110, 0, 0.24);
  playTone(1046.5, 110, 0.16, 0.24);
  playTone(1318.5, 190, 0.32, 0.28);
}

/* Screen Wake Lock while timer runs */
async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator && !wakeLockSentinel) {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    }
  } catch {}
}

function releaseWakeLock() {
  if (wakeLockSentinel) {
    wakeLockSentinel.release().catch(() => {});
    wakeLockSentinel = null;
  }
}

/* Live Countdown Pill */
function startCountdown({ seconds, title, nextText = '', isTransition = false }) {
  ensureAudio();
  const totalSec = Math.max(1, Math.round(seconds));
  activeTimer = {
    endAt: Date.now() + totalSec * 1000,
    totalSec,
    title,
    nextText,
    isTransition,
    lastTick: -1
  };
  requestWakeLock();
  renderPill();
}

function stopCountdown(silent = false) {
  activeTimer = null;
  releaseWakeLock();
  renderPill();
  if (!silent) showToast('已结束倒计时');
}

function extendCountdown(extraSec) {
  if (!activeTimer) return;
  const rem = Math.max(0, Math.ceil((activeTimer.endAt - Date.now()) / 1000));
  activeTimer.endAt = Date.now() + (rem + extraSec) * 1000;
  activeTimer.totalSec = Math.max(activeTimer.totalSec, rem + extraSec);
  renderPill();
}

function tickTimer() {
  if (!activeTimer) return;
  const msLeft = activeTimer.endAt - Date.now();
  const secLeft = Math.ceil(msLeft / 1000);
  if (msLeft <= 0) {
    const doneTitle = activeTimer.nextText || `${activeTimer.title}完成`;
    activeTimer = null;
    releaseWakeLock();
    playFinishCue();
    renderPill();
    showToast(doneTitle);
    return;
  }
  if (secLeft >= 1 && secLeft <= 5 && secLeft !== activeTimer.lastTick && activeTimer.totalSec >= 5) {
    activeTimer.lastTick = secLeft;
    playTickCue();
  }
  renderPill();
}

function renderPill() {
  if (!activeTimer) {
    pillEl.hidden = true;
    appEl.classList.remove('has-pill');
    return;
  }
  const msLeft = Math.max(0, activeTimer.endAt - Date.now());
  const secLeft = Math.ceil(msLeft / 1000);
  const pct = Math.max(0, Math.min(100, ((activeTimer.totalSec * 1000 - msLeft) / (activeTimer.totalSec * 1000)) * 100));
  pillEl.hidden = false;
  pillEl.classList.toggle('transition-rest', !!activeTimer.isTransition);
  appEl.classList.add('has-pill');
  pillEl.innerHTML = `
    <div class="live-pill-row">
      <div class="live-pill-info">
        <div class="live-pill-title">${esc(activeTimer.title)}</div>
        <div class="live-pill-time">${formatClock(secLeft)}</div>
        ${activeTimer.nextText ? `<div class="live-pill-next">${esc(activeTimer.nextText)}</div>` : ''}
      </div>
      <div class="live-pill-actions">
        <button type="button" class="pill-action" data-action="extend" aria-label="加 15 秒">+15s</button>
        <button type="button" class="pill-action accent" data-action="skip-timer">跳过</button>
      </div>
    </div>
    <div class="live-progress"><i style="width:${pct.toFixed(1)}%"></i></div>
  `;
}

/* Modal sheet */
function openSheet(title, bodyHtml) {
  sheetEl.innerHTML = `
    <div class="sheet-head">
      <h2>${esc(title)}</h2>
      <button type="button" class="sheet-close" data-action="close-sheet" aria-label="关闭">${ICONS.close}</button>
    </div>
    ${bodyHtml}
  `;
  if (!sheetEl.open) sheetEl.showModal();
}

function closeSheet() {
  if (sheetEl.open) sheetEl.close();
}

/* Tab 1: Today */
function renderToday() {
  const today = todayKey();
  const dayObj = getDayById(selectedDayId);
  const prog = getDayProgress(today, dayObj);
  const counts = countDayItems(dayObj, prog);
  const loggedToday = state.logs.find((l) => l.date === today && l.dayId === dayObj.id);
  const priorStreak = consecutivePriorDays();
  const weekDone = workoutsThisWeek();

  const dayTabs = WORKOUT_PLAN.map((d) => `
    <button type="button" class="day-tab ${d.id === dayObj.id ? 'active' : ''}" data-action="select-day" data-id="${d.id}">
      <strong>${esc(d.dayLabel)}</strong>
      <span>${esc(d.title)}</span>
    </button>
  `).join('');

  const restAdvice = (!loggedToday && priorStreak >= 3) ? `
    <div class="notice-bar glass">
      <p>已连续训练 ${priorStreak} 天。按计划每周建议休息两次，今天可以先休一天，想练也可以直接开始。</p>
    </div>
  ` : '';

  const exercisesHtml = dayObj.exercises.map((ex, idx) => {
    const setsDone = prog.sets[ex.id] || [];
    const nextEx = dayObj.exercises[idx + 1];
    const restDesc = ex.afterRestSec > 0
      ? `组间 ${ex.restSec} 秒 · 做完休 ${ex.afterRestSec} 秒`
      : `组间 ${ex.restSec} 秒 · 做完${ex.afterLabel}`;

    const shortTarget = ex.target.replace(/\s*次\s*×\s*/g, '×');
    const setButtons = setsDone.map((checked, sIdx) => `
      <button type="button" class="set-btn ${checked ? 'done' : ''}"
        data-action="toggle-set" data-ex="${ex.id}" data-set="${sIdx}"
        aria-pressed="${checked ? 'true' : 'false'}">
        <strong>${checked ? ICONS.check : `第 ${sIdx + 1} 组`}</strong>
        <span>${checked ? '已完成' : esc(shortTarget)}</span>
      </button>
    `).join('');

    return `
      <div class="exercise-block">
        <div class="exercise-top">
          <div>
            <h3>${esc(ex.name)}</h3>
            <div class="exercise-meta">${ex.sets} 组 · ${esc(ex.target)} · ${esc(restDesc)} · 器材：${esc(ex.equipment)}</div>
          </div>
          <a class="video-link" href="${esc(ex.video)}" target="_blank" rel="noopener noreferrer">教学 ${ICONS.play}</a>
        </div>
        <div class="sets-row">${setButtons}</div>
        ${nextEx && setsDone.every(Boolean) ? `<div class="exercise-meta" style="margin-top:10px">下一项：${esc(nextEx.name)}</div>` : ''}
      </div>
    `;
  }).join('');

  return `
    <header class="page-head">
      <div>
        <h1>${esc(dayObj.dayLabel)} · ${esc(dayObj.title)}</h1>
        <div class="page-head-sub">${shortDate(today)} 周${weekDayLabel(today)} · 本周已练 ${weekDone} 天（进度 ${counts.done}/${counts.total}）</div>
      </div>
      <button type="button" class="head-action" data-action="toggle-sound" aria-label="切换提示音">
        ${state.sound ? '提示音开' : '已静音'}
      </button>
    </header>

    <div class="day-segment glass" role="tablist" aria-label="选择训练日">${dayTabs}</div>

    ${renderBackupReminderHtml()}

    ${restAdvice}

    <section class="card-flush glass">
      <div class="check-row">
        <button type="button" class="check-btn" data-action="toggle-flag" data-flag="warmup" aria-pressed="${prog.warmup}">
          <span class="check-circle ${prog.warmup ? 'done' : ''}">${ICONS.check}</span>
          <span class="check-text ${prog.warmup ? 'done' : ''}">
            <strong>${esc(dayObj.warmup)}</strong>
            <span class="sm">活动关节，让身体微微发热后再开始</span>
          </span>
        </button>
      </div>

      ${exercisesHtml}

      <div class="check-row">
        <button type="button" class="check-btn" data-action="toggle-flag" data-flag="cardio" aria-pressed="${prog.cardio}">
          <span class="check-circle ${prog.cardio ? 'done' : ''}">${ICONS.check}</span>
          <span class="check-text ${prog.cardio ? 'done' : ''}">
            <strong>${esc(dayObj.cardio.title)}</strong>
            <span class="sm">${esc(dayObj.cardio.detail)}</span>
          </span>
        </button>
        <button type="button" class="timer-trigger" data-action="start-cardio" data-min="${dayObj.cardio.minutes}">
          计时 ${dayObj.cardio.minutes}m
        </button>
      </div>

      <div class="check-row">
        <button type="button" class="check-btn" data-action="toggle-flag" data-flag="cooldown" aria-pressed="${prog.cooldown}">
          <span class="check-circle ${prog.cooldown ? 'done' : ''}">${ICONS.check}</span>
          <span class="check-text ${prog.cooldown ? 'done' : ''}">
            <strong>拉伸放松</strong>
            <span class="sm">${esc(dayObj.cooldown)}</span>
          </span>
        </button>
      </div>
    </section>

    <button type="button" class="primary-btn ${loggedToday ? 'completed' : ''}" data-action="complete-today">
      ${loggedToday ? `${ICONS.check} 今日已打卡` : '完成今日训练打卡'}
    </button>
  `;
}

/* Tab 2: Plan */
function renderPlan() {
  const daysList = WORKOUT_PLAN.map((d) => `
    <button type="button" class="row-item" data-action="jump-day" data-id="${d.id}">
      <div>
        <h3>${esc(d.dayLabel)} · ${esc(d.title)}</h3>
        <div class="sm">${esc(d.subtitle)}</div>
      </div>
      <span class="muted">${ICONS.next}</span>
    </button>
  `).join('');

  const allExercises = WORKOUT_PLAN.flatMap((d) => d.exercises.map((ex) => ({ ...ex, dayLabel: d.dayLabel, dayTitle: d.title })));
  const videoList = allExercises.map((ex) => `
    <div class="row-item">
      <div>
        <h3>${esc(ex.name)}</h3>
        <div class="sm">${esc(ex.dayLabel)} ${esc(ex.dayTitle)} · ${ex.sets} 组 × ${esc(ex.target)} · ${esc(ex.equipment)}</div>
      </div>
      <a class="video-link" href="${esc(ex.video)}" target="_blank" rel="noopener noreferrer">教学 ${ICONS.play}</a>
    </div>
  `).join('');

  const unlockRows = state.unlocks.length ? state.unlocks.map((item) => `
    <div class="check-row">
      <button type="button" class="check-btn" data-action="toggle-unlock" data-id="${esc(item.id)}">
        <span class="check-circle ${item.done ? 'done' : ''}">${ICONS.check}</span>
        <span class="check-text ${item.done ? 'done' : ''}">
          <strong>${esc(item.name)}</strong>
          <span class="sm">${item.done ? '已解锁' : '待解锁'}</span>
        </span>
      </button>
      <button type="button" class="text-btn danger" data-action="remove-unlock" data-id="${esc(item.id)}">删除</button>
    </div>
  `).join('') : `<div class="row-item"><span class="sm">还没有添加待解锁的新动作，可以在下方记下想进阶的目标。</span></div>`;

  return `
    <header class="page-head">
      <div>
        <h1>训练计划</h1>
        <div class="page-head-sub">每周休息两次，推荐练三休一再练二休一，不连续练超 3 天</div>
      </div>
    </header>

    <section class="card-flush glass">${daysList}</section>

    <div class="section-head">
      <h2>动作教学库</h2>
      <span class="sm">${allExercises.length} 个动作</span>
    </div>
    <section class="card-flush glass">${videoList}</section>

    <div class="section-head">
      <h2>待解锁</h2>
      <span class="sm">进阶动作清单</span>
    </div>
    <section class="card-flush glass">
      ${unlockRows}
      <form class="inline-form" id="unlock-form">
        <input type="text" id="unlock-input" maxlength="40" placeholder="添加想解锁的新动作，如标准俯卧撑">
        <button type="submit">添加</button>
      </form>
    </section>
  `;
}

/* Tab 3: Records */
function renderLog() {
  const today = todayKey();
  const year = calCursor.getFullYear();
  const month = calCursor.getMonth();
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const doneSet = new Set(state.logs.map((l) => l.date));

  const cells = ['一', '二', '三', '四', '五', '六', '日'].map((w) => `<div class="cal-dow">${w}</div>`);
  for (let i = 0; i < firstDow; i++) cells.push('<div class="cal-cell empty"></div>');
  for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
    const k = `${year}-${pad(month + 1)}-${pad(dayNum)}`;
    const isDone = doneSet.has(k);
    const isToday = k === today;
    const isFuture = k > today;
    cells.push(`
      <button type="button" class="cal-cell ${isDone ? 'done' : ''} ${isToday ? 'today' : ''} ${isFuture ? 'future' : ''}"
        data-action="pick-cal-date" data-date="${k}" ${isFuture ? 'disabled' : ''}>
        <span>${dayNum}</span>
      </button>
    `);
  }

  const recentLogs = [...state.logs]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.completedAt || 0) - (a.completedAt || 0)))
    .slice(0, 20);

  const logsHtml = recentLogs.length ? recentLogs.map((l) => {
    const d = getDayById(l.dayId);
    return `
      <div class="row-item">
        <div>
          <h3>${esc(d.dayLabel)} · ${esc(d.title)}</h3>
          <div class="sm">${esc(l.date)} 周${weekDayLabel(l.date)}</div>
        </div>
        <button type="button" class="text-btn danger" data-action="delete-log" data-date="${esc(l.date)}" data-day="${esc(l.dayId)}">删除</button>
      </div>
    `;
  }).join('') : `<div class="row-item"><span class="sm">完成训练打卡后，记录会保存在这里。点日历任意过去日期也可补录。</span></div>`;

  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const installCard = isStandalone ? '' : `
    <div class="section-head">
      <h2>添加到 iPhone 主屏幕</h2>
    </div>
    <section class="card glass">
      <p class="sm">添加后像原生 App 一样全屏运行，支持离线打开，数据保存在本机。</p>
      <ol class="steps-list">
        <li>在 iPhone 上用 Safari 打开本页面，点底部「共享」图标。</li>
        <li>向上滑动选择「添加到主屏幕」，点右上角「添加」即可。</li>
      </ol>
    </section>
  `;

  return `
    <header class="page-head">
      <div>
        <h1>打卡记录</h1>
        <div class="page-head-sub">点击日历上的日期可补录或查看训练</div>
      </div>
    </header>

    ${renderBackupReminderHtml()}

    <section class="card glass">
      <div class="summary-grid">
        <div>
          <div class="summary-num">${state.logs.length}</div>
          <div class="sm">累计打卡</div>
        </div>
        <div>
          <div class="summary-num">${workoutsThisWeek()} / 5</div>
          <div class="sm">本周进度</div>
        </div>
        <div>
          <div class="summary-num">${consecutivePriorDays() + (doneSet.has(today) ? 1 : 0)}</div>
          <div class="sm">连续训练天</div>
        </div>
      </div>
    </section>

    <section class="card glass">
      <div class="cal-head">
        <button type="button" class="sheet-close" data-action="cal-prev" aria-label="上个月">${ICONS.prev}</button>
        <h2>${year} 年 ${month + 1} 月</h2>
        <button type="button" class="sheet-close" data-action="cal-next" aria-label="下个月">${ICONS.next}</button>
      </div>
      <div class="cal-grid">${cells.join('')}</div>
    </section>

    <div class="section-head">
      <h2>最近记录</h2>
      <span class="sm">${state.logs.length} 次</span>
    </div>
    <section class="card-flush glass">${logsHtml}</section>

    ${installCard}

    <div class="section-head">
      <h2>数据备份</h2>
    </div>
    <section class="card-flush glass">
      <button type="button" class="row-item" data-action="export-backup">
        <div>
          <h3>导出记录备份</h3>
          <div class="sm">${state.backupMeta && state.backupMeta.lastExportAt ? `上次备份：${todayKey(new Date(state.backupMeta.lastExportAt))} · 本地双写保护已开启` : '保存为 JSON 存到「文件 / iCloud」，本地双写保护已开启'}</div>
        </div>
        <span class="muted">${ICONS.next}</span>
      </button>
      <button type="button" class="row-item" data-action="import-backup">
        <div>
          <h3>从备份恢复</h3>
          <div class="sm">导入此前导出的 JSON 备份文件</div>
        </div>
        <span class="muted">${ICONS.next}</span>
      </button>
    </section>
    <input type="file" id="import-file" accept="application/json,.json" hidden>
  `;
}

function renderTabbar() {
  const tabs = [
    ['today', '今日'],
    ['plan', '计划'],
    ['log', '记录']
  ];
  tabbarEl.innerHTML = tabs.map(([id, label]) => `
    <button type="button" class="tab-btn ${currentTab === id ? 'active' : ''}" data-action="switch-tab" data-tab="${id}">
      ${ICONS[id]}
      <span>${label}</span>
    </button>
  `).join('');
}

function render() {
  if (currentTab === 'today') appEl.innerHTML = renderToday();
  else if (currentTab === 'plan') appEl.innerHTML = renderPlan();
  else appEl.innerHTML = renderLog();
  renderTabbar();
  renderPill();
}

/* Event delegation */
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  if (action === 'switch-tab') {
    currentTab = btn.dataset.tab;
    toastEl.hidden = true;
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
    return;
  }

  if (action === 'select-day') {
    selectedDayId = btn.dataset.id;
    render();
    return;
  }

  if (action === 'jump-day') {
    selectedDayId = btn.dataset.id;
    currentTab = 'today';
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
    return;
  }

  if (action === 'toggle-sound') {
    state.sound = !state.sound;
    saveState();
    if (state.sound) playTickCue();
    render();
    return;
  }

  if (action === 'toggle-flag') {
    const dayObj = getDayById(selectedDayId);
    const prog = getDayProgress(todayKey(), dayObj);
    const flag = btn.dataset.flag;
    prog[flag] = !prog[flag];
    saveState();
    render();
    return;
  }

  if (action === 'toggle-set') {
    const dayObj = getDayById(selectedDayId);
    const prog = getDayProgress(todayKey(), dayObj);
    const exIdx = dayObj.exercises.findIndex((x) => x.id === btn.dataset.ex);
    if (exIdx < 0) return;
    const ex = dayObj.exercises[exIdx];
    const sIdx = Number(btn.dataset.set);
    const nextVal = !prog.sets[ex.id][sIdx];
    prog.sets[ex.id][sIdx] = nextVal;
    saveState();

    if (nextVal) {
      const doneCount = prog.sets[ex.id].filter(Boolean).length;
      if (doneCount < ex.sets) {
        startCountdown({
          seconds: ex.restSec,
          title: `组间休息 · ${ex.name}`,
          nextText: `下一组：第 ${doneCount + 1}/${ex.sets} 组（${ex.target}）`,
          isTransition: false
        });
      } else if (ex.afterRestSec > 0) {
        const nextEx = dayObj.exercises[exIdx + 1];
        startCountdown({
          seconds: ex.afterRestSec,
          title: '换项休息',
          nextText: nextEx ? `下一项：${nextEx.name}（${nextEx.sets} 组 × ${nextEx.target}）` : '准备进入有氧',
          isTransition: true
        });
      } else {
        stopCountdown(true);
        showToast(`${ex.name}已完成 · ${ex.afterLabel}后进入有氧`);
      }
    }
    render();
    return;
  }

  if (action === 'start-cardio') {
    const mins = Number(btn.dataset.min) || 20;
    const dayObj = getDayById(selectedDayId);
    startCountdown({
      seconds: mins * 60,
      title: `${dayObj.cardio.title}计时`,
      nextText: '结束后记得拉伸放松',
      isTransition: false
    });
    return;
  }

  if (action === 'extend') {
    extendCountdown(15);
    return;
  }

  if (action === 'skip-timer') {
    stopCountdown(false);
    return;
  }

  if (action === 'complete-today') {
    const today = todayKey();
    const dayObj = getDayById(selectedDayId);
    const existing = state.logs.find((l) => l.date === today && l.dayId === dayObj.id);
    if (existing) {
      showToast(`${dayObj.dayLabel} · ${dayObj.title} 今日已打卡`);
      return;
    }
    state.logs.push({ date: today, dayId: dayObj.id, completedAt: Date.now() });
    stopCountdown(true);
    playFinishCue();
    saveState();
    render();
    showToast(`已完成 ${dayObj.dayLabel} · ${dayObj.title} 打卡`);
    return;
  }

  if (action === 'toggle-unlock') {
    const item = state.unlocks.find((u) => u.id === btn.dataset.id);
    if (item) {
      item.done = !item.done;
      saveState();
      render();
    }
    return;
  }

  if (action === 'remove-unlock') {
    state.unlocks = state.unlocks.filter((u) => u.id !== btn.dataset.id);
    saveState();
    render();
    return;
  }

  if (action === 'cal-prev') {
    calCursor = new Date(calCursor.getFullYear(), calCursor.getMonth() - 1, 1);
    render();
    return;
  }

  if (action === 'cal-next') {
    calCursor = new Date(calCursor.getFullYear(), calCursor.getMonth() + 1, 1);
    render();
    return;
  }

  if (action === 'pick-cal-date') {
    const date = btn.dataset.date;
    const options = WORKOUT_PLAN.map((d) => `<option value="${d.id}">${esc(d.dayLabel)} · ${esc(d.title)}</option>`).join('');
    const existing = state.logs.filter((l) => l.date === date);
    const existingText = existing.length
      ? `<p class="sm">当天已记录：${existing.map((l) => { const d = getDayById(l.dayId); return `${d.dayLabel} ${d.title}`; }).join('、')}</p>`
      : `<p class="sm">当天暂无记录，可以选择对应训练日补录。</p>`;

    openSheet(`${shortDate(date)} 打卡`, `
      <form id="backfill-form" class="stack">
        ${existingText}
        <label class="field-label" for="bf-day">训练内容</label>
        <select class="field-input" id="bf-day" name="dayId">${options}</select>
        <input type="hidden" name="date" value="${esc(date)}">
        <button type="submit" class="primary-btn" style="margin-top:8px">保存打卡</button>
      </form>
    `);
    return;
  }

  if (action === 'delete-log') {
    const { date, day } = btn.dataset;
    state.logs = state.logs.filter((l) => !(l.date === date && l.dayId === day));
    saveState();
    render();
    showToast('已删除该条记录');
    return;
  }

  if (action === 'export-backup') {
    performExportBackup();
    return;
  }

  if (action === 'dismiss-backup-reminder') {
    state.backupMeta = state.backupMeta || defaultBackupMeta();
    state.backupMeta.dismissedWeek = currentWeekRange().weekKey;
    saveState();
    render();
    showToast('本周不再提醒备份');
    return;
  }

  if (action === 'import-backup') {
    document.getElementById('import-file')?.click();
    return;
  }

  if (action === 'close-sheet') {
    closeSheet();
  }
});

document.addEventListener('submit', (e) => {
  if (e.target.id === 'unlock-form') {
    e.preventDefault();
    const input = document.getElementById('unlock-input');
    const name = input.value.trim();
    if (!name) return;
    state.unlocks.push({ id: String(Date.now()), name, done: false });
    saveState();
    render();
    showToast('已加入待解锁清单');
    return;
  }

  if (e.target.id === 'backfill-form') {
    e.preventDefault();
    const fd = new FormData(e.target);
    const date = String(fd.get('date'));
    const dayId = String(fd.get('dayId'));
    if (!state.logs.some((l) => l.date === date && l.dayId === dayId)) {
      state.logs.push({ date, dayId, completedAt: Date.now() });
      saveState();
    }
    closeSheet();
    render();
    showToast('已补录打卡');
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id !== 'import-file') return;
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const normalized = normalizeState(JSON.parse(String(reader.result || '')));
      if (!normalized) throw new Error();
      state = normalized;
      saveState();
      selectedDayId = recommendedDayId();
      render();
      showToast('备份已恢复');
    } catch {
      showToast('备份文件格式不正确，未导入');
    }
  };
  reader.readAsText(file);
});

/* Register offline Service Worker */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && activeTimer) {
    requestWakeLock();
    tickTimer();
  }
});

render();
bootstrapStorage();
setInterval(tickTimer, 250);
