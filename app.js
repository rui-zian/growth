'use strict';

const $ = (id) => document.getElementById(id);
const stateKey = 'growth-state-v2';
const timerKey = 'growth-timer-v1';
const focusMinutes = 25;
const focusDuration = focusMinutes * 60 * 1000;
const defaults = [
  '完成最重要的学习任务',
  '英语学习30分钟',
  '推进一项科研或专业任务',
  '专注学习30分钟，不刷短视频',
  '运动或散步30分钟'
];

function dateKey(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return [date.getFullYear(), month, day].join('-');
}

function daysAgo(count) {
  const date = new Date();
  date.setDate(date.getDate() - count);
  return dateKey(date);
}

function isDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isDay(value) {
  return isObject(value) && Array.isArray(value.tasks) &&
    value.tasks.every((task) => isObject(task) && typeof task.t === 'string' && typeof task.done === 'boolean') &&
    (value.note === undefined || typeof value.note === 'string');
}

function isGoal(value) {
  return isObject(value) && typeof value.name === 'string' &&
    Number.isFinite(value.progress) && value.progress >= 0 && value.progress <= 100;
}

function validDays(value) {
  return isObject(value) && Object.entries(value).every(([key, day]) => isDateKey(key) && isDay(day));
}

function validState(value) {
  return isObject(value) && validDays(value.data) && Array.isArray(value.goals) && value.goals.every(isGoal);
}

function notice(message) {
  $('storage-status').hidden = !message;
  $('storage-status').textContent = message;
}

function loadState() {
  try {
    const current = JSON.parse(localStorage.getItem(stateKey));
    if (validState(current)) return current;
    if (current !== null) {
      notice('新版记录无法读取，已尝试从旧版记录恢复。');
    }
  } catch {
    notice('无法读取新版记录，已尝试从旧版记录恢复。');
  }

  let data = {};
  let goals = [];
  try {
    const previous = JSON.parse(localStorage.getItem('growth-v1'));
    if (isObject(previous)) {
      data = Object.fromEntries(Object.entries(previous).filter(([key, day]) => isDateKey(key) && isDay(day)));
    }
  } catch {
    notice('无法读取旧版打卡记录。');
  }
  try {
    const previous = JSON.parse(localStorage.getItem('growth-goals'));
    if (Array.isArray(previous)) goals = previous.filter(isGoal);
  } catch {
    notice('无法读取旧版长期目标。');
  }
  return { data, goals };
}

let state = loadState();
$('date').value = dateKey();

function persist(next) {
  try {
    localStorage.setItem(stateKey, JSON.stringify(next));
    state = next;
    notice('');
    return true;
  } catch {
    notice('记录未写入设备，请检查 Safari 的存储设置。');
    return false;
  }
}

function selectedDate() {
  return $('date').value || dateKey();
}

function recordFor(key = selectedDate()) {
  return state.data[key] ?? { tasks: defaults.map((t) => ({ t, done: false })), note: '' };
}

function saveDay(record) {
  return persist({ ...state, data: { ...state.data, [selectedDate()]: record } });
}

function count(record) {
  return record?.tasks.filter((task) => task.done).length ?? 0;
}

function text(tag, value) {
  const element = document.createElement(tag);
  element.textContent = value;
  return element;
}

function makeButton(label, className) {
  const button = text('button', label);
  button.type = 'button';
  button.className = className;
  return button;
}

function renderDay() {
  const record = recordFor();
  const completed = count(record);
  const percentage = record.tasks.length ? Math.round(completed / record.tasks.length * 100) : 0;
  $('headline').textContent = '已完成 ' + completed + ' / ' + record.tasks.length + ' · ' + percentage + '%';
  $('progress').value = percentage;
  $('reflection-title').textContent = selectedDate() === dateKey() ? '今日复盘' : '当日复盘';
  $('note').value = record.note ?? '';
  $('note-status').textContent = '自动保存于当前设备';

  const rows = record.tasks.map((task, index) => {
    const row = document.createElement('div');
    row.className = 'item';
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = task.done;
    input.dataset.task = index;
    input.addEventListener('change', () => {
      const current = recordFor();
      const tasks = current.tasks.map((item, position) => position === index ? { ...item, done: input.checked } : item);
      if (saveDay({ ...current, tasks })) {
        renderDay();
        $('tasks').querySelector('[data-task="' + index + '"]')?.focus({ preventScroll: true });
      } else {
        input.checked = task.done;
      }
    });
    label.append(input, text('span', task.t));
    const remove = makeButton('×', 'del');
    remove.setAttribute('aria-label', '删除任务：' + task.t);
    remove.addEventListener('click', () => {
      const current = recordFor();
      if (saveDay({ ...current, tasks: current.tasks.filter((_, position) => position !== index) })) renderDay();
    });
    row.append(label, remove);
    return row;
  });
  $('tasks').replaceChildren(...rows);

  const records = Object.values(state.data);
  $('days').textContent = records.filter((value) => count(value) > 0).length;
  $('total').textContent = records.reduce((total, value) => total + count(value), 0);
  let offset = count(state.data[daysAgo(0)]) ? 0 : 1;
  let streak = 0;
  while (count(state.data[daysAgo(offset)])) {
    streak++;
    offset++;
  }
  $('streak').textContent = streak;

  const cells = [];
  for (let offset = 27; offset >= 0; offset--) {
    const key = daysAgo(offset);
    const previous = state.data[key];
    const ratio = previous?.tasks.length ? count(previous) / previous.tasks.length : 0;
    const cell = makeButton(Number(key.slice(-2)), 'day');
    cell.dataset.date = key;
    cell.title = key;
    cell.setAttribute('aria-label', key + '，完成率 ' + Math.round(ratio * 100) + '%');
    cell.setAttribute('aria-pressed', String(key === selectedDate()));
    cell.style.backgroundColor = ratio ? 'rgba(40, 94, 72, ' + (.2 + .8 * ratio) + ')' : '#e9ede6';
    cell.style.color = ratio > .48 ? 'white' : '#182b23';
    cell.addEventListener('click', () => {
      $('date').value = key;
      renderDay();
      $('grid').querySelector('[data-date="' + key + '"]')?.focus({ preventScroll: true });
    });
    cells.push(cell);
  }
  $('grid').replaceChildren(...cells);
}

function renderGoals() {
  const rows = state.goals.map((goal, index) => {
    const row = document.createElement('div');
    row.className = 'item';
    const label = text('label', goal.name + ' · ' + goal.progress + '%');
    label.className = 'goal-label';
    label.htmlFor = 'goal-progress-' + index;
    const range = document.createElement('input');
    range.id = label.htmlFor;
    range.type = 'range';
    range.min = 0;
    range.max = 100;
    range.value = goal.progress;
    range.addEventListener('input', () => { label.textContent = goal.name + ' · ' + range.value + '%'; });
    range.addEventListener('change', () => {
      const next = state.goals.map((item, position) => position === index ? { ...item, progress: Number(range.value) } : item);
      if (persist({ ...state, goals: next })) {
        renderGoals();
        $(range.id)?.focus({ preventScroll: true });
      } else {
        range.value = goal.progress;
        label.textContent = goal.name + ' · ' + goal.progress + '%';
      }
    });
    const remove = makeButton('×', 'del');
    remove.setAttribute('aria-label', '删除目标：' + goal.name);
    remove.addEventListener('click', () => {
      if (persist({ ...state, goals: state.goals.filter((_, position) => position !== index) })) renderGoals();
    });
    row.append(label, range, remove);
    return row;
  });
  $('goals').replaceChildren(...rows);
}

$('date').addEventListener('change', () => {
  if (!$('date').value) $('date').value = dateKey();
  renderDay();
});
$('add').addEventListener('submit', (event) => {
  event.preventDefault();
  const task = $('newtask').value.trim();
  if (!task) return;
  const record = recordFor();
  if (saveDay({ ...record, tasks: [...record.tasks, { t: task, done: false }] })) {
    $('newtask').value = '';
    renderDay();
  }
});
$('note').addEventListener('input', () => {
  const saved = saveDay({ ...recordFor(), note: $('note').value });
  $('note-status').textContent = saved ? '已保存于当前设备' : '复盘尚未保存';
});
$('goalform').addEventListener('submit', (event) => {
  event.preventDefault();
  const name = $('goalname').value.trim();
  if (!name) return;
  if (persist({ ...state, goals: [...state.goals, { name, progress: 0 }] })) {
    $('goalname').value = '';
    renderGoals();
  }
});

$('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ version: 2, ...state }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'growth-backup-' + dateKey() + '.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
});
$('restore').addEventListener('change', async () => {
  const file = $('restore').files[0];
  $('restore').value = '';
  $('backup-status').textContent = '';
  if (!file) return;

  let backup;
  try {
    const content = JSON.parse(await file.text());
    backup = validDays(content) ? { data: content, goals: state.goals } : content;
    if (!validState(backup)) throw new Error('invalid backup');
  } catch {
    $('backup-status').textContent = '备份格式无效，现有记录未更改。';
    return;
  }
  if (!window.confirm('导入会覆盖现有成长记录和备份中的目标。继续导入？')) return;
  if (persist({ data: backup.data, goals: backup.goals })) {
    renderDay();
    renderGoals();
    $('backup-status').textContent = '备份已恢复。';
  } else {
    $('backup-status').textContent = '恢复失败，现有记录未更改。';
  }
});

function loadTimer() {
  try {
    const stored = JSON.parse(localStorage.getItem(timerKey));
    if (Number.isFinite(stored?.end) && stored.end >= 0 &&
        Number.isFinite(stored?.remaining) && stored.remaining >= 0 && stored.remaining <= focusDuration) return stored;
  } catch {
    // The other features remain usable when the timer record cannot be read.
  }
  return { end: 0, remaining: focusDuration };
}

let timer = loadTimer();
function saveTimer() {
  try {
    localStorage.setItem(timerKey, JSON.stringify(timer));
  } catch {
    notice('专注计时可继续使用，刷新或退出后可能丢失进度。');
  }
}

function renderTimer() {
  const active = timer.end > 0;
  const remaining = active ? Math.max(0, timer.end - Date.now()) : timer.remaining;
  if (active && remaining === 0) {
    timer = { end: 0, remaining: 0 };
    saveTimer();
  }

  const seconds = Math.ceil(remaining / 1000);
  const display = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  if ($('clock').textContent !== display) $('clock').textContent = display;
  const buttonText = timer.end ? '暂停' : remaining > 0 && remaining < focusDuration ? '继续' : '开始';
  if ($('start').textContent !== buttonText) $('start').textContent = buttonText;
  const status = remaining === 0 ? '本次专注已完成。' : '';
  if ($('timer-status').textContent !== status) $('timer-status').textContent = status;
}

$('start').addEventListener('click', () => {
  if (timer.end) {
    timer = { end: 0, remaining: Math.max(0, timer.end - Date.now()) };
  } else {
    timer = { end: Date.now() + (timer.remaining || focusDuration), remaining: 0 };
  }
  saveTimer();
  renderTimer();
});
$('reset').addEventListener('click', () => {
  timer = { end: 0, remaining: focusDuration };
  saveTimer();
  renderTimer();
});
setInterval(renderTimer, 250);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) renderTimer();
});

renderDay();
renderGoals();
renderTimer();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch((error) => {
    console.error('离线缓存未能启用', error);
  });
}
