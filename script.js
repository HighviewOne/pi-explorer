/* ═══════════════════════════════════════════════════════
   Pi Explorer — script.js
   Floating digits, timeline, nav, Pi memorization game
   ═══════════════════════════════════════════════════════ */

'use strict';

/* ─── Pi digits (1,000 after the decimal point; checked against mpmath) ─── */
const PI_DIGITS =
  '14159265358979323846264338327950288419716939937510' +
  '58209749445923078164062862089986280348253421170679' +
  '82148086513282306647093844609550582231725359408128' +
  '48111745028410270193852110555964462294895493038196' +
  '44288109756659334461284756482337867831652712019091' +
  '45648566923460348610454326648213393607260249141273' +
  '72458700660631558817488152092096282925409171536436' +
  '78925903600113305305488204665213841469519415116094' +
  '33057270365759591953092186117381932611793105118548' +
  '07446237996274956735188575272489122793818301194912' +
  '98336733624406566430860213949463952247371907021798' +
  '60943702770539217176293176752384674818467669405132' +
  '00056812714526356082778577134275778960917363717872' +
  '14684409012249534301465495853710507922796892589235' +
  '42019956112129021960864034418159813629774771309960' +
  '51870721134999999837297804995105973173281609631859' +
  '50244594553469083026425223082533446850352619311881' +
  '71010003137838752886587533208381420617177669147303' +
  '59825349042875546873115956286388235378759375195778' +
  '18577805321712268066130019278766111959092164201989';
const TOTAL = PI_DIGITS.length;

/* ─── Milestones (absolute digit counts) ───
   Challenge runs show all of them; Practice runs only show the ones marked
   anyMode, and only if the run started before `from` (so you typed through it). */
const MILESTONES = [
  { at:    5, msg: '✋ Five digits! That\'s already more precise than any value the ancient Egyptians used.' },
  { at:   10, msg: '⚡ 10 digits! You now know more Pi than most people on Earth.' },
  { at:   20, msg: '🔺 20 digits! The Great Pyramid builders would be astonished.' },
  { at:   31, msg: '🌙 31 digits! Nearly double the 16 decimals Al-Kashi computed in 1424.' },
  { at:   50, msg: '🚀 50 digits! NASA only needs 15 to fly to other planets — you\'ve tripled that!' },
  { at:   75, msg: '⭐ 75 digits! You\'re entering champion territory.' },
  { at:  100, msg: '🏆 100 DIGITS!! You are a true Pi Master!' },
  { at:  150, msg: '∞ 150 digits!! You would win most Pi competitions on Earth!' },
  { at:  200, msg: '👑 200 digits! Hardly anyone on Earth gets this far.' },
  { at:  300, msg: '🏛️ 300 digits! Archimedes would want to shake your hand.' },
  { at:  500, msg: '🔱 500 digits — halfway to a thousand!' },
  { at:  767, from: 761, anyMode: true,
    msg: '9️⃣ The Feynman Point! Six 9s in a row (digits 762–767) — right where Feynman is said to have joked he\'d stop.' },
];

/* ─── Storage (may be blocked in private windows) ─── */
const BEST_KEY = 'piExplorerBest';
function loadBest() {
  try { return parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; }
  catch { return 0; }
}
function saveBest(n) {
  try { localStorage.setItem(BEST_KEY, n); } catch { /* not persisted */ }
}

/* Local calendar date as YYYY-MM-DD (offset in days, e.g. -1 = yesterday) */
function localISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/* Date the personal best was set, stored as local YYYY-MM-DD */
const BEST_DATE_KEY = 'piExplorerBestDate';
function loadBestDate() {
  try { return localStorage.getItem(BEST_DATE_KEY) || ''; }
  catch { return ''; }
}
function saveBestDate() {
  const iso = localISO();
  bestDate = iso;
  try { localStorage.setItem(BEST_DATE_KEY, iso); } catch { /* not persisted */ }
}
function formatBestDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/* Daily streak: { last: 'YYYY-MM-DD' of the last day played, count: days in a row } */
const STREAK_KEY = 'piExplorerStreak';
function loadStreak() {
  try {
    const s = JSON.parse(localStorage.getItem(STREAK_KEY) || 'null');
    if (s && typeof s.last === 'string' && Number.isInteger(s.count) && s.count > 0) return s;
  } catch { /* fall through */ }
  return { last: '', count: 0 };
}
function saveStreak() {
  try { localStorage.setItem(STREAK_KEY, JSON.stringify(streak)); } catch { /* not persisted */ }
}

/* Fastest Challenge run: { dpm: digits a minute, digits: length of that run }.
   Short bursts don't count, or five quick digits would beat everything */
const SPEED_KEY = 'piExplorerSpeed';
const SPEED_MIN = 50;
function loadSpeed() {
  try {
    const s = JSON.parse(localStorage.getItem(SPEED_KEY) || 'null');
    if (s && Number.isInteger(s.dpm) && s.dpm > 0 && Number.isInteger(s.digits)) return s;
  } catch { /* fall through */ }
  return { dpm: 0, digits: 0 };
}
function saveSpeed() {
  try { localStorage.setItem(SPEED_KEY, JSON.stringify(fastest)); } catch { /* not persisted */ }
}

/* Groups of 5 (index = first digit / 5) slipped on in Practice; cleared by drilling */
const MISSED_KEY = 'piExplorerMissed';
function loadMissed() {
  try {
    const arr = JSON.parse(localStorage.getItem(MISSED_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr.filter(n => Number.isInteger(n) && n >= 0 && n < 200) : []);
  } catch { return new Set(); }
}
function saveMissed() {
  try {
    localStorage.setItem(MISSED_KEY, JSON.stringify([...missedGroups]));
    localStorage.setItem(HALF_KEY, JSON.stringify([...halfGroups]));
  } catch { /* not persisted */ }
}

/* Red groups recalled cleanly once in a drill; a second clean recall clears them */
const HALF_KEY = 'piExplorerHalf';
function loadHalf() {
  try {
    const arr = JSON.parse(localStorage.getItem(HALF_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr.filter(n => missedGroups.has(n)) : []);
  } catch { return new Set(); }
}

/* A slip or a peek: the group is red again, and any clean recall no longer counts */
function addMissed(g) {
  missedGroups.add(g);
  halfGroups.delete(g);
  refGroups[g]?.classList.remove('half');
  saveMissed();
}

/* ─── Game state ─── */
let mode        = 'challenge';  /* 'challenge' | 'practice' */
let active      = false;
let start       = 0;            /* index of the first digit in this run */
let pos         = 0;            /* index of the next digit to type */
let slips       = 0;            /* practice-mode mistakes */
let bestScore   = loadBest();
let bestDate    = loadBestDate();
let runStartBest = bestScore;   /* best before this run, to detect a true new record */
let mileSeen    = new Set();
let missedGroups = loadMissed();
let halfGroups   = loadHalf();   /* always a subset of missedGroups */
let streak      = loadStreak();
let fastest     = loadSpeed();
let timed       = { digits: 0, first: 0, last: 0 };  /* Challenge run: digits right, times of the first and last */
let peeks       = 0;             /* practice: digits revealed with Peek this run */
let peekedPos   = -1;            /* index currently revealed by Peek, or -1 */
let clean       = 0;             /* practice: digits typed right without help */
let drill       = null;          /* { queue, hadSlip, cleared, timer } while drilling red groups */
let challengeInView = false;
let milestoneTimer = null;

/* ─── DOM references ─── */
const el = {
  typedDigits:  document.getElementById('typedDigits'),
  cursor:       document.getElementById('gameCursor'),
  currentScore: document.getElementById('currentScore'),
  personalBest: document.getElementById('personalBest'),
  bestDate:     document.getElementById('bestDate'),
  scoreLabel:   document.getElementById('scoreLabel'),
  bestLabel:    document.getElementById('bestLabel'),
  gameStatus:   document.getElementById('gameStatus'),
  gameMsg:      document.getElementById('gameMsg'),
  milestoneMsg: document.getElementById('milestoneMsg'),
  digitHint:    document.getElementById('digitHint'),
  startBtn:     document.getElementById('startBtn'),
  hiddenInput:  document.getElementById('hiddenInput'),
  displayArea:  document.getElementById('piDisplayArea'),
  refDigits:    document.getElementById('refDigits'),
  modeChallenge: document.getElementById('modeChallenge'),
  modePractice:  document.getElementById('modePractice'),
  practiceOpts:  document.getElementById('practiceOpts'),
  startSelect:   document.getElementById('startSelect'),
  drillBtn:      document.getElementById('drillBtn'),
  refDrillBtn:   document.getElementById('refDrillBtn'),
  quest:         document.getElementById('quest'),
  peekBtn:       document.getElementById('peekBtn'),
  peekDigit:     document.getElementById('peekDigit'),
  streak:        document.getElementById('streak'),
  speed:         document.getElementById('speed'),
};

let refGroups = [];  /* one span per 5 digits */
let refRows   = [];  /* one row per 50 digits */

/* ═══════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════ */
buildRefDigits();
buildStartSelect();
resetToIdle();

el.startBtn.addEventListener('click', () => (drill ? resetToIdle() : startGame()));
el.drillBtn.addEventListener('click', startDrill);
/* Same drill, from beside the study list: works in either mode and scrolls up to the digits */
el.refDrillBtn.addEventListener('click', () => {
  setMode('practice');
  startDrill();
  el.displayArea.scrollIntoView({ block: 'center' });
});
/* keep focus on the hidden input so the phone keyboard stays open */
el.peekBtn.addEventListener('mousedown', (e) => e.preventDefault());
el.peekBtn.addEventListener('click', peek);
renderStreak();
el.displayArea.addEventListener('click', () => {
  if (active) el.hiddenInput.focus({ preventScroll: true });
});
el.modeChallenge.addEventListener('click', () => setMode('challenge'));
el.modePractice.addEventListener('click',  () => setMode('practice'));
/* After picking with a mouse or finger, move to the digit display so typing starts the
   run. Keyboard users stay in the menu, where each arrow press is a change. */
let startPickedByPointer = false;
el.startSelect.addEventListener('pointerdown', () => { startPickedByPointer = true; });
el.startSelect.addEventListener('keydown',     () => { startPickedByPointer = false; });
el.startSelect.addEventListener('change', () => {
  resetToIdle();
  if (startPickedByPointer) el.displayArea.focus({ preventScroll: true });
});

/* Only capture digit keys while the challenge is on screen (or its input has focus),
   so typing a number elsewhere on the page doesn't hijack the reader */
new IntersectionObserver((entries) => {
  challengeInView = entries[0].isIntersecting;
}, { threshold: 0.3 }).observe(el.displayArea);

/* Keyboard input (desktop) */
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  /* keys typed in the "Start at" menu or the Archimedes slider belong to them */
  if (e.target !== el.hiddenInput && e.target.matches?.('input, select, textarea')) return;
  if (!challengeInView && document.activeElement !== el.hiddenInput) return;
  if ((e.key === 'p' || e.key === 'P') && canPeek()) {
    e.preventDefault();
    peek();
    return;
  }
  if (!/^[0-9]$/.test(e.key)) return;
  e.preventDefault();
  /* startGame() is synchronous, and preventDefault() above stops the key from
     also reaching the hidden input, so the digit can be processed straight away */
  if (!active) {
    if (drill) return;  /* short pause between drill groups */
    startGame();
  }
  processDigit(e.key);
});

/* Mobile: capture from hidden text input */
el.hiddenInput.addEventListener('input', function () {
  const val = this.value.replace(/\D/g, '');
  this.value = '';
  if (!active || !val) return;
  processDigit(val[val.length - 1]);
});

/* ═══════════════════════════════════════════
   MODE
   ═══════════════════════════════════════════ */
function setMode(m) {
  if (m === mode) return;
  mode = m;
  const practice = mode === 'practice';
  el.modeChallenge.classList.toggle('active', !practice);
  el.modePractice.classList.toggle('active', practice);
  el.modeChallenge.setAttribute('aria-pressed', String(!practice));
  el.modePractice.setAttribute('aria-pressed', String(practice));
  el.practiceOpts.hidden = !practice;
  resetToIdle();
}

/* Facts card button: Practice from digit 761, a 4 and then the six 9s */
const FEYNMAN_START = 760;
document.getElementById('feynmanBtn').addEventListener('click', () => {
  setMode('practice');
  el.startSelect.value = FEYNMAN_START;
  startGame();  /* focuses the input within the tap, so phones open the keyboard */
  el.digitHint.textContent = `Type a ${PI_DIGITS[FEYNMAN_START]}, then the six 9s!`;
  el.displayArea.scrollIntoView({ block: 'center' });
});

/* Clear the board and wait for a new run in the current mode */
function resetToIdle() {
  bankSpeed();  /* a run that's restarted or left still counts */
  timed = { digits: 0, first: 0, last: 0 };
  if (drill) { clearTimeout(drill.timer); drill = null; }
  active = false;
  const practice = mode === 'practice';
  start = practice ? Number(el.startSelect.value) || 0 : 0;
  pos   = start;
  slips = 0;
  peeks = 0;
  clean = 0;
  clearPeek();

  el.typedDigits.innerHTML = '';
  showContext();
  el.cursor.style.display = 'inline';
  el.gameStatus.textContent = 'Ready';
  el.startBtn.textContent   = practice ? 'Start Practice' : 'Start Challenge';
  el.digitHint.textContent  = practice
    ? `Starting at digit ${start + 1}. Press a digit key, or click Start Practice below`
    : 'Press any digit key, or click Start Challenge below';

  hideMsg();
  hideMilestone();
  resetRef();
  scrollRefTo(start);
  updateStats();
  refreshDrillBtn();
}

/* ═══════════════════════════════════════════
   GAME FUNCTIONS
   ═══════════════════════════════════════════ */
function startGame() {
  resetToIdle();
  active   = true;
  mileSeen = new Set();
  runStartBest = bestScore;

  el.gameStatus.textContent = mode === 'practice' ? 'Practising' : 'Playing';
  el.digitHint.textContent  = start === 0
    ? 'Type the first digit after the decimal point…'
    : `Type digit ${start + 1}…`;
  if (mode === 'practice') el.digitHint.textContent += ' (stuck? press P or tap Peek)';
  el.startBtn.textContent   = 'Restart';
  refreshPeekBtn();

  el.hiddenInput.focus({ preventScroll: true });
}

function processDigit(d) {
  if (!active || pos >= TOTAL) return;
  recordActivity();
  const want = PI_DIGITS[pos];
  if (d === want)              correct(d);
  else if (mode === 'practice') slip(want);
  else                          wrong(want);
}

/* Practice runs that start mid-way show the 10 digits before as dimmed context */
function showContext() {
  if (start === 0) return;
  const from = Math.max(0, start - 10);
  if (from > 0) {
    const dots = document.createElement('span');
    dots.className = 'digit-context';
    dots.textContent = '…';
    el.typedDigits.appendChild(dots);
  }
  for (let i = from; i < start; i++) appendDigit(PI_DIGITS[i], 'digit-context', i);
}

function appendDigit(d, cls, i) {
  /* group spacing every 5 digits */
  if (i % 5 === 0 && el.typedDigits.childElementCount > 0) {
    const gap = document.createElement('span');
    gap.className = 'digit-gap';
    gap.innerHTML = '&thinsp;';
    el.typedDigits.appendChild(gap);
  }
  const span = document.createElement('span');
  span.className = cls;
  span.textContent = d;
  el.typedDigits.appendChild(span);
  /* keep the newest digit in view once the display wraps */
  el.displayArea.scrollTop = el.displayArea.scrollHeight;
}

function correct(d) {
  const helped = peekedPos === pos;  /* typed after peeking: right, but not from memory */
  clearPeek();
  appendDigit(d, helped ? 'digit-peeked' : 'digit-ok', pos);
  markRef(pos, helped);
  if (helped) {
    addMissed(Math.floor(pos / 5));
  } else {
    clean++;
  }
  pos++;
  if (drill) { drillStep(); return; }
  if (helped) refreshDrillBtn();

  if (mode === 'challenge') {
    timed.last = performance.now();
    if (!timed.digits) timed.first = timed.last;
    timed.digits++;
  }
  if (mode === 'challenge' && pos > bestScore) {
    bestScore = pos;
    saveBest(bestScore);
    if (pos === runStartBest + 1) saveBestDate();  /* once per run, when the record is first beaten */
  }
  updateStats();
  el.digitHint.textContent = `Digit ${pos} ✓ — now type digit ${pos + 1}…`;

  checkMilestone(pos);
  if (pos >= TOTAL) allComplete();
}

/* Practice: show the right digit in red and carry on */
function slip(want) {
  clearPeek();
  slips++;
  appendDigit(want, 'digit-miss', pos);
  markRef(pos, true);
  addMissed(Math.floor(pos / 5));
  pos++;
  shake();
  if (drill) { drill.hadSlip = true; drillStep(want); return; }
  refreshDrillBtn();
  updateStats();
  el.digitHint.textContent = `Oops — digit ${pos} is ${want}. Keep going with digit ${pos + 1}…`;

  checkMilestone(pos);
  if (pos >= TOTAL) allComplete();
}

function wrong(correctDigit) {
  active = false;
  el.gameStatus.textContent = 'Game Over';
  el.cursor.style.display   = 'none';
  shake();

  const scoreText = pos === 0
    ? 'The first digit after <strong>3.</strong> is…'
    : `You reached digit <strong>${pos}</strong>! Digit ${pos + 1} is…`;

  const speedNote = speedMessage();
  el.gameMsg.className = 'game-msg wrong';
  el.gameMsg.innerHTML =
    `<strong>Not quite!</strong> ${scoreText}` +
    `<span class="wrong-digit-reveal">${correctDigit}</span>` +
    (pos > runStartBest
      ? '🎉 That was a new personal best!'
      : '') +
    speedNote;
  if (pos > runStartBest && pos >= 5) celebrate(false);

  el.digitHint.textContent = 'Click "Try Again" or press a digit key to start over.';
  el.startBtn.textContent  = 'Try Again';
}

function allComplete() {
  active = false;
  el.gameStatus.textContent = 'Complete!';
  el.cursor.style.display   = 'none';
  el.gameMsg.className = 'game-msg best';
  if (mode === 'challenge') {
    el.gameMsg.innerHTML =
      '👑 <strong>INCREDIBLE!</strong> You\'ve recited all 1,000 digits of Pi without a single mistake!<br>You are the <em>Pi Explorer Supreme</em>!' + speedMessage();
  } else {
    const typed = TOTAL - start;
    el.gameMsg.innerHTML = slips === 0
      ? `👑 <strong>Perfect practice!</strong> Digits ${start + 1}–1,000 with no slips. Time for a Challenge run?`
      : `<strong>Practice complete!</strong> ${typed - slips} of ${typed} digits right, ${slips} slip${slips === 1 ? '' : 's'}. The red groups below are the ones to study.`;
  }
  celebrate(true);
  refreshPeekBtn();
  el.digitHint.textContent = 'Click "Play Again" or press a digit key to start over.';
  el.startBtn.textContent  = 'Play Again';
}

function updateStats() {
  if (drill) {
    el.scoreLabel.textContent   = 'Groups Left';
    el.bestLabel.textContent    = 'Slips';
    el.currentScore.textContent = drill.queue.length;
    el.personalBest.textContent = slips;
    el.bestDate.textContent     = peekText();
  } else if (mode === 'practice') {
    el.scoreLabel.textContent   = 'Correct';
    el.bestLabel.textContent    = 'Slips';
    el.currentScore.textContent = clean;
    el.personalBest.textContent = slips;
    el.bestDate.textContent     = peekText();
  } else {
    el.scoreLabel.textContent   = 'Current Score';
    el.bestLabel.innerHTML      = 'Personal Best <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-star"/></svg>';
    el.currentScore.textContent = pos;
    el.personalBest.textContent = bestScore;
    const when = bestScore > 0 && bestDate ? formatBestDate(bestDate) : '';
    el.bestDate.textContent     = when ? `set ${when}` : '';
  }
  renderSpeed();
  refreshPeekBtn();
}

const peekText = () => (peeks ? `${peeks} peek${peeks === 1 ? '' : 's'}` : '');

function shake() {
  el.displayArea.classList.remove('shake');
  void el.displayArea.offsetWidth; /* reflow to restart animation */
  el.displayArea.classList.add('shake');
  setTimeout(() => el.displayArea.classList.remove('shake'), 500);
}

/* ═══════════════════════════════════════════
   DRILL — repeat each red group until it's typed perfectly
   ═══════════════════════════════════════════ */
function refreshDrillBtn() {
  const n = missedGroups.size;
  for (const btn of [el.drillBtn, el.refDrillBtn]) {
    btn.hidden = n === 0 || !!drill;
    btn.textContent = `Drill my red groups (${n})`;
  }
  const half = halfGroups.size;
  el.quest.hidden = n === 0;
  el.quest.textContent = `Red-group quest: ${n} left` + (half ? ` · ${half} halfway there` : '');
}

function startDrill() {
  resetToIdle();
  if (!missedGroups.size) return;
  drill = { queue: [...missedGroups].sort((a, b) => a - b), hadSlip: false, cleared: 0, timer: null };
  slips = 0;
  peeks = 0;
  hideMsg();
  el.startBtn.textContent = 'Stop Drill';
  refreshDrillBtn();
  nextDrillGroup();
}

function nextDrillGroup() {
  start = drill.queue[0] * 5;
  pos   = start;
  drill.hadSlip = false;
  clearPeek();
  el.typedDigits.innerHTML = '';
  showContext();
  el.cursor.style.display   = 'inline';
  el.gameStatus.textContent = 'Drilling';
  el.digitHint.textContent  = `Drill: type digits ${start + 1}–${start + 5}… (clean recall ${halfGroups.has(drill.queue[0]) ? 2 : 1} of 2)`;
  scrollRefTo(start);
  active = true;
  updateStats();
  el.hiddenInput.focus({ preventScroll: true });
}

/* After each digit in a drill; `want` is set when it was a slip */
function drillStep(want) {
  if (pos < start + 5) {
    updateStats();
    el.digitHint.textContent = want
      ? `Oops — digit ${pos} is ${want}. Keep going…`
      : `Digit ${pos} ✓ — keep going…`;
    return;
  }
  /* group finished */
  active = false;
  const g = drill.queue.shift();
  if (drill.hadSlip) {
    drill.queue.push(g);
    el.digitHint.textContent = `Not quite — digits ${start + 1}–${start + 5} will come round again.`;
  } else if (!halfGroups.has(g)) {
    halfGroups.add(g);
    saveMissed();
    refGroups[g].classList.add('half');
    drill.queue.push(g);
    el.digitHint.textContent = `✓ Digits ${start + 1}–${start + 5}: halfway! One more clean recall clears them.`;
  } else {
    missedGroups.delete(g);
    halfGroups.delete(g);
    saveMissed();
    refGroups[g].classList.remove('missed', 'half');
    refGroups[g].classList.add('lit');
    drill.cleared++;
    el.digitHint.textContent = `✓ Digits ${start + 1}–${start + 5} cleared!`;
  }
  updateStats();
  refreshDrillBtn();
  if (drill.queue.length) drill.timer = setTimeout(nextDrillGroup, 900);
  else finishDrill();
}

function finishDrill() {
  const n = drill.cleared;
  drill = null;
  pos = start; slips = 0; peeks = 0;
  el.gameStatus.textContent = 'Complete!';
  el.cursor.style.display   = 'none';
  el.gameMsg.className = 'game-msg best';
  el.gameMsg.innerHTML = `🎉 <strong>Quest complete! All red groups cleared!</strong> You recalled ${n === 1 ? 'the last group' : `${n} groups`} cleanly, twice${n === 1 ? '' : ' each'}.`;
  celebrate(true);
  el.startBtn.textContent  = 'Start Practice';
  el.digitHint.textContent = 'Pick a starting point, then press a digit key or click Start Practice.';
  updateStats();
  refreshDrillBtn();
}

/* ═══════════════════════════════════════════
   PEEK (Practice and Drill only)
   ═══════════════════════════════════════════ */
function canPeek() { return active && mode === 'practice'; }

function refreshPeekBtn() { el.peekBtn.hidden = !canPeek(); }

/* Show the next digit faintly; typing it then counts as helped, not remembered */
function peek() {
  if (!canPeek() || peekedPos === pos || pos >= TOTAL) return;
  peekedPos = pos;
  peeks++;
  if (drill) drill.hadSlip = true;  /* a peeked group has to come round again */
  el.peekDigit.textContent = PI_DIGITS[pos];
  el.digitHint.textContent = `Peek: digit ${pos + 1} is ${PI_DIGITS[pos]} — now type it.`;
  updateStats();
  el.hiddenInput.focus({ preventScroll: true });
}

function clearPeek() {
  peekedPos = -1;
  el.peekDigit.textContent = '';
}

/* ═══════════════════════════════════════════
   SPEED (Challenge only)
   ═══════════════════════════════════════════ */
/* Digits a minute from the first digit to the last right one, so thinking time before
   the start, or before the mistake that ends a run, doesn't count. 0 = too early to say */
function speedNow() {
  if (timed.digits < 5) return 0;
  return Math.round((timed.digits - 1) * 60000 / Math.max(1, timed.last - timed.first));
}

/* Keep this run's speed if it's a record; true when it is */
function bankSpeed() {
  const dpm = speedNow();
  if (timed.digits < SPEED_MIN || dpm <= fastest.dpm) return false;
  fastest = { dpm, digits: timed.digits };
  saveSpeed();
  return true;
}
window.addEventListener('pagehide', bankSpeed);

/* For the end-of-run message */
function speedMessage() {
  const dpm = speedNow();
  if (!dpm) return '';
  const record = bankSpeed();
  renderSpeed();
  return `<br>⚡ ${dpm} digits a minute${record ? ': your fastest yet!' : '.'}`;
}

function renderSpeed() {
  el.speed.hidden = mode !== 'challenge';
  const dpm = speedNow();
  if (dpm)              el.speed.textContent = `⚡ ${dpm} digits a minute` + (fastest.dpm ? ` · fastest ${fastest.dpm}` : '');
  else if (fastest.dpm) el.speed.textContent = `⚡ Fastest: ${fastest.dpm} digits a minute, over ${fastest.digits.toLocaleString('en')} digits`;
  else                  el.speed.textContent = `⚡ Type ${SPEED_MIN} digits in one run to set a speed record`;
}

/* ═══════════════════════════════════════════
   DAILY STREAK
   ═══════════════════════════════════════════ */
/* Called on every digit; does real work only on the first digit of a new day */
function recordActivity() {
  const today = localISO();
  if (streak.last === today) return;
  streak.count = streak.last === localISO(-1) ? streak.count + 1 : 1;
  streak.last  = today;
  saveStreak();
  renderStreak();
  if (streak.count > 1) showMilestone(`🔥 ${streak.count} days in a row! Come back tomorrow to make it ${streak.count + 1}.`);
}

function renderStreak() {
  const { last, count } = streak;
  let text = '';
  if (last === localISO()) {
    text = count === 1
      ? '🔥 Day 1 of your streak — come back tomorrow to keep it going'
      : `🔥 ${count}-day streak`;
  } else if (last === localISO(-1)) {
    text = `🔥 ${count}-day streak — play today to keep it going!`;
  }
  el.streak.textContent = text;
  el.streak.hidden = !text;
}

/* ═══════════════════════════════════════════
   MILESTONE SYSTEM
   ═══════════════════════════════════════════ */
function checkMilestone(count) {
  for (const m of MILESTONES) {
    if (count !== m.at || mileSeen.has(m.at)) continue;
    if (drill) return;
    if (mode === 'practice' && !(m.anyMode && start <= m.from)) continue;
    mileSeen.add(m.at);
    showMilestone(m.msg);
    celebrate(false);
    return;
  }
}

function showMilestone(msg) {
  el.milestoneMsg.textContent = msg;
  el.milestoneMsg.classList.add('visible');
  clearTimeout(milestoneTimer);
  milestoneTimer = setTimeout(() => {
    el.milestoneMsg.classList.remove('visible');
  }, 5000);
}
function hideMilestone() {
  clearTimeout(milestoneTimer);
  el.milestoneMsg.classList.remove('visible');
  el.milestoneMsg.textContent = '';
}
function hideMsg() {
  el.gameMsg.className  = 'game-msg';
  el.gameMsg.innerHTML  = '';
}

/* ═══════════════════════════════════════════
   CONFETTI (skipped when reduced motion is on)
   ═══════════════════════════════════════════ */
const CONFETTI_COLORS = ['#f0c840', '#c9a227', '#faf0c8', '#e8d5a8', '#1a9090', '#c0391b'];
let confettiCanvas = null, confettiParts = [], confettiRunning = false;

function celebrate(big) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!confettiCanvas) {
    confettiCanvas = document.createElement('canvas');
    confettiCanvas.className = 'confetti-canvas';
    confettiCanvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(confettiCanvas);
  }
  const dpr = window.devicePixelRatio || 1;
  confettiCanvas.width  = window.innerWidth * dpr;
  confettiCanvas.height = window.innerHeight * dpr;
  confettiCanvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);

  /* burst from the top centre of the digit display */
  const r = el.displayArea.getBoundingClientRect();
  const ox = r.left + r.width / 2, oy = Math.max(40, r.top);
  const n = big ? 160 : 60;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9;  /* mostly upward */
    const v = (big ? 9 : 6) + Math.random() * (big ? 8 : 5);
    confettiParts.push({
      x: ox + (Math.random() - 0.5) * r.width * 0.4, y: oy,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
      w: 5 + Math.random() * 6, h: 3 + Math.random() * 4,
      pi: Math.random() < 0.15,  /* a few golden π symbols */
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      life: 0, max: 90 + Math.random() * 60,
    });
  }
  if (!confettiRunning) { confettiRunning = true; requestAnimationFrame(confettiFrame); }
}

function confettiFrame() {
  const ctx = confettiCanvas.getContext('2d');
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  confettiParts = confettiParts.filter(p => p.life < p.max && p.y < window.innerHeight + 20);
  for (const p of confettiParts) {
    p.life++;
    p.vy += 0.25; p.vx *= 0.985; p.vy *= 0.985;
    p.x += p.vx;  p.y += p.vy;  p.rot += p.vr;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (p.max - p.life) / 30);
    ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    if (p.pi) {
      ctx.fillStyle = '#f0c840';
      ctx.font = 'bold 16px Georgia, serif';
      ctx.fillText('π', -5, 5);
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    }
    ctx.restore();
  }
  if (confettiParts.length) requestAnimationFrame(confettiFrame);
  else { confettiRunning = false; ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); }
}

/* ═══════════════════════════════════════════
   REFERENCE DIGITS (rows of 50, groups of 5)
   ═══════════════════════════════════════════ */
function buildRefDigits() {
  el.refDigits.innerHTML = '';
  for (let r = 0; r < TOTAL; r += 50) {
    const row = document.createElement('div');
    row.className = 'ref-row';
    const label = document.createElement('span');
    label.className = 'ref-row-label';
    label.textContent = r + 1;
    const groups = document.createElement('div');
    groups.className = 'ref-row-groups';
    for (let i = r; i < Math.min(r + 50, TOTAL); i += 5) {
      const span = document.createElement('span');
      span.className = 'ref-group';
      span.textContent = PI_DIGITS.slice(i, i + 5);
      groups.appendChild(span);
      refGroups.push(span);
    }
    row.append(label, groups);
    el.refDigits.appendChild(row);
    refRows.push(row);
  }
}

function buildStartSelect() {
  for (let s = 0; s < TOTAL; s += 10) {
    const opt = document.createElement('option');
    opt.value = s;
    opt.textContent = `Digits ${s + 1}–${s + 10}`;
    el.startSelect.appendChild(opt);
  }
}

function resetRef() {
  for (const g of refGroups) g.classList.remove('lit', 'missed', 'half');
  for (const i of missedGroups) refGroups[i]?.classList.add('missed');
  for (const i of halfGroups) refGroups[i]?.classList.add('half');
}

/* Called after digit index i has been typed */
function markRef(i, missed) {
  const g = refGroups[Math.floor(i / 5)];
  if (!g) return;
  if (missed) g.classList.add('missed');
  if (i % 5 === 4) g.classList.add('lit');
  if ((i + 1) % 50 === 0) scrollRefTo(i + 1);
}

/* Scroll the study box (not the page) to the row holding digit index i */
function scrollRefTo(i) {
  const row = refRows[Math.floor(i / 50)];
  if (row) el.refDigits.scrollTop = row.offsetTop - 6;
}

/* ═══════════════════════════════════════════
   FLOATING PI DIGITS (HERO ATMOSPHERE)
   ═══════════════════════════════════════════ */
function createFloatingDigits() {
  const container = document.getElementById('floatingDigits');
  if (!container) return;

  const digits = '31415926535897932384626433832795028841971693993751058209749';
  const count = window.innerWidth < 600 ? 10 : 20;

  for (let i = 0; i < count; i++) {
    const span = document.createElement('span');
    span.className = 'float-d';
    span.textContent = digits[i % digits.length];
    span.style.setProperty('--x',     `${Math.random() * 100}%`);
    span.style.setProperty('--dur',   `${12 + Math.random() * 18}s`);
    span.style.setProperty('--delay', `${-Math.random() * 25}s`);
    span.style.setProperty('--sz',    `${1.2 + Math.random() * 2.8}rem`);
    container.appendChild(span);
  }
}

createFloatingDigits();

/* ═══════════════════════════════════════════
   TIMELINE ANIMATIONS
   ═══════════════════════════════════════════ */
(function () {
  /* 1 — Draw the vertical line when the timeline enters view */
  const timelineEl = document.querySelector('.timeline');
  if (timelineEl) {
    new IntersectionObserver((entries, obs) => {
      if (entries[0].isIntersecting) {
        timelineEl.classList.add('tl-draw');
        obs.disconnect();
      }
    }, { threshold: 0.04 }).observe(timelineEl);
  }

  /* 2 — Reveal each item as it scrolls into view */
  const tlItems = document.querySelectorAll('.tl-item');
  if (tlItems.length) {
    const itemObs = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('tl-visible');
          itemObs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.18, rootMargin: '0px 0px -40px 0px' });

    tlItems.forEach(item => itemObs.observe(item));
  }
})();

/* ═══════════════════════════════════════════
   ARCHIMEDES POLYGON EXPLORER
   ═══════════════════════════════════════════ */
(function () {
  const slider = document.getElementById('archSides');
  if (!slider) return;
  const out    = document.getElementById('archSidesOut');
  const inner  = document.getElementById('archInner');
  const outer  = document.getElementById('archOuter');
  const upper  = document.getElementById('archUpper');
  const lower  = document.getElementById('archLower');
  const gap    = document.getElementById('archGap');
  const piOut  = document.getElementById('archPi');
  const status = document.getElementById('archStatus');
  const dbl    = document.getElementById('archDouble');
  const steps  = document.querySelectorAll('.arch-steps button');

  /* Past 96 sides ordinary numbers run out of digits, so the doubling chain
     (6, 12, 24 … 3 × 2²⁸) is worked out in whole numbers scaled by 10⁴⁰, with
     Archimedes' own rule: new outside = 2ab ÷ (a + b), new inside = √(new outside × b) */
  const SCALE = 10n ** 40n;
  const isqrt = (v) => {
    let x = 1n << BigInt(Math.ceil(v.toString(2).length / 2));
    for (;;) { const y = (x + v / x) >> 1n; if (y >= x) return x; x = y; }
  };
  const AL_KASHI = 3 * 2 ** 28;
  const chain = new Map();
  for (let n = 6, a = isqrt(12n * SCALE * SCALE), b = 3n * SCALE; n <= AL_KASHI; n *= 2) {
    chain.set(n, { hi: a, lo: b });
    a = (2n * a * b) / (a + b);
    b = isqrt(a * b);
  }
  /* scaled whole number → text with d decimal places, rounded down (or up) */
  const text = (v, d, up = false) => {
    const unit = 10n ** BigInt(40 - d);
    const s = ((up ? v + unit - 1n : v) / unit).toString().padStart(d + 1, '0');
    return `${s.slice(0, -d)}.${s.slice(-d)}`;
  };
  /* decimal places on which both polygons agree */
  const agreed = (lo, hi) => {
    const x = text(lo, 38), y = text(hi, 38);
    let i = 0;
    while (x[i] === y[i]) i++;
    return Math.max(0, i - 2);
  };
  const LANDMARKS = {
    96:   'This is where Archimedes stopped, around 250 BC.',
    3072: 'Liu Hui got this far in China in 263 AD.',
    [AL_KASHI]: 'You\'ve reached al-Kashi\'s polygon from 1424: a world record in its day!',
  };
  let sides = Number(slider.value);

  /* n vertices on radius R, first one at the top. With the same angles, the
     outer polygon's sides touch the circle half-way between its corners. */
  const points = (n, R) => Array.from({ length: n }, (_, k) => {
    const a = -Math.PI / 2 + (2 * Math.PI * k) / n;
    return `${(R * Math.cos(a)).toFixed(2)},${(R * Math.sin(a)).toFixed(2)}`;
  }).join(' ');

  function draw(n) {
    sides = n;
    steps.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.sides) === n)));
    dbl.textContent = n === AL_KASHI ? 'Start again from 6' : 'Keep doubling!';
    const exact  = chain.get(n);
    const places = exact ? agreed(exact.lo, exact.hi) : 0;
    status.textContent = [
      LANDMARKS[n],
      places ? `Both polygons agree on the first ${places} decimal place${places === 1 ? '' : 's'} of π.` : '',
      n === 192 ? 'They look just like the circle now, but the numbers keep closing in.' : '',
    ].filter(Boolean).join(' ');
    if (n > 96) { drawBig(n, exact); return; }

    const lo = n * Math.sin(Math.PI / n);   /* inside perimeter ÷ diameter */
    const hi = n * Math.tan(Math.PI / n);   /* outside perimeter ÷ diameter */
    inner.setAttribute('points', points(n, 100));
    outer.setAttribute('points', points(n, 100 / Math.cos(Math.PI / n)));
    out.textContent   = n;
    lower.textContent = lo.toFixed(5);
    upper.textContent = hi.toFixed(5);
    gap.textContent   = (hi - lo).toFixed(5);
    piOut.textContent = '3.14159…';
    slider.setAttribute('aria-valuetext', `${n} sides: π is between ${lo.toFixed(4)} and ${hi.toFixed(4)}`);
  }

  /* More than 96 sides: too close to the circle to draw apart, so only the numbers change */
  function drawBig(n, { lo, hi }) {
    /* enough decimals to show the trap's first two digits; rounding the inside down and
       the outside up means the numbers shown always have π between them */
    const d = Math.max(5, 42 - (hi - lo).toString().length);
    const circle = points(96, 100);
    inner.setAttribute('points', circle);
    outer.setAttribute('points', circle);
    out.textContent   = n.toLocaleString('en');
    lower.textContent = text(lo, d);
    upper.textContent = text(hi, d, true);
    piOut.textContent = `3.${PI_DIGITS.slice(0, d)}…`;
    const scaled = (s) => BigInt(s.replace('.', '')) * 10n ** BigInt(40 - d);
    gap.textContent   = text(scaled(upper.textContent) - scaled(lower.textContent), d);  /* matches the numbers shown */
    slider.setAttribute('aria-valuetext', `${out.textContent} sides`);
  }

  dbl.addEventListener('click', () => {
    const next = sides === AL_KASHI ? 6 : [...chain.keys()].find(n => n > sides);
    slider.value = Math.min(next, 96);
    draw(next);
  });

  slider.addEventListener('input', () => draw(Number(slider.value)));
  steps.forEach(b => b.addEventListener('click', () => {
    slider.value = b.dataset.sides;
    draw(Number(b.dataset.sides));
  }));
  draw(Number(slider.value));
})();

/* ═══════════════════════════════════════════
   PRINTABLE STUDY SHEET
   Built when the button is pressed; an ordinary Ctrl+P still prints the page itself
   ═══════════════════════════════════════════ */
(function () {
  const btn   = document.getElementById('printBtn');
  const sheet = document.getElementById('printSheet');
  if (!btn || !sheet) return;
  const make = (tag, cls, text = '') => {
    const e = document.createElement(tag);
    e.className = cls;
    e.textContent = text;
    return e;
  };

  /* rows of `perRow` digits in groups of 5; `fill` makes what goes in each group */
  function rows(count, perRow, cls, fill) {
    const box = make('div', cls);
    for (let i = 0; i < count; i += perRow) {
      const row = make('div', 'ps-row');
      row.append(make('span', 'ps-label', String(i + 1)));
      for (let j = i; j < Math.min(i + perRow, count); j += 5) row.append(fill(j));
      box.append(row);
    }
    return box;
  }

  function build(count, blank) {
    const red = [...missedGroups].filter(g => g * 5 < count).length;
    const digits = make('section', 'ps-page');
    digits.append(
      make('h1', 'ps-title', `The first ${count.toLocaleString('en')} digits of π`),
      make('p', 'ps-note', 'The small numbers count the digits after “3.”' +
        (red ? ` Boxed groups are your red groups: practise ${red === 1 ? 'that one' : `those ${red}`} most.` : '')),
      make('p', 'ps-three', '3.'),
      rows(count, 50, 'ps-digits', j =>
        make('span', missedGroups.has(j / 5) ? 'ps-group ps-red' : 'ps-group', PI_DIGITS.slice(j, j + 5))),
    );
    sheet.replaceChildren(digits);
    if (!blank) return;
    const boxes = make('section', 'ps-page ps-blank');
    boxes.append(
      make('h1', 'ps-title', 'Now from memory!'),
      make('p', 'ps-note', 'Hide the other page and write one digit in each box. Then check, and circle any you missed.'),
      make('p', 'ps-three', '3.'),
      rows(count, 25, 'ps-boxes', () => {
        const g = make('span', 'ps-group');
        for (let k = 0; k < 5; k++) g.append(make('i', 'ps-box'));
        return g;
      }),
      make('p', 'ps-score', 'Date ______________     Digits right before my first mistake: ________'),
    );
    sheet.append(boxes);
  }

  btn.addEventListener('click', () => {
    build(Number(document.getElementById('printCount').value), document.getElementById('printBlank').checked);
    document.documentElement.classList.add('printing-sheet');
    window.print();
  });
  window.addEventListener('afterprint', () => {
    document.documentElement.classList.remove('printing-sheet');
    sheet.replaceChildren();
  });
})();

/* ═══════════════════════════════════════════
   BUFFON'S NEEDLE
   Needle length = gap between lines = 1 unit, so the chance of crossing is 2 ÷ π
   ═══════════════════════════════════════════ */
(function () {
  const canvas = document.getElementById('needleCanvas');
  if (!canvas) return;
  const ctx     = canvas.getContext('2d');
  const countEl = document.getElementById('needleCount');
  const hitsEl  = document.getElementById('needleHits');
  const piEl    = document.getElementById('needlePi');
  const offEl   = document.getElementById('needleOff');
  const status  = document.getElementById('needleStatus');
  const ROWS    = 6;      /* lines on the board, at heights 0.5, 1.5, … 5.5 */
  const SHOWN   = 300;    /* draw only the newest needles, or the board fills up */
  const calm    = window.matchMedia('(prefers-reduced-motion: reduce)');
  let dropped = 0, hits = 0, waiting = 0, frame = 0;
  let needles = [];

  /* A random direction without using π: pick points in a square until one lands
     inside the circle, then point the needle that way */
  function direction() {
    for (;;) {
      const x = Math.random() * 2 - 1, y = Math.random() * 2 - 1;
      const r = Math.hypot(x, y);
      if (r > 0.01 && r <= 1) return [x / r, y / r];
    }
  }

  function dropOne() {
    const [dx, dy] = direction();
    const y = Math.random() * ROWS;                      /* height of the needle's middle */
    const toLine = Math.abs(y - (Math.floor(y) + 0.5));  /* distance to the nearest line */
    const hit = toLine <= Math.abs(dy) / 2;
    needles.push({ x: Math.random(), y, dx, dy, hit });
    if (needles.length > SHOWN) needles.shift();
    dropped++;
    if (hit) hits++;
  }

  function paint() {
    const scale = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width  = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.scale(scale, scale);
    const unit = h / ROWS;
    const line = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(201,162,39,0.55)';
    ctx.lineWidth = 1;
    for (let i = 0; i < ROWS; i++) line(0, (i + 0.5) * unit, w, (i + 0.5) * unit);
    for (const n of needles) {
      /* crossing needles are thicker as well as a different colour */
      ctx.strokeStyle = n.hit ? '#ff8070' : 'rgba(95,208,208,0.6)';
      ctx.lineWidth   = n.hit ? 2.5 : 1.25;
      const cx = n.x * w, cy = n.y * unit, ax = (n.dx * unit) / 2, ay = (n.dy * unit) / 2;
      line(cx - ax, cy - ay, cx + ax, cy + ay);
    }
    countEl.textContent = dropped.toLocaleString('en');
    hitsEl.textContent  = hits.toLocaleString('en');
    const guess = hits ? (2 * dropped) / hits : 0;
    piEl.textContent  = hits ? guess.toFixed(4) : '—';
    offEl.textContent = hits ? Math.abs(guess - Math.PI).toFixed(4) : '—';
  }

  /* Said once each batch has landed, so screen readers aren't flooded */
  function report() {
    if (!dropped) { status.textContent = ''; return; }
    if (!hits)    { status.textContent = 'No needle has crossed a line yet. Drop some more!'; return; }
    /* typical error of the estimate: about 2.37 ÷ √needles */
    const usual = 2.37 / Math.sqrt(dropped);
    status.textContent = dropped < 30
      ? `Your estimate is ${piEl.textContent}. With so few needles it jumps around a lot. Keep going!`
      : `Your estimate is ${piEl.textContent}. With ${countEl.textContent} needles, being off by about ${usual.toFixed(usual < 0.1 ? 3 : 2)} is normal. One more correct digit takes about 100 times as many needles.`;
  }

  function step() {
    const n = calm.matches ? waiting : Math.min(waiting, Math.max(1, Math.ceil(waiting / 20)));
    for (let i = 0; i < n; i++) dropOne();
    waiting -= n;
    paint();
    frame = waiting ? requestAnimationFrame(step) : 0;
    if (!waiting) report();
  }

  document.querySelectorAll('#buffon [data-drop]').forEach(b => b.addEventListener('click', () => {
    waiting += Number(b.dataset.drop);
    if (!frame) frame = requestAnimationFrame(step);
  }));
  document.getElementById('needleReset').addEventListener('click', () => {
    cancelAnimationFrame(frame);
    dropped = hits = waiting = frame = 0;
    needles = [];
    paint();
    report();
  });
  new ResizeObserver(paint).observe(canvas);
})();

/* ═══════════════════════════════════════════
   FIND YOUR BIRTHDAY IN π
   pi-million.txt (the million digits after "3.") is fetched on the first search only.
   The date never leaves the page: nothing is stored or sent
   ═══════════════════════════════════════════ */
(function () {
  const form = document.getElementById('bdayForm');
  if (!form) return;
  const monthEl = document.getElementById('bdayMonth');
  const dayEl   = document.getElementById('bdayDay');
  const yearEl  = document.getElementById('bdayYear');
  const status  = document.getElementById('bdayStatus');
  const results = document.getElementById('bdayResults');
  const MONTHS  = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  const two    = (n) => String(n).padStart(2, '0');
  const daysIn = (m) => new Date(2000, m, 0).getDate();   /* 2000 was a leap year */
  const leap   = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  let digits = null, search = 0;

  MONTHS.forEach((name, i) => monthEl.add(new Option(name, i + 1)));
  function fillDays() {
    const keep = Number(dayEl.value) || 1, last = daysIn(Number(monthEl.value));
    dayEl.replaceChildren();
    for (let d = 1; d <= last; d++) dayEl.add(new Option(d, d));
    dayEl.value = Math.min(keep, last);
  }
  monthEl.addEventListener('change', fillDays);
  fillDays();

  async function load() {
    if (digits) return digits;
    const res = await fetch('pi-million.txt');
    const text = res.ok ? (await res.text()).trim() : '';
    if (text.length !== 1000000 || !text.startsWith(PI_DIGITS)) throw new Error('digits not loaded');
    return (digits = text);
  }

  /* one result: what was looked for, where it is, and the digits around it */
  function show(label, code) {
    const at  = digits.indexOf(code);
    const box = document.createElement('div');
    box.className = 'bday-result';
    const head = document.createElement('p');
    head.append(`${label}: `, Object.assign(document.createElement('strong'), { textContent: code }));
    const where = document.createElement('p');
    box.append(head);
    if (at < 0) {
      where.textContent = 'Not in the first million digits. It may be waiting further on!';
    } else {
      const strip = document.createElement('p');
      strip.className = 'bday-digits';
      const mark = Object.assign(document.createElement('mark'), { textContent: code });
      strip.append(at > 5 ? '…' : '3.', digits.slice(Math.max(0, at - 5), at), mark,
        digits.slice(at + code.length, at + code.length + 5) + '…');
      where.textContent = `Starts at digit ${(at + 1).toLocaleString('en')}.` +
        (at + code.length <= TOTAL ? ' That\'s inside the 1,000 digits of the Pi Challenge!' : '');
      box.append(strip);
    }
    box.append(where);
    results.append(box);
    return at;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mine = ++search;
    const m = Number(monthEl.value), d = Number(dayEl.value), year = yearEl.value.trim();
    results.replaceChildren();
    if (year && !/^\d{4}$/.test(year)) {
      status.textContent = 'Type the year with four digits, or leave it empty.';
      yearEl.focus();
      return;
    }
    if (year && m === 2 && d === 29 && !leap(Number(year))) {
      status.textContent = `There was no February 29 in ${year}. Try another year.`;
      return;
    }
    if (!digits) status.textContent = 'Fetching a million digits of π…';
    try {
      await load();
    } catch {
      if (mine === search) status.textContent = 'The digits couldn\'t be loaded. Check your internet connection and try again.';
      return;
    }
    if (mine !== search) return;   /* a newer search has taken over */
    const date = `${MONTHS[m - 1]} ${d}`;
    const at = show('Month and day', two(m) + two(d));
    if (!year) {
      status.textContent = `Found ${date} in π, starting at digit ${(at + 1).toLocaleString('en')}!`;
      return;
    }
    const yy = year.slice(2), first = two(m) + two(d) + yy, second = two(d) + two(m) + yy;
    let full = show('Month, day and year', first) >= 0;
    if (second !== first) full = show('Day, month and year', second) >= 0 || full;
    status.textContent = full
      ? `Found ${date}, ${year} in π, year and all!`
      : `Found ${date} in π, but not with the year this time.`;
  });
})();

/* ═══════════════════════════════════════════
   NAVBAR — subtle shadow on scroll
   ═══════════════════════════════════════════ */
const navBar = document.getElementById('navbar');
window.addEventListener('scroll', () => {
  if (!navBar) return;
  navBar.classList.toggle('scrolled', window.scrollY > 60);
}, { passive: true });

/* ═══════════════════════════════════════════
   COPY LINK BUTTON
   ═══════════════════════════════════════════ */
const SITE_URL = 'https://highviewone.github.io/pi-explorer/';
/* Phones and tablets: open the device's own share menu (Messages, WhatsApp, …) */
const shareBtn = document.getElementById('shareBtn');
if (shareBtn && navigator.share && window.matchMedia('(pointer: coarse)').matches) {
  shareBtn.hidden = false;
  shareBtn.addEventListener('click', async () => {
    try {
      await navigator.share({
        title: 'Pi Explorer',
        text: 'Explore the story of π, and test how many digits you can remember.',
        url: SITE_URL,
      });
    } catch (err) {
      if (err.name !== 'AbortError') copyBtn.click();  /* AbortError: menu closed without sharing */
    }
  });
}

const copyBtn = document.getElementById('copyBtn');
if (copyBtn) {
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(SITE_URL);
    } catch {
      /* clipboard blocked (e.g. no HTTPS) — let the user copy it by hand */
      window.prompt('Copy this link:', SITE_URL);
      return;
    }
    copyBtn.textContent = '✓';
    document.getElementById('copyStatus').textContent = 'Link copied';
    copyBtn.setAttribute('aria-label', 'Link copied');
    copyBtn.classList.add('copied');
    setTimeout(() => {
      copyBtn.textContent = '🔗';
      document.getElementById('copyStatus').textContent = '';
      copyBtn.setAttribute('aria-label', 'Copy link');
      copyBtn.classList.remove('copied');
    }, 2000);
  });
}

/* ═══════════════════════════════════════════
   HAMBURGER MENU
   ═══════════════════════════════════════════ */
const hamburgerBtn = document.getElementById('hamburgerBtn');
let menuOpenedAtY = 0;  /* scroll position when the mobile menu was opened */

if (hamburgerBtn && navBar) {
  /* Toggle open/close */
  hamburgerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = navBar.classList.toggle('open');
    hamburgerBtn.setAttribute('aria-expanded', isOpen);
    if (isOpen) menuOpenedAtY = window.scrollY;
  });

  /* Close when a nav link is tapped */
  document.querySelectorAll('#navMenu a').forEach(link => {
    link.addEventListener('click', () => {
      navBar.classList.remove('open');
      hamburgerBtn.setAttribute('aria-expanded', 'false');
    });
  });

  /* Close when tapping anywhere outside the nav */
  document.addEventListener('click', (e) => {
    if (!navBar.contains(e.target)) {
      navBar.classList.remove('open');
      hamburgerBtn.setAttribute('aria-expanded', 'false');
    }
  });

  /* Close once the user really scrolls the page. A small threshold ignores the
     few pixels a mobile browser shifts when its address bar shows or hides. */
  window.addEventListener('scroll', () => {
    if (!navBar.classList.contains('open')) return;
    if (Math.abs(window.scrollY - menuOpenedAtY) < 60) return;
    navBar.classList.remove('open');
    hamburgerBtn.setAttribute('aria-expanded', 'false');
  }, { passive: true });

  /* Close on Escape and return focus to the toggle */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && navBar.classList.contains('open')) {
      navBar.classList.remove('open');
      hamburgerBtn.setAttribute('aria-expanded', 'false');
      hamburgerBtn.focus();
    }
  });
}

/* ═══════════════════════════════════════════
   OFFLINE SUPPORT (service worker; needs http(s), not file://)
   ═══════════════════════════════════════════ */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* site still works online */ });
  });
}
