// Browser tests for Pi Explorer. Run with `npm test` (see playwright.config.js).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

/* ── helpers ── */

/* First n digits of π after the decimal point, computed independently with
   Machin's formula (π = 16·arctan(1/5) − 4·arctan(1/239)) */
function machinDigits(n) {
  const unity = 10n ** BigInt(n + 20);
  const arccot = (x) => {
    let sum = unity / x, term = sum, k = 3n, sign = -1n;
    const x2 = x * x;
    while (term) { term /= x2; sum += sign * (term / k); sign = -sign; k += 2n; }
    return sum;
  };
  const pi = 4n * (4n * arccot(5n) - arccot(239n));
  return pi.toString().slice(1, n + 1);
}
const DIGITS = machinDigits(1000);
const wrongDigit = (d) => String((Number(d) + 1) % 10);

/* Fail the test on any uncaught page error */
function trackErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/* Scroll the game into view and wait for the page to notice (digit keys are
   only captured while the game is on screen) */
async function toGame(page) {
  await page.locator('#piDisplayArea').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
}

async function type(page, digits) {
  for (const d of digits) await page.keyboard.press(d);
}

/* ── content and deploy ── */

test('the game uses the true first 1,000 digits of π', async ({ page }) => {
  await page.goto('./');
  const siteDigits = await page.evaluate(() => PI_DIGITS);
  expect(siteDigits).toHaveLength(1000);
  expect(siteDigits).toBe(DIGITS);
  expect(siteDigits.indexOf('999999')).toBe(761);  /* Feynman Point: digits 762–767 */
});

/* width and height from a PNG file's header */
function pngSize(file) {
  const b = fs.readFileSync(path.join(ROOT, file));
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

test('link preview tags are complete and match the image', async ({ page }) => {
  await page.goto('./');
  const meta = (k) => page.locator(`meta[property="${k}"], meta[name="${k}"]`).getAttribute('content');
  const url = 'https://highviewone.github.io/pi-explorer/';
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', url);
  expect(await meta('og:url')).toBe(url);
  expect(await meta('og:image')).toBe(`${url}og-image.png`);
  expect([Number(await meta('og:image:width')), Number(await meta('og:image:height'))]).toEqual(pngSize('og-image.png'));
  expect(await meta('og:image:alt')).toBeTruthy();
  for (const k of ['title', 'description', 'image', 'image:alt'])
    expect(await meta(`twitter:${k}`), k).toBe(await meta(`og:${k}`));
});

test('app icons: right sizes, with separate any and maskable versions', () => {
  const { icons } = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  for (const i of icons) expect(pngSize(i.src).join('x'), i.src).toBe(i.sizes);
  expect(icons.map((i) => `${i.purpose} ${i.sizes}`).sort())
    .toEqual(['any 192x192', 'any 512x512', 'maskable 192x192', 'maskable 512x512']);
});

test('the deploy workflow publishes every file the site needs', () => {
  const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/static.yml'), 'utf8');
  const cpLine = workflow.match(/cp ([\s\S]*?) _site\//);
  expect(cpLine, 'cp ... _site/ line in static.yml').not.toBeNull();
  const published = new Set(cpLine[1].replace(/\\\n/g, ' ').split(/\s+/).filter(Boolean));

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));

  const needed = new Set();
  for (const [, ref] of html.matchAll(/(?:href|src)="([^"#][^"]*)"/g)) {
    if (!/^(https?:|mailto:|data:)/.test(ref)) needed.add(ref);
  }
  for (const [, f] of sw.match(/SITE_FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)) {
    if (f !== './') needed.add(f);
  }
  for (const icon of manifest.icons) needed.add(icon.src);
  needed.add('sw.js');
  const js = fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8');
  for (const [, f] of js.matchAll(/fetch\('([^']+)'\)/g)) needed.add(f);
  expect(needed.has('pi-million.txt')).toBe(true);

  for (const f of needed) {
    expect(published.has(f), `${f} is missing from the cp line in static.yml`).toBe(true);
    expect(fs.existsSync(path.join(ROOT, f)), `${f} does not exist`).toBe(true);
  }
});

test('page loads cleanly: skip link, headings, no errors', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('./');
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await expect(page.locator('main#main')).toHaveCount(1);
  await expect(page.locator('.egypt-card h4')).toHaveText([
    'The Rope Stretchers', 'The Great Pyramid of Giza', 'The Rhind Mathematical Papyrus',
  ]);
  await expect(page.locator('.ref-group')).toHaveCount(200);
  expect(errors).toEqual([]);
});

test('no sideways scrolling on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.click('#modePractice');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

/* ── Challenge ── */

test('challenge: a wrong digit ends the run and saves the personal best', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('./');
  await toGame(page);
  await type(page, DIGITS.slice(0, 20));
  await expect(page.locator('#currentScore')).toHaveText('20');
  await page.keyboard.press(wrongDigit(DIGITS[20]));
  await expect(page.locator('#gameStatus')).toHaveText('Game Over');
  await expect(page.locator('#gameMsg')).toContainText('You reached digit 20');
  await expect(page.locator('#gameMsg .wrong-digit-reveal')).toHaveText(DIGITS[20]);
  await expect(page.locator('#gameMsg')).toContainText('new personal best');

  await page.reload();
  await expect(page.locator('#personalBest')).toHaveText('20');
  await expect(page.locator('#bestDate')).toContainText('set ');
  await expect(page.locator('#peekBtn')).toBeHidden();
  expect(errors).toEqual([]);
});

test('challenge: the Feynman Point milestone appears at digit 767', async ({ page }) => {
  await page.goto('./');
  await toGame(page);
  await type(page, DIGITS.slice(0, 767));
  await expect(page.locator('#milestoneMsg')).toContainText('Feynman Point');
});

for (const width of [1280, 390]) {
  test(`Feynman button starts Practice just before the six 9s (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('./');
    await page.click('#feynmanBtn');
    await expect(page.locator('#modePractice')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#startSelect')).toHaveValue('760');
    await expect(page.locator('#hiddenInput')).toBeFocused();
    await expect(page.locator('#digitHint')).toHaveText('Type a 4, then the six 9s!');
    await expect(page.locator('#piDisplayArea')).toBeInViewport({ ratio: 1 });
    await type(page, '4999999');
    await expect(page.locator('#currentScore')).toHaveText('7');
    await expect(page.locator('#milestoneMsg')).toContainText('Feynman Point');
    await expect(page.locator('#personalBest')).toHaveText('0');  /* slips in Practice, not a best */
  });
}

/* ── Practice, red groups and drill ── */

test('practice: slips continue the run and red groups survive a reload', async ({ page }) => {
  await page.goto('./');
  await toGame(page);
  await page.click('#modePractice');
  await expect(page.locator('#drillBtn')).toBeHidden();

  const seq = DIGITS.slice(0, 20).split('');
  seq[2] = wrongDigit(seq[2]);   /* slip in group 1 (digits 1–5) */
  seq[13] = wrongDigit(seq[13]); /* slip in group 3 (digits 11–15) */
  await type(page, seq);
  await expect(page.locator('#gameStatus')).toHaveText('Practising');
  await expect(page.locator('#currentScore')).toHaveText('18');
  await expect(page.locator('#personalBest')).toHaveText('2');
  await expect(page.locator('#drillBtn')).toHaveText('Drill my red groups (2)');

  await page.reload();
  await page.click('#modePractice');
  await expect(page.locator('.ref-group.missed')).toHaveText([DIGITS.slice(0, 5), DIGITS.slice(10, 15)]);
});

test('practice: can start part-way through', async ({ page }) => {
  await page.goto('./');
  await toGame(page);
  await page.click('#modePractice');
  await page.selectOption('#startSelect', '750');
  await page.click('#startBtn');
  await type(page, DIGITS.slice(750, 770));
  await expect(page.locator('#currentScore')).toHaveText('20');
  await expect(page.locator('#milestoneMsg')).toContainText('Feynman Point');
});

test('drill: a group clears after two clean recalls, with others in between', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('piExplorerMissed', '[0,2]'));
  await page.reload();
  await toGame(page);
  await page.click('#modePractice');
  await page.click('#drillBtn');
  await expect(page.locator('#scoreLabel')).toHaveText(/groups left/i);
  await expect(page.locator('#currentScore')).toHaveText('2');
  await expect(page.locator('#digitHint')).toContainText('digits 1–5');

  const g = DIGITS.slice(0, 5).split('');
  g[1] = wrongDigit(g[1]);
  await type(page, g);
  await expect(page.locator('#digitHint')).toContainText('come round again');
  await page.keyboard.press('5'); /* during the pause: ignored */
  await expect(page.locator('#digitHint')).toContainText('digits 11–15');

  await type(page, DIGITS.slice(10, 15));
  await expect(page.locator('#digitHint')).toContainText('halfway');
  await expect(page.locator('.ref-group.half')).toHaveCount(1);
  await expect(page.locator('#quest')).toHaveText('Red-group quest: 2 left · 1 halfway there');
  await expect(page.locator('#digitHint')).toContainText('digits 1–5… (clean recall 1 of 2)');
  await type(page, DIGITS.slice(0, 5));
  await expect(page.locator('#digitHint')).toContainText('digits 11–15… (clean recall 2 of 2)');
  await type(page, DIGITS.slice(10, 15));
  await expect(page.locator('#digitHint')).toContainText('cleared');
  await expect(page.locator('#currentScore')).toHaveText('1');
  await expect(page.locator('#digitHint')).toContainText('digits 1–5… (clean recall 2 of 2)');
  await type(page, DIGITS.slice(0, 5));

  await expect(page.locator('#quest')).toBeHidden();
  await expect(page.locator('#gameMsg')).toContainText('All red groups cleared');
  await expect(page.locator('#drillBtn')).toBeHidden();
  await expect(page.locator('.ref-group.missed')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('piExplorerMissed'))).toBe('[]');
  expect(await page.evaluate(() => localStorage.getItem('piExplorerHalf'))).toBe('[]');
});

test('quest: halfway progress survives a reload, and a slip resets it', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('piExplorerMissed', '[0,2]'));
  await page.reload();
  await expect(page.locator('#quest')).toHaveText('Red-group quest: 2 left');
  await page.click('#refDrillBtn');
  await type(page, DIGITS.slice(0, 5));
  await expect(page.locator('#digitHint')).toContainText('halfway');
  await page.reload();
  await expect(page.locator('#quest')).toHaveText('Red-group quest: 2 left · 1 halfway there');
  await expect(page.locator('.ref-group.half')).toHaveText('14159');

  await page.click('#refDrillBtn');
  await expect(page.locator('#digitHint')).toContainText('clean recall 2 of 2');
  await page.keyboard.press(wrongDigit(DIGITS[0]));
  await type(page, DIGITS.slice(1, 5));
  await expect(page.locator('#digitHint')).toContainText('come round again');
  await expect(page.locator('#quest')).toHaveText('Red-group quest: 2 left');
  await expect(page.locator('.ref-group.half')).toHaveCount(0);
});

for (const width of [1280, 390]) {
  test(`drill: the button beside the study list works from Challenge mode (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('./');
    await expect(page.locator('#refDrillBtn')).toBeHidden();  /* no red groups yet */
    await page.evaluate(() => localStorage.setItem('piExplorerMissed', '[2]'));
    await page.reload();
    await expect(page.locator('#modeChallenge')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#refDrillBtn')).toHaveText('Drill my red groups (1)');
    await page.click('#refDrillBtn');
    await expect(page.locator('#modePractice')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#gameStatus')).toHaveText('Drilling');
    await expect(page.locator('#hiddenInput')).toBeFocused();
    await expect(page.locator('#piDisplayArea')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#refDrillBtn')).toBeHidden();
    await type(page, DIGITS.slice(10, 15));
    await expect(page.locator('#digitHint')).toContainText('clean recall 2 of 2');
    await type(page, DIGITS.slice(10, 15));
    await expect(page.locator('#gameMsg')).toContainText('All red groups cleared');
    await expect(page.locator('#refDrillBtn')).toBeHidden();
  });
}

test('drill: Stop Drill returns to practice', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('piExplorerMissed', '[4]'));
  await page.reload();
  await toGame(page);
  await page.click('#modePractice');
  await page.click('#drillBtn');
  await page.click('#startBtn');
  await expect(page.locator('#gameStatus')).toHaveText('Ready');
  await expect(page.locator('#scoreLabel')).toHaveText(/correct/i);
  await expect(page.locator('#drillBtn')).toBeVisible();
});

/* ── Peek ── */

test('peek: reveals the next digit, which then counts as help', async ({ page }) => {
  await page.goto('./');
  await toGame(page);
  await page.click('#modePractice');
  await page.click('#startBtn');
  await expect(page.locator('#peekBtn')).toBeVisible();

  await type(page, DIGITS.slice(0, 6));
  await page.keyboard.press('p');
  await expect(page.locator('#peekDigit')).toHaveText(DIGITS[6]);
  await expect(page.locator('#bestDate')).toHaveText('1 peek');
  await page.keyboard.press(DIGITS[6]);
  await expect(page.locator('#peekDigit')).toHaveText('');
  await expect(page.locator('#typedDigits .digit-peeked')).toHaveText(DIGITS[6]);
  await expect(page.locator('#currentScore')).toHaveText('6'); /* the peeked digit isn't counted */

  await page.click('#peekBtn');                                  /* button works too */
  await expect(page.locator('#peekDigit')).toHaveText(DIGITS[7]);
  await expect(page.locator('#bestDate')).toHaveText('2 peeks');
  await page.keyboard.press(DIGITS[7]);

  await expect(page.locator('.ref-group').nth(1)).toHaveClass(/missed/);
  await expect(page.locator('#drillBtn')).toHaveText('Drill my red groups (1)');
});

test('peek: a peeked drill group comes round again', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('piExplorerMissed', '[0]'));
  await page.reload();
  await toGame(page);
  await page.click('#modePractice');
  await page.click('#drillBtn');
  await type(page, DIGITS.slice(0, 2));
  await page.keyboard.press('p');
  await type(page, DIGITS.slice(2, 5));
  await expect(page.locator('#digitHint')).toContainText('come round again');
  await expect(page.locator('#digitHint')).toContainText('digits 1–5');
});

/* ── Streak ── */

test('streak: starts at day 1, extends from yesterday, resets after a gap', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#streak')).toBeHidden();
  await toGame(page);
  await page.keyboard.press(DIGITS[0]);
  await expect(page.locator('#streak')).toContainText('Day 1');

  const iso = (offset) => page.evaluate((o) => localISO(o), offset);

  /* played yesterday, 4 days in a row → nudge, then 5 after playing today */
  const yesterday = await iso(-1);
  await page.evaluate((y) => localStorage.setItem('piExplorerStreak', JSON.stringify({ last: y, count: 4 })), yesterday);
  await page.reload();
  await expect(page.locator('#streak')).toHaveText('🔥 4-day streak — play today to keep it going!');
  await toGame(page);
  await page.keyboard.press(DIGITS[0]);
  await expect(page.locator('#streak')).toHaveText('🔥 5-day streak');
  await expect(page.locator('#milestoneMsg')).toContainText('5 days in a row');

  /* last played three days ago → streak starts over */
  const old = await iso(-3);
  await page.evaluate((d) => localStorage.setItem('piExplorerStreak', JSON.stringify({ last: d, count: 9 })), old);
  await page.reload();
  await expect(page.locator('#streak')).toBeHidden();
  await toGame(page);
  await page.keyboard.press(DIGITS[0]);
  await expect(page.locator('#streak')).toContainText('Day 1');
});

/* ── Keys typed in other controls ── */

/* one digit every `gap` ms on a stopped clock, so speeds are exact */
async function typeAt(page, digits, gap) {
  for (const d of digits) {
    await page.clock.runFor(gap);
    await page.keyboard.press(d);
  }
}

test('speed: digits a minute, with a record only from 50 digits', async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-10T12:00:00') });
  await page.goto('./');
  await toGame(page);
  await page.clock.pauseAt(new Date('2027-01-10T13:00:00'));
  const speed = page.locator('#speed'), msg = page.locator('#gameMsg');
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('piExplorerSpeed')));
  await expect(speed).toHaveText('⚡ Type 50 digits in one run to set a speed record');

  /* 49 digits: shown, but no record; the long think before the mistake doesn't count */
  await typeAt(page, DIGITS.slice(0, 49), 250);
  await expect(speed).toHaveText('⚡ 240 digits a minute');
  await page.clock.runFor(30000);
  await page.keyboard.press(wrongDigit(DIGITS[49]));
  await expect(msg).toContainText('240 digits a minute.');
  expect(await saved()).toBeNull();

  /* 50 digits: a record */
  await typeAt(page, DIGITS.slice(0, 50), 500);
  await page.keyboard.press(wrongDigit(DIGITS[50]));
  await expect(msg).toContainText('120 digits a minute: your fastest yet!');
  expect(await saved()).toEqual({ dpm: 120, digits: 50 });

  /* slower: the record stays */
  await typeAt(page, DIGITS.slice(0, 60), 1000);
  await expect(speed).toHaveText('⚡ 60 digits a minute · fastest 120');
  await page.keyboard.press(wrongDigit(DIGITS[60]));
  await expect(msg).not.toContainText('fastest yet');
  expect(await saved()).toEqual({ dpm: 120, digits: 50 });

  /* faster, then Restart instead of a mistake: still counts */
  await typeAt(page, DIGITS.slice(0, 55), 400);
  await page.click('#startBtn');
  await expect(speed).toHaveText('⚡ Fastest: 150 digits a minute, over 55 digits');

  /* faster again, then the page is closed mid-run */
  await typeAt(page, DIGITS.slice(0, 52), 300);
  await page.reload();
  await expect(speed).toHaveText('⚡ Fastest: 200 digits a minute, over 52 digits');

  await page.click('#modePractice');
  await expect(speed).toBeHidden();
  await toGame(page);
  await typeAt(page, DIGITS.slice(0, 55), 100);
  await page.click('#modeChallenge');
  await expect(speed).toHaveText('⚡ Fastest: 200 digits a minute, over 52 digits');  /* Practice doesn't count */
});

test('digits typed in the "Start at" menu do not start a run', async ({ page }) => {
  await page.goto('./');
  await toGame(page);
  await page.click('#modePractice');
  await page.focus('#startSelect');
  await page.keyboard.press('2');
  await expect(page.locator('#gameStatus')).toHaveText('Ready');
});

test('picking a start point with the mouse lets you type straight away', async ({ page }) => {
  await page.goto('./');
  await toGame(page);
  await page.click('#modePractice');
  await page.locator('#startSelect').dispatchEvent('pointerdown');
  await page.selectOption('#startSelect', '30');
  await expect(page.locator('#piDisplayArea')).toBeFocused();
  await page.keyboard.press(DIGITS[30]);
  await expect(page.locator('#gameStatus')).toHaveText('Practising');
  await expect(page.locator('#digitHint')).toContainText('Digit 31 ✓');
});

/* ── Archimedes ── */

test('Archimedes slider traps π between the polygons', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#archLower')).toHaveText('3.00000');
  await expect(page.locator('#archUpper')).toHaveText('3.46410');
  await page.click('.arch-steps button[data-sides="96"]');
  await expect(page.locator('#archSidesOut')).toHaveText('96');
  await expect(page.locator('#archLower')).toHaveText('3.14103');
  await expect(page.locator('#archUpper')).toHaveText('3.14271');
  await expect(page.locator('#archInner')).toHaveAttribute('points', /^(\S+ ){95}\S+$/);
});

test('Archimedes: keep doubling to al-Kashi, with correct digits all the way', async ({ page }) => {
  await page.goto('./');
  const num = (s) => BigInt(s.replace('.', '').padEnd(31, '0'));
  const pi = num('3.' + DIGITS.slice(0, 30));
  await page.click('.arch-steps button[data-sides="96"]');
  let sides = 96;
  for (let i = 0; i < 23; i++) {
    await page.click('#archDouble');
    sides *= 2;
    await expect(page.locator('#archSidesOut')).toHaveText(sides.toLocaleString('en'));
    const lo = await page.locator('#archLower').textContent();
    const hi = await page.locator('#archUpper').textContent();
    expect(num(lo) < pi && pi < num(hi), `${sides}: ${lo} < π < ${hi}`).toBe(true);
    expect(num(await page.locator('#archGap').textContent())).toBe(num(hi) - num(lo));
    /* independent check: the inside polygon falls short of π by about π³ ÷ 6n² */
    const unit = 10 ** -lo.split('.')[1].length;
    expect(Math.abs(Number(pi - num(lo)) / 1e30 - Math.PI ** 3 / (6 * sides ** 2)), `${sides}`).toBeLessThan(unit);
  }
  expect(sides).toBe(805306368);
  await expect(page.locator('#archStatus')).toContainText('al-Kashi');
  await expect(page.locator('#archStatus')).toContainText('first 16 decimal places');
  await page.click('#archDouble');
  await expect(page.locator('#archSidesOut')).toHaveText('6');
  await expect(page.locator('#archUpper')).toHaveText('3.46410');
});

test('Archimedes: record buttons jump, and the slider brings it back', async ({ page }) => {
  await page.goto('./');
  await page.click('.arch-steps button[data-sides="3072"]');
  await expect(page.locator('#archSidesOut')).toHaveText('3,072');
  await expect(page.locator('#archStatus')).toContainText('Liu Hui');
  await page.locator('#archSides').fill('7');
  await expect(page.locator('#archSidesOut')).toHaveText('7');
  await page.click('#archDouble');
  await expect(page.locator('#archSidesOut')).toHaveText('12');
});

test('Archimedes step buttons are big enough to tap', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  for (const b of await page.locator('.arch-steps button').all()) {
    const box = await b.boundingBox();
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
});

/* ── Find your birthday ── */

const MILLION = fs.readFileSync(path.join(ROOT, 'pi-million.txt'), 'utf8');
const search = async (page, month, day, year = '') => {
  await page.selectOption('#bdayMonth', String(month));
  await page.selectOption('#bdayDay', String(day));
  await page.fill('#bdayYear', year);
  await page.click('#bdayForm button');
};

test('birthday: the million digits are right, and every claim about them holds', () => {
  expect(MILLION).toMatch(/^\d{1000000}$/);
  expect(MILLION.slice(0, 1000)).toBe(DIGITS.slice(0, 1000));
  expect(MILLION.slice(-10)).toBe('5779458151');
  const two = (n) => String(n).padStart(2, '0');
  let dates = 0, missing = 0;
  for (let t = Date.UTC(2000, 0, 1); t < Date.UTC(2100, 0, 1); t += 864e5) {
    const d = new Date(t), mm = two(d.getUTCMonth() + 1), dd = two(d.getUTCDate()), yy = two(d.getUTCFullYear() % 100);
    if (yy === '00') expect(MILLION.includes(mm + dd), mm + dd).toBe(true);   /* all 366 */
    if (d.getUTCDate() % 5) continue;                                        /* a fifth is plenty */
    dates++;
    if (!MILLION.includes(mm + dd + yy) && !MILLION.includes(dd + mm + yy)) missing++;
  }
  expect(Math.abs(missing / dates - 1 / 7)).toBeLessThan(0.015);
});

test('birthday: finds dates, says so when the year is missing, keeps the date private', async ({ page }) => {
  const urls = [];
  page.on('request', r => urls.push(r.url()));
  await page.goto('./');
  await page.click('a.fact-btn[href="#birthday"]');
  await expect(page.locator('#bdayForm')).toBeInViewport();
  expect(urls.some(u => u.includes('million'))).toBe(false);   /* only fetched when searching */

  await search(page, 3, 14);
  const at = MILLION.indexOf('0314') + 1;
  await expect(page.locator('#bdayStatus')).toHaveText(`Found March 14 in π, starting at digit ${at.toLocaleString('en')}!`);
  await expect(page.locator('.bday-digits mark')).toHaveText('0314');
  await expect(page.locator('.bday-digits')).toContainText(MILLION.slice(at - 1, at + 8));

  await search(page, 3, 14, '1879');
  await expect(page.locator('.bday-result')).toHaveCount(3);
  for (const [i, code] of [[1, '031479'], [2, '140379']]) {
    const p = MILLION.indexOf(code) + 1;
    await expect(page.locator('.bday-result').nth(i)).toContainText(p ? `Starts at digit ${p.toLocaleString('en')}.` : 'Not in the first million');
  }

  await search(page, 2, 29, '2013');
  await expect(page.locator('#bdayStatus')).toContainText('no February 29 in 2013');
  await expect(page.locator('.bday-result')).toHaveCount(0);
  await search(page, 2, 29, '13');
  await expect(page.locator('#bdayStatus')).toContainText('four digits');
  await page.selectOption('#bdayMonth', '4');                  /* 30 days, day kept */
  await expect(page.locator('#bdayDay option')).toHaveCount(30);
  await expect(page.locator('#bdayDay')).toHaveValue('29');

  expect(urls.filter(u => u.includes('million'))).toHaveLength(1);
  expect(urls.every(u => !/\?|1879/.test(u.replace(/^https:\/\/fonts.*/, '')))).toBe(true);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('1879');
});

test('birthday: a failed download says so, and trying again works', async ({ browser, baseURL }) => {
  /* the service worker would fetch around the blocked route */
  const context = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.route('**/pi-million.txt', r => r.abort());
  await page.goto('./');
  await search(page, 12, 3);
  await expect(page.locator('#bdayStatus')).toContainText("couldn't be loaded");
  await page.unroute('**/pi-million.txt');
  await page.click('#bdayForm button');
  await expect(page.locator('#bdayStatus')).toContainText('starting at digit 60,872');
  await context.close();
});

/* ── Printable study sheet ── */

test('study sheet: prints the chosen digits, boxes the red groups, adds blanks', async ({ page }) => {
  await page.addInitScript(() => { window.printed = 0; window.print = () => { window.printed++; }; });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('piExplorerMissed', '[2,150]'));
  await page.reload();
  for (const sel of ['#printCount', '#printBtn'])
    expect((await page.locator(sel).boundingBox()).height).toBeGreaterThanOrEqual(44);

  await page.selectOption('#printCount', '250');
  await page.click('#printBtn');
  expect(await page.evaluate(() => window.printed)).toBe(1);
  await expect(page.locator('#printSheet')).toBeHidden();      /* never on screen */
  const digits = async () => (await page.locator('.ps-digits .ps-group').allTextContents()).join('');
  expect(await digits()).toBe(DIGITS.slice(0, 250));
  await expect(page.locator('.ps-red')).toHaveText([DIGITS.slice(10, 15)]);  /* group 150 is past 250 digits */
  await expect(page.locator('.ps-box')).toHaveCount(250);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#printSheet')).toBeVisible();
  await expect(page.locator('main')).toBeHidden();

  /* afterwards an ordinary print shows the page again */
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('#printSheet')).toBeHidden();
  await expect(page.locator('main')).toBeVisible();
  await page.emulateMedia({ media: 'screen' });

  await page.selectOption('#printCount', '1000');
  await page.uncheck('#printBlank');
  await page.click('#printBtn');
  expect(await digits()).toBe(DIGITS.slice(0, 1000));
  await expect(page.locator('.ps-red')).toHaveCount(2);
  await expect(page.locator('.ps-box')).toHaveCount(0);
  await page.emulateMedia({ media: null });
  for (const format of ['Letter', 'A4']) {   /* all 1,000 digits fit on one page */
    await page.click('#printBtn');           /* each real print clears the sheet */
    const pdf = (await page.pdf({ format })).toString('latin1');
    expect(pdf.match(/\/Type\s*\/Page\b/g), format).toHaveLength(1);
    await expect(page.locator('.ps-group')).toHaveCount(0);
  }
});

/* ── Buffon's Needle ── */

/* same "random" numbers every run, so the test can't fail by bad luck */
const seedRandom = (page) => page.addInitScript(() => {
  let s = 12345;
  Math.random = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
});
const readNumber = async (page, sel) => Number((await page.locator(sel).textContent()).replace(/,/g, ''));

test("Buffon's Needle: 10,000 needles land near π", async ({ page }) => {
  await seedRandom(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  for (let i = 1; i <= 10; i++) {
    await page.click('#buffon [data-drop="1000"]');
    await expect(page.locator('#needleCount')).toHaveText((i * 1000).toLocaleString('en'));
  }
  const hits = await readNumber(page, '#needleHits');
  expect(Math.abs(hits / 10000 - 2 / Math.PI)).toBeLessThan(0.0193);  /* 4 standard errors */
  const guess = await readNumber(page, '#needlePi');
  expect(guess).toBeCloseTo(20000 / hits, 3);
  expect(await readNumber(page, '#needleOff')).toBeCloseTo(Math.abs(guess - Math.PI), 3);
  await expect(page.locator('#needleStatus')).toContainText('being off by about 0.024 is normal');
});

test("Buffon's Needle: animated drops all land, and Start again clears them", async ({ page }) => {
  await page.goto('./');
  await page.click('a.fact-btn[href="#buffon"]');
  await expect(page.locator('#needleCanvas')).toBeInViewport();
  await page.click('#buffon [data-drop="100"]');
  await page.click('#buffon [data-drop="10"]');   /* while the first batch is falling */
  await expect(page.locator('#needleCount')).toHaveText('110');
  await expect(page.locator('#needleStatus')).toContainText('110 needles');
  await page.click('#buffon [data-drop="1000"]');
  await page.click('#needleReset');               /* also cancels needles still falling */
  await page.waitForTimeout(300);
  await expect(page.locator('#needleCount')).toHaveText('0');
  await expect(page.locator('#needlePi')).toHaveText('—');
  await expect(page.locator('#needleStatus')).toHaveText('');
});

/* ── Content ── */

test('timeline: every entry links to a card that names it', async ({ page }) => {
  await page.goto('./');
  const words = ['Rope', 'Pyramid', 'Babylon', 'Rhind', 'Solomon', 'Sulbasutras', 'Archimedes', 'Liu Hui',
    'Zu Chongzhi', 'Aryabhata', 'Kāshī', 'William Jones', '314 trillion'];
  const links = page.locator('.tl-item .tl-title');
  await expect(links).toHaveCount(words.length);
  for (let i = 0; i < words.length; i++)
    await expect(page.locator(await links.nth(i).getAttribute('href')), words[i]).toContainText(words[i]);
  /* every card header gets the gold heading font */
  for (const h of await page.locator('.egypt-card h4, .culture-card h3').all())
    await expect(h).toHaveCSS('font-family', /Cinzel/);
  await page.click('.tl-title[href="#card-israel"]');
  await expect(page.locator('#card-israel h3')).toBeInViewport();
});

for (const width of [1280, 390]) {
  test(`timeline stays short (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('./');
    const box = await page.locator('.timeline').boundingBox();
    expect(box.height).toBeLessThan(width > 800 ? 700 : 1150);
  });
}

test('no symbols that some devices have no font for', async ({ page, request }) => {
  for (const f of ['index.html', 'script.js', 'logo.svg'])
    expect(await (await request.get(f)).text(), f).not.toMatch(/[☥✦∤≁⊕]/u);
  expect(await (await request.get('logo.svg')).text()).not.toMatch(/<text/);
  await page.goto('./');
  const missing = await page.evaluate(() => [...document.querySelectorAll('use')]
    .filter((u) => !document.querySelector(u.getAttribute('href'))).length);
  expect(missing).toBe(0);
});

test.describe('phone share button', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const mockShare = (page, error) => page.addInitScript((name) => {
    navigator.share = async (data) => {
      window.shared = data;
      if (name) throw new DOMException('test', name);
    };
  }, error);

  test('opens the share menu with the site link', async ({ page }) => {
    await mockShare(page);
    await page.goto('./');
    await page.tap('#shareBtn');
    expect(await page.evaluate(() => window.shared.url)).toBe('https://highviewone.github.io/pi-explorer/');
    const box = await page.locator('#shareBtn').boundingBox();
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  });

  test('closing the menu does nothing; a real failure copies the link', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await mockShare(page, 'AbortError');
    await page.goto('./');
    await page.tap('#shareBtn');
    await page.waitForTimeout(200);
    await expect(page.locator('#copyStatus')).toHaveText('');
    await page.evaluate(() => { navigator.share = async () => { throw new DOMException('test', 'NotAllowedError'); }; });
    await page.tap('#shareBtn');
    await expect(page.locator('#copyStatus')).toHaveText('Link copied');
  });

  test('stays hidden where the browser cannot share', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined }); });
    await page.goto('./');
    await expect(page.locator('#copyBtn')).toBeVisible();
    await expect(page.locator('#shareBtn')).toBeHidden();
  });
});

test('desktop keeps the share row as it was', async ({ page }) => {
  await page.addInitScript(() => { navigator.share = async () => {}; });
  await page.goto('./');
  await expect(page.locator('#shareBtn')).toBeHidden();
});

test('copy link button announces success', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./');
  await page.click('#copyBtn');
  await expect(page.locator('#copyStatus')).toHaveText('Link copied');
});

test('comparison table errors match the values shown', async ({ page }) => {
  await page.goto('./');
  const rows = await page.locator('.comp-table tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.children].map((c) => c.textContent)));
  let checked = 0;
  for (const [name, , value, error] of rows) {
    if (!/^[\d.]+…?$/.test(value) || !/^[\d.]+%$/.test(error) || error === '0%') continue;
    const real = Math.abs(parseFloat(value) - Math.PI) / Math.PI * 100;
    expect(Math.abs(real - parseFloat(error)) / real, name).toBeLessThan(0.2);
    checked++;
  }
  expect(checked).toBeGreaterThanOrEqual(7);
});

test('footer lists sources, and decorations are hidden from screen readers', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.footer-sources a[href^="https://"]')).toHaveCount(8);
  await expect(page.locator('.divider:not([aria-hidden="true"])')).toHaveCount(0);
  await expect(page.locator('.digit-marquee')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.footer-digits')).toHaveAttribute('aria-hidden', 'true');
});

/* ── Navigation ── */

test('hero links to the Challenge, whose button says what it does', async ({ page }) => {
  await page.goto('./');
  await page.click('.hero-btn-alt');
  await expect(page).toHaveURL(/#challenge$/);
  await expect(page.locator('#startBtn')).toHaveText('Start Challenge');
  await page.click('#modePractice');
  await expect(page.locator('#startBtn')).toHaveText('Start Practice');
  await page.click('#modeChallenge');
  await expect(page.locator('#startBtn')).toHaveText('Start Challenge');
});


test('mobile menu ignores small scrolls but closes on a real one', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.evaluate(() => window.scrollTo(0, 1000));
  const nav = page.locator('#navbar');
  await page.click('#hamburgerBtn');
  await expect(nav).toHaveClass(/open/);
  await page.evaluate(() => window.scrollBy(0, 30));
  await page.waitForTimeout(100);
  await expect(nav).toHaveClass(/open/);
  await page.evaluate(() => window.scrollBy(0, 80));
  await expect(nav).not.toHaveClass(/open/);
  await expect(page.locator('#hamburgerBtn')).toHaveAttribute('aria-expanded', 'false');
});

/* ── Motion and offline ── */

test('confetti is skipped when reduced motion is on', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await toGame(page);
  await type(page, DIGITS.slice(0, 10));
  await expect(page.locator('#milestoneMsg')).toContainText('10 digits');
  await expect(page.locator('.confetti-canvas')).toHaveCount(0);
});

test('works offline after one visit', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();               /* now controlled by the service worker */
  await page.waitForTimeout(500);
  await search(page, 3, 14);        /* one search keeps the million digits for offline use */
  await expect(page.locator('#bdayStatus')).toContainText('Found March 14');
  await page.waitForTimeout(500);
  await context.setOffline(true);
  await page.reload();
  await expect(page).toHaveTitle(/Pi Explorer/);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(9, 4, 1)');
  await search(page, 7, 4);
  await expect(page.locator('#bdayStatus')).toContainText('Found July 4');
  await toGame(page);
  await type(page, DIGITS.slice(0, 5));
  await expect(page.locator('#currentScore')).toHaveText('5');
});
