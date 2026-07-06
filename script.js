const DEFAULT_MINUTES = { focus: 25, short: 5, long: 15 };

const MODES = {
  focus: { label: 'Foco' },
  short: { label: 'Pausa curta' },
  long: { label: 'Pausa longa' },
};

const CIRCUMFERENCE = 2 * Math.PI * 90;
const SETTINGS_KEY = 'pomodoro-settings';
const HISTORY_KEY = 'pomodoro-history';

const timeDisplay = document.getElementById('timeDisplay');
const startPauseBtn = document.getElementById('startPauseBtn');
const resetBtn = document.getElementById('resetBtn');
const ringProgress = document.querySelector('.ring-progress');
const sessionCountEl = document.getElementById('sessionCount');
const sessionDotsEl = document.getElementById('sessionDots');
const modeButtons = document.querySelectorAll('.mode-btn');
const settingsBtn = document.getElementById('settingsBtn');
const settingsPanel = document.getElementById('settingsPanel');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');
const focusMinutesInput = document.getElementById('focusMinutes');
const shortMinutesInput = document.getElementById('shortMinutes');
const longMinutesInput = document.getElementById('longMinutes');
const historyList = document.getElementById('historyList');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

let currentMode = 'focus';
let totalSeconds = 0;
let secondsLeft = 0;
let intervalId = null;
let isRunning = false;

ringProgress.style.strokeDasharray = CIRCUMFERENCE;

function loadSettings() {
  const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
  const minutes = { ...DEFAULT_MINUTES, ...(stored || {}) };
  MODES.focus.minutes = minutes.focus;
  MODES.short.minutes = minutes.short;
  MODES.long.minutes = minutes.long;
}

function saveSettings() {
  localStorage.setItem(
    SETTINGS_KEY,
    JSON.stringify({
      focus: MODES.focus.minutes,
      short: MODES.short.minutes,
      long: MODES.long.minutes,
    })
  );
}

function fillSettingsInputs() {
  focusMinutesInput.value = MODES.focus.minutes;
  shortMinutesInput.value = MODES.short.minutes;
  longMinutesInput.value = MODES.long.minutes;
}

function todayKey() {
  return 'pomodoro-sessions-' + new Date().toISOString().slice(0, 10);
}

function getSessionCount() {
  return parseInt(localStorage.getItem(todayKey()) || '0', 10);
}

function incrementSessionCount() {
  const count = getSessionCount() + 1;
  localStorage.setItem(todayKey(), String(count));
  renderSessionCount();
}

function renderSessionCount() {
  const count = getSessionCount();
  sessionCountEl.textContent = count;
  sessionDotsEl.innerHTML = '';
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('span');
    dot.className = 'dot';
    sessionDotsEl.appendChild(dot);
  }
}

function getHistory() {
  return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
}

function addHistoryEntry(mode, minutes) {
  const history = getHistory();
  history.unshift({ mode, minutes, timestamp: Date.now() });
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 200)));
  renderHistory();
}

function renderHistory() {
  const history = getHistory();
  historyList.innerHTML = '';

  if (history.length === 0) {
    const li = document.createElement('li');
    li.className = 'history-empty';
    li.textContent = 'Nenhuma sessão concluída ainda.';
    historyList.appendChild(li);
    return;
  }

  history.forEach((entry) => {
    const li = document.createElement('li');
    li.className = 'history-item';
    const date = new Date(entry.timestamp);
    const dateStr = date.toLocaleDateString('pt-BR');
    const timeStr = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const label = MODES[entry.mode] ? MODES[entry.mode].label : entry.mode;
    li.innerHTML = `
      <span class="h-mode">${label} · ${entry.minutes} min</span>
      <span class="h-time">${dateStr} ${timeStr}</span>
    `;
    historyList.appendChild(li);
  });
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function updateDisplay() {
  timeDisplay.textContent = formatTime(secondsLeft);
  const progress = secondsLeft / totalSeconds;
  ringProgress.style.strokeDashoffset = CIRCUMFERENCE * (1 - progress);
  document.title = `${formatTime(secondsLeft)} - ${MODES[currentMode].label}`;
}

function setMode(mode) {
  currentMode = mode;
  totalSeconds = MODES[mode].minutes * 60;
  secondsLeft = totalSeconds;
  isRunning = false;
  clearInterval(intervalId);
  startPauseBtn.textContent = 'Iniciar';

  modeButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  document.body.className = mode === 'focus' ? '' : `mode-${mode}`;
  updateDisplay();
}

function playDing() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    osc.start();
    osc.stop(ctx.currentTime + 0.8);
  } catch (e) {
    // audio not available, ignore
  }
}

function tick() {
  secondsLeft--;
  updateDisplay();

  if (secondsLeft <= 0) {
    clearInterval(intervalId);
    isRunning = false;
    startPauseBtn.textContent = 'Iniciar';
    playDing();

    addHistoryEntry(currentMode, MODES[currentMode].minutes);

    if (currentMode === 'focus') {
      incrementSessionCount();
    }
  }
}

function toggleStartPause() {
  if (isRunning) {
    clearInterval(intervalId);
    isRunning = false;
    startPauseBtn.textContent = 'Iniciar';
  } else {
    isRunning = true;
    startPauseBtn.textContent = 'Pausar';
    intervalId = setInterval(tick, 1000);
  }
}

function reset() {
  clearInterval(intervalId);
  isRunning = false;
  secondsLeft = totalSeconds;
  startPauseBtn.textContent = 'Iniciar';
  updateDisplay();
}

function toggleSettingsPanel() {
  settingsPanel.classList.toggle('hidden');
  if (!settingsPanel.classList.contains('hidden')) {
    fillSettingsInputs();
  }
}

function handleSaveSettings() {
  const focus = clampMinutes(focusMinutesInput.value, DEFAULT_MINUTES.focus);
  const short = clampMinutes(shortMinutesInput.value, DEFAULT_MINUTES.short);
  const long = clampMinutes(longMinutesInput.value, DEFAULT_MINUTES.long);

  MODES.focus.minutes = focus;
  MODES.short.minutes = short;
  MODES.long.minutes = long;
  saveSettings();
  fillSettingsInputs();

  if (!isRunning) {
    setMode(currentMode);
  }

  settingsPanel.classList.add('hidden');
}

function clampMinutes(value, fallback) {
  const n = parseInt(value, 10);
  if (Number.isNaN(n) || n < 1) return fallback;
  return Math.min(n, 180);
}

function handleClearHistory() {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
}

modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

startPauseBtn.addEventListener('click', toggleStartPause);
resetBtn.addEventListener('click', reset);
settingsBtn.addEventListener('click', toggleSettingsPanel);
saveSettingsBtn.addEventListener('click', handleSaveSettings);
clearHistoryBtn.addEventListener('click', handleClearHistory);

loadSettings();
setMode(currentMode);
renderSessionCount();
renderHistory();
