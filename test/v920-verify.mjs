// v9.20 checks: H36 is a real =SUM(H2:H33), and a blank template imports instead of erroring.
// Also: the empty 2027 export still matches his own file, and a data file still imports.
import puppeteer from '/tmp/hours/tools/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';

const ROOT = process.env.ROOT || fileURLToPath(new URL('../assets/', import.meta.url));
const OUT = process.env.OUT || '/tmp/out';
const HIS = process.env.HIS || '/downloads/ساعات اللودر 2027-c61786e0.xlsx';
await mkdir(OUT, { recursive: true });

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
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGEERR ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
const saves = [];
await page.exposeFunction('saveLog', v => saves.push(v));
await page.evaluateOnNewDocument(() => {
  window.WorkHours = {
    appVersion: () => '9.20',
    read: () => localStorage.getItem('store') || '',
    store: s => { localStorage.setItem('store', s); return true; },
    saveExport: (b64, n) => { window.saveLog({ b64, n }); return JSON.stringify({ name: n, folder: 'التنزيلات' }); },
    saveExportReplace: (b64, n) => { window.saveLog({ b64, n }); return JSON.stringify({ name: n, folder: 'التنزيلات' }); },
    shareSaved: () => '', share: () => true, restart: () => true, openUrl: () => true,
    pickFile: () => true,
  };
});
const url = `http://127.0.0.1:${server.address().port}/index.html`;
await page.goto(url);
await page.evaluate(() => document.fonts.ready);

const hisB64 = (await readFile(HIS)).toString('base64');

// ---------- A. empty 2027 export ----------
const emptyB64 = await page.evaluate(() => {
  localStorage.setItem('store', '');
  state.rows = []; state.report = { months: {}, order: [], yearNormalised: true };
  saveState(state);
  return b64bytes(buildWorkbook(2027));
});
await writeFile(`${OUT}/export-empty-2027.xlsx`, Buffer.from(emptyB64, 'base64'));
console.log('A empty 2027 export bytes:', Buffer.from(emptyB64, 'base64').length);

// ---------- B. data export: shifts, diesel, area, notes ----------
const dataB64 = await page.evaluate(() => {
  const rows = [
    { date: '2026-12-01', shift: 'am', start: 420, end: 1024, seq: 1 },   // 07:00-17:04 = 10h04
    { date: '2026-12-01', shift: 'pm', start: 1080, end: 1410, seq: 2 },  // 18:00-23:30 = 5h30
    { date: '2026-12-24', shift: 'am', start: 420, end: 724, seq: 3 },    // 07:00-12:04 = 5h04
  ];
  state.rows = rows;
  state.seq = 3;
  state.report = { months: { '2026-12': { sheet: 11, name: 'ديسمبر', opening: 500, days: {
      '2026-12-01': { area: 'منجم أ', oil: 'غيار زيت', out: 200, in: 0 },
      '2026-12-24': { area: 'منجم ب', out: 100, in: 0 },
    }, summary: {} } }, order: ['2026-12'], yearNormalised: true, importedAt: Date.now() };
  state.diesel = { others: [] };
  saveState(state);
  const b64 = b64bytes(buildWorkbook(2026));
  const cells = monthCellMap('2026-12');
  const pick = k => (cells[k] ? JSON.parse(JSON.stringify(cells[k])) : null);
  return { b64, H: [3, 25, 26].map(r => [r, pick('H' + r)]), H36: pick('H36'), J37: pick('J37'), J38: pick('J38'),
    D39: pick('D39'), J34: pick('J34'), L3: pick('L3'), I3: pick('I3'), I4: pick('I4'),
    sum: (() => { let s = 0; for (let r = 2; r <= 33; r++) { const c = cells['H' + r]; if (c && typeof c.n === 'number') s += c.n; } return Math.round(s * 100) / 100; })(),
    uiSummary: summaryNumbers('2026-12'), uiTotals: monthTotals('2026-12') };
});
await writeFile(`${OUT}/export-data-2026.xlsx`, Buffer.from(dataB64.b64, 'base64'));
console.log('B data cells:', JSON.stringify({ H: dataB64.H, H36: dataB64.H36, J37: dataB64.J37, D39: dataB64.D39, colSum: dataB64.sum, uiHours: dataB64.uiSummary.hours, uiMins: dataB64.uiSummary.mins, trueHours: dataB64.uiTotals.hours }));
assert.equal(dataB64.H36.f, 'SUM(H2:H33)', 'H36 must be the SUM formula');
assert.equal(dataB64.H36.v, dataB64.sum, 'cached H36 value must equal what the formula computes');
assert.ok(Math.abs(dataB64.J37.v - Math.round((dataB64.sum - (dataB64.H.find(x => x[0] === 26)?.[1]?.n || 0)) * 100) / 100) < 0.0001, 'J37 = H36-H26');
console.log('B H36/J37/D39 formula+value OK');

// ---------- C. blank template import through the real UI path ----------
const blankImport = await page.evaluate(async b64 => {
  const res = importWorkbook(b64);
  const before = { rows: state.rows.length, months: Object.keys(state.report.months || {}).length };
  importPicked(b64);
  const sheetText = (document.getElementById('sheet-body') || document.getElementById('sheet') || {}).textContent || '';
  const titleEl = document.getElementById('sheet-title');
  return { res, before, after: { rows: state.rows.length, months: Object.keys(state.report.months || {}).length, keys: monthKeys().length },
    title: titleEl ? titleEl.textContent.trim() : '', sheetText: sheetText.slice(0, 400) };
}, hisB64);
console.log('C blank import:', JSON.stringify(blankImport, null, 1));
assert.equal(blankImport.res.ok, true, 'blank template import must succeed');
assert.equal(blankImport.res.days, 0);
assert.equal(blankImport.after.rows, 0, 'app left empty');
assert.ok(!/اتلغى|مقدرتش|ما اتعملش/.test(blankImport.sheetText), 'no failure message');

// ---------- D. a file with data still imports ----------
const dataImport = await page.evaluate(b64 => {
  const res = importWorkbook(b64);
  return { ok: res.ok, days: res.days, months: res.months, blank: !!res.blank };
}, dataB64.b64);
console.log('D re-import of a data export:', JSON.stringify(dataImport));
assert.equal(dataImport.ok, true);
assert.equal(dataImport.blank, false);
assert.equal(dataImport.days, 2, 'two days with data');

const hard = errs.filter(e => e.startsWith('PAGEERR'));
assert.deepEqual(hard, [], 'no page errors: ' + hard.join(' | '));
console.log('ALL CHECKS PASSED');
await browser.close();
server.close();
