// The date rollover: the entry form must move to the new day by itself when he has not touched
// it, and must never throw away something he typed. Runs the app on a fake clock so midnight can
// be crossed on demand.
//
//   node test/rollover.mjs
import puppeteer from '/tmp/hours/tools/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';

const ROOT = fileURLToPath(new URL('../assets/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.txt': 'text/plain' };
const server = createServer(async (req, res) => {
  const u = req.url.split('?')[0];
  const p = ROOT + (u === '/' ? '/index.html' : u);
  try {
    const b = await readFile(p);
    res.writeHead(200, { 'Content-Type': types[p.slice(p.lastIndexOf('.'))] || 'application/octet-stream' });
    res.end(b);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_ = `http://127.0.0.1:${server.address().port}/index.html`;

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });

const fakeClock = (bootIso) => {
  const RealDate = Date;
  const clock = { now: new RealDate(bootIso || '2026-12-14T23:50:00').getTime() };
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length === 0) super(clock.now); else super(...a); }
    static now() { return clock.now; }
  }
  window.Date = FakeDate;
  window.__clock = clock;
  window.__midnight = [];
  const realSetTimeout = window.setTimeout.bind(window);
  window.setTimeout = function (fn, ms, ...rest) {
    if (typeof ms === 'number' && ms > 120000) { window.__midnight.push(fn); return -1; }
    return realSetTimeout(fn, ms, ...rest);
  };
  window.__setNow = iso => { clock.now = new RealDate(iso).getTime(); };
  window.__fireMidnight = () => { const fns = window.__midnight.splice(0); fns.forEach(f => { try { f(); } catch (e) {} }); return fns.length; };
};

const baseState = (extra = {}) => ({
  rows: [{ date: '2026-12-14', shift: 'am', start: 450, end: 690, seq: 1 }],
  seq: 1,
  report: { order: ['2026-12'], months: { '2026-12': { sheet: 11, name: 'ديسمبر', opening: null, summary: {}, days: {
    '2026-12-14': { area: 'فرد ولم وتحميل', oil: '', hours: 4, out: null, in: null } } } } },
  dieselIsOut: true, dayDieselMigrated: true, sheetHalfFixed: true, dieselMoved: true, notesMerged: true, tabOrderV2: true,
  tabs: ['entry', 'log', 'oil', 'gas', 'month'],
  ...extra
});

async function open(state, clockIso) {
  const p = await browser.newPage();
  await p.setViewport({ width: 393, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await p.evaluateOnNewDocument(fakeClock, clockIso || '2026-12-14T23:50:00');
  await p.evaluateOnNewDocument(s => {
    localStorage.setItem('fake', JSON.stringify(s));
    window.WorkHours = { read: () => localStorage.getItem('fake') || '', store: v => { localStorage.setItem('fake', v); return true; } };
  }, state);
  await p.goto(URL_);
  await p.evaluate(() => document.fonts.ready);
  return p;
}
const T = (p, s) => p.$eval(s, e => e.textContent);
const D = p => p.$eval('#work-date', e => e.value);
const toastOff = p => p.$eval('#toast', e => e.hidden = true);

// --- A. boot before midnight, then the clock passes it while the app sits open on a fresh form
let p = await open(baseState());
assert.equal(await D(p), '2026-12-14', 'boot shows the day the app started on');
assert.equal(await T(p, '#date-label'), 'الاثنين، ١٤ ديسمبر ٢٠٢٦');
assert.equal(await T(p, '#start-val'), '٠٧:٣٠', 'the 14th\'s saved shift is prefilled');
await toastOff(p);
await p.evaluate(() => { __setNow('2026-12-15T00:00:05'); });
const fired = await p.evaluate(() => __fireMidnight());
const a = { date: await D(p), label: await T(p, '#date-label'), start: await T(p, '#start-val'), end: await T(p, '#end-val') };
console.log('A midnight while open ->', fired, 'timer(s):', JSON.stringify(a));
assert.equal(fired >= 1, true, 'a midnight timer was armed and fired');
assert.equal(a.date, '2026-12-15', 'the form moved to the new day');
assert.equal(a.label, 'الثلاثاء، ١٥ ديسمبر ٢٠٢٦', 'the date line follows');
assert.equal(a.start, 'حدد الوقت', 'the new day starts blank (nothing saved for it)');
await p.screenshot({ path: '/downloads/loader-date-rollover-15dec.png' });
await p.close();

// --- B. app comes back from the background after midnight
p = await open(baseState());
await toastOff(p);
await p.evaluate(() => { __setNow('2026-12-15T00:30:00'); document.dispatchEvent(new Event('visibilitychange')); });
const b = { date: await D(p), label: await T(p, '#date-label') };
console.log('B resume after midnight ->', JSON.stringify(b));
assert.equal(b.date, '2026-12-15', 'coming back to the app rolls the form');
assert.equal(b.label, 'الثلاثاء، ١٥ ديسمبر ٢٠٢٦');
await p.close();

// --- C. he typed a time before midnight: nothing is thrown away
p = await open(baseState());
await p.click('#pick-start');
await p.$eval('#hh', e => e.value = '٠٨');
await p.$eval('#mm', e => e.value = '١٥');
await p.click('#time-form .primary');
await toastOff(p);
await p.evaluate(() => { __setNow('2026-12-15T00:00:05'); __fireMidnight(); });
const c = { date: await D(p), start: await T(p, '#start-val'), end: await T(p, '#end-val') };
console.log('C typed form across midnight ->', JSON.stringify(c));
assert.equal(c.date, '2026-12-14', 'his form stays on the day he was filling');
assert.equal(c.start, '٠٨:١٥', 'and his time is still there');
await p.close();

// --- D. he picked an older date himself: it is his choice, keep it
p = await open(baseState());
await p.$eval('#work-date', e => { e.value = '2026-12-10'; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); });
await toastOff(p);
await p.evaluate(() => { __setNow('2026-12-15T00:00:05'); __fireMidnight(); });
const d = { date: await D(p), label: await T(p, '#date-label') };
console.log('D a date he picked himself ->', JSON.stringify(d));
assert.equal(d.date, '2026-12-10', 'a date he chose is never overwritten');
await p.close();

// --- E. a prefilled draft left from yesterday is dropped at boot; one he typed is kept
const prefilledDraft = baseState({
  draft: { date: '2026-12-14', shift: 'am', am: { start: 450, end: 690, diesel: null }, pm: { start: null, end: null, diesel: null },
    prefilled: { am: true, pm: false }, area: 'فرد ولم', at: 1, touched: false }
});
p = await open(prefilledDraft, '2026-12-15T00:30:00');
const e1 = { date: await D(p), start: await T(p, '#start-val') };
console.log('E untouched draft from yesterday ->', JSON.stringify(e1));
assert.equal(e1.date, '2026-12-15', 'an untouched draft does not pin the form to yesterday');
await p.close();

const typedDraft = baseState({
  draft: { date: '2026-12-14', shift: 'am', am: { start: 495, end: 690, diesel: null }, pm: { start: null, end: null, diesel: null },
    prefilled: { am: false, pm: false }, area: 'فرد ولم', at: 1, touched: true }
});
p = await open(typedDraft, '2026-12-15T00:30:00');
const e2 = { date: await D(p), start: await T(p, '#start-val') };
console.log('E a draft he typed ->', JSON.stringify(e2));
assert.equal(e2.date, '2026-12-14', 'his own draft is kept, date and all');
assert.equal(e2.start, '٠٨:١٥');
await p.close();

// --- F. the month tabs follow the new month when the app picked the month itself
const twoMonths = baseState({
  report: { order: ['2026-12', '2027-01'], months: {
    '2026-12': { sheet: 11, name: 'ديسمبر', opening: null, summary: {}, days: { '2026-12-14': { area: 'فرد ولم', oil: '', hours: 4, out: null, in: null } } },
    '2027-01': { sheet: 0, name: 'يناير', opening: null, summary: {}, days: {} } } }
});
p = await open(twoMonths, '2026-12-31T23:50:00');
const f0 = await p.evaluate(() => ({ month, report: R.month, date: document.getElementById('work-date').value }));
await toastOff(p);
await p.evaluate(() => { __setNow('2027-01-01T00:00:05'); __fireMidnight(); });
const f1 = await p.evaluate(() => ({ month, report: R.month, date: document.getElementById('work-date').value }));
console.log('F month follow ->', JSON.stringify({ before: f0, after: f1 }));
assert.equal(f0.date, '2026-12-31');
assert.equal(f0.month, '2026-12');
assert.equal(f1.date, '2027-01-01', 'the form crossed into the new year');
assert.equal(f1.month, '2027-01', 'the log month followed');
assert.equal(f1.report, '2027-01', 'the month tab followed');
await p.close();

// --- G. but a month he picked by hand stays where he put it
const threeMonths = baseState({
  report: { order: ['2026-11', '2026-12', '2027-01'], months: {
    '2026-11': { sheet: 10, name: 'نوفمبر', opening: null, summary: {}, days: {} },
    '2026-12': { sheet: 11, name: 'ديسمبر', opening: null, summary: {}, days: { '2026-12-14': { area: 'فرد ولم', oil: '', hours: 4, out: null, in: null } } },
    '2027-01': { sheet: 0, name: 'يناير', opening: null, summary: {}, days: {} } } }
});
p = await open(threeMonths, '2026-12-31T23:50:00');
await p.click('#tab-log');
await p.click('#prev-month');
const g0 = await p.evaluate(() => month);
await p.evaluate(() => { __setNow('2027-01-01T00:00:05'); __fireMidnight(); });
const g1 = await p.evaluate(() => month);
console.log('G month he picked ->', g0, '->', g1);
assert.equal(g0, '2026-11', 'he stepped back to November by hand');
assert.equal(g1, '2026-11', 'a month he chose is left alone');
await p.close();

// --- H. the automatic refresh and the round-arrow button beside the date give the same result
const readForm = p => p.evaluate(() => ({
  date: document.getElementById('work-date').value,
  label: document.getElementById('date-label').textContent,
  start: document.getElementById('start-val').textContent,
  end: document.getElementById('end-val').textContent,
  shift: document.querySelector('[name=shift]:checked').value,
  area: (document.querySelector('[name=area]:checked') || {}).value,
  title: document.getElementById('form-title').textContent,
  save: document.getElementById('save-label').textContent
}));
const auto = await open(baseState());
await toastOff(auto);
await auto.click('#tab-log');
await auto.evaluate(() => { __setNow('2026-12-15T00:30:00'); document.dispatchEvent(new Event('visibilitychange')); });
const viaAuto = await readForm(auto);
const tabAfterAuto = await auto.evaluate(() => active);
await auto.close();

const btn = await open(baseState());
await toastOff(btn);
await btn.evaluate(() => { __setNow('2026-12-15T00:30:00'); });
await btn.click('#entry-today');
const viaButton = await readForm(btn);
const toastAfterButton = await btn.$eval('#toast', e => ({ hidden: e.hidden, text: e.textContent }));
await btn.close();
console.log('H automatic ->', JSON.stringify(viaAuto), 'tab:', tabAfterAuto);
console.log('H button    ->', JSON.stringify(viaButton), 'toast:', toastAfterButton.text);
assert.deepEqual(viaAuto, viaButton, 'the refresh lands on exactly the same form the button does');
assert.equal(tabAfterAuto, 'log', 'the automatic refresh does not change the tab');
assert.equal(toastAfterButton.text.includes('رجعنا لتاريخ النهارده'), true, 'the button still says what it did');

console.log('ROLLOVER CHECKS PASSED');
await browser.close();
server.close();
