// Reproduction of the build-136 share failure, run against the build-136 app.js exactly as shipped
// (test/fixtures/app-build136.js is that file, untouched). Same fake device as the main harness.
//
//   node test/repro-136.mjs
//
// Phase A: a clean Downloads folder. Two shares leave TWO files: "x.xlsx" and "x (2).xlsx",
//          which is where the "(17)" he saw came from.
// Phase B: a file with that name exists on disk but MediaStore has no row for it (what his
//          Downloads looked like after deleting copies by hand). MediaProvider then stores the
//          new file as "x.xlsx (1)", while the dex reports the name it asked for, so the share
//          lookup misses and the page shows «المشاركة ما تمتش — بناء 136: share».
import puppeteer from '/tmp/hours/tools/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { createServer } from 'node:http';
import { readFile, mkdtemp, copyFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';
import { deviceScript } from './fake-device.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ASSETS = join(HERE, '..', 'assets');
const dir = await mkdtemp(join(tmpdir(), 'workhours136-'));
for (const f of await readdir(ASSETS)) {
  if (['index.html', 'styles.css', 'report-layout.js', 'xlsx.full.min.js', 'app.js',
       'NotoSansArabicUI-Regular.ttf', 'NotoSansArabicUI-Bold.ttf'].includes(f)) {
    await copyFile(join(ASSETS, f), join(dir, f));
  }
}
await copyFile(join(HERE, 'fixtures', 'app-build136.js'), join(dir, 'app.js'));

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf' };
const server = createServer(async (req, res) => {
  const u = req.url.split('?')[0];
  const p = join(dir, u === '/' ? 'index.html' : u);
  try {
    const b = await readFile(p);
    res.writeHead(200, { 'Content-Type': types[extname(p)] || 'application/octet-stream' });
    res.end(b);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));

const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 393, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.evaluateOnNewDocument(() => {
  window.WorkHours = {
    read: () => localStorage.getItem('fake') || '',
    store: s => { localStorage.setItem('fake', s); return true; }
  };
});
await p.evaluateOnNewDocument(deviceScript);
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('fake', JSON.stringify({
    rows: [{ date: '2026-12-14', shift: 'am', start: 420, end: 660, seq: 1 }],
    seq: 1,
    report: { order: ['2026-12'], months: { '2026-12': { sheet: 11, name: 'ديسمبر', opening: null, summary: {}, days: { '2026-12-14': { area: 'فرد ولم', oil: '', hours: 4, out: null, in: null } } } } },
    dieselIsOut: true, dayDieselMigrated: true, sheetHalfFixed: true, dieselMoved: true, notesMerged: true, tabOrderV2: true,
    tabs: ['entry', 'log', 'oil', 'gas', 'month']
  }));
});
await p.goto(`http://127.0.0.1:${server.address().port}/index.html`);
await p.evaluate(() => document.fonts.ready);
assert.equal(await p.evaluate(() => APP_BUILD), 136, 'the fixture really is build 136');

const dev = () => p.evaluate(() => ({ disk: [...__device.disk].sort(), rows: [...__device.rows.keys()].sort() }));
const toastNow = () => p.$eval('#toast', e => ({ hidden: e.hidden, text: e.textContent }));
const name = `loader-hours-${await p.evaluate(() => dateKey())}.xlsx`;

// Phase A: clean Downloads, two shares -> two files (the pile-up)
await p.evaluate(() => { __device.disk.clear(); __device.rows.clear(); });
await p.$eval('#toast', e => e.hidden = true);
await p.click('#save-share');
const a1 = await toastNow();
await p.$eval('#toast', e => e.hidden = true);
await p.click('#save-share');
const a2 = await toastNow();
const afterA = await dev();
console.log('A: first share  ->', a1.text);
console.log('A: second share ->', a2.text);
console.log('A: Downloads now ->', JSON.stringify(afterA.disk));
assert.equal(afterA.disk.length, 2, 'build 136 writes a new numbered copy on every share');
assert(afterA.disk.includes(`${name.slice(0, -5)} (2).xlsx`), 'the second copy carries the app\'s own " (2)" suffix');

// Phase B: a file on disk with no MediaStore row (his Downloads after deleting copies by hand)
await p.evaluate(n => { __device.disk.clear(); __device.rows.clear(); __device.disk.add(n); }, name);
await p.$eval('#toast', e => e.hidden = true);
await p.click('#save-share');
const b1 = await toastNow();
const afterB = await dev();
console.log('B: share with an untracked file on disk ->', b1.text);
console.log('B: Downloads now ->', JSON.stringify(afterB.disk), 'rows ->', JSON.stringify(afterB.rows));
assert.equal(b1.text.includes('بناء 136'), true, 'the message carries the build tag');
assert.equal(b1.text.includes('share'), true, 'and the bare "share" token from the page');
assert(afterB.rows[0] !== name, 'MediaProvider stored the file under a different name than the one reported');
await p.screenshot({ path: '/downloads/loader-share-136-failure.png' });

console.log('REPRO OK: build 136 leaves numbered copies, and reports «' + b1.text + '» when the name it asked for is not the name MediaProvider stored');
await b.close();
server.close();
