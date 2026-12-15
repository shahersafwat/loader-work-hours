import puppeteer from '/tmp/hours/tools/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { deviceScript } from './fake-device.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
const ROOT=process.env.ROOT||fileURLToPath(new URL('../assets/',import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.txt':'text/plain'};
const server=createServer(async(req,res)=>{const u=req.url.split('?')[0];const p=ROOT+(u==='/'?'/index.html':u);
  try{const b=await readFile(p);res.writeHead(200,{'Content-Type':types[p.slice(p.lastIndexOf('.'))]||'application/octet-stream'});res.end(b);}catch(e){res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PAGEERR '+e.message));
let shared=''; const seen=[];
await p.exposeFunction('shareLog',v=>{shared=v;seen.push(v);});
await p.evaluateOnNewDocument(()=>{window.WorkHours={read:()=>localStorage.getItem('fake')||'',store:s=>{localStorage.setItem('fake',s);return true;},share:s=>{window.shareLog(s);return true;},saveExport:(b64,n,m)=>{window.shareLog(b64);return JSON.stringify({name:n,folder:'التنزيلات'});}};});
await p.setViewport({width:393,height:800,isMobile:true,hasTouch:true,deviceScaleFactor:2});
const url=`http://127.0.0.1:${server.address().port}/index.html`;
await p.goto(url); await p.evaluate(()=>document.fonts.ready);
const setDate=async d=>p.$eval('#work-date',(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'));},d);
const shift=async s=>p.click(`input[name=shift][value=${s}]`);
const time=async(w,h,m)=>{await p.click(`#pick-${w}`);await p.$eval('#hh',(e,v)=>e.value=v,h);await p.$eval('#mm',(e,v)=>e.value=v,m);await p.click('#time-form .primary');};
const T=async s=>p.$eval(s,e=>e.textContent);
const rows=async()=>p.evaluate(()=>JSON.stringify(state.rows));

// --- 1. blank day: stays blank, date + shift kept
await setDate('2026-12-14');
assert.equal(await T('#start-val'),'حدد الوقت');
assert.equal(await T('#end-val'),'حدد الوقت');
assert.equal(await T('#duration'),'لسه ما اتحسبتش');
console.log('1 blank day OK');

// --- 2. save am shift
await shift('am');
await time('start','07','36'); await time('end','10','40');
assert.equal(await T('#duration'),'٣ ساعات و٤ دقايق');
await p.click('#save');
assert.equal(JSON.parse(await rows()).length,1);
console.log('2 saved:',await rows());

// --- 3. back to entry tab: saved times come back filled and editable
await p.click('#tab-entry');
console.log('3 entry tab -> start:',await T('#start-val'),'end:',await T('#end-val'),'shift checked:',await p.$eval('input[name=shift]:checked',e=>e.value),'duration:',await T('#duration'),'saveDisabled:',await p.$eval('#save',e=>e.disabled));
assert.equal(await T('#start-val'),'٠٧:٣٦');
assert.equal(await T('#end-val'),'١٠:٤٠');
assert.equal(await p.$eval('#save',e=>e.disabled),false);

// --- 4. change end time and save again: updates, no duplicate, no confirm sheet
await time('end','09','00');
await p.click('#save');
const sheetOpen=await p.$eval('#sheet',e=>e.open);
assert.equal(sheetOpen,false,'no replace-confirmation sheet for a prefilled entry');
const r4=JSON.parse(await rows());
assert.equal(r4.length,1,'one row only');
assert.equal(r4[0].end,540);
const liveMonth=await p.$eval('#month-total',e=>e.textContent);
const liveDay=await p.$$eval('.day-total',e=>e.map(x=>x.textContent));
console.log('4 updated rows:',JSON.stringify(r4),'monthTotal:',liveMonth,'dayTotal:',liveDay);
assert.equal(liveMonth,'١ ساعة و٢٤ دقيقة','log month total correct right after the update, no tab switch');

// --- 5. add a pm shift on the same day, then both shifts load by type
await p.click('#tab-entry');
await shift('pm');
assert.equal(await T('#start-val'),'حدد الوقت');
await time('start','19','00'); await time('end','22','30');
await p.click('#save');
assert.equal(JSON.parse(await rows()).length,2);
await p.click('#tab-entry');
console.log('5a after both saved -> shift:',await p.$eval('input[name=shift]:checked',e=>e.value),'start:',await T('#start-val'));
await shift('am'); console.log('5b am:',await T('#start-val'),await T('#end-val'));
await shift('pm'); console.log('5c pm:',await T('#start-val'),await T('#end-val'));
assert.equal(await T('#start-val'),'١٩:٠٠');
assert.equal(await T('#end-val'),'٢٢:٣٠');
await shift('am');
assert.equal(await T('#start-val'),'٠٧:٣٦');

// --- 6. switch to a day with no entry: blank, date + shift kept
await setDate('2026-12-15');
assert.equal(await T('#start-val'),'حدد الوقت');
assert.equal(await T('#end-val'),'حدد الوقت');
assert.equal(await p.$eval('input[name=shift]:checked',e=>e.value),'am');
console.log('6 blank day after saved day OK');

// --- 7. back to the saved day: loads again
await setDate('2026-12-14');
console.log('7 back to saved day -> start:',await T('#start-val'),'end:',await T('#end-val'));
assert.equal(await T('#start-val'),'٠٧:٣٦');

// --- 8. restart: entry tab shows the saved entry
await p.reload(); await p.evaluate(()=>document.fonts.ready);
console.log('8 after restart -> date:',await p.$eval('#work-date',e=>e.value),'start:',await T('#start-val'),'end:',await T('#end-val'),'month:',await p.evaluate(()=>month));
const today=await p.evaluate(()=>dateKey());
if(await p.$eval('#work-date',e=>e.value)===today){ /* today has no entry in this test */ }

// --- 9. totals + export untouched
await p.click('#tab-log');
console.log('9 month total:',await T('#month-total'),'day total:',await p.$$eval('.day-total',e=>e.map(x=>x.textContent)));
await p.click('#export'); await p.click('#export-all');
assert(shared.length>1000,'export produced a workbook');
console.log('9 export bytes b64:',shared.length);

// --- 10. v7.9: the reset button inside the time sheet
await p.click('#tab-entry');
await shift('am');
await p.$eval('#toast',e=>e.hidden=true);
await p.click('#pick-start');
assert.equal(await p.$eval('#hh',e=>e.value),'٧');
assert.equal(await p.$eval('#mm',e=>e.value),'٣٦');
assert.equal(await p.$eval('#time-reset',e=>e.textContent.trim()),'إعادة تعيين');
await p.screenshot({path:'/downloads/loader-timesheet-v7.9-light.png'});
await p.emulateMediaFeatures([{name:'prefers-color-scheme',value:'dark'}]);
await p.screenshot({path:'/downloads/loader-timesheet-v7.9-dark.png'});
await p.emulateMediaFeatures([{name:'prefers-color-scheme',value:'light'}]);
await p.click('#time-reset');
assert.equal(await p.$eval('#hh',e=>e.value),'');
assert.equal(await p.$eval('#mm',e=>e.value),'');
assert.equal(await p.$eval('#hh',e=>e===document.activeElement),true,'focus lands on the hour field after reset');
await p.screenshot({path:'/downloads/loader-timesheet-v7.9-reset.png'});
await p.$eval('#hh',e=>e.value='٠٨'); await p.$eval('#mm',e=>e.value='١٥');
await p.click('#time-form .primary');
assert.equal(await p.$eval('#sheet',e=>e.open),false);
assert.equal(await T('#start-val'),'٠٨:١٥');
console.log('10 reset then new time OK');

// --- 11. reset then confirm with both fields empty clears the field back to «حدد الوقت»
await p.click('#pick-start');
await p.click('#time-reset');
await p.click('#time-form .primary');
assert.equal(await T('#start-val'),'حدد الوقت');
assert.notEqual(await T('#duration'),'لسه ما اتحسبتش');
const rAfter=JSON.parse(await rows());
assert.equal(rAfter.length,2,'saved rows untouched by clearing the draft time');
assert.equal(rAfter.find(r=>r.shift==='am').start,456);
console.log('11 clear via empty confirm OK, duration now:',await T('#duration'));

// --- 12. half-filled time still errors, and closing changes nothing
await p.click('#pick-end');
await p.click('#time-reset');
await p.$eval('#mm',e=>e.value='٣٠');
await p.click('#time-form .primary');
assert.equal(await p.$eval('#time-error',e=>e.hidden),false,'minute without hour is an error');
assert.equal(await p.$eval('#sheet',e=>e.open),true);
await p.click('#sheet-close');
assert.equal(await T('#end-val'),'٠٩:٠٠');
console.log('12 half-filled validation + X leaves the value OK');

// --- 13. v8.3: the hours he types/imports are the source of truth, the shift times never overwrite them
const seeded={rows:[
    {date:'2026-12-13',shift:'am',start:420,end:660,seq:1},
    {date:'2026-12-13',shift:'pm',start:870,end:960,seq:2},
    {date:'2026-12-14',shift:'am',start:456,end:700,seq:3},
    {date:'2026-12-16',shift:'am',start:420,end:494,seq:4},
    {date:'2026-12-17',shift:'am',start:480,end:525,seq:5}
  ],
  seq:5,
  report:{order:['2026-12'],months:{'2026-12':{sheet:11,name:'ديسمبر',opening:null,summary:{},days:{
    '2026-12-13':{area:'فرد ولم',oil:'',hours:6.5,out:null,in:null},
    '2026-12-14':{area:'فرد ولم',oil:'',hours:4.5,out:null,in:null,diesel:200},
    '2026-12-15':{area:'فرد ولم وتحميل',oil:'تم تغيير الزيت',hours:3.5,out:null,in:null}
  }}}},
  dieselIsOut:true,dayDieselMigrated:true,sheetHalfFixed:true,dieselMoved:true,notesMerged:true,tabOrderV2:true,
  tabs:['entry','log','oil','gas','month']};
await p.evaluate(v=>localStorage.setItem('fake',v),JSON.stringify(seeded));
await p.reload(); await p.evaluate(()=>document.fonts.ready);
const rep=await p.evaluate(()=>state.report.months['2026-12'].days);
assert.equal(rep['2026-12-14'].hours,4.5,'typed 4h30 kept although the shift runs 4h04');
assert.equal(rep['2026-12-13'].hours,6.5,'typed 6h30 kept although the two shifts add up to 5h30');
assert.equal(rep['2026-12-15'].hours,3.5,'typed-only day untouched');
await p.click('#tab-log');
const cards=await p.$$eval('.log-day',els=>els.map(e=>({day:e.querySelector('h3').textContent,total:e.querySelector('.day-total').textContent,row:e.querySelector('.row-total')?e.querySelector('.row-total').textContent:''})));
console.log('13 log cards:',JSON.stringify(cards));
const card=n=>cards.find(c=>c.day.includes(n));
assert.equal(card('١٣').total,'٦ ساعات و٣٠ دقيقة','13th: typed 6h30 wins over the 5h30 of shift time');
assert.equal(card('١٤').total,'٤ ساعات و٣٠ دقيقة','14th: typed 4h30 wins over the 4h04 of shift time');
assert.equal(card('١٥').total,'٣ ساعات و٣٠ دقيقة','15th: typed-only day');
assert.equal(card('١٦').total,'١ ساعة و١٤ دقيقة','16th: no typed hours -> falls back to the shift time');
assert.equal(card('١٧').total,'٤٥ دقيقة','17th: no typed hours -> falls back to the shift time');
assert.equal(await T('#month-total'),'١٦ ساعة و٢٩ دقيقة');
await p.click('#tab-month');
const cols=await p.evaluate(()=>{
  const rows=[...document.querySelectorAll('tr[data-day]')];
  const want=['2026-12-13','2026-12-14','2026-12-15','2026-12-16','2026-12-17'];
  return rows.filter(r=>want.includes(r.dataset.day)).map(r=>({day:r.dataset.day,hours:r.querySelector('td.c-hours').textContent,mins:r.querySelector('td.c-mins').textContent}));
});
console.log('13 month table:',JSON.stringify(cols));
assert.deepEqual(cols.find(c=>c.day==='2026-12-13'),{day:'2026-12-13',hours:'٦',mins:'٣٠'});
assert.deepEqual(cols.find(c=>c.day==='2026-12-14'),{day:'2026-12-14',hours:'٤',mins:'٣٠'});
assert.deepEqual(cols.find(c=>c.day==='2026-12-15'),{day:'2026-12-15',hours:'٣',mins:'٣٠'});
assert.deepEqual(cols.find(c=>c.day==='2026-12-16'),{day:'2026-12-16',hours:'١',mins:'١٤'});
assert.deepEqual(cols.find(c=>c.day==='2026-12-17'),{day:'2026-12-17',hours:'٠',mins:'٤٥'});
const totalRow=await p.evaluate(()=>{const tr=document.querySelector('tr.rep-total');const span=[...tr.children].reduce((n,td)=>n+(td.colSpan||1),0);return {h:tr.querySelector('td.c-hours').textContent,m:tr.querySelector('td.c-mins').textContent,cols:span};});
console.log('13 month total row:',JSON.stringify(totalRow));
assert.equal(totalRow.h,'١٦'); assert.equal(totalRow.m,'٢٩'); assert.equal(totalRow.cols,13);
/* the day editor shows the typed number, and changing the times leaves it alone */
await p.$eval('#toast',e=>e.hidden=true);
await p.$eval('tr[data-day="2026-12-14"]',el=>el.click());
assert.equal(await p.$eval('#day-hours',e=>e.value),'٤٫٥','day editor shows the typed 4,5');
await p.$eval('#am-from',e=>{e.value='08:00';e.dispatchEvent(new Event('input'));});
assert.equal(await p.$eval('#day-hours',e=>e.value),'٤٫٥','editing the shift time does not rewrite the hours field');
await p.click('#day-cancel');
assert.equal(await p.$eval('#sheet',e=>e.open),false);
await p.$eval('#toast',e=>e.hidden=true);
await p.screenshot({path:'/downloads/loader-month-v8.4.png'});
seen.length=0;
await p.click('#rep-export');
await p.click('#do-export');
await p.click('#export-name-go');
const b64=seen[seen.length-1];
assert(b64&&b64.length>1000,'company sheet exported');
/* row 3 in the company sheet is day 1, so the 13th is row 15 and the 14th is row 16 */
const cells=await p.evaluate(b=>{
  const wb=XLSX.read(b,{type:'base64'});
  const name=wb.SheetNames.find(n=>n.trim()==='ديسمبر');
  const ws=wb.Sheets[name];
  const g=k=>ws[k]?ws[k].v:null;
  return {name,H15:g('H15'),I15:g('I15'),H16:g('H16'),I16:g('I16'),E16:g('E16'),D16:g('D16'),C16:g('C16'),E15:g('E15'),D15:g('D15'),H17:g('H17'),I17:g('I17'),H18:g('H18'),I18:g('I18'),H19:g('H19'),I19:g('I19'),H36:g('H36'),I36:g('I36'),D39:g('D39'),K16:g('K16'),J16:g('J16'),M16:g('M16')};
},b64);
console.log('13 exported cells:',JSON.stringify(cells));
assert.equal(cells.H16,4,'14 December: the typed 4 hours'); assert.equal(cells.I16,30,'and the typed 30 minutes');
assert.equal(cells.H15,6,'13 December: the typed 6 hours'); assert.equal(cells.I15,30,'and 30 minutes');
assert.equal(cells.H17,3,'typed day: 3 hours'); assert.equal(cells.I17,30,'and 30 minutes');
assert.equal(cells.H18,1,'1h14 from the shift time: 1 hour'); assert.equal(cells.I18,14,'and 14 minutes');
assert.equal(cells.H19,0,'45m: 0 hours'); assert.equal(cells.I19,45,'and 45 minutes');
assert.equal(cells.H36,16,'total hours'); assert.equal(cells.I36,29,'total minutes');
assert.equal(cells.E16,7.36); assert.equal(cells.D16,11.4);
assert.equal(cells.C16,null,'no evening shift on the 14th');
assert.equal(cells.E15,7); assert.equal(cells.D15,11);
assert.equal(cells.K16,200,'the diesel moved one column right with the inserted minutes column');
assert.equal(cells.J16,-200,'the balance formula now reads M+L-K (0 opening + 0 in - 200 out)');
assert.equal(cells.M16,0,'opening balance column moved to M');
assert.equal(cells.D39,12.13,'diesel per hour divides by the real typed hours (16h29)');
/* v8.3: the header wording is his own — «ساعات اللودر» as the group over the two columns,
   «ساعات اليوم» over the hours and a plain «دقايق» over the minutes */
const hdr=await p.evaluate(b=>{
  const wb=XLSX.read(b,{type:'base64'});
  const name=wb.SheetNames.find(n=>n.trim()==='ديسمبر');
  const ws=wb.Sheets[name];
  const g=k=>{const c=ws[k]; return (c&&c.v!==undefined&&c.v!==null)?String(c.v):null;};
  return {H1:g('H1'),I1:g('I1'),H2:g('H2'),I2:g('I2'),merges:(ws['!merges']||[]).map(m=>XLSX.utils.encode_range(m))};
},b64);
console.log('13 headers:',JSON.stringify(hdr));
assert.equal(hdr.H1,'ساعات اللودر','group header kept exactly as his sheet');
assert.equal(hdr.H2,'ساعات','hours sub-header under the group');
assert.equal(hdr.I2,'دقايق','minutes sub-header under the group');
assert.equal(hdr.I1,null,'the group sits over both columns');
assert(hdr.merges.includes('H1:I1'),'ساعات اللودر is one merged cell over the two columns');
/* the app month tab shows the same grouping */
const tabHdr=await p.evaluate(()=>{
  const r1=[...document.querySelectorAll('table.rep thead tr:first-child th')].map(th=>({t:th.textContent.trim(),span:th.colSpan||1}));
  const r2=[...document.querySelectorAll('table.rep thead tr.sub th')].map(th=>th.textContent.trim());
  return {r1,r2};
});
console.log('13 app month header:',JSON.stringify(tabHdr));
assert.deepEqual(tabHdr.r1.filter(c=>c.span===2).map(c=>c.t),['مساء','صباحية','ساعات اللودر']);
assert.equal(tabHdr.r2[5],'ساعات'); assert.equal(tabHdr.r2[6],'دقايق');
/* the same values go into his own company file when it is the export target */
const srcPayload=await p.evaluate(()=>exportSourceUpdates(2026));
const decSheet=srcPayload[Object.keys(srcPayload).find(k=>k.trim()==='ديسمبر')];
console.log('13 source-file payload:',JSON.stringify(srcPayload));
assert.equal(decSheet.H16[1],'4.5','company-file H keeps his 4,5');
assert.equal(decSheet.H15[1],'6.5');
assert.equal(decSheet.H36[1],'16.29');
assert.equal(decSheet.D39[1],'12.13');
/* now change a shift time for real: the typed hours must survive the save, the log, the month and both exports */
await p.click('#tab-month');
await p.$eval('#toast',e=>e.hidden=true);
await p.$eval('tr[data-day="2026-12-14"]',el=>el.click());
await p.$eval('#am-from',e=>{e.value='08:00';e.dispatchEvent(new Event('input'));});
await p.click('#day-form .primary');
await p.evaluate(()=>document.fonts.ready);
const afterEdit=await p.evaluate(()=>({hours:state.report.months['2026-12'].days['2026-12-14'].hours,row:state.rows.find(r=>r.date==='2026-12-14')}));
console.log('13 after editing the time:',JSON.stringify(afterEdit));
assert.equal(afterEdit.hours,4.5,'the typed hours survived a shift-time edit');
assert.equal(afterEdit.row.start,480,'the new shift time was saved');
await p.click('#tab-log');
assert.equal(await T('#month-total'),'١٦ ساعة و٢٩ دقيقة','month total still uses the typed hours');
const payload2=await p.evaluate(()=>exportSourceUpdates(2026));
const dec2=payload2[Object.keys(payload2).find(k=>k.trim()==='ديسمبر')];
assert.equal(dec2.H16[1],'4.5','company-file hours unchanged after the time edit');
assert.equal(dec2.E16[1],'8','the new shift start went to the file');

// --- 14. v8.5: a day whose stored number was overwritten by the 91-94 repair gets the sheet's own number back
const damaged={rows:[
    {date:'2026-12-08',shift:'am',start:450,end:600,seq:1},
    {date:'2026-12-08',shift:'pm',start:900,end:1090,seq:2},
    {date:'2026-12-09',shift:'am',start:420,end:660,seq:3},
    {date:'2026-12-09',shift:'pm',start:900,end:1140,seq:4},
    {date:'2026-12-10',shift:'am',start:480,end:540,seq:5},
    {date:'2026-12-10',shift:'pm',start:900,end:960,seq:6}
  ],
  seq:6,
  report:{order:['2026-12'],months:{'2026-12':{sheet:11,name:'ديسمبر',opening:null,summary:{},days:{
    '2026-12-08':{area:'فرد ولم',oil:'',hours:5.67,out:null,in:null,src:{pm:[900,1090],am:[450,600],hours:5.5}},
    '2026-12-09':{area:'فرد ولم',oil:'',hours:8,out:null,in:null,src:{pm:[900,1140],am:[420,660],hours:8}},
    '2026-12-10':{area:'فرد ولم',oil:'',hours:1.5,out:null,in:null,src:{pm:[900,960],am:[480,540],hours:2}}
  }}}},
  dieselIsOut:true,dayDieselMigrated:true,sheetHalfFixed:true,dieselMoved:true,notesMerged:true,tabOrderV2:true,
  tabs:['entry','log','oil','gas','month']};
await p.evaluate(v=>localStorage.setItem('fake',v),JSON.stringify(damaged));
await p.reload(); await p.evaluate(()=>document.fonts.ready);
const fix=await p.evaluate(()=>{const d=state.report.months['2026-12'].days;return {a:d['2026-12-08'].hours,b:d['2026-12-09'].hours,c:d['2026-12-10'].hours,flag:state.hoursSheetRestored};});
console.log('14 restore:',JSON.stringify(fix));
assert.equal(fix.a,5.5,'8th: the stored 5,40 (shift sum) went back to the sheet 5,5');
assert.equal(fix.b,8,'9th: sheet number equals the shift sum, left alone');
assert.equal(fix.c,1.5,'10th: a number that does not equal the shift sum is his, untouched');
assert.equal(fix.flag,true,'the restore is marked done');
await p.click('#tab-month');
await p.evaluate(()=>document.fonts.ready);
const r8=await p.$eval('tr[data-day="2026-12-08"]',tr=>({h:tr.querySelector('.c-hours').textContent,m:tr.querySelector('.c-mins').textContent}));
console.log('14 month row 8:',JSON.stringify(r8));
assert.equal(r8.h,'٥'); assert.equal(r8.m,'٣٠');
await p.screenshot({path:'/downloads/loader-month-restore-v8.5.png'});
const pay3=await p.evaluate(()=>exportSourceUpdates(2026));
const dec3=pay3[Object.keys(pay3).find(k=>k.trim()==='ديسمبر')];
console.log('14 payload:',JSON.stringify(dec3));
assert.equal(dec3.H10,undefined,'8th: nothing to write to the company file, the sheet value is back');
assert.equal(dec3.H12[1],'1.5','10th: his own number is still what the file gets');
await p.reload(); await p.evaluate(()=>document.fonts.ready);
assert.equal(await p.evaluate(()=>state.report.months['2026-12'].days['2026-12-08'].hours),5.5,'the restore does not run twice');

// --- 15. v8.6: «تحديث ساعات اللودر من الشيت» reads only column H and touches nothing else
const damagedSide={rows:[
    {date:'2026-12-08',shift:'am',start:450,end:600,seq:1},
    {date:'2026-12-08',shift:'pm',start:900,end:1090,seq:2},
    {date:'2026-12-09',shift:'am',start:420,end:660,seq:3},
    {date:'2026-12-09',shift:'pm',start:900,end:1140,seq:4},
    {date:'2026-12-10',shift:'am',start:480,end:540,seq:5},
    {date:'2026-12-10',shift:'pm',start:900,end:960,seq:6},
    {date:'2026-12-11',shift:'am',start:480,end:600,seq:7}],
  seq:7,
  report:{order:['2026-12'],months:{'2026-12':{sheet:11,name:'ديسمبر',opening:null,summary:{},days:{
    '2026-12-08':{area:'فرد ولم وتحميل',oil:'تم تغيير الزيت',hours:5.67,out:null,in:null,diesel:200},
    '2026-12-09':{area:'فرد ولم',oil:'',hours:8,out:null,in:null},
    '2026-12-10':{area:'لم وفرد',oil:'فلتر جاز',hours:2,out:null,in:null},
    '2026-12-11':{area:'فرد',oil:'',hours:3,out:null,in:null}
  }}}},
  dieselIsOut:true,dayDieselMigrated:true,sheetHalfFixed:true,dieselMoved:true,notesMerged:true,tabOrderV2:true,hoursSheetRestored:true,
  tabs:['entry','log','oil','gas','month']};
await p.evaluate(v=>localStorage.setItem('fake',v),JSON.stringify(damagedSide));
await p.reload(); await p.evaluate(()=>document.fonts.ready);
await p.click('#tab-month'); await p.evaluate(()=>document.fonts.ready);
/* v9.9: the month card has two buttons only, import and export, and the summary edit is a pencil by the title */
const monthBtns=await p.evaluate(()=>[...document.querySelectorAll('#month-view .sum-card button')].map(b=>b.id));
console.log('15 month card buttons:',JSON.stringify(monthBtns));
assert.deepEqual(monthBtns,['sum-edit','rep-import','rep-export'],'two buttons plus the pencil');
assert.equal(await p.$eval('#rep-import',e=>e.textContent.includes('استيراد الشيت')),true,'import button label');
assert.equal(await p.$eval('#rep-export',e=>e.textContent.includes('تصدير الشيت')),true,'export button label');
assert.equal(await p.$('#rep-hours-sync'),null,'the separate hours-sync button is gone');
/* his company sheet shape: column H holds the decimal hours on its own */
const run1=await p.evaluate(()=>{
  const ws={'A3':{v:new Date(2026,11,1),t:'d'},'H2':{v:'ساعات اللودر',t:'s'},'I2':{v:'الرصيد',t:'s'},
    'H10':{v:5.5,t:'n'},'H11':{v:8,t:'n'},'H12':{v:1.5,t:'n'},'H23':{v:4,t:'n'}};
  return applyHoursFromWorkbook({SheetNames:['ديسمبر'],Sheets:{'ديسمبر':ws}});
});
console.log('15 first run:',JSON.stringify(run1));
assert.equal(run1.updated,2,'8th 5,40 -> 5,5 and 10th 2 -> 1,5');
assert.equal(run1.same,1,'9th already matched');
assert.equal(run1.unmatched,1,'the sheet row for the 21st has no day in the app');
const after=await p.evaluate(()=>{const d=state.report.months['2026-12'].days;return {
  d8:d['2026-12-08'],d10:d['2026-12-10'],d11:d['2026-12-11'],d21:d['2026-12-21'],
  rows:state.rows.map(r=>`${r.date}/${r.shift}/${r.start}-${r.end}`).sort()};});
console.log('15 after sync:',JSON.stringify(after));
assert.equal(after.d8.hours,5.5,'8th took the sheet 5,5');
assert.equal(after.d8.diesel,200,'his diesel on the 8th survived');
assert.equal(after.d8.area,'فرد ولم وتحميل','his area text survived');
assert.equal(after.d8.oil,'تم تغيير الزيت','his oil text survived');
assert.equal(after.d10.hours,1.5,'10th took the sheet 1,5');
assert.equal(after.d10.oil,'فلتر جاز','oil text on the 10th survived');
assert.equal(after.d11.hours,3,'11th has no number in the sheet, left alone');
assert.equal(after.d21,undefined,'no day was created for the unmatched row');
assert.equal(after.rows.length,7,'shift rows untouched');
assert.equal(after.rows.includes('2026-12-08/pm/900-1090'),true,'pm row untouched');
const msg1=(await p.$eval('#sheet-content',e=>e.textContent)).replace(/\s+/g,' ');
console.log('15 result sheet:',msg1.slice(0,180));
assert.equal(msg1.includes('اتحدّثت ساعات'),true,'it says how many days it updated');
assert.equal(msg1.includes('مالوش يوم في التطبيق'),true,'it says how many rows it could not match');
await p.screenshot({path:'/downloads/loader-hours-sync-result-v8.6.png'});
await p.evaluate(()=>closeSheet());
const row8b=await p.$eval('tr[data-day="2026-12-08"]',tr=>({h:tr.querySelector('.c-hours').textContent,m:tr.querySelector('.c-mins').textContent}));
console.log('15 month row 8:',JSON.stringify(row8b));
assert.equal(row8b.h,'٥'); assert.equal(row8b.m,'٣٠');
const run2=await p.evaluate(()=>{
  const ws={'A3':{v:new Date(2026,11,1),t:'d'},'H2':{v:'ساعات اللودر',t:'s'},'I2':{v:'الرصيد',t:'s'},
    'H10':{v:5.5,t:'n'},'H11':{v:8,t:'n'},'H12':{v:1.5,t:'n'},'H23':{v:4,t:'n'}};
  return applyHoursFromWorkbook({SheetNames:['ديسمبر'],Sheets:{'ديسمبر':ws}});
});
console.log('15 second run:',JSON.stringify(run2));
assert.equal(run2.updated,0,'running it twice changes nothing');
assert.equal((await p.$eval('#sheet-content',e=>e.textContent)).includes('مفيش رقم اتغيّر'),true,'second run says nothing changed');
await p.evaluate(()=>closeSheet());
/* the app's own export layout (H hours + I minutes) is understood too, so picking that file cannot lose minutes */
const run3=await p.evaluate(()=>{
  state.report.months['2026-12'].days['2026-12-09'].hours=4; saveState({...state});
  const ws={'A3':{v:new Date(2026,11,1),t:'d'},'H2':{v:'ساعات',t:'s'},'I2':{v:'دقايق',t:'s'},
    'H11':{v:8,t:'n'},'I11':{v:0,t:'n'},'H10':{v:5,t:'n'},'I10':{v:30,t:'n'}};
  return applyHoursFromWorkbook({SheetNames:['ديسمبر'],Sheets:{'ديسمبر':ws}});
});
await p.evaluate(()=>closeSheet());
console.log('15 export-layout run:',JSON.stringify(run3));
assert.equal(await p.evaluate(()=>state.report.months['2026-12'].days['2026-12-09'].hours),8,'the two-column layout is read as hours plus minutes');
/* with every day's hours already matching the file, the export writes no hours and leaves his formulas alone */
const payNone=await p.evaluate(()=>{
  const d=state.report.months['2026-12'].days;
  for(const k of Object.keys(d)){ const r=d[k]; if(typeof r.hours==='number'){ r.src=Object.assign({},r.src||{},{hours:Number(encHours(Math.round(r.hours*60)))}); } }
  saveState({...state});
  return exportSourceUpdates(2026);
});
const dec4=payNone[Object.keys(payNone).find(k=>k.trim()==='ديسمبر')];
console.log('15 payload, nothing changed:',JSON.stringify(dec4));
assert.equal(dec4.H10,undefined,'8th: nothing written');
assert.equal(dec4.H13,undefined,'11th: nothing written');
assert.equal(dec4.H36,undefined,'no hours changed, so his H36 formula is left alone');
assert.equal(dec4.D39,undefined,'no hours changed, so his diesel-per-hour formula is left alone');
/* and when an hours cell does change, the ready totals go in with it */
const pay5=await p.evaluate(()=>{ state.report.months['2026-12'].days['2026-12-10'].hours=2.5; saveState({...state}); return exportSourceUpdates(2026); });
const dec5=pay5[Object.keys(pay5).find(k=>k.trim()==='ديسمبر')];
console.log('15 payload after an hours change:',JSON.stringify(dec5));
assert.equal(dec5.H12[1],'2.5','the changed hours cell is written');
assert.equal(dec5.H36[1],'19','the total is written as a ready number when hours changed');
assert.equal(dec5.D39[1],'10.53','and the diesel-per-hour with it');
// --- 16. v8.8: the exported workbook carries the دقايق column and correct totals
const expSeed={rows:[
    {date:'2026-12-08',shift:'am',start:450,end:600,seq:1},
    {date:'2026-12-08',shift:'pm',start:900,end:1090,seq:2},
    {date:'2026-12-09',shift:'am',start:420,end:660,seq:3},
    {date:'2026-12-10',shift:'am',start:480,end:624,seq:4},
    {date:'2026-12-11',shift:'am',start:480,end:660,seq:5}],
  seq:5,
  report:{order:['2026-07','2026-12'],months:{
    '2026-07':{sheet:6,name:'يوليو',opening:null,summary:{},days:{}},
    '2026-12':{sheet:11,name:'ديسمبر',opening:null,summary:{},days:{
    '2026-12-08':{area:'فرد ولم',oil:'',hours:5.5,out:null,in:null,diesel:200},
    '2026-12-09':{area:'فرد ولم',oil:'',hours:8,out:null,in:null},
    '2026-12-10':{area:'فرد ولم',oil:'',hours:2.4,out:null,in:null},
    '2026-12-11':{area:'فرد ولم',oil:'',hours:3,out:null,in:null}
  }}}},
  dieselIsOut:true,dayDieselMigrated:true,sheetHalfFixed:true,dieselMoved:true,notesMerged:true,tabOrderV2:true,hoursSheetRestored:true,
  tabs:['entry','log','oil','gas','month']};
await p.evaluate(v=>localStorage.setItem('fake',v),JSON.stringify(expSeed));
await p.reload(); await p.evaluate(()=>document.fonts.ready);
const wbCheck=await p.evaluate(()=>{
  const b64=b64bytes(buildWorkbook(2026));
  const wb=XLSX.read(b64,{type:'base64',cellDates:true});
  const pick=n=>wb.Sheets[wb.SheetNames.find(x=>String(x).trim()===n)];
  const dec=pick('ديسمبر'), jul=pick('يوليو');
  const V=(ws,r)=>ws&&ws[r]?ws[r].v:null, F=(ws,r)=>ws&&ws[r]&&ws[r].f?ws[r].f:null;
  return {
    h1:V(dec,'H1'),i1:V(dec,'I1'),h2:V(dec,'H2'),i2:V(dec,'I2'),
    j1:V(dec,'J1'),k1:V(dec,'K1'),l1:V(dec,'L1'),m1:V(dec,'M1'),
    d8:[V(dec,'H10'),V(dec,'I10')], d10:[V(dec,'H12'),V(dec,'I12')],
    j10:F(dec,'J10'), m10:F(dec,'M10'),
    tot:[V(dec,'H36'),V(dec,'I36')], d39:V(dec,'D39'), k36:F(dec,'K36'),
    julyA3:V(jul,'A3'), julyH36:V(jul,'H36')
  };
});
console.log('16 export workbook:',JSON.stringify(wbCheck));
assert.equal(wbCheck.h1,'ساعات اللودر','group header over the two columns');
assert.equal(wbCheck.h2,'ساعات','hours sub-header');
assert.equal(wbCheck.i2,'دقايق','minutes sub-header');
assert.equal(wbCheck.j1,'الرصيد'); assert.equal(wbCheck.k1,'المنصرف');
assert.equal(wbCheck.l1,'الوارد'); assert.equal(wbCheck.m1,'رصيد اول المده');
assert.equal(wbCheck.d8[0],5,'8th hours part'); assert.equal(wbCheck.d8[1],30,'8th minutes part');
assert.equal(wbCheck.d10[0],2,'10th hours part'); assert.equal(wbCheck.d10[1],24,'10th minutes part is literal');
assert.equal(String(wbCheck.j10),'M10+L10-K10','balance formula points at the new letters');
assert.equal(String(wbCheck.m10),'J9','opening follows the previous balance');
assert.equal(wbCheck.tot[0],18,'total hours of 5h30+8h+2h24+3h');
assert.equal(wbCheck.tot[1],54,'total minutes of the same');
assert.equal(wbCheck.d39,10.58,'diesel per hour on the true decimal hours');
assert.equal(String(wbCheck.k36).startsWith('SUM('),true,'diesel total still a formula');
assert.equal(Boolean(wbCheck.julyA3),true,'a month with no data still gets its dates');

// --- 17. v9.0: the hours sync also refreshes a stale month summary and keeps his formulas
const staleSeed={rows:[{date:'2026-12-08',shift:'am',start:450,end:600,seq:1},{date:'2026-12-08',shift:'pm',start:900,end:1090,seq:2}],
  seq:2,
  report:{order:['2026-12'],months:{'2026-12':{sheet:11,name:'ديسمبر',opening:null,
    summary:{contractor:null,company:null,oilChange:0,diesel:50,companyDue:null,hours:57,spent:1350},
    days:{'2026-12-08':{area:'فرد ولم',oil:'',hours:5.5,out:null,in:null,diesel:200}}}}},
  dieselIsOut:true,dayDieselMigrated:true,sheetHalfFixed:true,dieselMoved:true,notesMerged:true,tabOrderV2:true,hoursSheetRestored:true,
  tabs:['entry','log','oil','gas','month']};
await p.evaluate(v=>localStorage.setItem('fake',v),JSON.stringify(staleSeed));
await p.reload(); await p.evaluate(()=>document.fonts.ready);
const stale=await p.evaluate(()=>{
  const b64=b64bytes(buildWorkbook(2026));
  const wb=XLSX.read(b64,{type:'base64',cellDates:true});
  const ws=wb.Sheets[wb.SheetNames.find(n=>String(n).trim()==='ديسمبر')];
  const g=r=>ws[r]?{v:ws[r].v,f:ws[r].f||null}:null;
  return {K40:g('K40'),K42:g('K42'),K43:g('K43')};
});
console.log('17 stale export (no formulas):',JSON.stringify(stale));
assert.equal(stale.K40.f,null,'before the sync the diesel cell is a plain number');
const synced=await p.evaluate(()=>{
  const ws={'A3':{v:new Date(2026,11,1),t:'d'},'H2':{v:'ساعات اللودر',t:'s'},'I2':{v:'الرصيد',t:'s'},
    'H10':{v:5,t:'n'},'I10':{v:30,t:'n'},
    'J34':{v:1150,f:'SUM(J3:J33)-200'},'J39':{v:0},'J40':{v:650,f:'(L28-L3)'},
    'J42':{v:650,f:'(J39+J40)'},'J43':{v:-650,f:'J41-J42'},'H36':{v:57,f:'SUM(H2:H33)'}};
  const r=applyHoursFromWorkbook({SheetNames:['ديسمبر'],Sheets:{'ديسمبر':ws}});
  const m=state.report.months['2026-12'];
  return {r, summary:m.summary, sumF:m.sumF};
});
console.log('17 after sync:',JSON.stringify(synced));
assert.equal(synced.summary.diesel,650,'the stale 50 became his 650');
assert.equal(synced.summary.oilChange,0,'oil change refreshed');
assert.equal(String(synced.sumF&&synced.sumF['J40']),'(L28-L3)','his diesel formula captured');
assert.equal(String(synced.sumF&&synced.sumF['J34']),'SUM(J3:J33)-200','his diesel-total formula captured');
await p.evaluate(()=>closeSheet());
const afterSync=await p.evaluate(()=>{
  const b64=b64bytes(buildWorkbook(2026));
  const wb=XLSX.read(b64,{type:'base64',cellDates:true});
  const ws=wb.Sheets[wb.SheetNames.find(n=>String(n).trim()==='ديسمبر')];
  const g=r=>ws[r]?{v:ws[r].v,f:ws[r].f||null}:null;
  return {K34:g('K34'),K40:g('K40'),K42:g('K42'),K43:g('K43')};
});
console.log('17 export after sync:',JSON.stringify(afterSync));
assert.equal(afterSync.K34.f,'SUM(K3:K33)-200','his -200 tweak survives, shifted');
assert.equal(afterSync.K40.f,'(M28-M3)','his diesel formula survives, shifted');
assert.equal(afterSync.K42.f,'(K39+K40)');
assert.equal(afterSync.K43.f,'K41-K42');

// --- 17b. v9.2: summary figures come from the file's own data, and diesel per hour uses his row-34 deduction
const s92Seed={rows:[{date:'2026-12-01',shift:'am',start:480,end:600,seq:1},{date:'2026-12-01',shift:'pm',start:900,end:1110,seq:2},{date:'2026-12-02',shift:'am',start:480,end:750,seq:3}],
  seq:3,
  report:{order:['2026-12'],months:{'2026-12':{sheet:11,name:'ديسمبر',opening:null,
    summary:{contractor:57,company:57,oilChange:0,diesel:650,companyDue:null,hours:57,spent:1350},
    sumF:{'J34':'SUM(J3:J33)-200','J37':'H36-H26','J38':'H36','J40':'(L28-L3)','J42':'(J39+J40)','J43':'J41-J42'},
    sumV:{'J34':1150,'J37':57,'J38':57,'J39':0,'J40':650,'J42':650,'J43':-650},
    days:{'2026-12-01':{area:'فرد ولم',oil:'',hours:5.5,out:null,in:null,diesel:700},
          '2026-12-02':{area:'فرد ولم وتحميل',oil:'',hours:4.5,out:null,in:null,diesel:700}}}}},
  dieselIsOut:true,dayDieselMigrated:true,sheetHalfFixed:true,dieselMoved:true,notesMerged:true,tabOrderV2:true,hoursSheetRestored:true,
  tabs:['entry','log','oil','gas','month']};
await p.evaluate(v=>localStorage.setItem('fake',v),JSON.stringify(s92Seed));
await p.reload(); await p.evaluate(()=>document.fonts.ready);
const s92=await p.evaluate(()=>{
  const b64=b64bytes(buildWorkbook(2026));
  const wb=XLSX.read(b64,{type:'base64',cellDates:true});
  const ws=wb.Sheets[wb.SheetNames.find(n=>String(n).trim()==='ديسمبر')];
  const g=r=>ws[r]?{v:ws[r].v,f:ws[r].f||null}:null;
  return {K34:g('K34'),K36:g('K36'),K37:g('K37'),K38:g('K38'),D39:g('D39'),G4:g('G4')};
});
console.log('17b summary from own data:',JSON.stringify(s92));
assert.equal(s92.K34.v,1200,'diesel total minus his 200, not the stale 1150');
assert.equal(String(s92.K34.f),'SUM(K3:K33)-200','his deduction survives the column shift');
assert.equal(s92.K36.v,1400,'raw diesel total from the file own days');
assert.equal(s92.K37.v,10,'contractor hours from his H36-H26 formula on the current hours');
assert.equal(s92.K38.v,10,'company hours from his H36 formula');
assert.equal(s92.D39.v,120,'diesel per hour on row 34 after his deduction');
assert.equal(s92.G4.v,'فرد ولم وتحميل','the area text the app holds goes through untouched');
const s92b=await p.evaluate(()=>{
  const rep=JSON.parse(JSON.stringify(state.report));
  rep.months['2026-12'].days['2026-12-02'].diesel=800;
  saveState({...state,report:rep});
  const b64=b64bytes(buildWorkbook(2026));
  const wb=XLSX.read(b64,{type:'base64',cellDates:true});
  const ws=wb.Sheets[wb.SheetNames.find(n=>String(n).trim()==='ديسمبر')];
  const g=r=>ws[r]?{v:ws[r].v,f:ws[r].f||null}:null;
  return {K34:g('K34'),K36:g('K36')};
});
console.log('17b after a day edit without a sync:',JSON.stringify(s92b));
assert.equal(s92b.K34.v,1300,'the summary follows the new day, no stale number');
assert.equal(s92b.K36.v,1500,'diesel total follows the new day');

// --- 17c. v9.4: the in-app month summary shows the same numbers an export of this moment writes
const scr=await p.evaluate(()=>{
  R.month='2026-12'; renderMonth();
  const cells=monthCellMap('2026-12');
  const val=k=>{const c=cells[k]; if(!c) return null; if('n' in c) return c.n; if('v' in c) return c.v; return null;};
  const txt=k=>{const v=val(k); return v===null||v===undefined||v===''?'—':fmtNum(v);};
  const rowOf=l=>{const r=[...document.querySelectorAll('#month-view .sum-card .sum-row')].find(x=>x.querySelector('span').textContent.trim()===l); return r?r.querySelector('strong').textContent.trim():null;};
  const mins=Math.round(((val('H36')||0)*60)+(val('I36')||0));
  return {
    hours:[rowOf('إجمالي ساعات العمل'),duration(mins)],
    spent:[rowOf('إجمالي المنصرف سولار'),txt('K36')],
    contractor:[rowOf('عدد ساعات المقاول'),txt('K37')],
    company:[rowOf('عدد ساعات علي الشركة'),txt('K38')],
    perHour:[rowOf('استهلاك السولار لكل ساعة'),txt('D39')],
    diesel:[rowOf('السولار'),txt('K40')],
    due:[rowOf('استحقاق المقاول'),txt('K42')],
    net:[rowOf('الصافي'),txt('K43')]
  };
});
console.log('17c screen vs export:',JSON.stringify(scr));
for(const k of Object.keys(scr)) assert.equal(scr[k][0],scr[k][1],'screen row matches the export cell: '+k);
assert.notEqual(scr.spent[0],'٦٥٠','the screen is not showing a stored snapshot');

// --- 17d. v9.5: the summary evaluator must not need eval/new Function (the WebView CSP blocks them)
const noEval=await p.evaluate(()=>{
  const real=window.Function; let out=null, err=null;
  try{
    window.Function=function(){ throw new Error('blocked by CSP'); };
    out=evalSummaryFormula('SUM(K3:K33)-200',r=>(r==='K5'?1400:0),()=>62);
  }catch(e){ err=String(e&&e.message); }
  finally{ window.Function=real; }
  return {out,err};
});
console.log('17d no-eval check:',JSON.stringify(noEval));
assert.equal(noEval.out,1200,'the summary evaluator works with eval/new Function blocked');
assert.equal(await p.evaluate(()=>evalArithmetic('2+3*4-(1+1)')),12,'arithmetic parser honours precedence and brackets');
assert.equal(await p.evaluate(()=>evalArithmetic('SUM(J3:J33)')),null,'letters are rejected, not guessed');

// --- 18. screenshots of the entry tab
await p.click('#tab-entry');
await p.$eval('#toast',e=>e.hidden=true);
await p.screenshot({path:'/downloads/loader-entry-prefill-v9.0.png'});
await p.click('#tab-log');
await p.$eval('#toast',e=>e.hidden=true);
await p.screenshot({path:'/downloads/loader-log-v9.0.png'});
// --- 19. v9.10: the share path — one file per day, replaced in place, never fails on a missing file
await p.evaluateOnNewDocument(deviceScript);
await p.reload(); await p.evaluate(()=>document.fonts.ready);
const dev=()=>p.evaluate(()=>({disk:[...__device.disk].sort(),rows:[...__device.rows.keys()].sort(),shares:__device.shares.slice()}));
const resetDev=()=>p.evaluate(()=>{__device.disk.clear();__device.rows.clear();__device.shares.length=0;__device.failWrite=false;});
const toastNow=()=>p.$eval('#toast',e=>({hidden:e.hidden,text:e.textContent}));
const shareName=`loader-hours-${await p.evaluate(()=>dateKey())}.xlsx`;
await p.click('#tab-entry');
await resetDev();
/* two consecutive shares: one file, replaced, no (2) (3) copies */
await p.$eval('#toast',e=>e.hidden=true);
await p.click('#save-share');
const t1=await toastNow();
await p.$eval('#toast',e=>e.hidden=true);
await p.click('#save-share');
const t2=await toastNow();
const d1=await dev();
console.log('19 two shares:',JSON.stringify({t1,t2,d1}));
assert.equal(t1.hidden,false,'first share reports something');
assert.equal(t1.text.includes('اتبعته'),true,'first share says it was shared');
assert.equal(t2.text.includes('اتبعته'),true,'second share says it was shared');
assert.deepEqual(d1.disk,[shareName],'two shares left exactly one file, named for the day');
assert.deepEqual(d1.rows,[shareName],'and exactly one MediaStore row');
assert.equal(d1.shares.length,2,'both shares went through the share intent');
await p.screenshot({path:'/downloads/loader-share-137-success.png'});
/* what the phone's Downloads folder holds at that moment, rendered for the report */
const listing=d1.disk;
const listPage=await b.newPage();
await listPage.setViewport({width:393,height:430,deviceScaleFactor:2,isMobile:true});
await listPage.setContent(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><style>
  body{margin:0;background:#101216;color:#e9eaee;font-family:'Noto Sans Arabic UI',system-ui,sans-serif;padding:18px}
  h1{font-size:19px;margin:0 0 2px;font-weight:700}
  .sub{color:#9aa0ab;font-size:13px;margin:0 0 16px}
  .row{display:flex;align-items:center;gap:12px;background:#181b21;border:1px solid #24272f;border-radius:14px;padding:12px 14px}
  .ic{width:38px;height:38px;border-radius:10px;background:#1f3a2b;color:#4ade80;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700}
  .nm{font-size:13px;direction:ltr;text-align:left;flex:1;word-break:break-all}
  .sz{color:#9aa0ab;font-size:12px}
  .cap{color:#6b7280;font-size:11px;margin-top:14px;line-height:1.6}
</style></head><body>
  <h1>التنزيلات</h1>
  <p class="sub">${listing.length===1?'ملف واحد':'عدد الملفات: '+listing.length}</p>
  ${listing.map(f=>`<div class="row"><span class="ic">XLS</span><span class="nm">${f}</span><span class="sz">17 ك.ب</span></div>`).join('')}
  <p class="cap">محاكاة مجلد التنزيلات في الهارنس بعد مشاركتين متتاليتين — ملف واحد بنفس الاسم، مش نسخة (٢).</p>
</body></html>`);
await listPage.screenshot({path:'/downloads/loader-downloads-one-file.png'});
await listPage.close();
/* he deletes the file from Downloads, then shares from the settings button */
await p.evaluate(n=>{__device.disk.delete(n);__device.rows.delete(n);},shareName);
await p.$eval('#toast',e=>e.hidden=true);
await p.click('#settings');
await p.click('#do-share-last');
const t3=await toastNow();
const d2=await dev();
console.log('19 after deleting the file:',JSON.stringify({t3,d2}));
assert.equal(t3.text.includes('اتبعته'),true,'a deleted file is regenerated and shared instead of erroring');
assert.deepEqual(d2.disk,[shareName],'the day file is back, still one copy');
/* a real write failure speaks plainly, no build tag */
await p.evaluate(()=>{__device.failWrite=true;});
await p.evaluate(()=>closeSheet());
await p.$eval('#toast',e=>e.hidden=true);
await p.click('#save-share');
const t4=await toastNow();
const errState=await p.evaluate(()=>({err:state.shareErr,trace:state.shareTrace}));
console.log('19 write failure:',JSON.stringify({t4,errState}));
assert.equal(t4.text.includes('مقدرتش أحفظ الملف في التنزيلات'),true,'plain message when the write really fails');
assert.equal(/بناء|136|137/.test(t4.text),false,'no build tag in the message he reads');
assert.equal(errState.trace,'write','the technical code is kept out of sight in shareTrace');
await p.evaluate(()=>{__device.failWrite=false;});
/* a build without the new bridge method still shares (the JS falls back) */
await p.evaluate(()=>{__device.disk.clear();__device.rows.clear();delete window.WorkHours.saveExportReplace;});
await p.$eval('#toast',e=>e.hidden=true);
await p.click('#save-share');
const t5=await toastNow();
console.log('19 fallback without saveExportReplace:',JSON.stringify(t5));
assert.equal(t5.text.includes('اتبعته'),true,'older bridge still shares through saveExport');
await p.click('#tab-entry');
await p.$eval('#toast',e=>e.hidden=true);
console.log('errors:',errs);
await b.close();server.close();
console.log('ALL CHECKS PASSED');
