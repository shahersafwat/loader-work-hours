// Produces the two report screenshots for the v9.10 share fix:
//   loader-share-137-success.png      the app right after the second share (dark, like his phone)
//   loader-downloads-136-vs-137.png   what two consecutive shares leave in Downloads,
//                                     build 136 next to build 137
// Both builds are driven through the same fake device (test/fake-device.mjs); the build-136 side
// runs test/fixtures/app-build136.js, the file that shipped.
import puppeteer from '/tmp/hours/tools/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { createServer } from 'node:http';
import { readFile, mkdtemp, copyFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deviceScript } from './fake-device.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ASSETS = join(HERE, '..', 'assets');
const KEEP = ['index.html', 'styles.css', 'report-layout.js', 'xlsx.full.min.js', 'app.js',
  'NotoSansArabicUI-Regular.ttf', 'NotoSansArabicUI-Bold.ttf'];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf' };

async function serveWith(appJs) {
  const dir = await mkdtemp(join(tmpdir(), 'wh-proof-'));
  for (const f of await readdir(ASSETS)) if (KEEP.includes(f)) await copyFile(join(ASSETS, f), join(dir, f));
  await copyFile(appJs, join(dir, 'app.js'));
  const server = createServer(async (req, res) => {
    const u = req.url.split('?')[0];
    try {
      const b = await readFile(join(dir, u === '/' ? 'index.html' : u));
      res.writeHead(200, { 'Content-Type': types[extname(u)] || 'application/octet-stream' });
      res.end(b);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/index.html`, server };
}

const SEED = {
  rows: [{ date: '2026-12-14', shift: 'am', start: 420, end: 660, seq: 1 },
         { date: '2026-12-14', shift: 'pm', start: 1140, end: 1320, seq: 2 }],
  seq: 2,
  report: { order: ['2026-12'], months: { '2026-12': { sheet: 11, name: 'ديسمبر', opening: null, summary: {}, days: {
    '2026-12-14': { area: 'فرد ولم', oil: '', hours: 7, out: null, in: null } } } } },
  dieselIsOut: true, dayDieselMigrated: true, sheetHalfFixed: true, dieselMoved: true, notesMerged: true, tabOrderV2: true,
  tabs: ['entry', 'log', 'oil', 'gas', 'month']
};

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });

async function twoShares(appJs, { shot, dark }) {
  const { url, server } = await serveWith(appJs);
  const p = await browser.newPage();
  await p.setViewport({ width: 393, height: 760, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }]);
  await p.evaluateOnNewDocument(s => {
    localStorage.setItem('fake', JSON.stringify(s));
    window.WorkHours = { read: () => localStorage.getItem('fake') || '', store: v => { localStorage.setItem('fake', v); return true; } };
  }, SEED);
  await p.evaluateOnNewDocument(deviceScript);
  await p.goto(url);
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => { __device.disk.clear(); __device.rows.clear(); __device.shares.length = 0; });
  await p.$eval('#toast', e => e.hidden = true);
  await p.click('#save-share');
  await p.$eval('#toast', e => e.hidden = true);
  await p.click('#save-share');
  const out = await p.evaluate(() => ({ disk: [...__device.disk].sort(), shares: __device.shares.slice(), toast: document.getElementById('toast').textContent, build: typeof APP_BUILD === 'number' ? APP_BUILD : null }));
  if (shot) await p.screenshot({ path: shot });
  await p.close();
  server.close();
  return out;
}

const old = await twoShares(join(HERE, 'fixtures', 'app-build136.js'), {});
const now = await twoShares(join(ASSETS, 'app.js'), { shot: '/downloads/loader-share-137-success.png', dark: true });
console.log('build 136 after two shares:', JSON.stringify(old));
console.log('build 137 after two shares:', JSON.stringify(now));

const card = (title, sub, files, colour) => `
  <div class="col">
    <h2>${title}</h2>
    <p class="sub">${sub}</p>
    ${files.length ? files.map(f => `<div class="row"><span class="ic" style="background:${colour.bg};color:${colour.fg}">XLS</span><span class="nm">${f}</span></div>`).join('')
      : '<p class="empty">مفيش ملفات</p>'}
  </div>`;

const ar = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const page = await browser.newPage();
await page.setViewport({ width: 760, height: 372, deviceScaleFactor: 2 });
await page.setContent(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><style>
  body{margin:0;background:#0d0f13;color:#e9eaee;font-family:'Noto Sans Arabic UI',system-ui,sans-serif;padding:22px 22px 18px}
  h1{font-size:20px;margin:0 0 4px}
  .lede{color:#9aa0ab;font-size:13px;margin:0 0 18px}
  .grid{display:flex;gap:18px}
  .col{flex:1;background:#14171d;border:1px solid #23262e;border-radius:16px;padding:14px}
  h2{font-size:15px;margin:0 0 2px}
  .sub{color:#9aa0ab;font-size:12px;margin:0 0 12px}
  .row{display:flex;align-items:center;gap:10px;background:#1a1e25;border:1px solid #262a33;border-radius:11px;padding:9px 11px;margin-bottom:8px}
  .ic{width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700}
  .nm{font-size:12.5px;direction:ltr;text-align:left;word-break:break-all}
  .empty{color:#6b7280;font-size:12px}
  .foot{color:#6b7280;font-size:11px;margin-top:14px;line-height:1.7}
</style></head><body>
  <h1>التنزيلات بعد مشاركتين متتاليتين</h1>
  <p class="lede">نفس الجهاز ونفس الضغطتين: بناء ١٣٦ بيكتب نسخة جديدة كل مرة، وبناء ١٣٧ بيستبدل ملف اليوم.</p>
  <div class="grid">
    ${card('بناء ١٣٦ (قبل)', `${ar(old.disk.length)} ملفات`, old.disk, { bg: '#3a1f1f', fg: '#f87171' })}
    ${card('بناء ١٣٧ (بعد)', now.disk.length === 1 ? 'ملف واحد' : `${ar(now.disk.length)} ملفات`, now.disk, { bg: '#1f3a2b', fg: '#4ade80' })}
  </div>
  <p class="foot">محاكاة لهارنس التطبيق: مجلد التنزيلات والـMediaStore مبنيين بنفس سلوك الكود الأصلي. البناء ١٣٦ من نسخة assets/app.js اللي اتبعتت، والبناء ١٣٧ من الشجرة المعدّلة.</p>
</body></html>`);
await page.screenshot({ path: '/downloads/loader-downloads-136-vs-137.png' });
await page.close();
await browser.close();
console.log('shots written');
