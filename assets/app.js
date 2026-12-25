'use strict';
const $ = id => document.getElementById(id);
const loc = 'ar-EG-u-ca-gregory';
const nf = new Intl.NumberFormat(loc,{useGrouping:false});
const num = n => nf.format(n);
const monthFmt = new Intl.DateTimeFormat(loc,{month:'long',year:'numeric'});
const monthOnlyFmt = new Intl.DateTimeFormat(loc,{month:'long'});
const dayFmt = new Intl.DateTimeFormat(loc,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const dateFmt = new Intl.DateTimeFormat(loc,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const pad = n => String(n).padStart(2,'0');
const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const fromDate = s => new Date(`${s}T12:00:00`);
const shiftLabel = s => s === 'am' ? 'صباحي' : 'مسائي';
const localIcon = n => `<svg aria-hidden="true"><use href="#icon-${n}"/></svg>`;
const validDate = s => typeof s === 'string' && /^(19\d\d|[2-9]\d{3})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) && dateKey(fromDate(s)) === s;
const validMonth = s => typeof s === 'string' && /^(19\d\d|[2-9]\d{3})-(0[1-9]|1[0-2])$/.test(s);
const validTime = n => Number.isInteger(n) && n >= 0 && n < 1440;
const span = (start,end) => end < start ? 1440 + end - start : end - start;
const mins = row => span(row.start,row.end);
const sum = list => list.reduce((total,r) => total + mins(r), 0);
/* مجموع الدقايق من غير ما يتحسب الوقت المتداخل مرتين */
function unionMinutes(list){
  const iv=list.map(([s,e])=>[s,e<s?e+1440:e]).sort((a,b)=>a[0]-b[0]);
  let total=0,cs=null,ce=null;
  for(const [s,e] of iv){
    if(cs===null){cs=s;ce=e;continue;}
    if(s<=ce){ if(e>ce) ce=e; } else { total+=ce-cs; cs=s; ce=e; }
  }
  if(cs!==null) total+=ce-cs;
  return total;
}
function shiftsUnionMins(shifts){ return unionMinutes(shifts.map(r=>[r.start,r.end])); }
/* تحذيرات قبل الحفظ: وردية طويلة بشكل مش منطقي، أو تداخل بين ورديتين */
function saveWarnings(shifts){
  const warn=[];
  for(const r of shifts){ const m=span(r.start,r.end); if(m>960) warn.push({kind:'long',shift:r.shift,mins:m}); }
  const total=shifts.reduce((t,r)=>t+span(r.start,r.end),0);
  const over=total-shiftsUnionMins(shifts);
  if(over>0) warn.push({kind:'overlap',mins:over});
  return warn;
}
function warnSheet(warn,onConfirm){
  const lines=warn.map(w=>w.kind==='long'
    ? `وردية ${shiftLabel(w.shift)} مدتها ${duration(w.mins)} — أطول من ١٦ ساعة، غالبًا وقت الرجوع غلط.`
    : `في تداخل ${duration(w.mins)} بين الورديتين في نفس اليوم، والوقت المتداخل هيتحسب مرة واحدة بس.`).join('<br>');
  openSheet('راجع الوقت قبل الحفظ',`<p class="sheet-copy">${lines}</p><button type="button" class="primary" id="warn-save">تمام، احفظ</button><button type="button" class="secondary" id="warn-fix">أرجع أصحح</button>`);
  $('warn-fix').onclick=closeSheet;
  $('warn-save').onclick=()=>{ closeSheet(); onConfirm(); };
}
/* ورديات اليوم بعد الحفظ: الموجود في اليوم (ماعدا اللي بيتعدل) + الجديد */
function dayShiftsWith(dk,rows){
  const replace=new Set(rows.map(r=>r.shift));
  return [...state.rows.filter(r=>r.date===dk&&!replace.has(r.shift)),...rows];
}
const rowKey = row => `${row.date}/${row.shift}`;
const sortRows = (a,b) => a.date.localeCompare(b.date) || a.shift.localeCompare(b.shift);
const gm = new Map();
function duration(n) {
  const hh=Math.floor(n/60), mm=n%60;
  if(!hh) return `${num(mm)} ${mm>=3 && mm<=10 ? 'دقايق' : 'دقيقة'}`;
  return `${num(hh)} ${hh>=3 && hh<=10 ? 'ساعات' : 'ساعة'}${mm ? ` و${num(mm)} ${mm>=3 && mm<=10 ? 'دقايق' : 'دقيقة'}` : ''}`;
}
/* الدقايق بتتكتب رقمين زي ما هو بيكتبها: ٠٤ و٣٠ و٤٥ */
const two = n => String(Math.round(n)).padStart(2,'0').replace(/\d/g,d=>num(+d));
function timeString(n) {
  const digits = str => str.replace(/\d/g, x=>num(+x));
  return `${digits(pad(Math.floor(n/60)))}:${digits(pad(n%60))}`;
}
const choices = {
  indigo:['نيلي','#4a5578','#eceef5','#8f9ce0','#242942'],
  green:['أخضر','#0f7a5f','#e8f3ef','#5fae92','#20302b'],
  blue:['أزرق','#1d5fa8','#e6eefa','#5aa0ec','#152a42'],
  teal:['فيروزي','#0d6f76','#e3f2f3','#4fc2c9','#0f2b2d'],
  purple:['بنفسجي','#5a3fa0','#ece7f8','#a08ce8','#221c38'],
  amber:['برتقالي','#a85a10','#fdf0e2','#e0a85a','#2e2214'],
  red:['أحمر','#9b2c2c','#fbe9e9','#e57373','#33191a']
};
const dark = matchMedia('(prefers-color-scheme: dark)');
const THEMES=['auto','light','dark'];
const THEME_LABEL={auto:'تلقائي',light:'نهاري',dark:'ليلي'};
const THEME_ICON={auto:'#icon-theme-auto',light:'#icon-sun',dark:'#icon-moon'};
function isDark(){ const t=state&&state.theme; if(t==='light') return false; if(t==='dark') return true; return dark.matches; }
function applyTheme(){
  const t=THEMES.includes(state.theme)?state.theme:'auto';
  const el=document.documentElement;
  if(t==='auto') el.removeAttribute('data-theme'); else el.setAttribute('data-theme',t);
  const btn=$('theme-btn');
  if(btn){
    btn.querySelector('use').setAttribute('href',THEME_ICON[t]);
    btn.setAttribute('aria-label','المظهر: '+THEME_LABEL[t]);
    btn.title='المظهر: '+THEME_LABEL[t];
  }
}
const bridge = window.WorkHours;
/* الإصدار زي ما التطبيق نفسه بيقراه من الموبايل */
/* رقم البناء الظاهر جنب الإصدار: ملف الـmanifest بيسمح بـ٣ حروف بس للاسم، فالبناء بيبان من هنا */
const APP_BUILD=217;
function appVersionLabel(){
  try { if(bridge && typeof bridge.appVersion==='function'){ const v=String(bridge.appVersion()||'').trim(); if(v) return v+' · بناء '+APP_BUILD; } } catch(_) {}
  return '';
}
const storeKey = 'loader-ledger-v1';
const TAB_IDS=['entry','log','month','gas','oil'];
const TAB_IDS_OLD=['entry','log','oil','gas','month'];
const TAB_LABELS={entry:'تسجيل وردية',log:'السجل اليومي',oil:'زيت المحرك',gas:'الجاز',month:'الشهر'};
const cleanTabs=v=>{
  const kept=Array.isArray(v)?v.filter(t=>TAB_IDS.includes(t)):[];
  const out=[...new Set(kept)];
  for(const t of TAB_IDS) if(!out.includes(t)) out.push(t);
  return out;
};
const validOilLimit = n => Number.isInteger(n) && n>=1 && n<=9999;
const validSeq = n => Number.isSafeInteger(n) && n>=0;
const validPrior = n => Number.isInteger(n) && n>=0 && n<=599999;
const validOilChange = o => o && Number.isInteger(o.at) && o.at>0 && o.at<=8640000000000000 && Number.isInteger(o.used) && o.used>=0 && validOilLimit(o.limit);
function initialOil(o) {
  return {limit:validOilLimit(o?.limit)?o.limit:70, prior:validPrior(o?.prior)?o.prior:0, baseline:validSeq(o?.baseline)?o.baseline:null, since:validDate(o?.since)?o.since:null, quiet:o?.quiet===true, history:Array.isArray(o?.history)?o.history.filter(validOilChange).sort((a,b)=>b.at-a.at):[]};
}
const freshState = () => ({rows:[],accent:'indigo',theme:'auto',oil:initialOil(),notes:{},seq:0,report:{months:{},order:[]},diesel:{in:null,opening:null,setAt:null},tabs:TAB_IDS.slice(),lastArea:'فرد ولم',lastExport:null});
function readNotes(o) {
  return o && typeof o==='object' ? Object.fromEntries(Object.entries(o).filter(([d,v])=>validDate(d)&&typeof v==='string'&&v.trim()).map(([d,v])=>[d,v.slice(0,2000)])) : {};
}
function repairReport(rep){
  const months={};
  const raw=(rep&&typeof rep==='object'&&rep.months&&typeof rep.months==='object'&&!Array.isArray(rep.months))?rep.months:{};
  for(const key of Object.keys(raw)){
    if(!validMonth(key)) continue;
    const m=raw[key];
    if(!m||typeof m!=='object'||Array.isArray(m)) continue;
    const days={};
    const rd=(m.days&&typeof m.days==='object'&&!Array.isArray(m.days))?m.days:{};
    for(const dk of Object.keys(rd)){
      if(!validDate(dk)||dk.slice(0,7)!==key) continue;
      const d=rd[dk];
      if(!d||typeof d!=='object'||Array.isArray(d)) continue;
      const n=v=>(typeof v==='number'&&isFinite(v))?v:null;
      const day={area:typeof d.area==='string'?d.area.slice(0,200):'',oil:typeof d.oil==='string'?d.oil.slice(0,2000):'',
        hours:n(d.hours),out:n(d.out),in:n(d.in)};
      if(n(d.diesel)!==null) day.diesel=n(d.diesel);
      const ol=[];
      if(Array.isArray(d.others)) for(const o of d.others){ const l=(typeof o==='number')?o:Number(o&&o.l); if(isFinite(l)&&l>0) ol.push({l:Math.round(l*100)/100,n:(o&&typeof o.n==='string')?o.n.slice(0,300):''}); }
      else if(n(d.other)!==null&&d.other>0) ol.push({l:Math.round(d.other*100)/100,n:typeof d.otherNote==='string'?d.otherNote.slice(0,300):''});
      if(ol.length) day.others=ol;
      if(Array.isArray(d.zeros)){ const zs=d.zeros.filter(c=>typeof c==='string'&&/^[B-EHJK]$/.test(c)); if(zs.length) day.zeros=zs; }
      if(typeof d.inSrc==='string') day.inSrc=d.inSrc;
      if(typeof d.dzSrc==='string') day.dzSrc=d.dzSrc;
      if(d.src&&typeof d.src==='object'&&!Array.isArray(d.src)){
        const src={};
        for(const f of ['pm','am']) if(Array.isArray(d.src[f])&&d.src[f].length===2&&validTime(d.src[f][0])&&validTime(d.src[f][1])) src[f]=[d.src[f][0],d.src[f][1]];
        for(const f of ['hours','out','in']) if(typeof d.src[f]==='number'&&isFinite(d.src[f])) src[f]=d.src[f];
        for(const f of ['area','oil']) if(typeof d.src[f]==='string'&&d.src[f]) src[f]=d.src[f].slice(0,2000);
        if(Object.keys(src).length) day.src=src;
      }
      days[dk]=day;
    }
    const summary={};
    const rs=(m.summary&&typeof m.summary==='object'&&!Array.isArray(m.summary))?m.summary:{};
    for(const f of ['contractor','company','oilChange','diesel','companyDue','hours','spent']){
      const v=rs[f];
      if(typeof v==='number'&&isFinite(v)) summary[f]=v;
    }
    const sheet=(Number.isInteger(m.sheet)&&m.sheet>=0&&m.sheet<12)?m.sheet:Math.max(0,Math.min(11,(+key.slice(5,7))-1));
    const tabName=(typeof m.name==='string')?m.name.slice(0,60):'';
    months[key]={sheet,name:tabName,opening:(typeof m.opening==='number'&&isFinite(m.opening))?m.opening:null,days,summary};
    if(validLabelYear(m.labelYear)) months[key].labelYear=m.labelYear;
    /* معادلات ملخص الشهر بتفضل مع الشهر (بتتكتب في التصدير بإزاحة العمود) */
    const rsf=(m.sumF&&typeof m.sumF==='object'&&!Array.isArray(m.sumF))?m.sumF:{};
    const sumF={};
    for(const ref of ['J34','J36','J37','J38','J39','J40','J41','J42','J43']){
      const f=rsf[ref];
      if(typeof f==='string'&&f.trim()) sumF[ref]=f.trim().slice(0,200);
    }
    if(Object.keys(sumF).length) months[key].sumF=sumF;
    const rsv=(m.sumV&&typeof m.sumV==='object'&&!Array.isArray(m.sumV))?m.sumV:{};
    const sumV={};
    for(const ref of ['J34','J36','J37','J38','J39','J40','J41','J42','J43']){
      const v=rsv[ref];
      if(typeof v==='number'&&isFinite(v)) sumV[ref]=v;
    }
    if(Object.keys(sumV).length) months[key].sumV=sumV;
  }
  const out={months,order:Object.keys(months).sort()};
  if(typeof (rep&&rep.fileYear)==='number') out.fileYear=rep.fileYear;
  if(rep&&rep.yearNormalised===true) out.yearNormalised=true;
  if(typeof (rep&&rep.importedAt)==='number') out.importedAt=rep.importedAt;
  if(typeof (rep&&rep.autoYear)==='number') out.autoYear=rep.autoYear;
  if(rep&&rep.yearNotices&&typeof rep.yearNotices==='object'&&!Array.isArray(rep.yearNotices)){
    const yn={}; for(const [y,v] of Object.entries(rep.yearNotices)) if(validLabelYear(y)&&v===true) yn[y]=true;
    if(Object.keys(yn).length) out.yearNotices=yn;
  }
  return out;
}
/* ساعات اليوم اللي بيكتبها/يستوردها بنفسه هي الأصل. أوقات الورديات مجرد تسجيل،
   وممنوع تحسب أو تعدّل الرقم اللي كتبه (ده كان بيحصل قبل ٨.٣). */
function normalizeState(value) {
  const data = Array.isArray(value) ? {rows:value} : (value && typeof value==='object' ? value : null);
  if (!data || !Array.isArray(data.rows)) return freshState();
  const map=new Map();
  for(const r of data.rows) if (validDate(r.date) && (r.shift==='am'||r.shift==='pm') && validTime(r.start) && validTime(r.end)) {
    if(r.diesel!==undefined && !(typeof r.diesel==='number' && isFinite(r.diesel) && r.diesel>=0 && r.diesel<1000000)) delete r.diesel;
    map.set(rowKey(r),r);
  }
  let dayDieselSums=null;
  if(data.dayDieselMigrated!==true){
    dayDieselSums=new Map();
    for(const r of map.values()){
      if(typeof r.diesel!=='number'||!isFinite(r.diesel)){ delete r.diesel; continue; }
      dayDieselSums.set(r.date,(dayDieselSums.get(r.date)||0)+r.diesel);
      delete r.diesel;
    }
  }
  if(data.sheetHalfFixed!==true){
    for(const r of map.values()){
      if(r.start%60===50) r.start-=20;
      if(r.end%60===50) r.end-=20;
    }
  }
  const seq=[...map.values()].reduce((n,r)=>validSeq(r.seq)?Math.max(n,r.seq):n,validSeq(data.seq)?data.seq:0);
  const rep=data.report;
  const report=repairReport(rep);
  if(dayDieselSums){
    for(const [dk,sum] of dayDieselSums){
      if(!(sum>0)) continue;
      const key=dk.slice(0,7);
      if(!report.months[key]) report.months[key]={sheet:Math.max(0,Math.min(11,(+key.slice(5,7))-1)),opening:null,days:{},summary:{}};
      const m=report.months[key];
      if(!m.days) m.days={};
      const day=m.days[dk]||{area:'',oil:'',hours:null,out:null,in:null};
      day.diesel=Math.round(((typeof day.diesel==='number'?day.diesel:0)+sum)*100)/100;
      m.days[dk]=day;
      if(!report.order.includes(key)){ report.order.push(key); report.order.sort(); }
    }
  }
  const dsel=data.diesel&&typeof data.diesel==='object'?data.diesel:{};
  const num2=v=>(typeof v==='number'&&isFinite(v)&&v>=-1000000&&v<100000000)?v:null;
  if(data.dieselIsOut!==true){
    for(const key of Object.keys(report.months)){
      const days=report.months[key].days||{};
      for(const dk of Object.keys(days)){
        const d=days[dk];
        if(d&&typeof d.out==='number'&&isFinite(d.out)){
          d.diesel=Math.round(((typeof d.diesel==='number'?d.diesel:0)+d.out)*100)/100;
          if(typeof d.dzSrc!=='string') d.dzSrc='sheet';
          delete d.out;
        }
      }
    }
  }
  const diesel={
    in:num2(dsel.in),
    opening:num2(dsel.opening)!==null?num2(dsel.opening):num2(dsel.balance),
    setAt:(typeof dsel.setAt==='number'&&isFinite(dsel.setAt))?dsel.setAt:null
  };
  if(data.dieselMoved!==true&&(diesel.opening!==null||diesel.in!==null)){
    const keys=(report.order||[]).filter(k=>report.months[k]);
    const mk=keys.length?keys[keys.length-1]:null, m=mk?report.months[mk]:null;
    if(m){
      if(diesel.opening!==null&&typeof m.opening!=='number') m.opening=diesel.opening;
      if(diesel.in!==null){
        const days=Object.keys(m.days||{}).sort();
        if(days.length){ const dk=days[days.length-1]; m.days[dk].in=Math.round(((typeof m.days[dk].in==='number'?m.days[dk].in:0)+diesel.in)*100)/100; }
      }
    }
    diesel.in=null; diesel.opening=null;
  }
  /* ملاحظات الأيام القديمة (اللي كانت متخزنة في التطبيق لوحده) بتتنقل لخانة الزيت F، مرة واحدة */
  const notesIn=readNotes(data.notes);
  let notesOut=notesIn;
  if(!data.notesMerged && Object.keys(notesIn).length){
    for(const dk of Object.keys(notesIn)){
      const key=dk.slice(0,7);
      if(!report.months[key]) report.months[key]={sheet:Math.max(0,Math.min(11,(+key.slice(5,7))-1)),opening:null,days:{},summary:{}};
      const mm=report.months[key];
      if(!mm.days||typeof mm.days!=='object') mm.days={};
      const day=mm.days[dk]||{area:'',oil:'',hours:null,out:null,in:null};
      const existing=typeof day.oil==='string'?day.oil.trim():'';
      const note=notesIn[dk].trim();
      day.oil=existing?(existing+' — '+note):note;
      mm.days[dk]=day;
      if(!report.order.includes(key)){ report.order.push(key); report.order.sort(); }
    }
    notesOut={};
  }
  const rowsNow=[...map.values()];
  /* بناءات 91-94 كانت بتعيد حساب ساعات اليوم من الورديات وتحفظها، فمسحت رقم الشيت.
     هنا بنرجّع رقم الشيت الأصلي مرة واحدة: اليوم اللي رقمه المخزّن = مجموع وردياته
     بالظبط والشيت كان فيه رقم تاني، بيرجع للي كان في الشيت (محفوظ في بصمة الاستيراد). */
  if(data.hoursSheetRestored!==true){
    const byDay=new Map();
    for(const r of rowsNow){ if(!byDay.has(r.date)) byDay.set(r.date,[]); byDay.get(r.date).push(r); }
    for(const [dk,list] of byDay){
      const m=report.months[dk.slice(0,7)];
      const rec=m&&m.days?m.days[dk]:null;
      if(!rec||!rec.src||typeof rec.src.hours!=='number'||typeof rec.hours!=='number') continue;
      const unionMins=shiftsUnionMins(list);
      if(!(unionMins>0)) continue;
      if(Math.abs(rec.hours-unionMins/60)>0.005) continue;
      const sheetMins=hoursToMins(rec.src.hours);
      if(sheetMins===null) continue;
      if(Math.abs(sheetMins-unionMins)<1) continue;
      rec.hours=Math.round((sheetMins/60)*100)/100;
    }
  }
  const storedTabs=Array.isArray(data.tabs)?data.tabs.filter(x=>TAB_IDS.includes(x)):null;
  const tabsNow=(!data.tabOrderV2&&storedTabs&&storedTabs.join()===TAB_IDS_OLD.join())?TAB_IDS.slice():cleanTabs(data.tabs);
  return {...data,rows:rowsNow,seq,accent:Object.hasOwn(choices,data.accent) ? data.accent : 'indigo',theme:THEMES.includes(data.theme)?data.theme:'auto',oil:initialOil(data.oil),notes:notesOut,notesMerged:true,report,diesel,dieselMoved:true,tabs:tabsNow,tabOrderV2:true,sheetHalfFixed:true,dayDieselMigrated:true,hoursSheetRestored:true,
    lastArea:(data.lastArea==='فرد ولم'||data.lastArea==='فرد ولم وتحميل')?data.lastArea:'فرد ولم',
    lastExport:(data.lastExport&&typeof data.lastExport.name==='string'&&data.lastExport.name.length<=120)?{name:data.lastExport.name,at:(typeof data.lastExport.at==='number'&&isFinite(data.lastExport.at))?data.lastExport.at:null}:null,
    shareErr:(typeof data.shareErr==='string'&&data.shareErr.length<=300)?data.shareErr:null,
    shareTrace:(typeof data.shareTrace==='string'&&data.shareTrace.length<=300)?data.shareTrace:null,
    dieselIsOut:true};
}

/* ---- النسخة الاحتياطية ---- */
/* نسخة واحدة بس: آخر نسخة يومية، وبتتبدل أول ما تفتح التطبيق في يوم جديد.
   بتتخزن جوه التطبيق (في تخزين الموبايل)، مش ملف في التنزيلات. */
const BK_DATA_KEY='bk:last';
const BK_AT_KEY='bk-at';
const BK_CORRUPT_KEY='bk:corrupt';
const BK_CORRUPT_AT_KEY='bk-corrupt-at';
function bkBridge(){ return Boolean(bridge && typeof bridge.readKey==='function' && typeof bridge.storeKey==='function'); }
function keyRead(name){ try { return bkBridge() ? String(bridge.readKey(name)||'') : ''; } catch(_) { return ''; } }
function keyWrite(name,value){ try { return bkBridge() ? Boolean(bridge.storeKey(name,value)) : false; } catch(_) { return false; } }
function keyRemove(name){ try { return Boolean(bridge && typeof bridge.removeKey==='function' && bridge.removeKey(name)); } catch(_) { return false; } }
function backupDay(){ const v=keyRead(BK_AT_KEY); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''; }
/* مرة واحدة في اليوم، ومن البيانات المحفوظة نفسها مش من الذاكرة */
function backupTick(){
  try {
    if(!bkBridge()) return false;
    const day=dateKey();
    if(backupDay()===day) return false;
    let raw='';
    try { raw=String(bridge.read()||''); } catch(_) { return false; }
    if(raw.length<3) return false;
    try { JSON.parse(raw); } catch(_) { return false; }
    if(!keyWrite(BK_DATA_KEY,raw)) return false;
    keyWrite(BK_AT_KEY,day);
    return true;
  } catch(_) { return false; }
}
/* بيانات مش مقروءة: بنحفظها زي ما هي قبل ما التطبيق يبدأ من جديد ويكتب فوقها */
function keepUnreadable(raw){
  try {
    if(!bkBridge()) return;
    const v=String(raw==null?'':raw);
    if(v.length<3 || v==='[]') return;
    if(!keyWrite(BK_CORRUPT_KEY,v)) return;
    const d=new Date();
    keyWrite(BK_CORRUPT_AT_KEY,dateKey(d)+' '+pad(d.getHours())+':'+pad(d.getMinutes()));
  } catch(_) {}
}
let bootReadOk=false;
function read() {
  let raw = '';
  try {
    raw = bridge ? String(bridge.read() || '') : (localStorage.getItem(storeKey) || '[]');
    const parsed = normalizeState(JSON.parse(raw));
    bootReadOk = true;
    return parsed;
  } catch (_) {
    bootReadOk = false;
    keepUnreadable(raw);
    return freshState();
  }
}
let state = read();
if(bootReadOk) backupTick();
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') backupTick(); });
const blankTimes = () => ({start:null,end:null,diesel:null});
let draftDate = dateKey(), draftByShift = {am:blankTimes(),pm:blankTimes()};
let active = 'entry', month = draftDate.slice(0,7), times = blankTimes(), editing = null;
/* الشهر اللي التطبيق اختاره لوحده في تاب السجل وتاب الشهر: بيتحرك مع اليوم الجديد،
   ولو هو اختار شهر بنفسه بنبطّل التتبّع عشان اختياره يفضل زي ما هو */
let monthAuto = month, reportAuto = null;
/* هل هو كتب أو غيّر حاجة في فورم الوردية؟ لو أيوة، التاريخ ما بيتغيّرش تحته */
let entryDirty = false;
let entryDay = {hours:null,area:'',loadedArea:'',oil:'',prefilled:{am:false,pm:false},loadedTimes:{am:null,pm:null}};
const AREA_OPTIONS=['فرد ولم','فرد ولم وتحميل'];
const areaOptionOf=text=>{ const t=typeof text==='string'?text:''; return t.includes('تحميل')?AREA_OPTIONS[1]:AREA_OPTIONS[0]; };
let entryHoursTouched = false;
let dieselTouched = false;
let draftRestored = false;
let toastTimer, previousFocus;
function draftsFor(d) {
  if (d !== draftDate) { draftDate=d; draftByShift={am:blankTimes(),pm:blankTimes()}; }
}
function selectedShift() {return document.querySelector('[name=shift]:checked').value;}
const isComplete = t => validTime(t.start) && validTime(t.end);
function readyForDay() {return ['am','pm'].filter(s=>isComplete(draftByShift[s]));}
function saveState(next) {
  try {
    const json = JSON.stringify(next);
    if (bridge) { if (!bridge.store(json)) return false; }
    else localStorage.setItem(storeKey,json);
    state = next;
    return true;
  } catch (_) { return false; }
}
function applyAccent() {
  const ch = choices[state.accent];
  const root = document.documentElement.style;
  const a = isDark() ? ch[3] : ch[1];
  const mix = (x,y,p) => '#'+[1,3,5].map(i=>Math.round(parseInt(x.slice(i,i+2),16)*p+parseInt(y.slice(i,i+2),16)*(1-p)).toString(16).padStart(2,'0')).join('');
  root.setProperty('--accent',a);
  root.setProperty('--accent-soft',isDark()?ch[4]:ch[2]);
  root.setProperty('--btn',isDark()?mix(a,'#14161b',.40):a);
  root.setProperty('--pill',isDark()?'#eef1f4':a);
  document.querySelectorAll('.color-option').forEach(b=>{
    b.setAttribute('aria-pressed',String(b.dataset.color===state.accent));
    b.querySelector('.color-swatch').style.setProperty('--swatch',choices[b.dataset.color][isDark()?3:1]);
  });
}
function toast(message) {
  clearTimeout(toastTimer);
  $('toast').textContent=message; $('toast').hidden=false;
  toastTimer=setTimeout(()=>{$('toast').hidden=true;},4000);
}
function setEntryError(message='') { $('entry-error').textContent=message; $('entry-error').hidden=!message; }
function persistDraft(){
  if(editing) return;
  const am={...draftByShift.am}, pm={...draftByShift.pm};
  const blank=!validTime(am.start)&&!validTime(am.end)&&!validTime(pm.start)&&!validTime(pm.end)
    &&typeof am.diesel!=='number'&&typeof pm.diesel!=='number';
  if(blank){ if(state.draft) saveState({...state,draft:null}); return; }
  saveState({...state,draft:{date:draftDate,shift:selectedShift(),am,pm,prefilled:{...entryDay.prefilled},area:entryDay.area,at:Date.now(),touched:entryDirty===true}});
}
function restoreDraft(){
  const d=state.draft;
  if(!d||typeof d!=='object'||!validDate(d.date)) return;
  const pair=v=>({start:validTime(v&&v.start)?v.start:null,end:validTime(v&&v.end)?v.end:null,diesel:(v&&typeof v.diesel==='number'&&isFinite(v.diesel)&&v.diesel>=0)?v.diesel:null});
  draftDate=d.date; draftRestored=true;
  entryDirty=d.touched===true;
  draftByShift={am:pair(d.am),pm:pair(d.pm)};
  if(d.prefilled&&typeof d.prefilled==='object') entryDay.prefilled={am:d.prefilled.am===true,pm:d.prefilled.pm===true};
  if(AREA_OPTIONS.includes(d.area)) entryDay.area=d.area;
  const dz=typeof draftByShift.am.diesel==='number'?draftByShift.am.diesel:(typeof draftByShift.pm.diesel==='number'?draftByShift.pm.diesel:null);
  draftByShift.am.diesel=dz; draftByShift.pm.diesel=dz;
  const shift=d.shift==='pm'?'pm':'am';
  times=draftByShift[shift];
  $('work-date').value=d.date;
  document.querySelectorAll('[name=shift]').forEach(el=>{el.checked=el.value===shift;});
  refreshEntry();
}
function loadEntryDay(d){
  const key=d.slice(0,7), rec=dayRecord(key,d)||{};
  const pm=shiftRow(d,'pm'), am=shiftRow(d,'am'), dz=dayDiesel(d);
  draftByShift={
    am:{start:am?am.start:null,end:am?am.end:null,diesel:dz>0?dz:null},
    pm:{start:pm?pm.start:null,end:pm?pm.end:null,diesel:dz>0?dz:null}
  };
  const hasArea=typeof rec.area==='string'&&rec.area.trim()!=='';
  const areaSel=hasArea?areaOptionOf(rec.area):(AREA_OPTIONS.includes(state.lastArea)?state.lastArea:AREA_OPTIONS[0]);
  entryDay={hours:typeof rec.hours==='number'?rec.hours:null,area:areaSel,loadedArea:hasArea?areaSel:'',oil:rec.oil||'',prefilled:{am:Boolean(am),pm:Boolean(pm)},
    loadedTimes:{am:am?`${am.start}-${am.end}`:null,pm:pm?`${pm.start}-${pm.end}`:null}};
  entryHoursTouched=false;
  dieselTouched=false;
  entryDirty=false;
}
/* الوردية دي لو ليها وقت محفوظ والخانات فاضية، الوقت المحفوظ بيرجع مكانه عشان يتعدل ويتحفظ على نفس الوردية */
function fillShiftFromSaved(d,sh){
  if(editing||!validDate(d)) return false;
  const row=state.rows.find(r=>rowKey(r)===`${d}/${sh}`);
  if(!row) return false;
  const t=draftByShift[sh];
  if(validTime(t.start)||validTime(t.end)) return false;
  t.start=row.start; t.end=row.end;
  const dz=dayDiesel(d); if(dz>0) t.diesel=dz;
  const rec=dayRecord(d.slice(0,7),d);
  if(rec&&typeof rec.area==='string'&&rec.area.trim()!==''){ const sel=areaOptionOf(rec.area); entryDay.area=sel; entryDay.loadedArea=sel; }
  entryDay.prefilled={...entryDay.prefilled,[sh]:true};
  entryDay.loadedTimes={...entryDay.loadedTimes,[sh]:`${row.start}-${row.end}`};
  return true;
}
/* تاب التسجيل بيفتح على اليوم المختار: لو اليوم ده فيه وردية محفوظة، وقتها بيرجع في الخانات جاهز للتعديل */
function syncEntryTab(){
  if(editing) return;
  const d=$('work-date').value;
  if(!validDate(d)) return;
  draftsFor(d);
  const rowFor=s=>state.rows.find(r=>rowKey(r)===`${d}/${s}`);
  const blank=s=>{const t=draftByShift[s];return !validTime(t.start)&&!validTime(t.end);};
  let sh=selectedShift();
  if(!rowFor(sh)){
    const other=sh==='am'?'pm':'am';
    if(!rowFor(other)||!blank(sh)) return;
    sh=other;
    document.querySelectorAll('[name=shift]').forEach(el=>{el.checked=el.value===sh;});
  }
  if(!blank(sh)) return;
  if(!fillShiftFromSaved(d,sh)) return;
  times=draftByShift[sh];
  persistDraft(); refreshEntry();
}
function dayShiftsForForm(d){
  if(!validDate(d)) return [];
  const map=new Map();
  for(const r of state.rows){
    if(r.date!==d) continue;
    if(editing&&rowKey(r)===editing) continue;
    map.set(r.shift,{shift:r.shift,start:r.start,end:r.end});
  }
  for(const sh of ['am','pm']){
    if(isComplete(draftByShift[sh])) map.set(sh,{shift:sh,start:draftByShift[sh].start,end:draftByShift[sh].end});
  }
  if(editing&&isComplete(times)) map.set(selectedShift(),{shift:selectedShift(),start:times.start,end:times.end});
  return [...map.values()];
}
function refreshEntry() {
  const d=$('work-date').value;
  $('date-label').textContent=validDate(d)?dateFmt.format(fromDate(d)):'اختار التاريخ';
  for (const field of ['start','end']) {
    const exists=validTime(times[field]);
    $(`${field}-val`).textContent=exists?timeString(times[field]):'حدد الوقت';
    $(`${field}-val`).dir=exists?'ltr':'rtl';
    $(`pick-${field}`).classList.toggle('has-value',exists);
  }
  const dsel=$('diesel');
  if(dsel && document.activeElement!==dsel) dsel.value=typeof times.diesel==='number'?fmtNum(times.diesel):'';
  document.querySelectorAll('[name=area]').forEach(el=>{ el.checked=el.value===entryDay.area; });
  const ready=isComplete(times);
  /* مدة العمل = مجموع ورديات اليوم كله، مش الوردية اللي بيتعدلها بس */
  const dayShifts=dayShiftsForForm(d);
  const dayMins=dayShifts.length?shiftsUnionMins(dayShifts):0;
  $('duration').textContent=dayMins>0?duration(dayMins):'لسه ما اتحسبتش';
  const ordered=[...dayShifts].sort((a,b)=>a.shift==='am'?-1:b.shift==='am'?1:0);
  const parts=ordered.map(sh=>`${shiftLabel(sh.shift)} ${duration(span(sh.start,sh.end))}`).join(' · ');
  const editingNote=editing?' · حفظ التعديل':'';
  $('explain').textContent=dayMins>0
    ? (dayShifts.length>1?parts+editingNote:(parts+editingNote+(validTime(times.start)&&validTime(times.end)&&times.end<times.start?' · وقت الرجوع في اليوم اللي بعده':'')))
    : (ready?'وقت الرجوع في اليوم اللي بعده.':'اختار وقت العمل ووقت رجوع اللودر عشان تحسب مدة اليوم.');
  const readyShifts=readyForDay();
  const dieselOnly=!editing&&!readyShifts.length&&typeof times.diesel==='number';
  $('save').disabled=!validDate(d) || (editing ? !ready : (!readyShifts.length&&!dieselOnly));
  $('save-summary').hidden=Boolean(editing);
  $('save-summary').textContent=readyShifts.length===2
    ? `الصباحي والمسائي جاهزين للحفظ · ${duration(sum(readyShifts.map(s=>draftByShift[s])))}`
    : readyShifts.length===1 ? `الجاهز للحفظ: ${shiftLabel(readyShifts[0])}`
    : (typeof times.diesel==='number' ? `هيتحفظ صرف ${fmtNum(times.diesel)} لتر لليوم ده من غير وردية.` : 'كمّل الوقتين في وردية واحدة على الأقل عشان تحفظ اليوم.');
}
function resetEntry(d=draftDate, shift='am') {
  draftsFor(d); editing=null; times=draftByShift[shift];
  const dzDay=validDate(d)?dayDiesel(d):0;
  draftByShift.am.diesel=dzDay>0?dzDay:null; draftByShift.pm.diesel=dzDay>0?dzDay:null;
  dieselTouched=false;
  entryDay={hours:null,area:(AREA_OPTIONS.includes(state.lastArea)?state.lastArea:AREA_OPTIONS[0]),loadedArea:'',oil:'',prefilled:{am:false,pm:false},loadedTimes:{am:null,pm:null}};
  entryHoursTouched=false;
  entryDirty=false;
  $('work-date').disabled=false; $('work-date').value=d;
  document.querySelectorAll('[name=shift]').forEach(el=>{el.disabled=false;el.checked=el.value===shift;});
  $('form-title').textContent='بيانات الوردية'; $('save-label').textContent='حفظ اليوم';
  $('cancel-edit').hidden=true; $('delete-entry').hidden=true;
  setEntryError(); refreshEntry();
}
/* السهم اللي جانب التاريخ و«التحديث التلقائي» بيعملوا نفس الحاجة بالظبط.
   الفرق الوحيد: اللمسة بتفتح تاب التسجيل وبتقول «رجعنا لتاريخ النهارده»، والتحديث
   التلقائي بيسكت وما بيغيّرش التاب، وبيعدّي لو الفورم فيه حاجة هو كتبها. */
function refreshToToday(user){
  const today=dateKey(), draft=state.draft, shown=$('work-date').value;
  if(!user){
    if(editing||entryDirty) return false;
    if($('sheet')&&$('sheet').open) return false;
    if(!validDate(shown)||shown>=today) return false;
  }
  if(user && !editing && shown===today){
    toast('انت على تاريخ النهارده أصلًا.');
    return false;
  }
  if(draft&&draft.date!==today) saveState({...state,draft:null});
  editing=null;
  const keep=(draft&&draft.date===today)?draft:null;
  draftDate=today;
  entryDirty=false;
  $('work-date').disabled=false; $('work-date').value=today;
  document.querySelectorAll('[name=shift]').forEach(el=>{el.disabled=false;});
  if(keep){ restoreDraft(); }
  else {
    draftByShift={am:blankTimes(),pm:blankTimes()};
    entryDay={hours:null,area:(AREA_OPTIONS.includes(state.lastArea)?state.lastArea:AREA_OPTIONS[0]),loadedArea:'',oil:'',prefilled:{am:false,pm:false},loadedTimes:{am:null,pm:null}};
    entryHoursTouched=false;
    loadEntryDay(today);
    document.querySelectorAll('[name=shift]').forEach(el=>{el.checked=el.value==='am';});
    times=draftByShift.am;
  }
  $('form-title').textContent='بيانات الوردية'; $('save-label').textContent='حفظ اليوم';
  $('cancel-edit').hidden=true; $('delete-entry').hidden=true;
  setEntryError(); refreshEntry(); persistDraft();
  if(user){ show('entry'); toast('رجعنا لتاريخ النهارده.'); }
  return true;
}
function resetToToday(){ return refreshToToday(true); }
/* التحديث التلقائي = نفس زرار «رجعنا لتاريخ النهارده»، من غير توست ومن غير تنقّل تابات */
function rollFormToToday(){
  try { return refreshToToday(false); }
  catch(_) { return false; }
}
/* الشهر اللي التطبيق اختاره لوحده بيتحرك مع اليوم الجديد كمان (السجل والشهر) */
function followTodayMonth(){
  const nowMonth=dateKey().slice(0,7);
  let changed=false;
  if(monthAuto&&month===monthAuto&&month!==nowMonth){ month=nowMonth; monthAuto=nowMonth; changed=true; }
  if(reportAuto&&R.month===reportAuto&&R.month!==nowMonth&&monthKeys().includes(nowMonth)){ R.month=nowMonth; reportAuto=nowMonth; changed=true; }
  if(changed){ try { if(active==='log') renderLog(); else if(active==='month') renderMonth(); } catch(_) {} }
  return changed;
}
/* نص الليل والتطبيق مفتوح: بنحرك الفورم لوحده */
let midnightTimer=null;
function scheduleMidnight(){
  clearTimeout(midnightTimer);
  const now=new Date();
  const next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,3,0);
  midnightTimer=setTimeout(()=>{
    try { rollFormToToday(); } catch(_) {}
    try { followTodayMonth(); } catch(_) {}
    try { if(active==='entry') refreshEntry(); } catch(_) {}
    scheduleMidnight();
  }, Math.max(2000,next-now));
}
function applyTabOrder(){
  const bar=document.querySelector('.tabs');
  if(!bar) return;
  for(const id of cleanTabs(state.tabs)){ const b=$('tab-'+id); if(b) bar.append(b); }
}
function renderGuard(where,fn,containerId){
  try { fn(); }
  catch(e){
    const box=$(containerId);
    const msg=String(e&&e.message||e);
    if(box) box.innerHTML=`<div class="card empty"><h3>حصلت مشكلة في عرض ${where}</h3><p>البيانات محفوظة. جرّب تفتح الصفحة تاني، ولو المشكلة فضلت ابعتلي الصورة دي.</p><button type="button" class="primary" id="retry-view">جرّب تاني</button><p class="log-note" dir="ltr" style="text-align:left">${escHtml(msg)}</p></div>`;
    const rb=$('retry-view'); if(rb) rb.onclick=()=>show(active);
  }
}
function show(view, scroll=true) {
  active=view;
  if (view==='entry') { try { syncEntryTab(); } catch(_) {} }
  for (const tab of ['month','entry','log','oil','gas']) $(tab).hidden=view!==tab;
  for (const tab of ['month','entry','log','oil','gas']) $(`tab-${tab}`).setAttribute('aria-selected', String(tab===view));
  if (view==='log') renderGuard('السجل',renderLog,'log-days');
  if (view==='month') renderGuard('الشهر',renderMonth,'month-view');
  if (view==='gas') renderGuard('الجاز',renderGas,'gas-view');
  renderGuard('الزيت',renderOil,'oil-history');
  if (scroll) window.scrollTo(0,0);
}
function editEntry(r) {
  const dayDz=dayDiesel(r.date);
  editing=rowKey(r); times={start:r.start,end:r.end,diesel:dayDz>0?dayDz:null}; $('work-date').value=r.date;
  $('work-date').disabled=true;
  document.querySelectorAll('[name=shift]').forEach(el=>{el.checked=el.value===r.shift;el.disabled=true;});
  $('form-title').textContent='تعديل الوردية'; $('save-label').textContent='حفظ التعديل';
  $('cancel-edit').hidden=false; $('delete-entry').hidden=false;
  setEntryError(); refreshEntry(); show('entry');
}
function groupBy(list,key) {
  const map=new Map();
  for (const r of list) { const k=key(r); if(!map.has(k)) map.set(k,[]); map.get(k).push(r); }
  return [...map];
}
/* دقايق اليوم: الرقم اللي هو كتبه/استورده في «ساعات اللودر» هو الأصل وهو اللي بيتحسب.
   أوقات الورديات بتتحسب بس لو اليوم مفيهوش رقم مكتوب أصلًا.
   ده الرقم الواحد اللي بيعتمد عليه السجل والشهر والزيت والتصدير — عشان ما يختلفوش أبدًا. */
function logDayMinutes(dk){
  const h=dayHours(dk.slice(0,7),dk);
  if(h!==null) return Math.round(h*60);
  const rows=state.rows.filter(r=>r.date===dk);
  return rows.length?shiftsUnionMins(rows):0;
}
/* الأوفر تايم: الزيادة فوق ٨ ساعات في اليوم، وورديتين نفس اليوم بيتجمعوا الأول */
const OT_LIMIT=8*60;
function overtimeMinutes(key){
  if(!validMonth(key)) return 0;
  let total=0;
  for(const dk of monthDays(key)){ const m=logDayMinutes(dk); if(m>OT_LIMIT) total+=m-OT_LIMIT; }
  return total;
}
/* إجمالي الشهر: كل يوم في الشهر، ساعاته من الشيت لو موجودة وإلا من وردياته — المستورد والمضاف في التطبيق */
function logMonthMinutes(key){
  if(!validMonth(key)) return 0;
  let total=0;
  for(const dk of monthDays(key)) total+=logDayMinutes(dk);
  return total;
}
/* إجمالي كل الورديات: نفس الحساب على كل الشهور، فدايمًا أكبر من أو يساوي أي شهر */
function logAllMinutes(){
  const keys=new Set(monthKeys());
  for(const r of state.rows) keys.add(r.date.slice(0,7));
  for(const k of Object.keys((reportOf().months)||{})) keys.add(k);
  let total=0;
  for(const k of keys) total+=logMonthMinutes(k);
  return total;
}
function renderLog() {
  const selected=state.rows.filter(r=>r.date.startsWith(month)).sort((a,b)=>b.date.localeCompare(a.date)||a.shift.localeCompare(b.shift));
  const mapped = new Map(groupBy(selected,r=>r.date));
  for(const dk of monthDays(month)){ const rec=dayRecord(month,dk); if(rec&&rec.oil&&!mapped.has(dk)) mapped.set(dk,[]); }
  /* أيام فيها ساعات مكتوبة في الشيت من غير أوقات ولا وردية: بتظهر كسطر للقراءة بس */
  const typedOnly=[];
  for(const dk of monthDays(month)){
    if(mapped.has(dk)) continue;
    const rec=dayRecord(month,dk);
    if(rec&&typeof rec.hours==='number'&&rec.hours>0) typedOnly.push(dk);
  }
  const groups=[...mapped].sort(([a],[b])=>b.localeCompare(a));
  $('month-label').textContent=monthTitleWithYear(month); $('month-input').value=month;
  $('month-total').textContent=duration(logMonthMinutes(month)); $('overtime-total').textContent=duration(overtimeMinutes(month));
  $('prev-month').disabled=monthKeys().length<2; $('next-month').disabled=monthKeys().length<2; $('export').disabled=!state.rows.length && !Object.keys(dayTexts()).length;
  $('log-meta').textContent=groups.length?`عدد الأيام: ${num(groups.length)} · الورديات: ${num(selected.length)}`:'عرض الشهر المحدد';
  const days=$('log-days'); days.replaceChildren();
  if (!groups.length && !typedOnly.length) {
    const msg=document.createElement('div');msg.className='card empty';
    msg.innerHTML=`<span class="app-icon">${localIcon('list')}</span><h3>مفيش ورديات في الشهر ده</h3><p>الورديات المحفوظة هتظهر هنا.</p>`; days.append(msg);return;
  }
  const items=[...groups.map(([d,rows])=>({d,rows})),...typedOnly.map(d=>({d,rows:null}))].sort((a,b)=>b.d.localeCompare(a.d));
  for (const {d,rows} of items) {
    if(rows===null){
      const rec=dayRecord(month,d)||{};
      const card=document.createElement('article');card.className='card log-day typed-day';
      card.innerHTML=`<div class="day-header"><div class="day-heading"><h3>${dayFmt.format(fromDate(d))}</h3><span class="day-total">${duration(Math.round(rec.hours*60))}</span></div></div><div class="typed-note"><span class="typed-label">ساعات مكتوبة في الشيت</span><span class="typed-hint">من غير أوقات · تعدّلها من تاب الشهر</span></div>`;
      days.append(card);
      continue;
    }
    const card=document.createElement('article');card.className='card log-day';
    const dayRec=dayRecord(month,d)||{};
    card.innerHTML=`<div class="day-header"><div class="day-heading"><h3>${dayFmt.format(fromDate(d))}</h3><span class="day-total">${duration(logDayMinutes(d))}</span></div><div class="day-actions"><button type="button" class="row-action" data-day="note">${localIcon('edit')} ${dayRec.oil?'تعديل الملاحظة':'إضافة ملاحظة'}</button><button type="button" class="row-action danger-text" data-day="delete">${localIcon('trash')} حذف اليوم</button></div></div>`;
    card.querySelector('[data-day=note]').onclick=()=>editOilNote(d);
    card.querySelector('[data-day=delete]').onclick=()=>deleteDay(d);
    for(const r of rows) {
      const row=document.createElement('div');row.className='log-row';
      const label=`الوردية ${shiftLabel(r.shift)} في ${dateFmt.format(fromDate(r.date))}`;
      row.innerHTML=`<div class="row-details"><span><span class="row-shift">${localIcon(r.shift==='am'?'sun':'moon')}${shiftLabel(r.shift)}</span><span class="range"><bdi dir="ltr">${timeString(r.start)} ← ${timeString(r.end)}</bdi>${r.end<r.start?' · تاني يوم':''}</span></span><span class="row-total">${duration(mins(r))}</span></div><div class="row-actions"><button type="button" class="row-action" data-act="edit">${localIcon('edit')} تعديل</button><button type="button" class="row-action danger-text" data-act="delete">${localIcon('trash')} حذف</button></div>`;
      const edit=row.querySelector('[data-act=edit]'), del=row.querySelector('[data-act=delete]');
      edit.setAttribute('aria-label',`تعديل ${label}`);del.setAttribute('aria-label',`حذف ${label}`);
      edit.onclick=()=>editEntry(r);del.onclick=()=>confirmDelete(r);card.append(row);
    }
    if (dayRec.oil) {
      const note=document.createElement('div');note.className='day-note';
      const label=document.createElement('strong');label.textContent='ملاحظة اليوم';
      const body=document.createElement('div');body.dir='auto';body.style.whiteSpace='pre-wrap';body.textContent=dayRec.oil;
      note.append(label,body);card.append(note);
    }
    days.append(card);
  }
}
function deleteDay(d) {
  openSheet('تحذف اليوم كله؟',`<p class="sheet-copy">${dateFmt.format(fromDate(d))}: كل الورديات والملاحظة المسجلة في اليوم ده هتتحذف، والإجماليات وعداد الزيت هيتحدثوا.</p><button type="button" id="keep-day" class="secondary">رجوع من غير حذف</button><button type="button" id="confirm-day" class="primary danger-btn">حذف اليوم كله</button>`);
  $('keep-day').onclick=closeSheet;
  $('confirm-day').onclick=()=>{
    const rep=JSON.parse(JSON.stringify(reportOf()));
    const mk=d.slice(0,7);
    if(rep.months[mk]&&rep.months[mk].days) delete rep.months[mk].days[d];
    if(!saveState({...state,report:rep,rows:state.rows.filter(r=>r.date!==d)})){closeSheet();toast('مقدرتش أحذف اليوم. جرّب تاني.');return;}
    closeSheet();renderLog();renderOil();toast('اتحذف اليوم من السجل.');
  };
}
/* التنقل بين الشهور بيلف على شهور الشيت بس: آخر شهر → أول شهر، وأول شهر → آخر شهر */
function monthStepTarget(n) {
  const keys=monthKeys();
  if(!keys.length) return null;
  const i=keys.indexOf(month);
  const j=i<0 ? (n>0?0:keys.length-1) : (i+n+keys.length)%keys.length;
  return keys[j];
}
function changeMonth(n, gasOnly) {
  const next=monthStepTarget(n);
  if(next===null) return;
  month=next; monthAuto=null;
  if(gasOnly) renderGas(); else renderLog();
}
function openSheet(title,html) {
  if(!$('sheet').open) previousFocus=document.activeElement;
  $('sheet-title').textContent=title;$('sheet-content').innerHTML=html;
  if(!$('sheet').open) $('sheet').showModal(); $('sheet-close').focus();
}
function closeSheet(){if($('sheet').open)$('sheet').close();}
/* أي طريقة يقفل بيها الشيت (X، بره الشيت، سحب لتحت، زرار) بتعدي من هنا */
let afterSheetClose=null;
function runAfterSheetClose(){
  const fn=afterSheetClose; afterSheetClose=null;
  if(typeof fn==='function'){ try { fn(); } catch(_) {} }
}
$('sheet').addEventListener('close',()=>{runAfterSheetClose();if(previousFocus && !previousFocus.closest('[hidden]')) previousFocus.focus({preventScroll:true});});
$('sheet-close').onclick=closeSheet;
$('sheet').onclick=e=>{if(e.target===$('sheet'))closeSheet();};
/* لمسة زر المشاركة بتتولّى من هنا (click + pointerup مع منع التكرار)،
   عشان ما تضيعش لو الشيت اتعمل تاني والزرار اتغير. */
let tapStartX=0, tapStartY=0, tapMoved=false;
document.addEventListener('pointerdown',e=>{
  tapStartX=e.clientX; tapStartY=e.clientY; tapMoved=false;
},true);
document.addEventListener('pointermove',e=>{ if(Math.abs(e.clientX-tapStartX)>12||Math.abs(e.clientY-tapStartY)>12) tapMoved=true; },true);
document.addEventListener('pointerup',e=>{
  if(tapMoved) return;
  const t=e.target;
  if(t&&t.closest&&t.closest('#do-share-app')) shareTap();
},true);
document.addEventListener('click',e=>{
  const t=e.target;
  if(t&&t.closest&&t.closest('#do-share-app')) shareTap();
},true);
let swipe=null;
for(const el of [$('sheet-drag'),document.querySelector('.sheet-header')]) {
  el.addEventListener('pointerdown',e=>{if (e.target.closest('button') || !e.isPrimary) return;swipe={y:e.clientY,id:e.pointerId};el.setPointerCapture(e.pointerId);});
  el.addEventListener('pointermove',e=>{if(swipe&&swipe.id===e.pointerId)$('sheet').style.transform=`translateY(${Math.max(0,e.clientY-swipe.y)}px)`;});
  const end=(e,cancel)=>{if(!swipe||e.pointerId!==swipe.id)return;if(!cancel&&e.clientY-swipe.y>=55)closeSheet();swipe=null;$('sheet').style.removeProperty('transform');};
  el.addEventListener('pointerup',e=>end(e,false));el.addEventListener('pointercancel',e=>end(e,true));
}
function appBack(){if($('sheet').open){closeSheet();return true;}if(active==='log'||active==='oil'||active==='month'){show('entry');return true;}if(editing){resetEntry();show('log');return true;}return false;}
const arabicDigits = s => s.replace(/[٠-٩۰-۹]/g,d=>String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d)%10)).trim();
function pickTime(which) {
  const v=times[which];
  openSheet(which==='start'?'وقت العمل':'وقت رجوع اللودر',`<p class="sheet-copy">اكتب الوقت بنظام ٢٤ ساعة، مثلاً <bdi>١٨:٣٠</bdi>.</p><form id="time-form" novalidate><div class="time-grid"><label>الساعة<input type="text" inputmode="numeric" maxlength="2" autocomplete="off" id="hh" placeholder="٠٠" aria-label="الساعة من ٠ إلى ٢٣"></label><span>:</span><label>الدقيقة<input type="text" inputmode="numeric" maxlength="2" autocomplete="off" id="mm" placeholder="٠٠" aria-label="الدقيقة من ٠ إلى ٥٩"></label></div><p id="time-error" class="message error" role="alert" hidden></p><div class="time-actions"><button class="primary" type="submit">تأكيد الوقت</button><button class="secondary" type="button" id="time-reset"><svg><use href="#icon-refresh"/></svg> إعادة تعيين</button></div></form>`);
  if(validTime(v)){$('hh').value=num(Math.floor(v/60));$('mm').value=num(v%60);}
  /* إعادة تعيين: تفضي الساعة والدقيقة على طول، والمؤشر يرجع على الساعة عشان تكتب الوقت من الأول */
  $('time-reset').onclick=()=>{$('hh').value='';$('mm').value='';$('time-error').hidden=true;$('hh').focus();};
  $('time-form').onsubmit=e=>{
    e.preventDefault();const [h,m]=[arabicDigits($('hh').value),arabicDigits($('mm').value)];
    /* الخانتين فاضيين وتأكيد = مسح الوقت، والخانة ترجع «حدد الوقت» */
    if(h===''&&m===''){times[which]=null;entryDirty=true;closeSheet();setEntryError();refreshEntry();persistDraft();return;}
    if(!/^\d{1,2}$/.test(h)||+h>23 || (m!==''&&(!/^\d{1,2}$/.test(m)||+m>59))){$('time-error').textContent='الساعة من ٠ لـ٢٣ والدقيقة من ٠ لـ٥٩.';$('time-error').hidden=false;return;}
    times[which]=+h*60+Number(m);entryDirty=true;closeSheet();setEntryError();refreshEntry();persistDraft();
  };
}
/* كارت التواصل: بيفتح واتساب على رقمه من غير أي صلاحية جديدة */
function contactWhatsApp(){
  const num='201111765275';
  const url='https://wa.me/'+num;
  try {
    if(bridge && typeof bridge.openUrlPkg==='function'){
      if(bridge.openUrlPkg(url,'com.whatsapp')) return;
      if(bridge.openUrlPkg(url,'com.whatsapp.w4b')) return;
      if(bridge.openUrlPkg('tel:+'+num,null)) return;
    }
  } catch(_) {}
  toast('مقدرتش أفتح واتساب ولا الاتصال. الرقم: +20 111 176 5275');
}
/* مشاركة ملف التطبيق نفسه: بيتكتب في التنزيلات وبيتبعت زي ملف الإكسل بالظبط */
const clockStamp=()=>new Date().toTimeString().slice(0,8);
/* الخط اللي تحت التابات: بيتكتب في الصفحة نفسها، مش في الجسر، عشان يبان
   لو اللمسة مش واصلة للصفحة أو النداء الأصلي مش راجع. */
let shareTapAt=0;
function shareTap(){
  const n=Date.now();
  if(n-shareTapAt<700) return;
  shareTapAt=n; shareApp();
}
function shareApp(){
  const name='loader-hours-9.12-'+APP_BUILD+'.apk';
  const tile=$('do-share-app');
  if(tile) tile.classList.add('is-pressed');
  const finish=(direct,copy)=>{
    const ok=String(direct).indexOf('ok')===0 || (copy&&String(copy).indexOf('ok')===0);
    if(tile) tile.classList.toggle('is-pressed',!ok);
    if(ok){ try { saveState({...state,shareErr:null,shareTrace:null}); } catch(_) {}
      openSheet('شارك التطبيق',`<p class="sheet-copy">اتفتح شيت المشاركة بملف <bdi class="file-name">${escHtml(name)}</bdi>.</p><p class="sheet-copy">اللي هيستلم الملف لازم يسمح للموبايل بتاعه إنه يثبّت تطبيقات من خارج المتجر قبل ما يفتحه.</p><button type="button" class="secondary" id="app-share-done">تمام</button>`);
      const done=$('app-share-done'); if(done) done.onclick=closeSheet;
    } else rememberShareError('مقدرتش أشارك ملف التطبيق. جرّب تاني.',direct+(copy?(' / '+copy):''));
  };
  /* النداء بعد ما الصفحة ترسم، عشان لو وقف ما يمنعش حاجة */
  setTimeout(()=>{
    let direct='';
    try {
      if(!(bridge && typeof bridge.shareApkDirect==='function')) direct='method-missing';
      else direct=String(bridge.shareApkDirect(name)||'')||'empty-return';
    } catch(err) { direct='js:'+((err&&err.message)||err); }
    if(String(direct).indexOf('ok')===0){ finish(direct,''); return; }
    let copy='';
    try {
      if(!(bridge && typeof bridge.shareApk==='function')) copy='method-missing';
      else copy=String(bridge.shareApk(name)||'')||'empty-return';
    } catch(err) { copy='js:'+((err&&err.message)||err); }
    finish(direct,copy);
  },80);
}
function settings() {
  openSheet('الإعدادات',`
    <div class="set-block"><h2>المظهر</h2>
      <div class="segments theme-seg">${THEMES.map(th=>`<label><input type="radio" name="theme-pick" value="${th}"${(state.theme||'auto')===th?' checked':''}><span>${THEME_LABEL[th]}</span></label>`).join('')}</div>
      <p class="sheet-copy">تلقائي بيتبع إعدادات الموبايل.</p>
    </div>
    <div class="set-block"><h2>لون التطبيق</h2>
      <div class="color-options">${Object.entries(choices).map(([k,v])=>`<button type="button" class="color-option" data-color="${k}" aria-label="${v[0]}" title="${v[0]}" aria-pressed="false"><span class="color-swatch"></span></button>`).join('')}</div>
    </div>
    <div class="set-block"><h2>ترتيب التابات</h2>
      <p class="sheet-copy">الترتيب اللي تحت هو اللي بيظهر في الشريط من اليمين للشمال. حرّك أي تاب بأسهم فوق وتحت، والترتيب بيتحفظ ويتطبق على طول.</p>
      <div id="tab-order-list"></div>
      <button type="button" class="secondary" id="tab-order-reset">رجّع الترتيب الافتراضي</button>
    </div>
    <div class="set-block"><h2>زيت المحرك</h2>
      <form id="oil-setting" novalidate>
        <label for="oil-setting-limit" class="field-label">تغيير الزيت كل كام ساعة؟</label>
        <input class="field" id="oil-setting-limit" type="text" inputmode="numeric" maxlength="4" value="${state.oil.limit}" aria-describedby="oil-setting-help">
        <p class="sheet-copy" id="oil-setting-help">المدة الافتراضية ٧٠ ساعة.</p>
        <p id="oil-setting-error" class="message error" role="alert" hidden></p>
        <button type="submit" class="primary">حفظ مدة الزيت</button>
      </form>
    </div>
    <div class="set-block"><h2>النسخة الاحتياطية</h2>
      <p class="sheet-copy">التطبيق بيحفظ نسخة من بياناته لوحده مرة كل يوم بتفتح فيه، وبيحفظ آخر نسخة بس. النسخة جوه التطبيق، مش ملف في التنزيلات.</p>
      <p class="sheet-copy" id="bk-last-line">${backupLine()}</p>
      <button type="button" class="secondary" id="do-backups">النسخة الاحتياطية والاسترجاع</button>
    </div>
    <div class="set-block"><h2>ابدأ ملف جديد</h2>
      <p class="sheet-copy">بيحفظ نسخة من شيتك الحالي الأول، وبعدها يمسح كل البيانات ويسيب الإعدادات، عشان تبدأ شيت جديد.</p>
      <button type="button" class="secondary danger-text" id="do-new-file">ابدأ ملف جديد</button>
    </div>
    <div class="set-block">
      ${state.lastExport&&state.lastExport.name?`<p class="sheet-copy">آخر مشاركة: <bdi class="file-name">${escHtml(state.lastExport.name)}</bdi></p>`:''}
      <button type="button" class="secondary" id="do-share-last">${localIcon('export')} مشاركة آخر ملف محفوظ</button>
      ${state.shareErr?`<p class="sheet-copy">آخر خطأ في المشاركة: <bdi class="file-name share-detail">${escHtml(state.shareErr)}</bdi></p>`:''}
    </div>
    <div class="set-block"><h2>التطبيق</h2>
      <p class="sheet-copy">لو التطبيق اتعلق أو الأرقام مش ظاهرة زي ما تتوقع، إعادة التشغيل بتقرا البيانات المحفوظة من الأول.</p>
      <button type="button" class="secondary" id="do-restart-app">${localIcon('refresh')} إعادة تشغيل التطبيق</button>
      <p class="app-version" id="app-version-line">${appVersionLabel()?'الإصدار <bdi dir="ltr">'+escHtml(appVersionLabel())+'</bdi>':''}</p>
    </div>
    <div class="app-footer">
      <p class="app-credit">تصميم التطبيق: <span class="app-credit-name">المهندس شاهر صفوت</span></p>
      <div class="contact-block">
        <button type="button" class="contact-tile" id="contact-wa" aria-label="تواصل على واتساب">
          <span class="contact-glyph"><svg aria-hidden="true"><use href="#icon-whatsapp"/></svg></span>
          <span class="contact-label">تواصل</span>
        </button>
        <button type="button" class="contact-tile" id="do-share-app" aria-label="مشاركة التطبيق">
          <span class="contact-glyph"><svg aria-hidden="true"><use href="#icon-share"/></svg></span>
          <span class="contact-label">مشاركة التطبيق</span>
        </button>
      </div>
      <p class="contact-note">اللي هيستلم ملف التطبيق لازم يسمح للموبايل بتاعه إنه يثبّت تطبيقات من خارج المتجر قبل ما يفتحه.</p>
      <hr class="app-credit-rule">
      <p class="app-credit-note">بياناتك محفوظة على الموبايل فقط، ومفيش أي بيانات بتطلع منه.</p>
      <p class="app-credit-note">المطور غير مسؤول عن أي استخدام خاطئ للتطبيق.</p>
    </div>`);
  document.querySelectorAll('[name=theme-pick]').forEach(el=>el.addEventListener('change',()=>{
    if(!el.checked) return;
    if(!saveState({...state,theme:el.value})){ toast('الحفظ ما تمش. جرّب تاني.'); return; }
    applyTheme(); applyAccent(); toast('المظهر: '+THEME_LABEL[el.value]);
  }));
  if($('do-share-last')) $('do-share-last').onclick=()=>{closeSheet();shareLast();};
  if($('do-backups')) $('do-backups').onclick=backupsScreen;
  if($('contact-wa')) $('contact-wa').onclick=e=>{ e.preventDefault(); contactWhatsApp(); };
  /* التابة بتتولّى من الليسنر العام (click + pointerup مع منع التكرار)، مش من onclick هنا،
     عشان لو الشيت اتعمل تاني والزرار اتغير ما يضيعش الربط. */
  if($('do-new-file')) $('do-new-file').onclick=()=>{closeSheet();startNewFile();};
  if($('do-restart-app')) $('do-restart-app').onclick=()=>{ afterSheetClose=()=>restartApp(); closeSheet(); };
  $('oil-setting').onsubmit=e=>{
    e.preventDefault();const raw=arabicDigits($('oil-setting-limit').value);const limit=Number(raw);
    if(!/^\d{1,4}$/.test(raw)||!validOilLimit(limit)){$('oil-setting-error').textContent='اكتب عدد ساعات من ١ لـ٩٩٩٩.';$('oil-setting-error').hidden=false;return;}
    if(!saveState({...state,oil:{...state.oil,limit}})){$('oil-setting-error').textContent='الحفظ ما تمش. جرّب تاني.';$('oil-setting-error').hidden=false;return;}
    closeSheet();renderOil();toast('تم حفظ مدة تغيير الزيت.');
  };
  const renderTabs=()=>{
    const list=$('tab-order-list'), arr=cleanTabs(state.tabs);
    list.innerHTML=arr.map((id,i)=>`<div class="tab-order-row" data-tab="${id}"><span>${TAB_LABELS[id]}</span><div class="tab-order-actions"><button type="button" class="tab-move" data-move="up"${i===0?' disabled':''} aria-label="طلّع ${TAB_LABELS[id]}">▲</button><button type="button" class="tab-move" data-move="down"${i===arr.length-1?' disabled':''} aria-label="نزّل ${TAB_LABELS[id]}">▼</button></div></div>`).join('');
    list.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{
      const row=b.closest('[data-tab]'), id=row.dataset.tab, next=cleanTabs(state.tabs).slice();
      const i=next.indexOf(id), j=b.dataset.move==='up'?i-1:i+1;
      if(j<0||j>=next.length) return;
      next[i]=next[j]; next[j]=id;
      if(!saveState({...state,tabs:next})){ toast('الحفظ ما تمش. جرّب تاني.'); return; }
      applyTabOrder(); renderTabs(); toast('تم حفظ ترتيب التابات.');
    });
  };
  renderTabs();
  $('tab-order-reset').onclick=()=>{
    if(!saveState({...state,tabs:TAB_IDS.slice()})){ toast('الحفظ ما تمش. جرّب تاني.'); return; }
    applyTabOrder(); renderTabs(); toast('رجع الترتيب الافتراضي.');
  };
  applyAccent();
  document.querySelectorAll('.color-option').forEach(b=>b.onclick=()=>{if(saveState({...state,accent:b.dataset.color}))applyAccent();else{closeSheet();toast('مقدرتش أحفظ اللون. جرّب تاني.');}});
}

/* شاشة النسخة الاحتياطية: نسخة واحدة، تاريخها، واسترجاع بتأكيد */
function backupLine(){
  if(!bkBridge()) return 'النسخة الاحتياطية مش متاحة في النسخة دي.';
  const day=backupDay(), has=keyRead(BK_DATA_KEY).length>3;
  const out=[];
  out.push(has&&day ? 'آخر نسخة احتياطية: <bdi>'+escHtml(dateFmt.format(fromDate(day)))+'</bdi>' : 'لسه مفيش نسخة احتياطية محفوظة.');
  const bad=keyRead(BK_CORRUPT_AT_KEY);
  if(bad) out.push('فيه كمان نسخة غير مقروءة محفوظة من <bdi dir="ltr">'+escHtml(bad)+'</bdi>.');
  return out.join('<br>');
}
function backupsScreen(){
  const day=backupDay(), has=keyRead(BK_DATA_KEY).length>3;
  const body=has
    ? `<div class="bk-row"><div class="bk-when"><strong>${escHtml(dateFmt.format(fromDate(day)))}</strong></div><button type="button" class="secondary" id="bk-restore">استرجاع</button></div>`
    : '<p class="sheet-copy">لسه مفيش نسخة احتياطية. النسخة بتتعمل أول ما تفتح التطبيق في يوم جديد.</p>';
  const bad=keyRead(BK_CORRUPT_AT_KEY);
  const badLine=bad?`<p class="sheet-copy">فيه نسخة غير مقروءة محفوظة من <bdi dir="ltr">${escHtml(bad)}</bdi>، محفوظة عشان ما تضيعش.</p>`:'';
  openSheet('النسخة الاحتياطية',`<p class="sheet-copy">التطبيق بيحفظ نسخة من بياناته لوحده مرة كل يوم بتفتح فيه، وبيحفظ آخر نسخة بس. النسخة دي جوه التطبيق، مش ملف في التنزيلات.</p>${body}${badLine}<button type="button" class="secondary" id="bk-back">رجوع</button>`);
  const r=$('bk-restore'); if(r) r.onclick=confirmRestore;
  const back=$('bk-back'); if(back) back.onclick=settings;
}
function confirmRestore(){
  const day=backupDay();
  if(!day || keyRead(BK_DATA_KEY).length<4){ toast('مفيش نسخة احتياطية تسترجعها.'); return; }
  openSheet('استرجاع النسخة',`<p class="sheet-copy">هيتم استرجاع بيانات <bdi>${escHtml(dateFmt.format(fromDate(day)))}</bdi>، وكل البيانات الحالية هتتبدل بيها.</p><button type="button" class="primary" id="bk-yes">استرجع النسخة</button><button type="button" class="secondary" id="bk-no">رجوع</button>`);
  $('bk-no').onclick=backupsScreen;
  $('bk-yes').onclick=restoreBackup;
}
function restoreBackup(){
  const day=backupDay();
  const raw=keyRead(BK_DATA_KEY);
  if(raw.length<4 || !day){ toast('مفيش نسخة احتياطية تسترجعها.'); return; }
  let next=null;
  try { next=normalizeState(JSON.parse(raw)); } catch(_) { next=null; }
  if(!next){ toast('النسخة دي مش مقروءة، فما اترجعتش.'); return; }
  if(!saveState({...next,draft:null})){ toast('الاسترجاع ما تمش. جرّب تاني.'); return; }
  closeSheet();
  restartApp(true);
}

const clockFormat = new Intl.DateTimeFormat(loc,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function workDayMinute(d) {return Date.parse(d+'T00:00:00Z')/60000;}
function wallMinute(t) {const d=new Date(t);return workDayMinute(dateKey(d))+d.getHours()*60+d.getMinutes();}
function oilDayMinutes(dk, cache){
  if(cache&&cache.has(dk)) return cache.get(dk);
  const total=logDayMinutes(dk);
  if(cache) cache.set(dk,total);
  return total;
}
function oilMinutesFrom(since){
  const seen=new Set(), cache=new Map();
  let total=0;
  const rep=(state.report&&state.report.months)?state.report:{months:{}};
  for(const key of Object.keys(rep.months||{})){
    const days=(rep.months[key]&&rep.months[key].days)||{};
    for(const dk of Object.keys(days)){
      if(dk<since||seen.has(dk)) continue;
      if(typeof days[dk].hours==='number'){ seen.add(dk); total+=Math.round(days[dk].hours*60); }
    }
  }
  for(const r of state.rows){
    if(r.date<since||seen.has(r.date)) continue;
    seen.add(r.date);
    total+=oilDayMinutes(r.date,cache);
  }
  return total;
}
function oilShiftMinutes(at=Date.now()) {
  if(state.oil.since) return oilMinutesFrom(state.oil.since);
  if(state.oil.baseline===null&&!state.oil.history.length) return oilMinutesFrom('0000-01-01');
  if(state.oil.baseline!==null)return sum(state.rows.filter(r=>validSeq(r.seq)&&r.seq>state.oil.baseline));
  const latest=state.oil.history[0];
  const now=wallMinute(at);
  const cutoff=latest?wallMinute(latest.at):-Infinity;
  return state.rows.reduce((total,r)=>{
    const start=workDayMinute(r.date)+r.start;
    const end=start+mins(r);
    return total+(end<=now?Math.max(0,end-Math.max(start,cutoff)):0);
  },0);
}
function oilUsed(at=Date.now()) {return state.oil.prior+oilShiftMinutes(at);}
function editOilPrior() {
  const prior=state.oil.prior;
  openSheet('ساعات سابقة',`<p class="sheet-copy">اكتب إجمالي الساعات اللي اللودر اشتغلها على الزيت الحالي لحد دلوقتي. بعد الحفظ، العداد هيضيف الورديات الجديدة بس. الورديات القديمة هتفضل في السجل.</p><form id="oil-prior-form" novalidate><div class="time-grid"><label>الساعات<input id="prior-h" type="text" maxlength="4" inputmode="numeric" value="${num(Math.floor(prior/60))}"></label><span>:</span><label>الدقايق<input id="prior-m" type="text" maxlength="2" inputmode="numeric" value="${num(prior%60)}"></label></div><p id="prior-error" class="message error" role="alert" hidden></p><button type="submit" class="primary">حفظ الساعات السابقة</button></form>`);
  $('oil-prior-form').onsubmit=e=>{
    e.preventDefault();let h=arabicDigits($('prior-h').value), m=arabicDigits($('prior-m').value);
    if(!/^\d{0,4}$/.test(h)||!/^\d{0,2}$/.test(m)||+m>59){$('prior-error').textContent='اكتب الساعات، والدقايق من ٠ لـ٥٩.';$('prior-error').hidden=false;return;}
    const total=Number(h)*60+Number(m);
    if(total===0){
      if(!saveState({...state,oil:{...state.oil,prior:0,baseline:null,quiet:state.oil.history.length===0}})){$('prior-error').textContent='الحفظ ما تمش. جرّب تاني.';$('prior-error').hidden=false;return;}
      closeSheet();renderOil();toast('اتمسحت الساعات السابقة، والعداد رجع ساكت لحد ما تحدد نقطة بداية.');
      return;
    }
    if(!saveState({...state,oil:{...state.oil,prior:total,baseline:state.seq,quiet:false}})){$('prior-error').textContent='الحفظ ما تمش. جرّب تاني.';$('prior-error').hidden=false;return;}
    closeSheet();renderOil();toast('تم حفظ الساعات السابقة.');
  };
}
function dieselState(){
  const d=state.diesel&&typeof state.diesel==='object'?state.diesel:{};
  const n=v=>(typeof v==='number'&&isFinite(v))?v:null;
  return {in:n(d.in),opening:n(d.opening)!==null?n(d.opening):n(d.balance),setAt:typeof d.setAt==='number'?d.setAt:null};
}
function dieselDispensed(){ return state.rows.reduce((t,r)=>typeof r.diesel==='number'?t+r.diesel:t,0); }
function dayOut(dk){
  const total=Math.round(dayDiesel(dk)*100)/100;
  return {typed:0,shifts:total,total};
}
function dieselAllTime(){ return state.rows.reduce((t,r)=>typeof r.diesel==='number'?t+r.diesel:t,0); }
function dieselList(){
  return state.rows.filter(r=>typeof r.diesel==='number'&&r.diesel>0)
    .sort((a,b)=>b.date.localeCompare(a.date)||a.shift.localeCompare(b.shift));
}
function monthDiesel(key){
  const m=monthRecord(key)||{}, t=monthTotals(key);
  const opening=typeof m.opening==='number'?m.opening:null;
  const inTotal=Math.round((t.in||0)*100)/100, out=Math.round((t.out||0)*100)/100;
  const left=Math.round(((opening||0)+inTotal-out)*100)/100;
  /* استهلاك السولار لكل ساعة = (المنصرف − جاز لاستخدام تاني) ÷ الساعات. الحساب هنا وبس. */
  const other=monthOther(key), net=Math.round((out-other)*100)/100;
  const perHour=t.hours>0?Math.round((net/t.hours)*100)/100:null;
  return {opening,inTotal,out,other,net,left,perHour,hours:t.hours};
}
/* كل حركة «جاز لاستخدام تاني» بتتخزن لوحدها في اليوم: قائمة others = [{l: لترات, n: سبب}] */
function dayOthers(rec){
  const out=[];
  if(rec&&Array.isArray(rec.others)){
    for(const o of rec.others){ const l=typeof o==='number'?o:Number(o&&o.l); if(isFinite(l)&&l>0) out.push({l:Math.round(l*100)/100,n:(o&&typeof o.n==='string')?o.n:''}); }
  } else if(rec&&typeof rec.other==='number'&&rec.other>0){
    out.push({l:Math.round(rec.other*100)/100,n:typeof rec.otherNote==='string'?rec.otherNote:''});
  }
  return out;
}
function monthOther(key){ const days=(monthRecord(key)||{}).days||{}; let t=0; for(const dk of Object.keys(days)){ for(const o of dayOthers(days[dk])) t+=o.l; } return Math.round(t*100)/100; }
/* جاز لاستخدام تاني: الرقم محفوظ في اليوم، وسطره بيتكتب في خانة «تغير الزيت» (F) مع ملاحظة اليوم */
function otherLineText(litres,reason){
  const n=Math.round((typeof litres==='number'?litres:0)*100)/100;
  if(!(n>0)) return '';
  const numTxt=(n%1===0)?String(n):String(n);
  const why=typeof reason==='string'?reason.trim():'';
  return 'تم إخراج '+numTxt+' لتر جاز لاستخدام تاني'+(why?' ('+why+')':'');
}
function fCellText(rec){
  const note=rec&&typeof rec.oil==='string'?rec.oil.trim():'';
  const lines=dayOthers(rec).map(o=>otherLineText(o.l,o.n)).filter(Boolean);
  if(!lines.length) return note;
  const all=lines.join(' — ');
  /* سطر الجاز الأول، وبعديه ملاحظته هو لو اليوم ليه ملاحظة */
  return note?(all+' — '+note):all;
}
/* سطر «تم إخراج … لتر جاز لاستخدام تاني» اللي في الخانة بيتقري تاني كحركة، مش كملاحظة */
const OTHER_LINE_RE=/^\s*تم\s*إخراج\s*([0-9]+(?:\.[0-9]+)?)\s*لتر\s*جاز\s*لاستخدام\s*تاني\s*(?:\(([^)]*)\))?\s*$/;
function splitOtherFromNote(text){
  const raw=typeof text==='string'?text:'';
  if(!raw.trim()) return {oil:'',others:[]};
  const parts=raw.split(/\s*—\s*|\n+/);
  const keep=[], others=[];
  for(const part of parts){
    const m=OTHER_LINE_RE.exec(part);
    if(m){ const l=Number(m[1]); if(isFinite(l)&&l>0) others.push({l:Math.round(l*100)/100,n:(m[2]||'').trim()}); continue; }
    if(part.trim()) keep.push(part.trim());
  }
  return {oil:keep.join(' — '),others};
}
function dieselMoves(key){
  const days=(monthRecord(key)||{}).days||{}, out=[];
  for(const dk of Object.keys(days)){
    const rec=days[dk]||{};
    if(typeof rec.in==='number'&&rec.in>0) out.push({dk,kind:'in',litres:rec.in,src:rec.inSrc||'sheet'});
    if(typeof rec.diesel==='number'&&rec.diesel>0) out.push({dk,kind:'out',litres:rec.diesel,src:rec.dzSrc||'sheet'});
    dayOthers(rec).forEach((o,i)=>out.push({dk,kind:'other',litres:o.l,note:o.n,idx:i,src:'other'}));
  }
  const rank=k=>k==='in'?0:k==='out'?1:2;
  return out.sort((a,b)=>b.dk.localeCompare(a.dk)||(rank(a.kind)-rank(b.kind)));
}
function moveSource(kind,src){
  if(kind==='in') return src==='btn'?'من زر ＋ وارد جاز':src==='day'?'من محرر اليوم':'من الشيت';
  if(kind==='other') return 'جاز خرج لاستخدام تاني';
  return src==='shift'?'من ورديات اليوم':src==='day'?'من محرر اليوم':'من الشيت';
}
function dieselMovesBlock(key){
  const moves=dieselMoves(key);
  const rows=moves.length?moves.map(mv=>`<button type="button" class="diesel-move ${mv.kind}" data-dk="${mv.dk}" data-kind="${mv.kind}" data-idx="${mv.idx===undefined?'':mv.idx}">
      <span class="dm-top"><span class="dm-kind">${mv.kind==='in'?'وارد':mv.kind==='other'?'استخدام تاني':'صرف'}</span><strong class="dm-litres">${mv.kind==='in'?'+':'−'}${fmtNum(mv.litres)}</strong></span>
      <span class="dm-sub">${dayFmt.format(fromDate(mv.dk))} · ${moveSource(mv.kind,mv.src)}</span>
      <span class="dm-go">تعديل</span></button>`).join('')
    : '<p class="log-note">لسه مفيش حركة جاز في الشهر ده. سجّل صرف الجاز مع الوردية، أو اضغط «＋ وارد جاز» لما يدخل جاز.</p>';
  return `<div class="diesel-moves"><div class="diesel-moves-head"><span class="kicker">حركة الجاز · ${monthTitleWithYear(key)}</span><span class="kicker">${moves.length?num(moves.length)+' حركة':''}</span></div>${rows}</div>`;
}
function editDieselMove(dk,kind,idx){
  if(kind==='other'){ editDieselOther(dk,idx); return; }
  const rec=dayRecord(dk.slice(0,7),dk)||{};
  const cur=kind==='in'?(typeof rec.in==='number'?rec.in:null):(dayDiesel(dk)>0?dayDiesel(dk):null);
  const title=(kind==='in'?'وارد جاز':'صرف جاز')+' · '+dateFmt.format(fromDate(dk));
  openSheet(title,`<p class="sheet-copy">${cur===null?'الحركة دي مش متسجلة حاليًا.':'المسجل في اليوم ده '+fmtNum(cur)+' لتر.'} عدّل الرقم، أو امسح الحركة خالص.</p><form id="dm-form" novalidate><label class="field-label" for="dm-litres">اللترات</label><input class="field" id="dm-litres" type="text" inputmode="decimal" value="${cur===null?'':fmtNum(cur)}" placeholder="مثال ٤٠٠"><p class="message error" id="dm-error" role="alert" hidden></p><button type="submit" class="primary">حفظ التعديل</button><button type="button" class="secondary danger-text" id="dm-delete">حذف الحركة</button><button type="button" class="secondary" id="dm-cancel">رجوع</button></form>`);
  $('dm-cancel').onclick=closeSheet;
  const fail=m=>{ const el=$('dm-error'); el.textContent=m; el.hidden=false; };
  $('dm-form').onsubmit=e=>{
    e.preventDefault();
    const raw=latin($('dm-litres').value).trim();
    const n=raw===''?null:Number(raw);
    if(n===null||!isFinite(n)||n<0){ fail('اكتب اللترات، ومش بالسالب.'); return; }
    const ok=kind==='in'
      ? updateDayField(dk,{in:Math.round(n*100)/100,inSrc:rec.inSrc||'day'})
      : setDayDiesel(dk,n,rec.dzSrc||'day');
    if(!ok){ fail('الحفظ ما تمش. جرّب تاني.'); return; }
    closeSheet(); renderGas(); renderLog(); renderMonth(); toast('تم حفظ الحركة.');
  };
  $('dm-delete').onclick=()=>{
    const ok=kind==='in'?updateDayField(dk,{in:null,inSrc:null}):setDayDiesel(dk,null);
    if(!ok){ fail('الحذف ما تمش. جرّب تاني.'); return; }
    closeSheet(); renderGas(); renderLog(); renderMonth(); toast('اتمسحت الحركة.');
  };
}
let gasFilter='all', gasFilterMonth=null;
function gasMovesHtml(key,moves){
  const f=gasFilter;
  const pills=`<div class="dm-filter" role="group" aria-label="فلترة حركة الجاز">${[['all','الكل'],['in','وارد'],['out','صرف'],['other','استخدام تاني']].map(([v,l])=>`<button type="button" data-f="${v}" aria-pressed="${f===v}">${l}</button>`).join('')}</div>`;
  const row=mv=>`<button type="button" class="diesel-move ${mv.kind}" data-dk="${mv.dk}" data-kind="${mv.kind}" data-idx="${mv.idx===undefined?'':mv.idx}">
      <span class="dm-top"><span class="dm-kind">${mv.kind==='in'?'وارد':mv.kind==='other'?'استخدام تاني':'صرف'}</span><strong class="dm-litres">${mv.kind==='in'?'+':'−'}${fmtNum(mv.litres)}</strong></span>
      <span class="dm-sub">${dayFmt.format(fromDate(mv.dk))} · ${moveSource(mv.kind,mv.src)}</span>
      <span class="dm-go">تعديل</span></button>`;
  const ins=moves.filter(m=>m.kind==='in'), outs=moves.filter(m=>m.kind==='out'), others=moves.filter(m=>m.kind==='other');
  const totalOf=arr=>Math.round(arr.reduce((t,m)=>t+m.litres,0)*100)/100;
  const groupHead=(label,cls,arr)=>`<div class="dm-group-head"><span class="kicker ${cls}">${label}</span><span class="dm-group-total">${fmtNum(totalOf(arr))} لتر · ${num(arr.length)} حركة</span></div>`;
  let body='';
  if(f==='all'){
    if(!moves.length){ body='<p class="log-note">لسه مفيش حركة جاز في الشهر ده. اضغط «＋ صرف جاز» لما اللودر ياخد جاز، أو «＋ وارد جاز» لما يدخل جاز.</p>'; }
    else {
      body=(ins.length?groupHead('الوارد','in',ins)+ins.map(row).join(''):'<div class="dm-group-head"><span class="kicker in">الوارد</span><span class="dm-group-total">مفيش وارد</span></div>')
        +(outs.length?groupHead('الصرف','out',outs)+outs.map(row).join(''):'<div class="dm-group-head"><span class="kicker out">الصرف</span><span class="dm-group-total">مفيش صرف</span></div>')
        +(others.length?groupHead('جاز لاستخدام تاني','other',others)+others.map(row).join(''):'');
    }
  } else {
    const arr=f==='in'?ins:f==='other'?others:outs;
    const none=f==='in'?'مفيش وارد جاز في الشهر ده.':f==='other'?'مفيش جاز لاستخدام تاني في الشهر ده.':'مفيش صرف جاز في الشهر ده.';
    body=arr.length?arr.map(row).join(''):`<p class="log-note">${none}</p>`;
  }
  const shown=f==='all'?moves.length:(f==='in'?ins.length:f==='other'?others.length:outs.length);
  return `<div class="diesel-moves"><div class="diesel-moves-head"><span class="kicker">حركة الجاز · ${monthTitleWithYear(key)}</span><span class="kicker">${moves.length?num(shown)+' حركة':''}</span></div>${pills}${body}</div>`;
}
function renderGas(){
  const box=$('gas-view'); if(!box) return;
  if(gasFilterMonth!==month){ gasFilterMonth=month; gasFilter='all'; }
  const key=month, d=monthDiesel(key), over=d.left<0, moves=dieselMoves(key);
  box.innerHTML=`<div class="card gas-card">
    <div class="month-picker">
      <button type="button" class="icon-btn" id="gas-prev" aria-label="الشهر السابق">${localIcon('prev')}</button>
      <div class="month-display"><span id="gas-month-label">${monthTitleWithYear(key)}</span></div>
      <button type="button" class="icon-btn" id="gas-next" aria-label="الشهر التالي">${localIcon('next')}</button>
    </div>
    <div class="gas-head"><div><div class="kicker">الجاز</div><h2>${monthTitleWithYear(key)}</h2></div><span class="app-icon"><svg><use href="#icon-drop"/></svg></span></div>
    <div class="diesel-grid four">
      <label><span class="kicker">رصيد أول المدة</span><input id="gas-open" type="text" inputmode="decimal" value="${d.opening===null?'':fmtNum(d.opening)}" placeholder="—" aria-label="رصيد أول المدة"></label>
      <div><span class="kicker">الوارد</span><strong>${fmtNum(d.inTotal)||'٠'}</strong></div>
      <div><span class="kicker">المنصرف</span><strong>${fmtNum(d.out)||'٠'}</strong></div>
      <div class="${over?'over':''}"><span class="kicker">${over?'على الحساب':'المتبقي'}</span><strong>${fmtNum(Math.abs(d.left))}</strong></div>
    </div>
    <p class="log-note">المتبقي = رصيد أول المدة + الوارد − المنصرف. المنصرف هو اللي بتسجله في حركة صرف الجاز، وهو نفسه عمود «المنصرف» في جدول الشهر والتصدير.</p>
    <div class="gas-perhour"><span class="kicker">استهلاك السولار لكل ساعة</span><strong>${d.perHour===null?'—':fmtNum(d.perHour)}</strong><small>${d.hours>0?`${fmtNum(d.net)} لتر${d.other>0?' (بعد '+fmtNum(d.other)+' لاستخدام تاني)':''} ÷ ${duration(Math.round(d.hours*60))}`:''}</small></div>
    <div class="gas-actions"><button type="button" class="secondary" id="gas-add-in">＋ وارد جاز</button><button type="button" class="primary" id="gas-add-out">＋ صرف جاز</button><button type="button" class="secondary" id="gas-add-other">＋ جاز لاستخدام تاني</button></div>
    ${gasMovesHtml(key,moves)}
  </div>`;
  $('gas-prev').onclick=()=>changeMonth(-1,true);
  $('gas-next').onclick=()=>changeMonth(1,true);
  const openEl=$('gas-open');
  if(openEl){
    let busy=false;
    const save=()=>{
      if(busy) return;
      const raw=latin(openEl.value).trim(), cur=monthDiesel(month).opening;
      if(raw===(cur===null?'':latin(fmtNum(cur)))) return;
      const n=raw===''?null:Number(raw);
      if(raw!==''&&(!isFinite(n)||n<0)){ toast('رصيد أول المدة رقم صحيح، ومش بالسالب.'); renderGas(); return; }
      busy=true;
      const rep=JSON.parse(JSON.stringify(reportOf()));
      if(!rep.months[month]) rep.months[month]={sheet:Math.max(0,Math.min(11,(+month.slice(5,7))-1)),opening:null,days:{},summary:{}};
      if(!rep.months[month].days) rep.months[month].days={};
      rep.months[month].opening=n;
      if(!rep.order.includes(month)){ rep.order.push(month); rep.order.sort(); }
      const ok=saveState({...state,report:rep});
      busy=false;
      if(!ok){ toast('الحفظ ما تمش. جرّب تاني.'); return; }
      renderGas(); renderMonth(); toast(n===null?'اتمسح رصيد أول المدة.':'تم حفظ رصيد أول المدة.');
    };
    openEl.addEventListener('change',save);
    openEl.addEventListener('blur',save);
  }
  $('gas-add-in').onclick=()=>addDieselIn(month);
  $('gas-add-out').onclick=()=>addDieselOut(month); $('gas-add-other').onclick=()=>addDieselOther(month);
  box.querySelectorAll('.dm-filter button').forEach(b=>b.onclick=()=>{ gasFilter=b.dataset.f; renderGas(); });
  box.querySelectorAll('.diesel-move').forEach(b=>b.onclick=()=>editDieselMove(b.dataset.dk,b.dataset.kind,b.dataset.idx));
}

/* معاينة خانة «تغير الزيت» (F) لليوم اللي اختاره: بتتعرض زي ما هي، والسطر اللي هيتضاف بعدها */
function otherDayPreview(){
  const dkEl=$('other-date'), dk=dkEl?dkEl.value:'';
  if(!dk||!validDate(dk)) return '<span class="kicker">خانة «تغير الزيت» (F)</span><p class="sheet-copy">اختار التاريخ الأول عشان تشوف الملاحظة اللي في اليوم ده.</p>';
  const rec=dayRecord(dk.slice(0,7),dk)||{};
  const note=typeof rec.oil==='string'?rec.oil.trim():'';
  const raw=latin($('other-litres')?$('other-litres').value:'').trim();
  const n=Number(raw);
  const line=(isFinite(n)&&n>0)?otherLineText(n,($('other-reason')?$('other-reason').value:'').trim()):'';
  const finalTxt=fCellText({oil:note,others:(line?[{l:n,n:($('other-reason')?$('other-reason').value:'').trim()}]:[])});
  const out=[`<span class="kicker">خانة «تغير الزيت» (F) · ${dateFmt.format(fromDate(dk))}</span>`];
  if(line) out.push(`<p class="sheet-copy">والسطر اللي هيتضاف في أول الخانة: <bdi>${escHtml(line)}</bdi></p>`);
  out.push(note?`<p class="sheet-copy">وبعده ملاحظتك: <bdi class="note-preview-text">${escHtml(note)}</bdi></p>`:'<p class="sheet-copy">اليوم ده مفيهوش ملاحظة في الخانة.</p>');
  if(finalTxt) out.push(`<p class="sheet-copy">الخانة هتبقى: <bdi class="note-preview-final">${escHtml(finalTxt)}</bdi></p>`);
  return out.join('');
}
function addDieselOther(key){ const today=dateKey(), inMonth=today.slice(0,7)===key; openSheet('جاز لاستخدام تاني · '+monthTitleWithYear(key),`<p class="sheet-copy">اكتب اليوم واللترات اللي خرجت من التانك لاستخدام تاني مش للودر، والسبب. الرقم ده بينزل من «المنصرف» في حساب استهلاك السولار لكل ساعة بس، ورصيد الجاز والمتبقي مش بيتغيروا.</p><form id="gas-other-form" novalidate><label class="field-label" for="other-date">التاريخ</label><input class="field" id="other-date" type="date" value="${inMonth?today:key+'-01'}" min="${key}-01" max="${key}-31"><div id="other-daynote" class="note-preview" aria-live="polite"></div><label class="field-label" for="other-litres">اللترات</label><input class="field" id="other-litres" type="text" inputmode="decimal" placeholder="٠"><label class="field-label" for="other-reason">السبب</label><input class="field" id="other-reason" type="text" placeholder="مثال: ٢٠٠ لتر للجليدر"><p id="other-error" class="message error" role="alert" hidden></p><button type="submit" class="primary">حفظ</button></form>`); const f=$('gas-other-form'), err=$('other-error'); const drawDay=()=>{ const el=$('other-daynote'); if(el) el.innerHTML=otherDayPreview(); }; drawDay(); ['other-date','other-litres','other-reason'].forEach(id=>{ const el=$(id); if(el){ el.addEventListener('change',drawDay); el.addEventListener('input',drawDay); } }); f.onsubmit=e=>{ e.preventDefault(); const dk=$('other-date').value, raw=latin($('other-litres').value).trim(), reason=$('other-reason').value.trim(); const n=Number(raw); if(!/^\d+(\.\d{1,2})?$/.test(raw)||!isFinite(n)||n<=0){ err.textContent='اكتب عدد لترات أكبر من صفر.'; err.hidden=false; return; } if(!validMonth(dk.slice(0,7))){ err.textContent='اختار تاريخ صحيح.'; err.hidden=false; return; } const days={...((monthRecord(dk.slice(0,7))||{}).days||{})}; const rec={...(days[dk]||{})}; rec.others=[...dayOthers(rec),{l:Math.round(n*100)/100,n:reason}]; delete rec.other; delete rec.otherNote; days[dk]=rec; const months={...reportOf().months, [dk.slice(0,7)]:{...((reportOf().months||{})[dk.slice(0,7)]||{}), days}}; if(!saveState({...state, report:{...reportOf(), months}})){ err.textContent='الحفظ ما تمش. جرّب تاني.'; err.hidden=false; return; } closeSheet(); renderGas(); toast('اتسجل جاز لاستخدام تاني.'); }; }
function editDieselOther(dk,idx){
  const rec=dayRecord(dk.slice(0,7),dk)||{}, list=dayOthers(rec), i=Number(idx)||0, cur=list[i]||{l:null,n:''};
  openSheet('جاز لاستخدام تاني · '+dateFmt.format(fromDate(dk)),`<p class="sheet-copy">الحركة دي بتنزل من «المنصرف» في حساب استهلاك السولار لكل ساعة بس، ورصيد الجاز مش بيتغير. عدّل الرقم، أو امسح الحركة خالص.</p><form id="other-edit-form" novalidate><label class="field-label" for="other-edit-litres">اللترات</label><input class="field" id="other-edit-litres" type="text" inputmode="decimal" value="${cur.l===null?'':fmtNum(cur.l)}" placeholder="مثال ٢٠٠"><label class="field-label" for="other-edit-reason">السبب</label><input class="field" id="other-edit-reason" type="text" value="${(cur.n||'').replace(/"/g,'&quot;')}" placeholder="اختياري"><p class="message error" id="other-edit-error" role="alert" hidden></p><button type="submit" class="primary">حفظ التعديل</button><button type="button" class="secondary danger-text" id="other-edit-delete">حذف الحركة</button><button type="button" class="secondary" id="other-edit-cancel">رجوع</button></form>`);
  $('other-edit-cancel').onclick=closeSheet;
  const fail=m=>{ const el=$('other-edit-error'); el.textContent=m; el.hidden=false; };
  $('other-edit-form').onsubmit=e=>{
    e.preventDefault();
    const raw=latin($('other-edit-litres').value).trim(), n=Number(raw), why=$('other-edit-reason').value.trim();
    if(!/^\d+(\.\d{1,2})?$/.test(raw)||!isFinite(n)||n<=0){ fail('اكتب عدد لترات أكبر من صفر.'); return; }
    const next=list.slice(); next[i]={l:Math.round(n*100)/100,n:why};
    if(!updateDayField(dk,{others:next})){ fail('الحفظ ما تمش. جرّب تاني.'); return; }
    closeSheet(); renderGas(); renderLog(); renderMonth(); toast('تم حفظ الحركة.');
  };
  $('other-edit-delete').onclick=()=>{
    const next=list.filter((_,j)=>j!==i);
    if(!updateDayField(dk,{others:next.length?next:null})){ fail('الحذف ما تمش. جرّب تاني.'); return; }
    closeSheet(); renderGas(); renderLog(); renderMonth(); toast('اتمسحت الحركة، والاستهلاك رجع للعمود كله.');
  };
}
function addDieselOut(key){
  const today=dateKey(), inMonth=today.slice(0,7)===key;
  openSheet('صرف جاز · '+monthTitleWithYear(key),`<p class="sheet-copy">اكتب اليوم واللترات اللي اللودر خدها. الرقم ده هو «المنصرف» بتاع اليوم، وبيظهر في جدول الشهر والتصدير.</p><form id="gas-out-form" novalidate><div class="day-num"><div><label for="gas-out-date">التاريخ</label><input id="gas-out-date" type="date" value="${inMonth?today:`${key}-01`}"></div><div><label for="gas-out-amount">اللترات</label><input id="gas-out-amount" type="text" inputmode="decimal" placeholder="مثال ١٦٠"></div></div><p class="message error" id="gas-out-error" role="alert" hidden></p><button type="submit" class="primary">حفظ الصرف</button><button type="button" class="secondary" id="gas-out-cancel">رجوع</button></form>`);
  $('gas-out-cancel').onclick=closeSheet;
  $('gas-out-form').onsubmit=e=>{
    e.preventDefault();
    const fail=m=>{ const el=$('gas-out-error'); el.textContent=m; el.hidden=false; };
    const dk=$('gas-out-date').value;
    if(!validDate(dk)||dk.slice(0,7)!==key){ fail('اختار يوم من الشهر ده.'); return; }
    const raw=latin($('gas-out-amount').value).trim();
    const n=raw===''?null:Number(raw);
    if(n===null||!isFinite(n)||n<0){ fail('اكتب لترات الجاز.'); return; }
    const prev=dayDiesel(dk);
    if(prev>0&&Math.abs(prev-n)>0.001){
      openSheet('اليوم ده فيه صرف مسجل',`<p class="sheet-copy">المسجل في اليوم ده ${fmtNum(prev)} لتر. تحب تحل محلها ${fmtNum(n)} لتر؟</p><button type="button" id="gas-replace" class="primary">استبدال</button><button type="button" id="gas-keep" class="secondary">رجوع</button>`);
      $('gas-keep').onclick=()=>closeSheet();
      $('gas-replace').onclick=()=>{ closeSheet(); finish(); };
      return;
    }
    finish();
    function finish(){
      if(!setDayDiesel(dk,n,'gas')){ fail('الحفظ ما تمش. جرّب تاني.'); return; }
      closeSheet(); renderGas(); renderMonth(); toast(`تم حفظ صرف ${fmtNum(n)} لتر يوم ${num(+dk.slice(8,10))}.`);
    }
  };
}
function dieselBlock(){
  const key=month, d=monthDiesel(key), over=d.left<0;
  return `<div class="diesel-sum"><div class="diesel-sum-head"><span class="kicker">الجاز · ${monthTitle(key)}</span><span class="kicker">${d.perHour!==null?'استهلاك الساعة '+fmtNum(d.perHour):''}</span></div>
    <div class="diesel-grid four">
      <label><span class="kicker">رصيد أول المدة</span><input id="log-diesel-open" type="text" inputmode="decimal" value="${d.opening===null?'':fmtNum(d.opening)}" placeholder="—" aria-label="رصيد أول المدة"></label>
      <div><span class="kicker">الوارد</span><strong>${fmtNum(d.inTotal)||'٠'}</strong></div>
      <div><span class="kicker">المنصرف</span><strong>${fmtNum(d.out)||'٠'}</strong></div>
      <div class="${over?'over':''}"><span class="kicker">${over?'على الحساب':'المتبقي'}</span><strong>${fmtNum(Math.abs(d.left))}</strong></div>
    </div>
    <div class="diesel-actions"><button type="button" class="secondary diesel-add" id="log-diesel-add">＋ وارد جاز</button><span class="log-note">الوارد بيتسجل على اليوم اللي حطيت فيه الجاز.</span></div>
    <p class="log-note">المتبقي = رصيد أول المدة + الوارد − المنصرف. المنصرف = اللي بتكتبه في خانة المنصرف + صرف الجاز المسجل مع الورديات.</p>${dieselMovesBlock(key)}</div>`;
}
function addDieselIn(key){
  const today=dateKey(), inMonth=today.slice(0,7)===key;
  openSheet('وارد جاز · '+monthTitleWithYear(key),`<p class="sheet-copy">اكتب اليوم واللترات اللي دخلت اللودر. الرقم بيتضاف على وارد اليوم ده، ومش بيغيّر أي رقم كتبته قبل كده.</p><form id="diesel-in-form" novalidate><div class="day-num"><div><label for="diesel-in-date">التاريخ</label><input id="diesel-in-date" type="date" value="${inMonth?today:`${key}-01`}"></div><div><label for="diesel-in-amount">اللترات</label><input id="diesel-in-amount" type="text" inputmode="decimal" placeholder="مثال ٤٠٠"></div></div><p class="message error" id="diesel-in-error" role="alert" hidden></p><button type="submit" class="primary">حفظ الوارد</button><button type="button" class="secondary" id="diesel-in-cancel">رجوع</button></form>`);
  $('diesel-in-cancel').onclick=closeSheet;
  $('diesel-in-form').onsubmit=e=>{
    e.preventDefault();
    const fail=m=>{ const el=$('diesel-in-error'); el.textContent=m; el.hidden=false; };
    const dk=$('diesel-in-date').value;
    if(!validDate(dk)||dk.slice(0,7)!==key){ fail('اختار يوم من الشهر ده.'); return; }
    const raw=latin($('diesel-in-amount').value).trim();
    const n=raw===''?null:Number(raw);
    if(n===null||!isFinite(n)||n<=0){ fail('اكتب لترات الجاز.'); return; }
    const rep=JSON.parse(JSON.stringify(reportOf()));
    if(!rep.months[key]) rep.months[key]={sheet:Math.max(0,Math.min(11,(+key.slice(5,7))-1)),opening:null,days:{},summary:{}};
    const mrec=rep.months[key];
    if(!mrec.days||typeof mrec.days!=='object') mrec.days={};
    const day=mrec.days[dk]||{area:'',oil:'',hours:null,out:null,in:null};
    day.in=Math.round(((typeof day.in==='number'?day.in:0)+n)*100)/100;
    day.inSrc='btn';
    mrec.days[dk]=day;
    if(!rep.order.includes(key)){ rep.order.push(key); rep.order.sort(); }
    if(!saveState({...state,report:rep})){ fail('الحفظ ما تمش. جرّب تاني.'); return; }
    closeSheet(); renderGas(); renderLog(); renderMonth();
    toast(`تم حفظ ${fmtNum(n)} لتر وارد يوم ${num(+dk.slice(8,10))}.`);
  };
}
function wireDieselBlock(){
  const el=$('log-diesel-open');
  if(el){
    let busy=false;
    const save=()=>{
      if(busy) return;
      const raw=latin(el.value).trim();
      const cur=monthDiesel(month).opening;
      if(raw===(cur===null?'':latin(fmtNum(cur)))) return;
      const n=raw===''?null:Number(raw);
      if(raw!==''&&(!isFinite(n)||n<0)){ toast('رصيد أول المدة رقم صحيح، ومش بالسالب.'); renderLog(); return; }
      busy=true;
      const rep=JSON.parse(JSON.stringify(reportOf()));
      if(!rep.months[month]) rep.months[month]={sheet:Math.max(0,Math.min(11,(+month.slice(5,7))-1)),opening:null,days:{},summary:{}};
      rep.months[month].opening=n;
      if(!rep.order.includes(month)){ rep.order.push(month); rep.order.sort(); }
      const ok=saveState({...state,report:rep});
      busy=false;
      if(!ok){ toast('الحفظ ما تمش. جرّب تاني.'); return; }
      renderLog(); renderMonth(); toast(n===null?'اتمسح رصيد أول المدة.':'تم حفظ رصيد أول المدة.');
    };
    el.addEventListener('change',save);
    el.addEventListener('blur',save);
  }
  const add=$('log-diesel-add');
  if(add) add.onclick=()=>addDieselIn(month);
  const wrap=$('log-diesel');
  if(wrap) wrap.querySelectorAll('.diesel-move').forEach(b=>b.onclick=()=>editDieselMove(b.dataset.dk,b.dataset.kind,b.dataset.idx));
}
function editOilSince(){
  const cur=state.oil.since||'';
  openSheet('تاريخ آخر تغيير زيت',`<p class="sheet-copy">العداد هيجمع ساعات الورديات المحفوظة من التاريخ ده لحد النهارده، ويضيف عليه ساعات سابقة لو كنت كاتبها. لو مسحت التاريخ، العداد يرجع يجمع كل الورديات المحفوظة.</p><form id="since-form" novalidate><label class="field-label" for="since-date">تاريخ آخر تغيير زيت</label><input class="field" id="since-date" type="date" min="1900-01-01" max="${dateKey()}" value="${cur}"><p id="since-error" class="message error" role="alert" hidden></p><button type="submit" class="primary">حفظ التاريخ</button><button type="button" class="secondary" id="since-clear">مسح التاريخ</button><button type="button" class="secondary" id="since-cancel">رجوع</button></form>`);
  $('since-cancel').onclick=closeSheet;
  const apply=v=>{
    const next={...state.oil,since:v};
    if(v){ next.quiet=false; }
    else if(!(state.oil.prior>0)){ next.baseline=null; next.quiet=state.oil.history.length===0; }
    if(!saveState({...state,oil:next})){ $('since-error').textContent='الحفظ ما تمش. جرّب تاني.'; $('since-error').hidden=false; return; }
    closeSheet(); renderOil(); toast(v?'تم حفظ تاريخ آخر تغيير زيت.':(next.quiet?'اتمسح التاريخ، والعداد رجع ساكت لحد ما تحدد نقطة بداية.':'اتمسح التاريخ، العداد بيجمع الورديات من نقطة البداية اللي حددتها.'));
  };
  $('since-clear').onclick=()=>apply(null);
  $('since-form').onsubmit=e=>{
    e.preventDefault();
    const v=$('since-date').value;
    if(!validDate(v)||v>dateKey()){ $('since-error').textContent='اختار تاريخ صحيح، مش في المستقبل.'; $('since-error').hidden=false; return; }
    apply(v);
  };
}
function oilLogRows(){
  const rows=[];
  const rep=reportOf();
  for(const key of Object.keys(rep.months||{})){
    const days=(rep.months[key]&&rep.months[key].days)||{};
    for(const dk of Object.keys(days)){
      const t=days[dk]&&days[dk].oil;
      if(typeof t==='string'&&t.trim()) rows.push({dk,kind:'note',text:t.trim()});
    }
  }
  for(const h of (state.oil.history||[])){
    const d=new Date(h.at);
    rows.push({dk:dateKey(d),kind:'change',text:(typeof h.note==='string'?h.note.trim():''),at:h.at,used:h.used,limit:h.limit,record:h});
  }
  return rows.sort((a,b)=>b.dk.localeCompare(a.dk)||((b.at||0)-(a.at||0)));
}
function oilLogBlock(){
  const rows=oilLogRows();
  if(!rows.length) return '<p class="log-note">لسه مفيش تغييرات زيت مسجلة. أي ملاحظة زيت في الشيت أو تغيير بتسجله هنا هيظهر في القايمة دي.</p>';
  return rows.map(r=>`<button type="button" class="oil-log-row ${r.kind}" data-oil-dk="${r.dk}" data-oil-kind="${r.kind}"${r.at?` data-oil-at="${r.at}"`:''}>
      <span class="olr-head"><span class="olr-kind">${r.kind==='change'?'تغيير زيت':'ملاحظة'}</span><span class="olr-date">${dayFmt.format(fromDate(r.dk))}${r.kind==='change'?` · العداد كان ${duration(r.used)}`:''}</span></span>
      <span class="olr-text">${escHtml(r.text||'بدون ملاحظة')}</span>
      <span class="olr-go">تعديل</span></button>`).join('');
}
function editOilNote(dk){
  const rec=dayRecord(dk.slice(0,7),dk)||{};
  const cur=typeof rec.oil==='string'?rec.oil:'';
  openSheet('ملاحظة اليوم · '+dateFmt.format(fromDate(dk)),`<p class="sheet-copy">النص ده هو نفسه اللي بيتكتب في خانة «تغير الزيت» (F) في شيت الشركة، وبيظهر في سجل تغييرات الزيت وفي عمود «الزيت» في جدول الشهر، وبيتصدّر مع الشيت زي ما هو.</p><form id="oil-note-form" novalidate><label class="field-label" for="oil-note-text">الملاحظة</label><textarea class="note-input" id="oil-note-text" dir="auto" rows="3" maxlength="2000"></textarea><p class="message error" id="oil-note-error" role="alert" hidden></p><button type="submit" class="primary">حفظ الملاحظة</button><button type="button" class="secondary danger-text" id="oil-note-delete">حذف الملاحظة</button><button type="button" class="secondary" id="oil-note-cancel">رجوع</button></form>`);
  $('oil-note-text').value=cur;
  $('oil-note-cancel').onclick=closeSheet;
  $('oil-note-form').onsubmit=e=>{
    e.preventDefault();
    const v=$('oil-note-text').value.trim().slice(0,2000);
    if(!updateDayField(dk,{oil:v||null})){ $('oil-note-error').textContent='الحفظ ما تمش. جرّب تاني.'; $('oil-note-error').hidden=false; return; }
    closeSheet(); renderLog(); renderOil(); renderMonth(); toast(v?'تم حفظ ملاحظة اليوم.':'اتمسحت ملاحظة اليوم.');
  };
  $('oil-note-delete').onclick=()=>{
    if(!updateDayField(dk,{oil:null})){ $('oil-note-error').textContent='الحذف ما تمش. جرّب تاني.'; $('oil-note-error').hidden=false; return; }
    closeSheet(); renderLog(); renderOil(); renderMonth(); toast('اتمسحت ملاحظة اليوم.');
  };
}
function addOilNote(){
  const today=dateKey();
  openSheet('سجّل تغيير زيت في يوم',`<p class="sheet-copy">اكتب اليوم والملاحظة، زي «تم تغيير الزيت» أو «تم تزويد جركن زيت هيدروليك». دي ملاحظة في الشيت، مش تصفير للعداد.</p><form id="oil-add-form" novalidate><label class="field-label" for="oil-add-date">التاريخ</label><input class="field" id="oil-add-date" type="date" value="${today}" max="${today}"><label class="field-label" for="oil-add-text">الملاحظة</label><textarea class="note-input" id="oil-add-text" dir="auto" rows="3" maxlength="2000" placeholder="مثال: تم تغيير الزيت بدون فلاتر"></textarea><p class="message error" id="oil-add-error" role="alert" hidden></p><button type="submit" class="primary">حفظ</button><button type="button" class="secondary" id="oil-add-cancel">رجوع</button></form>`);
  $('oil-add-cancel').onclick=closeSheet;
  $('oil-add-form').onsubmit=e=>{
    e.preventDefault();
    const dk=$('oil-add-date').value, v=$('oil-add-text').value.trim().slice(0,2000);
    if(!validDate(dk)){ $('oil-add-error').textContent='اختار تاريخ صحيح.'; $('oil-add-error').hidden=false; return; }
    if(!v){ $('oil-add-error').textContent='اكتب الملاحظة.'; $('oil-add-error').hidden=false; return; }
    const prev=dayRecord(dk.slice(0,7),dk);
    if(prev&&typeof prev.oil==='string'&&prev.oil.trim()&&!confirmOverwriteOil(prev.oil,v)) return;
    if(!updateDayField(dk,{oil:v})){ $('oil-add-error').textContent='الحفظ ما تمش. جرّب تاني.'; $('oil-add-error').hidden=false; return; }
    closeSheet(); renderOil(); renderMonth(); toast('تم حفظ ملاحظة الزيت.');
  };
}
function confirmOverwriteOil(oldText,newText){
  return window.confirm(`اليوم ده فيه ملاحظة زيت: «${oldText}».
تحب تستبدلها بـ«${newText}»؟`);
}
function renderOil() {
  const {limit,history}=state.oil;
  const saved=oilShiftMinutes(), used=state.oil.prior+saved, cap=limit*60;
  /* عداد من غير بداية: بعد استيراد ملف ما فيهوش تاريخ تغيير زيت، ما ينفعش ينبه إن الزيت حان */
  const notStarted=state.oil.quiet===true&&!state.oil.since&&!history.length&&!state.oil.prior;
  const due=!notStarted&&used>=cap;
  $('oil-prior').textContent=duration(state.oil.prior);
  $('oil-shifts').textContent=duration(saved);
  $('oil-card').classList.toggle('due',due);
  $('tab-oil').classList.toggle('oil-tab-due',due);
  $('tab-oil').setAttribute('aria-label',due?'زيت المحرك: حان ميعاد تغيير الزيت':'زيت المحرك');
  $('oil-alert').hidden=!due;
  $('oil-alert-copy').textContent=!state.oil.since&&!state.oil.prior&&!history.length
    ? 'العداد بيجمع كل الورديات المحفوظة. حدّد تاريخ آخر تغيير زيت تحت عشان يبدأ من هناك.'
    : used===cap?'وصلت للمدة المحددة لتغيير الزيت.':`عدّيت المدة المحددة بـ${duration(Math.max(0,used-cap))}.`;
  $('oil-since-label').textContent=state.oil.since?dateFmt.format(fromDate(state.oil.since)):(notStarted?'لسه ما اتحددش':'من أول وردية محفوظة');
  $('oil-used').textContent=notStarted?'—':duration(used);
  $('oil-limit').textContent=notStarted?'حدّد تاريخ آخر تغيير زيت':'من '+duration(cap);
  const progress=$('oil-progress');progress.max=cap;progress.value=notStarted?0:Math.min(used,cap);
  progress.setAttribute('aria-valuetext',notStarted?'العداد لسه ما ابدأش':`${duration(used)} من ${duration(cap)}`);
  $('oil-remaining').textContent=notStarted?'العداد هيبدأ يحسب من التاريخ اللي تحدده':due?'المتبقي: ٠ ساعة':`المتبقي: ${duration(cap-used)}`;
  const waitingAfterBaseline=!notStarted&&state.oil.since===null&&state.oil.baseline!==null&&saved===0;
  $('oil-base').textContent=notStarted
    ? 'ملف الشيت مش فيه تاريخ تغيير زيت، فالعداد ساكت لحد ما تحدد «تاريخ آخر تغيير زيت» أو تسجل تغيير.'
    : waitingAfterBaseline ? 'العداد بيحسب من آخر نقطة حفظتها، ولسه مفيش ورديات بعدها.'
    : state.oil.since ? `العداد بيجمع الورديات من ${dateFmt.format(fromDate(state.oil.since))} لحد دلوقتي.` : state.oil.baseline!==null ? 'العداد بيبدأ من الساعات السابقة، وبيضيف الورديات اللي اتسجلت بعد حفظها.' : history.length
    ? `آخر تغيير مسجل: ${dateFmt.format(new Date(history[0].at))}. العداد حسب الورديات المحفوظة.`
    :'العداد بيحسب من أول وردية محفوظة لحد ما تسجل أول تغيير زيت.';
  $('oil-history').innerHTML=oilLogBlock();
  const meta=$('oil-history-meta'); if(meta){ const n=oilLogRows().length; meta.textContent=n?`${num(n)} حركة`:''; }
  $('oil-history').querySelectorAll('[data-oil-dk]').forEach(b=>b.onclick=()=>{
    const dk=b.dataset.oilDk;
    if(b.dataset.oilKind==='note'){ editOilNote(dk); return; }
    const rec=(state.oil.history||[]).find(h=>String(h.at)===b.dataset.oilAt);
    if(rec) editOilChange(rec);
  });
}
function logOilChange() {
  openSheet('تسجيل تغيير الزيت',`<p class="sheet-copy">العداد دلوقتي ${duration(oilUsed())}. بعد التأكيد هيرجع للصفر، والورديات هتفضل محفوظة.</p><fieldset class="oil-filters"><legend class="field-label">غيّرت حاجة مع الزيت؟ (اختياري)</legend><div><label><input id="change-oil-filter" type="checkbox"> فلتر زيت</label><label><input id="change-diesel-filter" type="checkbox"> فلتر جاز</label></div></fieldset><label for="change-oil-note" class="field-label">ملاحظة (اختياري)</label><textarea class="note-input oil-note-input" id="change-oil-note" dir="auto" rows="2" maxlength="1000"></textarea><div class="oil-dialog-actions"><button type="button" id="oil-confirm" class="primary">تأكيد تغيير الزيت</button><button type="button" id="oil-cancel" class="secondary">رجوع</button></div>`);
  $('oil-cancel').onclick=closeSheet;
  $('oil-confirm').onclick=()=>{
    const at=Date.now();
    const marker={at,used:oilUsed(at),limit:state.oil.limit,prior:state.oil.prior,priorBaseline:state.oil.baseline,priorSince:state.oil.since,oilFilter:$('change-oil-filter').checked,dieselFilter:$('change-diesel-filter').checked,note:$('change-oil-note').value.trim().slice(0,1000)};
    if(!saveState({...state,oil:{...state.oil,prior:0,baseline:null,quiet:false,since:dateKey(new Date(at)),history:[marker,...state.oil.history]}})){
      closeSheet();toast('مقدرتش أسجل تغيير الزيت. جرّب تاني.');return;
    }
    closeSheet();renderOil();toast('تم تسجيل تغيير الزيت.');
  };
}
function saveOilHistory(oil,message) {
  if(!saveState({...state,oil})){closeSheet();toast('الحفظ ما تمش. جرّب تاني.');return;}
  closeSheet();renderOil();toast(message);
}
function editOilChange(record) {
  const d=new Date(record.at);
  openSheet('تعديل تغيير الزيت',`<form id="oil-edit-form" novalidate><div class="oil-edit-when"><label class="field-label">التاريخ<input class="field" id="edit-oil-date" type="date" min="1900-01-01" max="${dateKey()}" required></label><label class="field-label">الوقت<input class="field" id="edit-oil-time" type="time" required></label></div><fieldset class="oil-filters"><legend class="field-label">الفلاتر</legend><div><label><input id="edit-oil-filter" type="checkbox"> فلتر زيت</label><label><input id="edit-diesel-filter" type="checkbox"> فلتر جاز</label></div></fieldset><label class="field-label" for="edit-oil-note">ملاحظة (اختياري)</label><textarea id="edit-oil-note" class="note-input oil-note-input" dir="auto" rows="2" maxlength="1000"></textarea><p class="message error" id="edit-oil-error" role="alert" hidden></p><button class="primary" type="submit">مراجعة التعديل</button><button type="button" class="secondary danger-text" id="edit-oil-delete">حذف تغيير الزيت</button><button type="button" class="secondary" id="edit-oil-cancel">رجوع</button></form>`);
  $('edit-oil-cancel').onclick=closeSheet;
  $('edit-oil-delete').onclick=()=>deleteOilChange(record);
  $('edit-oil-date').value=dateKey(d);$('edit-oil-time').value=`${pad(d.getHours())}:${pad(d.getMinutes())}`;
  $('edit-oil-filter').checked=record.oilFilter===true;$('edit-diesel-filter').checked=record.dieselFilter===true;
  $('edit-oil-note').value=record.note||'';
  $('oil-edit-form').onsubmit=e=>{
    e.preventDefault();const date=$('edit-oil-date').value,time=$('edit-oil-time').value;
    const changed=date!==dateKey(d)||time!==`${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const at=changed?Date.parse(`${date}T${time}:00`):record.at;
    if(!validDate(date)||!/^\d\d:\d\d$/.test(time)||!Number.isFinite(at)||at>Date.now()){
      $('edit-oil-error').textContent='اختار تاريخ ووقت صحيحين، مش في المستقبل.';$('edit-oil-error').hidden=false;return;
    }
    const updated={...record,at,oilFilter:$('edit-oil-filter').checked,dieselFilter:$('edit-diesel-filter').checked,note:$('edit-oil-note').value.trim().slice(0,1000)};
    openSheet('تأكيد تعديل تغيير الزيت',`<p class="sheet-copy">${dateFmt.format(new Date(at))} · <bdi>${clockFormat.format(new Date(at))}</bdi>. ${changed?'تغيير الموعد ممكن يغيّر عداد الزيت الحالي.':''}</p><button type="button" id="confirm-edit-oil" class="primary">تأكيد التعديل</button><button type="button" id="cancel-edit-oil" class="secondary">إلغاء</button>`);
    $('cancel-edit-oil').onclick=closeSheet;
    $('confirm-edit-oil').onclick=()=>{
      const latest=state.oil.history[0]===record;
      const since=state.oil.since&&latest?dateKey(new Date(at)):state.oil.since;
      saveOilHistory({...state.oil,since,history:state.oil.history.map(o=>o===record?updated:o).sort((a,b)=>b.at-a.at)},'تم تعديل تغيير الزيت.');
    };
  };
}
function deleteOilChange(record) {
  openSheet('تحذف تغيير الزيت؟',`<p class="sheet-copy">${dateFmt.format(new Date(record.at))} · <bdi>${clockFormat.format(new Date(record.at))}</bdi>. حذف آخر تغيير ممكن يغيّر عداد الزيت الحالي.</p><button type="button" id="keep-oil" class="secondary">رجوع من غير حذف</button><button type="button" id="delete-oil" class="primary danger-btn">حذف تغيير الزيت</button>`);
  $('keep-oil').onclick=closeSheet;
  $('delete-oil').onclick=()=>{
    const history=state.oil.history.filter(o=>o!==record);
    const latest=state.oil.history[0]===record;
    const restore=latest&&history.length>0&&validSeq(record.priorBaseline)&&state.oil.baseline===null;
    const cycle=!history.length?{prior:0,baseline:null}:restore?{prior:record.prior||0,baseline:record.priorBaseline}:{};
    let since=state.oil.since;
    if(state.oil.since&&latest){
      if(Object.hasOwn(record,'priorSince')) since=validDate(record.priorSince)?record.priorSince:null;
      else since=history.length?dateKey(new Date(history[0].at)):null;
    }
    saveOilHistory({...state.oil,...cycle,since,history},'اتحذف تغيير الزيت.');
  };
}
/* نصوص خانة الزيت لكل يوم — هي اللي بتتصدّر مع الشيت وبتظهر في السجل */
function dayTexts(){
  const out={}, rep=reportOf();
  for(const key of Object.keys(rep.months||{})){
    const days=(rep.months[key]&&rep.months[key].days)||{};
    for(const dk of Object.keys(days)){ const v=days[dk]&&days[dk].oil; if(typeof v==='string'&&v.trim()) out[dk]=v; }
  }
  return out;
}
function workbook(rows,notes={}) {
  const wb=XLSX.utils.book_new();
  wb.Workbook={Views:[{RTL:true}]};
  const dateSerial = s => Math.round((Date.parse(s+'T00:00:00Z')-Date.UTC(1899,11,30))/864e5) - (s<'1900-03-01'?1:0);
  const nCell=(v,z)=>({t:'n',v,z});
  const dateCell=s=>nCell(dateSerial(s),'yyyy-mm-dd');
  const timeCell=n=>nCell(n/1440,'hh:mm');
  const durCell=n=>nCell(n/1440,'[h]:mm');
  function add(name,table,widths){
    const sheet=XLSX.utils.aoa_to_sheet(table);sheet['!cols']=widths.map(wch=>({wch}));
    XLSX.utils.book_append_sheet(wb,sheet,name);
  }
  const ordered=[...rows].sort(sortRows);
  add('الورديات',[
    ['تاريخ بداية الوردية','الوردية','وقت العمل','وقت رجوع اللودر','تاريخ الرجوع','المدة (ساعة:دقيقة)'],
    ...ordered.map(r=>{
      const endDate=fromDate(r.date);if(r.end<r.start)endDate.setDate(endDate.getDate()+1);
      return [dateCell(r.date),shiftLabel(r.shift),timeCell(r.start),timeCell(r.end),dateCell(dateKey(endDate)),durCell(mins(r))];
    })
  ],[25,13,15,20,17,24]);
  const daily=new Map(groupBy(ordered,r=>r.date));
  for(const d of Object.keys(notes)) if(!daily.has(d))daily.set(d,[]);
  add('إجمالي الأيام', [['التاريخ','عدد الورديات','المدة (ساعة:دقيقة)','ملاحظة اليوم'],...[...daily].sort(([a],[b])=>a.localeCompare(b)).map(([d,list])=>[dateCell(d),list.length,durCell(sum(list)),{t:'s',v:notes[d]||''}])],[16,17,24,48]);
  add('إجمالي الشهور', [['الشهر','عدد الورديات','المدة (ساعة:دقيقة)'],...groupBy(ordered,r=>r.date.slice(0,7)).map(([m,list])=>[nCell(dateSerial(`${m}-01`),'yyyy-mm'),list.length,durCell(sum(list))]),[],['الإجمالي',ordered.length,durCell(sum(ordered))]],[17,17,24]);
  return wb;
}
function exportFailed(){toast('مقدرتش أحفظ الملف في التنزيلات. جرّب تاني.');}
/* كل تصدير بيكتب ملف جديد باسم فيه تاريخ النهاردة؛ والعداد (٢) (٣) بيتحط في الأندرويد
   لو الاسم موجود — التطبيق ما بيمسحش ولا بيعيد كتابة أي ملف اتصدّر قبل كده. */
function exportFileName(base,ext){ return `${base} ${dateKey()}.${ext}`; }
/* الاسم الافتراضي لملف الشيت: «ساعات اللودر» والسنة من تاريخ الموبايل */
let exportYearHint=null;
function exportNameDefault(){ return exportNameDefaultFor(Number.isInteger(exportYearHint)?exportYearHint:new Date().getFullYear()); }
function exportNameDefaultFor(y){ return `ساعات اللودر ${y}`; }
/* اسم الملف زي ما المستخدم كتبه: بنشيل الحروف اللي مش مسموحة، ونضيف .xlsx لو ناقصة */
function cleanExportName(raw){
  let v=String(raw==null?'':raw).replace(/[^\p{L}\p{N} ._()\-]/gu,' ').replace(/\s+/g,' ').trim();
  if(!v) v=exportNameDefault();
  if(!/\.xlsx$/i.test(v)) v=v.replace(/\.+$/,'')+'.xlsx';
  if(v.length>72) v=v.slice(0,68).replace(/[ .]+$/,'')+'.xlsx';
  return v;
}
/* شيت صغير: اسم الملف قبل الحفظ، مليان بالاسم الافتراضي */
function askExportName(year){
  const yr=Number.isInteger(year)?year:exportYearOfKey(R.month||month||dateKey());
  exportYearHint=yr;
  const def=exportNameDefault();
  openSheet('حفظ ملف إكسل',`<label class="field-label" for="export-name">اسم الملف</label><div class="field"><input id="export-name" type="text" dir="auto" value="${escHtml(def)}" maxlength="60" autocomplete="off" aria-describedby="export-name-help"></div><p class="sheet-copy" id="export-name-help">هيتحفظ في التنزيلات. لو الاسم موجود قبل كده بيتحط جنبه (٢) من غير ما يتمسح القديم. لو سيبت الخانة فاضية هستخدم «${escHtml(def)}».</p><button type="button" class="primary" id="export-name-go">حفظ</button><button type="button" class="secondary" id="export-name-cancel">رجوع</button>`);
  $('export-name-cancel').onclick=closeSheet;
  const go=()=>{ const name=cleanExportName($('export-name').value); closeSheet(); exportResult(runExport(name,yr)); };
  $('export-name-go').onclick=go;
  const inp=$('export-name');
  if(inp){ inp.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); go(); } }; inp.focus(); inp.select&&inp.select(); }
}
/* الوقت في شيطه مكتوب ١٢ ساعة: المسائي ٥:٠٠ م = 5.0 و٤:٣٠ = 4.3، والصباحي زي ما هو */
function hmSheet(m){
  let h=Math.floor(m/60), mm=m%60;
  if(h>12) h-=12;
  if(h===0) h=12;
  /* الدقايق زي ما هي في شيطه: ٤:٣٠ = 4.3 (و٤:٥٠ = 4.5)، عشان ما يحصلش لبس بين النص ساعة والخمسين */
  return Math.round((h+mm/100)*100)/100;
}
/* كل خلية في شيتاته اللي التطبيق بيحدّثها — والباقي بيفضل زي ما هو */
function exportYearOfKey(key){ return +String(key).slice(0,4); }
/* سنة ملف الشركة اللي التطبيق شغال على نسخته */
function sourceFileYear(){
  const rep=reportOf();
  if(validLabelYear(rep.fileYear)) return rep.fileYear;
  const keys=monthKeys();
  return keys.length?exportYearOfKey(keys[0]):new Date().getFullYear();
}
function yearsInData(){
  const set=new Set(monthKeys().map(exportYearOfKey));
  return [...set].sort((a,b)=>a-b);
}
/* بنكتب الخانات اللي التطبيق عنده قيمة ليها بس. أي خانة تانية في الملف بتفضل زي ما هي:
   صفر أو نص أو معادلة أو ملاحظة كتبها بنفسه مش بتتمسح. */
function exportSourceUpdates(year){
  const rep=reportOf(), out={};
  const only=Number.isInteger(year)?year:null;
  for(const key of monthKeys()){
    if(only!==null&&exportYearOfKey(key)!==only) continue;
    const m=rep.months[key];
    if(!m||typeof m.sheet!=='number') continue;
    const name=SHEET_NAMES[m.sheet];
    if(!name) continue;
    const cells={};
    const put=(ref,kind,val)=>{
      if(val===null||val===undefined||val==='') return;
      cells[ref]=[kind,String(val)];
    };
    let hoursChanged=false;
    monthDays(key).forEach((dk,i)=>{
      const row=i+3, rec=dayRecord(key,dk)||{}, pm=shiftRow(dk,'pm'), am=shiftRow(dk,'am'), src=rec.src||{};
      const samePair=(cur,was)=>Boolean(cur&&was&&cur[0]===was[0]&&cur[1]===was[1]);
      const sameNum=(cur,was)=>(cur===null||cur===undefined)?(was===null||was===undefined):(typeof was==='number'&&Math.abs(cur-was)<0.0001);
      const sameText=(cur,was)=>String(cur||'').trim()===String(was||'').trim();
      const pmCur=pm?[pm.start,pm.end]:null, amCur=am?[am.start,am.end]:null;
      if(!samePair(pmCur,src.pm)){
        put('B'+row,'n',pm?hmSheet(pm.end):null);
        put('C'+row,'n',pm?hmSheet(pm.start):null);
      }
      if(!samePair(amCur,src.am)){
        put('D'+row,'n',am?hmSheet(am.end):null);
        put('E'+row,'n',am?hmSheet(am.start):null);
      }
      const fCur=fCellText(rec);
      if(!sameText(fCur,src.oil)) put('F'+row,'s',fCur||null);
      if(!sameText(rec.area,src.area)) put('G'+row,'s',rec.area||null);
      const shifts=state.rows.filter(r=>r.date===dk);
      const hv=typeof rec.hours==='number'?encHours(Math.round(rec.hours*60)):(shifts.length?encHours(shiftsUnionMins(shifts)):null);
      if(!sameNum(hv,src.hours)){ if(hv!==null&&hv!==undefined){ put('H'+row,'n',hv); hoursChanged=true; } }
      const outM=dayOut(dk).total;
      const outCur=outM>0?outM:null;
      if(!sameNum(outCur,src.out)) put('J'+row,'n',outCur);
      const inCur=typeof rec.in==='number'?rec.in:null;
      if(!sameNum(inCur,src.in)) put('K'+row,'n',inCur);
    });
    if(typeof m.opening==='number'&&m.opening!==m.openingSrc) put('L3','n',m.opening);
    /* الإجمالي والسولار لكل ساعة بيتكتبوا قيم جاهزة: جمع خانات ساعات ودقايق
       (4.04 + 5.5 + ...) مش بيطلع إجمالي صحيح، وقسمة السولار على الإجمالي
       لازم تكون على الساعات العشرية الحقيقية. */
    const tot=monthTotals(key), totMins=Math.round(tot.hours*60);
    /* الإجمالي وسولار/ساعة بيتكتبوا أرقام جاهزة بس لما رقم ساعات اتغيّر في الشهر ده،
       عشان معادلاته في الشيت (SUM و J36/H36) تفضل شغالة لو التصدير ما غيّرش ساعات. */
    if(hoursChanged&&totMins>0){
      put('H36','n',encHours(totMins));
      put('D39','n',Math.round(((tot.out-monthOther(key))/(totMins/60))*100)/100);
    }
    if(Object.keys(cells).length) out[name]=cells;
  }
  return out;
}
/* بنحفظ في التنزيلات العامة بس. بيرجع {name,folder} أو null لو الحفظ فشل */
function saveFilePublic(b64,name,mime){
  if(!(bridge&&typeof bridge.saveExport==='function')) return null;
  const raw=bridge.saveExport(b64,name,mime);
  if(!raw) return null;
  try { const o=JSON.parse(raw); return {name:o.name||name,folder:o.folder||'التنزيلات'}; }
  catch(_) { return {name:name,folder:'التنزيلات'}; }
}
function exportRows(rows,notes){
  if(!rows.length && !Object.keys(notes).length)return;
  try {
    const wb=workbook(rows,notes);
    const name=exportFileName('ساعات العمل','xlsx');
    const b64=XLSX.write(wb,{bookType:'xlsx',type:'base64',compression:true});
    const saved=saveFilePublic(b64,name,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    if(saved) toast('اتحفظ في التنزيلات: \u2068'+saved.name+'\u2069');
    else if(!bridge) XLSX.writeFile(wb,name,{compression:true});
    else exportFailed();
  } catch (_) { exportFailed(); }
}
function exportDialog(){
  const rows=state.rows.filter(r=>r.date.startsWith(month));
  const notes=Object.fromEntries(Object.entries(dayTexts()).filter(([d])=>d.startsWith(month)));
  openSheet('تصدير Excel',`<p class="sheet-copy">اختار الورديات اللي عايزها في الملف.</p><button type="button" class="primary" id="export-month" ${rows.length||Object.keys(notes).length?'':'disabled'}>الشهر المحدد · ${monthName(month)}</button><button type="button" class="secondary" id="export-all">كل الورديات المحفوظة</button>`);
  $('export-month').onclick=()=>{closeSheet();exportRows(rows,notes);};
  $('export-all').onclick=()=>{closeSheet();exportRows(state.rows,dayTexts());};
}
function commitRows(rows, update, dayDz, dayPatch) {
  const keys=new Set(rows.map(rowKey));
  const before=new Map(state.rows.map(r=>[rowKey(r),r]));
  let seq=state.seq;
  const saved=rows.map(r=>{
    const existing=before.get(rowKey(r));
    return {...r,seq:existing ? (validSeq(existing.seq)?existing.seq:0) : ++seq};
  });
  if(!saveState({...state,seq,draft:null,rows:[...state.rows.filter(r=>!keys.has(rowKey(r))),...saved]})){
    setEntryError('الحفظ ما تمش. جرّب تاني.');return;
  }
  month=rows[0].date.slice(0,7); monthAuto=month;
  /* بنظبط ساعات اليوم وصرف الجاز والمنطقة قبل ما نرسم السجل، عشان الإجماليات تظهر صح على طول بعد الحفظ */
  if(dayDz!==undefined) setDayDiesel(rows[0].date,dayDz,'shift');
  if(dayPatch&&dayPatch.area) updateDayField(rows[0].date,{area:dayPatch.area});
  for(const r of rows) if(r.date===draftDate) draftByShift[r.shift]=blankTimes();
  const partial=['am','pm'].find(s=>validTime(draftByShift[s].start)||validTime(draftByShift[s].end));
  const next=partial || (rows.length===1 && rows[0].shift==='am' ? 'pm':'am');
  resetEntry(draftDate,next);show('log');
  maybeYearNotice(rows[0].date);
  toast(update?'تم حفظ التعديل.':rows.length===2?'تم حفظ الورديتين.':'اتحفظت وردية '+shiftLabel(rows[0].shift)+'.');
}
$('entry-form').addEventListener('submit',e=>{
  e.preventDefault();const d=$('work-date').value;
  if(!validDate(d))return;
  const equalTime=r=>r&&r.start===r.end;
  const rows=editing
    ? (isComplete(times)?[{date:d,shift:selectedShift(),start:times.start,end:times.end}]:[])
    : readyForDay().map(shift=>({date:d,shift,start:draftByShift[shift].start,end:draftByShift[shift].end}));
  const sameOnes=rows.filter(equalTime);
  const dayDz=dieselTouched?(typeof times.diesel==='number'?times.diesel:null):undefined;
  if(sameOnes.length){ setEntryError('وقت العمل ووقت الرجوع زي بعض. عدّل واحد منهم.'); return; }
  const shiftKey=r=>`${r.start}-${r.end}`;
  const timesChanged=rows.some(r=>entryDay.loadedTimes[r.shift]!==shiftKey(r));
  const areaSel=document.querySelector('[name=area]:checked');
  const areaVal=areaSel?areaSel.value:'';
  const dayPatch={timesChanged,...(areaVal&&areaVal!==entryDay.loadedArea?{area:areaVal}:{})};
  /* صرف جاز اليوم لوحده: بيتحفظ من غير أي وردية */
  if(!rows.length){
    if(typeof dayDz==='number'){
      if(!setDayDiesel(d,dayDz,'day')){ setEntryError('الحفظ ما تمش. جرّب تاني.'); return; }
      renderLog(); renderMonth(); renderGas();
      toast(`تم حفظ صرف ${fmtNum(dayDz)} لتر يوم ${num(+d.slice(8,10))}.`);
      return;
    }
    return;
  }
  if(d==='9999-12-31'&&rows.some(r=>r.end<r.start)){setEntryError('اختار تاريخ يسمح إن الرجوع يكون في اليوم اللي بعده.');return;}
  const guarded=()=>{
    const warn=saveWarnings(dayShiftsWith(d,rows));
    if(warn.length){ warnSheet(warn,()=>commitRows(rows,Boolean(editing),dayDz,dayPatch)); return; }
    commitRows(rows,Boolean(editing),dayDz,dayPatch);
  };
  const alreadySaved=editing?[]:rows.filter(r=>state.rows.some(old=>rowKey(old)===rowKey(r))&&entryDay.prefilled[r.shift]!==true);
  if(alreadySaved.length){
    const which=alreadySaved.length===2?'الصباحي والمسائي':shiftLabel(alreadySaved[0].shift);
    openSheet('فيه ورديات متسجلة',`<p class="sheet-copy">التاريخ ده فيه وقت محفوظ لـ${which}. لو كمّلت، الوقت اللي دخلته هيحل محل الوقت المحفوظ.</p><button class="secondary" type="button" id="keep-saved">رجوع من غير تغيير</button><button class="primary" type="button" id="replace-saved">حفظ واستبدال الوقت القديم</button>`);
    $('keep-saved').onclick=closeSheet;
    $('replace-saved').onclick=()=>{closeSheet();guarded();};
    return;
  }
  guarded();
});
function confirmDelete(row) {
  const fromEdit=Boolean(editing);
  openSheet('تحذف الوردية؟',`<p class="sheet-copy">وردية ${shiftLabel(row.shift)}، ${dateFmt.format(fromDate(row.date))} (${duration(mins(row))}). لو حذفتها، الإجماليات هتتحدث فورًا.</p><button id="keep" type="button" class="secondary">خليها</button><button id="do-delete" type="button" class="primary danger-btn">حذف الوردية</button>`);
  $('keep').onclick=closeSheet;
  $('do-delete').onclick=()=>{
    closeSheet();
    if(saveState({...state,rows:state.rows.filter(r=>rowKey(r)!==rowKey(row))})){
      if(fromEdit){resetEntry();show('log');}else {renderLog();renderOil();}
      toast('اتحذفت الوردية.');
    }else toast('مقدرتش أحذف الوردية. جرّب تاني.');
  };
}
$('delete-entry').onclick=()=>{const row=state.rows.find(r=>rowKey(r)===editing);if(row)confirmDelete(row);};
$('pick-start').onclick=()=>pickTime('start');$('pick-end').onclick=()=>pickTime('end');
if($('diesel')) $('diesel').addEventListener('input',()=>{
  dieselTouched=true; entryDirty=true;
  const raw=latin($('diesel').value);
  if(!raw){ times.diesel=null; draftByShift.am.diesel=null; draftByShift.pm.diesel=null; persistDraft(); setEntryError(); return; }
  const n=Number(raw);
  if(!isFinite(n)||n<0){ setEntryError('صرف الجاز رقم بس، ومش بالسالب.'); return; }
  setEntryError(); times.diesel=n; draftByShift.am.diesel=n; draftByShift.pm.diesel=n; persistDraft();
});
$('cancel-edit').onclick=()=>{resetEntry();show('log');};
$('tab-month').onclick=()=>show('month');$('tab-entry').onclick=()=>show('entry');$('tab-log').onclick=()=>show('log');$('tab-oil').onclick=()=>show('oil');if($('tab-gas'))$('tab-gas').onclick=()=>show('gas');$('oil-change').onclick=logOilChange;if($('oil-add-note'))$('oil-add-note').onclick=addOilNote;$('oil-edit-prior').onclick=editOilPrior;$('oil-edit-since').onclick=editOilSince;
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;try{rollFormToToday();followTodayMonth();}catch(_){}renderOil();scheduleMidnight();});
window.addEventListener('focus',()=>{try{rollFormToToday();followTodayMonth();}catch(_){}scheduleMidnight();});
setInterval(()=>{if(!document.hidden)renderOil();},60000);
function onEntryDateChange() {
  if (editing) return;
  const picked=$('work-date').value;
  // Transient empty input while the picker is being edited is not a new date.
  if (validDate(picked)) {
    const sameDate=picked===draftDate;
    draftsFor(picked);
    if(!sameDate||(!draftRestored&&!isComplete(draftByShift[selectedShift()]))) loadEntryDay(picked);
    times=draftByShift[selectedShift()];
    entryDirty=true;
    persistDraft();
  }
  setEntryError(); refreshEntry();
}
if($('entry-today')) $('entry-today').onclick=resetToToday;
document.querySelectorAll('[name=area]').forEach(el=>el.addEventListener('change',()=>{
  if(!el.checked) return;
  entryDay.area=el.value; entryDirty=true;
  saveState({...state,lastArea:el.value});
}));
$('work-date').addEventListener('input',onEntryDateChange);
$('work-date').addEventListener('change',onEntryDateChange);
document.querySelectorAll('[name=shift]').forEach(el=>el.addEventListener('change',()=>{
  if (!editing && el.checked) {fillShiftFromSaved($('work-date').value,el.value);times=draftByShift[el.value];setEntryError();refreshEntry();persistDraft();}
}));
$('month-input').onchange=()=>{const v=$('month-input').value;
  if(!validMonth(v)) return;
  const keys=monthKeys();
  if(keys.includes(v)){ month=v; monthAuto=null; renderLog(); return; }
  $('month-input').value=month;
  if(!keys.length){ toast('لسه مفيش شيت مستورد. استورد ملف الشيت من تاب الشهر.'); return; }
  toast('الشهر ده مش في شيت الشركة. الشهور اللي في الشيت من '+monthName(keys[0])+' لحد '+monthName(keys[keys.length-1])+'.');
};
$('prev-month').onclick=()=>changeMonth(-1);$('next-month').onclick=()=>changeMonth(1);
$('settings').onclick=settings;$('export').onclick=exportDialog;if($('save-share'))$('save-share').onclick=shareCurrent;
const onSchemeChange=()=>{ applyTheme(); applyAccent(); };
if(dark.addEventListener)dark.addEventListener('change',onSchemeChange);else dark.addListener(onSchemeChange);
if($('theme-btn')) $('theme-btn').onclick=()=>{
  const cur=THEMES.includes(state.theme)?state.theme:'auto';
  const next=THEMES[(THEMES.indexOf(cur)+1)%THEMES.length];
  if(!saveState({...state,theme:next})){ toast('الحفظ ما تمش. جرّب تاني.'); return; }
  applyTheme(); applyAccent();
  toast('المظهر: '+THEME_LABEL[next]);
};
/* ================= v3: تقرير الشهر ================= */
const R = {month:null};
const SHEET_NAMES = REPORT_LAYOUT.sheets.map(s=>s.name);
function reportOf(){ return (state&&state.report)||{months:{},order:[]}; }
function monthName(key){
  if(!validMonth(key)) return '';
  const rec=monthRecord(key)||{};
  const stored=typeof rec.name==='string'?rec.name.trim():'';
  if(stored) return stored;
  const idx=typeof rec.sheet==='number'?rec.sheet:Math.max(0,Math.min(11,(+String(key).slice(5,7))-1));
  const nm=String((SHEET_NAMES&&SHEET_NAMES[idx])||'').trim();
  return nm || monthOnlyFmt.format(fromDate(`${key}-01`));
}
function monthTitle(key){ return monthName(key); }
function validLabelYear(y){ const n=Number(y); return Number.isInteger(n)&&n>=1990&&n<=2099; }
/* السنة اللي بتتكتب جنب اسم الشهر: سنة صريحة في الشيت لو موجودة، وإلا سنة تواريخ التاب نفسه */
function monthYear(key){
  const rec=monthRecord(key);
  if(rec&&validLabelYear(rec.labelYear)) return rec.labelYear;
  return validMonth(key)?+key.slice(0,4):new Date().getFullYear();
}
function monthTitleWithYear(key){
  const name=monthName(key), y=monthYear(key);
  /* لو اسم التاب نفسه فيه السنة خلاص، ما نكررهاش */
  const plain=latin(name);
  if(new RegExp('(^|[^0-9])'+y+'([^0-9]|$)').test(plain)) return name;
  return `${name} ${num(y)}`;
}
function monthKeys(){ const r=reportOf(); return r.order.length?r.order.filter(k=>r.months[k]):Object.keys(r.months).sort(); }
function latin(s){ return String(s==null?'':s).replace(/[٠-٩۰-۹]/g,d=>String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d)%10)).replace(/[٫\u066B]/g,'.').replace(/[٬\u066C]/g,'').replace(/[,،]/g,'.').replace(/[\u200e\u200f\u061c]/g,'').trim(); }
function fmtNum(v){ if(v===null||v===undefined||v==='') return ''; const n=Number(v); if(!isFinite(n)) return ''; return num(Math.round(n*100)/100); }
function numOrNull(v){ if(v===null||v===undefined||v==='') return null; const n=typeof v==='number'?v:parseFloat(latin(v)); return isFinite(n)?n:null; }
function txtOrEmpty(v){ return typeof v==='string'?v.trim():''; }
/* نص خانة الزيت (F) بيتحفظ زي ما هو بالمسافات والتابات والسطور، عشان يرجع للشيت بنفس الشكل */
function txtRaw(v){ if(typeof v!=='string') return ''; return v.trim()?v:''; }

/* ---- تحويل بين صيغة الشيت (٥.٣ = ٥:٣٠) والدقايق ---- */
const sheetHM = v => {
  const n=numOrNull(v); if(n===null||n<=0) return null;
  const h=Math.floor(n), f=Math.round((n-h)*1000)/1000;
  const m = f===0 ? 0 : (Math.abs(f-0.5)<1e-9 ? 30 : Math.round(f*100));
  if(h>12||m>59) return null;
  return {h,m};
};
function pairAM(from,to){ const f=sheetHM(from), t=sheetHM(to); if(!f||!t) return null;
  const s=f.h*60+f.m, e=(t.h<f.h?t.h+12:t.h)*60+t.m; return {start:s%1440,end:e%1440}; }
function pairPM(from,to){ const f=sheetHM(from), t=sheetHM(to); if(!f||!t) return null;
  const s=((f.h%12)+12)*60+f.m, e=(t.h>f.h?t.h+12:t.h)*60+t.m; return {start:s%1440,end:e%1440}; }
const encSheet = m => {
  const h=(Math.floor(m/60)%12)||12, mm=m%60;
  if(mm===0) return h;
  if(mm===30) return Math.round((h+0.5)*100)/100;
  return Math.round((h+mm/100)*100)/100;
};
/* ساعات اليوم في الشيت بتتكتب بالدقايق زي ما هي: ٤ ساعات و٤ دقايق = 4.04،
   ونص الساعة بتبقى 0.5 (يعني ٤:٣٠ = 4.5)، والساعة الكاملة تفضل رقم صحيح. */
function encHours(mins){
  const m=Math.max(0,Math.round(mins)), h=Math.floor(m/60), mm=m%60;
  if(mm===0) return h;
  if(mm===30) return h+0.5;
  return Math.round((h+mm/100)*100)/100;
}
/* تاريخ اليوم في عمود A نص موحّد زي ملف ٢٠٢٧: 01-Jan … 31-Jan، من غير أي تواريخ حقيقية */
const SHEET_MONTH_ABBR=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function sheetDayText(mo,day){ return `${day<10?'0':''}${day}-${SHEET_MONTH_ABBR[mo-1]||''}`; }
/* العكس: من صيغة الشيت (4.04 / 4.5 / 6) للدقايق */
function hoursToMins(v){
  const n=Number(v);
  if(!isFinite(n)||n<0) return null;
  const h=Math.floor(n+1e-9), f=Math.round((n-h)*1000)/1000;
  const mm = f===0 ? 0 : (Math.abs(f-0.5)<1e-9 ? 30 : Math.round(f*100));
  if(mm>59) return null;
  return h*60+mm;
}
const cellDate = v => v instanceof Date ? v : (typeof v==='number' ? new Date(Date.UTC(1899,11,30)+v*864e5) : null);

/* ---- سنة التطبيق: الشهور جوه التطبيق بتتظبط على سنة واحدة وقت الاستيراد ---- */
function dominantYearOf(months){
  const tally={};
  for(const k of Object.keys(months||{})){
    const y=parseInt(String(k).slice(0,4),10); if(!isFinite(y)) continue;
    const days=Object.keys((months[k]&&months[k].days)||{}).length;
    tally[y]=(tally[y]||0)+days*10+1;
  }
  let best=null,bestN=-1;
  for(const y of Object.keys(tally)){ const n=tally[y], yy=+y; if(n>bestN||(n===bestN&&yy>best)){ best=yy; bestN=n; } }
  return best;
}
/* بتعيد بناء الشهور والورديات على سنة واحدة، من غير ما تلمس ملف الشيت الأصلي */
function shiftYearDates(report,rows,year){
  const months={},order=[];
  for(const k of Object.keys((report&&report.months)||{})){
    const m=report.months[k]||{}; const nk=`${year}-${String(k).slice(5,7)}`;
    const days={};
    for(const dk of Object.keys(m.days||{})) days[`${year}-${String(dk).slice(5,10)}`]=m.days[dk];
    if(months[nk]) Object.assign(months[nk].days,days);
    else { months[nk]={...m,days}; order.push(nk); }
  }
  order.sort();
  const newRows=(rows||[]).map(r=>(r&&validDate(r.date))?{...r,date:`${year}-${String(r.date).slice(5,10)}`}:r);
  return {months,order,rows:newRows};
}
/* ---- الاستيراد ---- */
function importWorkbook(b64){
  let wb;
  try { wb = XLSX.read(b64,{type:'base64',cellDates:true}); } catch(_) { return {ok:false,reason:'read'}; }
  if(!wb || !Array.isArray(wb.SheetNames) || !wb.SheetNames.length) return {ok:false,reason:'read'};
  const months={}, order=[], newRows=new Map(), yearConflicts=[];
  let dayCount=0, monthsWithData=0;
  const titleYear=explicitYearOf((wb.Props&&wb.Props.Title)||'',null);
  wb.SheetNames.slice(0,12).forEach((name,idx)=>{
    const ws=wb.Sheets[name]; if(!ws) return;
    const start=sheetStartOf(ws,name,titleYear); if(!start) return;
    /* سنة صريحة في التاب: في اسم الشيت أو في خانة عنوان جنب اسم الشهر */
    const explicitYear=start.explicitYear;
    if(explicitYear&&explicitYear!==start.y) yearConflicts.push({name:txtOrEmpty(name),explicit:explicitYear,dates:start.y});
    const key=`${start.y}-${pad(start.mo)}`;
    if(!months[key]){ months[key]={sheet:idx,name:txtOrEmpty(name).slice(0,60),opening:null,days:{},summary:{}}; if(explicitYear) months[key].labelYear=explicitYear; order.push(key); }
    const m=months[key];
    for(let d=0;d<31;d++){
      const dt=new Date(start.y,start.mo-1,1+d), r=3+d;
      if(dt.getMonth()!==start.mo-1) continue;
      const get=c=>ws[c+r]?ws[c+r].v:undefined;
      const pm=pairPM(get('C'),get('B')), am=pairAM(get('E'),get('D'));
      const oilRaw=txtRaw(get('F')), area=txtOrEmpty(get('G'));
      const oilSplit=splitOtherFromNote(oilRaw), oilText=oilSplit.oil;
      /* خانات فيها صفر مكتوب في ملفه: بتتكتب صفر في التصدير مش فاضية */
      const zeroCols=[];
      for(const [col,v] of [['B',get('B')],['C',get('C')],['D',get('D')],['E',get('E')],['H',get('H')],['J',get('J')],['K',get('K')]]){
        if(typeof v==='number'&&v===0) zeroCols.push(col);
      }
      const hoursRaw=numOrNull(get('H')), out=numOrNull(get('J')), inc=numOrNull(get('K'));
      /* H مكتوبة ساعات ودقايق (٤.٠٤ = ٤ ساعات و٤ دقايق) */
      const hoursMins=hoursRaw===null?null:hoursToMins(hoursRaw);
      const hours=hoursMins===null?null:Math.round((hoursMins/60)*100)/100;
      if(d===0){ const op=numOrNull(get('L')); if(op!==null){ m.opening=op; m.openingSrc=op; } }
      if(!pm&&!am&&!oilText&&!area&&!oilSplit.others.length&&!zeroCols.length&&hours===null&&out===null&&inc===null) continue;
      const dk=dateKey(dt);
      m.days[dk]={area,oil:oilText,hours,out,in:inc,...(inc!==null?{inSrc:'sheet'}:{}),...(oilSplit.others.length?{others:oilSplit.others}:{}),...(zeroCols.length?{zeros:zeroCols}:{})};
      /* بصمة اللي كان في الملف: التصدير بيكتب الخانات اللي اتغيرت بس */
      const src={};
      if(pm) src.pm=[pm.start,pm.end];
      if(am) src.am=[am.start,am.end];
      if(hoursRaw!==null) src.hours=hoursRaw;
      if(out!==null) src.out=out;
      if(inc!==null) src.in=inc;
      const areaRaw=txtRaw(get('G'));
      if(areaRaw) src.area=areaRaw;
      if(oilRaw) src.oil=oilRaw;
      if(oilSplit.others.length) src.others=oilSplit.others.length;
      if(Object.keys(src).length) m.days[dk].src=src;
      dayCount++;
      if(pm) newRows.set(dk+'/pm',{date:dk,shift:'pm',start:pm.start,end:pm.end});
      if(am) newRows.set(dk+'/am',{date:dk,shift:'am',start:am.start,end:am.end});
    }
    const g=c=>numOrNull(ws[c]&&ws[c].v);
    m.summary={contractor:g('J37'),company:g('J38'),oilChange:g('J39'),diesel:g('J40'),companyDue:g('J41'),hours:g('H36'),spent:g('J36')};
    /* معادلات ملخص الشهر اللي هو كاتبها بنفسه بنحفظها عشان تفضل شغالة في التصدير */
    const sumF={}, sumV={};
    for(const ref of ['J34','J36','J37','J38','J39','J40','J41','J42','J43']){
      const cell=ws[ref]; if(!cell) continue;
      if(typeof cell.f==='string'&&cell.f.trim()) sumF[ref]=cell.f.trim();
      const cv=numOrNull(cell.v); if(cv!==null) sumV[ref]=cv;
    }
    if(Object.keys(sumF).length) m.sumF=sumF;
    if(Object.keys(sumV).length) m.sumV=sumV;
    if(Object.keys(m.days).length) monthsWithData++;
  });
  if(!order.length) return {ok:false,reason:'empty'};
  /* v9.20: ملف الشهور مفهوم بس مفيش فيه ولا يوم بيانات = القالب الفاضي (زي تصدير التطبيق ٢٠٢٧).
     ده استيراد عادي: التطبيق يبقى فاضي زي الملف بدل ما يترفض. الملف اللي مش مفهوم
     (ولا شيت شهر فيه) لسه بيترفض فوق بـ 'empty'. */
  const blank=dayCount===0;
  /* الاستيراد بيحلّ ورديات الملف محل اللي في التطبيق (مش بيضيف عليها)، عشان ما يفضلش يوم قديم مش في الملف */
  const rows=[...newRows.values()];
  let seq=0;
  for(const r of rows){ if(validSeq(r.seq)&&r.seq>seq) seq=r.seq; }
  for(const r of rows){ if(!validSeq(r.seq)||!r.seq) r.seq=++seq; }
  /* سنة الملف: السنة اللي تواريخه أغلبها فيها. الشهور جوه التطبيق بتتظبط عليها مرة واحدة */
  const fileYear=dominantYearOf(months)||new Date().getFullYear();
  const shifted=shiftYearDates({months},rows,fileYear);
  /* عداد الزيت: «الساعات السابقة» اللي كتبها المستخدم بتفضل، والورديات اللي جوه الملف ما بتتحسبش
     (الـ baseline بيبدأ من آخر seq في الملف). ولو مفيش ساعات سابقة ولا تاريخ في الشيت، العداد بيسكت. */
  const fileOilSince=null;
  const keepPrior=validPrior(state.oil.prior)?state.oil.prior:0;
  const nextOil={limit:validOilLimit(state.oil.limit)?state.oil.limit:70,prior:keepPrior,
    baseline:keepPrior>0?seq:null,since:fileOilSince,quiet:!(keepPrior>0||fileOilSince),history:[]};
  const next=normalizeState({...state,dieselIsOut:false,seq,rows:shifted.rows,oil:nextOil,draft:null,report:{months:shifted.months,order:shifted.order,importedAt:Date.now(),fileYear,yearNormalised:true}});
  if(!saveState(next)) return {ok:false,reason:'save'};
  const keysOut=shifted.order;
  const last=keysOut.filter(k=>Object.keys(shifted.months[k].days).length);
  R.month=last.length?last[last.length-1]:keysOut[keysOut.length-1];
  month=R.month;
  /* بنحتفظ بالملف اللي استورده عشان التصدير يكتب فيه هو، مش في ورقة من عندنا */
  try{ keyWrite('srcbook',b64); }catch(_){}
  return {ok:true,blank,months:keysOut.length,monthsWithData,days:dayCount,first:keysOut[0],last:keysOut[keysOut.length-1],fileYear,yearConflicts};
}
/* سنة مكتوبة صريحة في التاب: من اسم الشيت، أو من خانة في صف العنوان جنب اسم الشهر */
function explicitYearOf(sheetName,ws){
  const fromText=t=>{ const s=String(t==null?'':t); const m=s.match(/(?:^|[^0-9٠-٩])((?:19|20)\d{2})(?:[^0-9٠-٩]|$)/); if(m) return +latin(m[1]); const a=s.match(/[٠-٩]{4}/); return a?+latin(a[0]):null; };
  const y=fromText(sheetName);
  if(validLabelYear(y)) return y;
  if(!ws) return null;
  /* صف ١ و٢ بس: صفوف العنوان، ومش عمود التاريخ */
  for(const r of [1,2]) for(const c of ['B','C','D','E','F','G','H','I','J','K','L']){
    const cell=ws[c+r]; if(!cell) continue;
    const v=cell.v;
    if(typeof v==='number'&&validLabelYear(Math.round(v))&&Math.abs(v-Math.round(v))<0.0001) return Math.round(v);
    if(typeof v==='string'){ const s=v.trim(); if(/^(?:19|20)\d{2}$/.test(latin(s))||/^[٠-٩]{4}$/.test(s)){ const n=+latin(s); if(validLabelYear(n)) return n; } }
  }
  return null;
}
/* بداية الشيت: تاريخ حقيقي (ملف الشركة القديم) أو نص 01-Jan (تصدير التطبيق الجديد) */
function sheetDayMonthOf(v){
  if(v instanceof Date) return {day:v.getDate(),mo:v.getMonth()+1,y:v.getFullYear()};
  if(typeof v==='number'&&isFinite(v)){ const d=cellDate(v); return d?{day:d.getUTCDate(),mo:d.getUTCMonth()+1,y:d.getUTCFullYear()}:null; }
  const s=latin(String(v==null?'':v)).trim(); if(!s) return null;
  const en=/^(\d{1,2})\s*[-\/.]\s*([A-Za-z]{3})/.exec(s);
  if(en){ const i=SHEET_MONTH_ABBR.findIndex(a=>a.toLowerCase()===en[2].toLowerCase()); if(i>=0) return {day:+en[1],mo:i+1}; }
  const nm=/^(\d{1,2})\s*[-\/.]\s*(\d{1,2})(?:\s*[-\/.]\s*(\d{2,4}))?$/.exec(s);
  if(nm){ const yy=nm[3]?((+nm[3])<100?2000+(+nm[3]):+nm[3]):null; if(+nm[2]>=1&&+nm[2]<=12) return {day:+nm[1],mo:+nm[2],y:yy}; }
  const flat=s.replace(/[-\/.]/g,' ');
  const names=[['يناير'],['فبراير'],['مارس'],['ابريل','أبريل'],['مايو'],['يونيو'],['يوليو'],['اغسطس','أغسطس'],['سبتمبر'],['اكتوبر','أكتوبر'],['نوفمبر'],['ديسمبر']];
  for(let i=0;i<12;i++) for(const w of names[i]) if(flat.indexOf(w)>=0){ const d=/(\d{1,2})/.exec(flat); if(d) return {day:+d[1],mo:i+1}; }
  return null;
}
function sheetStartOf(ws,name,titleYear){
  const p=sheetDayMonthOf(ws&&ws['A3']?ws['A3'].v:undefined);
  if(!p) return null;
  const explicit=explicitYearOf(name,ws);
  let y=p.y;
  if(!y||!validLabelYear(y)) y=explicit||titleYear||sourceFileYear()||new Date().getFullYear();
  return {y,mo:p.mo,explicitYear:explicit||null};
}
let IMP_BUFFER=null;
function importBegin(){ IMP_BUFFER=''; }
function importChunk(s){ if(IMP_BUFFER===null) IMP_BUFFER=''; IMP_BUFFER+=s; }
function importChunkEnd(){ const b=IMP_BUFFER||''; IMP_BUFFER=null; filePicked(b); }
function importPicked(b64){
  const res=importWorkbook(b64);
  if(!res.ok){
    toast(res.reason==='empty'?'الملف مفيهوش شيتات مفهومة.':'مقدرتش اقرا الملف. جرّب تاني.');
    return;
  }
  renderMonth();
  if(typeof onImported==='function') onImported(res);
  afterSheetClose=()=>restartApp();
  const conflicts=(res.yearConflicts||[]).length
    ? `<p class="sheet-copy">خد بالك: ${(res.yearConflicts||[]).map(c=>`تاب «${escHtml(c.name)}» مكتوب فيه ${num(c.explicit)} وتواريخه ${num(c.dates)}`).join('، ')}.</p>`
    : '';
  /* v9.20: القالب الفاضي (زي تصدير ٢٠٢٧ من غير أي بيانات) بيستورد عادي والتطبيق يبقى فاضي */
  const sheetHead=res.blank?'تم استيراد القالب':'تم استيراد الملف';
  const sheetBody=res.blank
    ? `<p class="sheet-copy">الملف اللي اخترته قالب فاضي: ${num(res.months)} شهر من غير أي يوم فيه بيانات. اتقرأ عادي، والتطبيق بقى فاضي زي الملف بالظبط.</p>`
    : `<p class="sheet-copy">تم استيراد ${num(res.months)} شهر و${num(res.days)} يوم. الملف الأصلي زي ما هو، والتطبيق شغال على نسخته.</p>`;
  openSheet(sheetHead,`${sheetBody}${conflicts}<p class="sheet-copy">هيعيد التطبيق تشغيل نفسه دلوقتي عشان يفتح على بيانات الملف من غير أي حاجة قديمة.</p><button type="button" class="primary" id="import-restart">${res.blank?'ابدأ من قالب فاضي':'ابدأ من بيانات الملف'}</button>`);
  $('import-restart').onclick=closeSheet;
}
/* إعادة تشغيل التطبيق: الصفحة بتتبني من الأول من البيانات المحفوظة، وبعدها تفتح على السجل اليومي */
function restartApp(skipSave){
  try { localStorage.setItem('loader-open-log-once','1'); } catch(_) {}
  if(!skipSave){ try { saveState({...state,draft:null}); } catch(_) {} }
  /* إعادة التشغيل بتتعمل من ناحية الموبايل نفسها، عشان إعدادات الـ WebView ما تبلعش الطلب */
  try { if(bridge && typeof bridge.restart==='function'){ bridge.restart(); return; } } catch(_) {}
  try { location.reload(); return; } catch(_) {}
  location.href=location.href;
}
function importCancelled(){ toast('اتلغى الاستيراد.'); }
/* أول يوم في سنة جديدة: ننبّهه يحفظ ملف السنة اللي فاتت قبل ما يكمّل */
function maybeYearNotice(dk){
  try {
    const y=+String(dk).slice(0,4);
    if(!validLabelYear(y)) return;
    const rep=reportOf();
    const seen=(rep.yearNotices&&typeof rep.yearNotices==='object'&&!Array.isArray(rep.yearNotices))?rep.yearNotices:{};
    if(seen[y]===true) return;
    const older=yearsInData().filter(v=>v<y);
    if(!older.length) return;
    const prev=Math.max(...older);
    if(!saveState({...state,report:{...rep,yearNotices:{...seen,[y]:true}}})) return;
    openSheet(`سنة جديدة ${num(y)}`,`<p class="sheet-copy">سجّلت أول يوم في ${num(y)}. أرقام ${num(prev)} لسه محفوظة في التطبيق، وهي اللي بتتصدّر في ملف ${num(prev)}.</p><p class="sheet-copy">احفظ ملف ${num(prev)} دلوقتي قبل ما تكمّل. بعد كده تصدير ${num(y)} بيطلع في ملف لوحده، ومش بيلمس أرقام ${num(prev)} خالص.</p><button type="button" class="primary" id="year-save-prev">احفظ ملف ${num(prev)}</button><button type="button" class="secondary" id="year-continue">تمام، ابدأ ${num(y)}</button>`);
    $('year-continue').onclick=closeSheet;
    $('year-save-prev').onclick=()=>{ closeSheet(); askExportName(prev); };
  } catch(_) {}
}
function importFailed(why){ toast(why==='size'?'الملف كبير أوي.':'مقدرتش أقرا الملف. جرّب تاني.'); }
/* v8.6: نفس منتقي الملفات بيستخدمه تحديث ساعات اللودر من الشيت */
let pendingImportMode=null;
function pickFile(){
  if(bridge && typeof bridge.pickFile==='function'){ bridge.pickFile(); return; }
  if(bridge && typeof bridge.pickWorkbook==='function'){ bridge.pickWorkbook(); return; }
  const input=document.createElement('input'); input.type='file'; input.accept='.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  input.onchange=()=>{ const f=input.files&&input.files[0]; if(!f) return;
    const fr=new FileReader(); fr.onload=()=>{ const s=String(fr.result); filePicked(s.slice(s.indexOf(',')+1)); }; fr.readAsDataURL(f); };
  input.click();
}
const pickWorkbook=pickFile;
function hasData(){
  try {
    if(state.rows.length>0) return true;
    const keys=monthKeys();
    if(keys.length){
      const rep=reportOf();
      /* شيت اتولّد لوحده ولسه فاضي مايتعاملش كبيانات، عشان الاستيراد ما يسألش عن شيت فاضي */
      const autoEmpty=Boolean(rep.autoYear)&&keys.every(k=>{
        const m=rep.months[k]||{};
        return Object.keys(m.days||{}).length===0 && (m.opening===null||m.opening===undefined);
      });
      if(!autoEmpty) return true;
    }
    return Object.keys(dayTexts()).length>0;
  }
  catch(_) { return true; }
}
/* الاستيراد بيمسح اللي موجود، فبنسأل الأول */
function confirmImport(b64){
  if(!hasData()){ importPicked(b64); return; }
  openSheet('الاستيراد هيمسح البيانات الحالية',`<p class="sheet-copy">الاستيراد هيمسح البيانات اللي في التطبيق دلوقتي (الورديات، الملاحظات، الجاز، وبيانات الشهور) ويحلّها ببيانات الملف.</p><p class="sheet-copy">تحب نحفظ نسخة من اللي موجود الأول؟</p><button type="button" class="primary" id="import-save-first">احفظ الحالي الأول</button><button type="button" class="secondary" id="import-go">استيراد على طول</button><button type="button" class="secondary" id="import-cancel">إلغاء</button>`);
  $('import-cancel').onclick=closeSheet;
  $('import-go').onclick=()=>{ closeSheet(); importPicked(b64); };
  $('import-save-first').onclick=()=>{
    closeSheet();
    const r=runExport();
    const needSheet=false;
    if(!r.name||(needSheet&&!r.fromSheet)){ toast(r.publicOk===false?'مقدرتش أحفظ الملف في التنزيلات، فما اتعملش استيراد. جرّب تاني.':'التصدير ما تمش، فما اتعملش استيراد. جرّب تاني.'); return; }
    importPicked(b64);
    toast('اتحفظت النسخة: \u2068'+r.name+'\u2069 — واتعمل الاستيراد.');
  };
}
function filePicked(b64){
  let head='';
  try { head=atob(String(b64).slice(0,64)); } catch(_) { head=''; }
  if(head.slice(0,2)!=='PK') { toast('الملف مش ملف إكسل. اختار ملف شيت الشركة (.xlsx).'); return; }
  const mode=pendingImportMode; pendingImportMode=null;
  if(mode==='hours'){ runHoursSync(b64); return; }
  confirmImport(b64);
}
/* ---- v8.6: تحديث ساعات اللودر من ملف الشيت، من غير ما يلمس أي حاجة تانية ---- */
function syncHoursSheet(){
  openSheet('تحديث ساعات اللودر',`<p class="sheet-copy">بيقرا عمود <b>ساعات اللودر</b> من ملف شيت الشركة، ويكتب الرقم على الأيام اللي في التطبيق.</p>
  <p class="sheet-copy">وكمان بيحدّث أرقام ملخص الشهر (غيار الزيت، السولار، استحقاق الشركة) وبياخد معادلاته زي ما هي في الشيت.</p>
  <p class="sheet-copy">ما بيلمسش أوقات الورديات، ولا سولار الأيام، ولا المنطقة، ولا نص الزيت، ولا أي شهر تاني، ومش بيشيل أي يوم.</p>
  <button type="button" class="primary" id="hours-sync-pick">${localIcon('import')} اختار ملف الشيت</button>
  <button type="button" class="secondary" id="hours-sync-cancel">إلغاء</button>`);
  $('hours-sync-cancel').onclick=closeSheet;
  $('hours-sync-pick').onclick=()=>{ closeSheet(); pendingImportMode='hours'; pickFile(); };
}
function runHoursSync(b64){
  let wb=null;
  try { wb = XLSX.read(b64,{type:'base64',cellDates:true}); } catch(_) { wb=null; }
  if(!wb||!Array.isArray(wb.SheetNames)||!wb.SheetNames.length){ toast('مقدرتش أقرا الملف. جرّب تاني.'); return; }
  applyHoursFromWorkbook(wb);
}
/* بيقرا عمود ساعات اللودر (H) ويكتبه على الأيام الموجودة. مفيش أي خانة تانية بتتقرا أو بتتغير. */
function applyHoursFromWorkbook(wb){
  const rep=reportOf();
  const keys=Object.keys(rep.months||{});
  const byMonth={};
  for(const k of keys){ const mm=String(k).slice(5,7); (byMonth[mm]=byMonth[mm]||[]).push(k); }
  const tally={};
  for(const k of keys){ const y=String(k).slice(0,4); tally[y]=(tally[y]||0)+1; }
  let dominant=null,best=-1;
  for(const y of Object.keys(tally)){ if(tally[y]>best||(tally[y]===best&&+y>dominant)){ dominant=y; best=tally[y]; } }
  let updated=0,same=0,unmatched=0,sumRefreshed=0;
  const seen=new Set();
  wb.SheetNames.slice(0,12).forEach(name=>{
    const ws=wb.Sheets[name]; if(!ws) return;
    const start=sheetStartOf(ws,name,null); if(!start) return;
    /* لو الملف ده تصدير التطبيق نفسه: H ساعات وI دقايق. شيت الشركة: H رقم عشري لوحده. */
    const twoCols=txtOrEmpty(ws['H2']&&ws['H2'].v)==='ساعات'&&txtOrEmpty(ws['I2']&&ws['I2'].v)==='دقايق';
    const mm=pad(start.mo);
    let key=`${start.y}-${mm}`;
    if(!rep.months[key]){
      const list=byMonth[mm]||[]; if(!list.length) return;
      key=list.find(k=>String(k).slice(0,4)===String(dominant))||list[0];
    }
    const m=rep.months[key]; if(!m||!m.days) return;
    seen.add(key);
    for(let d=0;d<31;d++){
      const r=3+d;
      const hv=numOrNull(ws['H'+r]?ws['H'+r].v:undefined);
      let mins=hv===null?null:hoursToMins(hv);
      if(mins!==null&&twoCols){
        const mv=numOrNull(ws['I'+r]?ws['I'+r].v:undefined);
        mins+=mv===null?0:Math.round(mv);
      }
      const dk=`${key}-${pad(new Date(start.y,start.mo-1,1+d).getDate())}`;
      const rec=m.days[dk];
      if(mins===null||!(mins>0)) continue;
      if(!rec){ unmatched++; continue; }
      const val=Math.round((mins/60)*100)/100;
      if(typeof rec.hours==='number'&&Math.abs(rec.hours-val)<0.005){ same++; continue; }
      rec.hours=val;
      rec.src=Object.assign({},rec.src||{},{hours:hv});
      updated++;
    }
    /* ملخص الشهر كمان: أرقامه من الشيت ومعادلاته بنفسها، عشان التصدير يكتبها زي ما هي */
    const g=c=>numOrNull(ws[c]&&ws[c].v);
    const next={contractor:g('J37'),company:g('J38'),oilChange:g('J39'),diesel:g('J40'),companyDue:g('J41'),hours:g('H36'),spent:g('J36')};
    const cur=m.summary||{};
    let sumChanged=false;
    for(const f of Object.keys(next)){
      const a=(typeof cur[f]==='number')?cur[f]:null, b=next[f];
      if(a!==b) sumChanged=true;
    }
    if(sumChanged){ m.summary=next; sumRefreshed++; }
    const sf={}, sv={};
    for(const ref of ['J34','J36','J37','J38','J39','J40','J41','J42','J43']){
      const cell=ws[ref]; if(!cell) continue;
      if(typeof cell.f==='string'&&cell.f.trim()) sf[ref]=cell.f.trim().slice(0,200);
      const cv=numOrNull(cell.v); if(cv!==null) sv[ref]=cv;
    }
    if(Object.keys(sf).length) m.sumF=sf;
    if(Object.keys(sv).length) m.sumV=sv;
  });
  if(!seen.size){ toast('مفيش شهر في الملف مطابق لشهور التطبيق.'); return {updated,same,unmatched,months:0}; }
  if(!saveState({...state,report:rep})){ toast('الحفظ ما تمش. جرّب تاني.'); return {updated,same,unmatched,months:seen.size,error:'save'}; }
  renderMonth();
  const dayWord=n=>n===1?'يوم واحد':(n===2?'يومين':(n<=10?`${num(n)} أيام`:`${num(n)} يوم`));
  const rowWord=n=>n===1?'صف واحد':(n===2?'صفين':(n<=10?`${num(n)} صفوف`:`${num(n)} صف`));
  const parts=[];
  parts.push(updated?`اتحدّثت ساعات <b>${dayWord(updated)}</b> من الشيت.`:'مفيش رقم اتغيّر، كل الأيام مطابقة للشيت خلاص.');
  if(same) parts.push(`${num(same)} يوم كان مطابق أصلاً.`);
  if(unmatched) parts.push(`${rowWord(unmatched)} في الشيت فيه ساعات ومالوش يوم في التطبيق، فما اتعملش له حاجة.`);
  if(sumRefreshed) parts.push(`واتحدّث ملخص الشهر ومعادلاته في ${num(sumRefreshed)} شهر.`);
  openSheet('تحديث ساعات اللودر',`<p class="sheet-copy">${parts.join(' ')}</p>
  <p class="sheet-copy">الورديات وسولار الأيام والمنطقة والزيت زي ما هما، والشهور التانية ما اتلمستش.</p>
  <button type="button" class="primary" id="hours-sync-done">تمام</button>`);
  $('hours-sync-done').onclick=closeSheet;
  return {updated,same,unmatched,months:seen.size};
}
/* ---- بيانات الشهر ---- */
function monthRecord(key){ const r=reportOf(); const m=r.months[key]; return (m&&typeof m==='object'&&!Array.isArray(m))?m:null; }
function dayRecord(key,dk){ const m=monthRecord(key); return (m&&m.days&&typeof m.days==='object'&&m.days[dk])?m.days[dk]:null; }
function monthDays(key){
  if(!validMonth(key)) return [];
  const y=+key.slice(0,4), mo=+key.slice(5,7), total=new Date(y,mo,0).getDate();
  return Array.from({length:total},(_,i)=>`${key}-${pad(i+1)}`);
}
function shiftRow(dk,shift){ return state.rows.find(r=>r.date===dk&&r.shift===shift)||null; }
function dayDiesel(dk){
  const rec=dayRecord(dk.slice(0,7),dk);
  if(rec&&typeof rec.diesel==='number'&&isFinite(rec.diesel)&&rec.diesel>=0) return rec.diesel;
  return state.rows.reduce((t,r)=>r.date===dk&&typeof r.diesel==='number'?t+r.diesel:t,0);
}
function updateDayField(dk,patch){
  const key=dk.slice(0,7);
  const rep=JSON.parse(JSON.stringify(reportOf()));
  if(!rep.months[key]) rep.months[key]={sheet:Math.max(0,Math.min(11,(+key.slice(5,7))-1)),opening:null,days:{},summary:{}};
  const mrec=rep.months[key];
  if(!mrec.days||typeof mrec.days!=='object') mrec.days={};
  const day=mrec.days[dk]||{area:'',oil:'',hours:null,out:null,in:null};
  for(const [k,v] of Object.entries(patch)){
    if(v===null||v===undefined) delete day[k]; else day[k]=v;
  }
  const empty=!day.area&&!day.oil&&day.hours===null&&day.out===null&&day.in===null&&typeof day.diesel!=='number'&&!(Array.isArray(day.others)&&day.others.length);
  if(empty) delete mrec.days[dk]; else mrec.days[dk]=day;
  if(!rep.order.includes(key)){ rep.order.push(key); rep.order.sort(); }
  const rows=state.rows.map(r=>{ if(r.date!==dk||r.diesel===undefined) return r; const c={...r}; delete c.diesel; return c; });
  const ok=saveState({...state,rows,report:rep});
  if(ok) maybeYearNotice(dk);
  return ok;
}
function setDayDiesel(dk,value,src){
  const num=(typeof value==='number'&&isFinite(value)&&value>=0)?Math.round(value*100)/100:null;
  return updateDayField(dk,{diesel:num,dzSrc:num===null?null:(src||'day')});
}
function dayHours(key,dk){
  const rec=dayRecord(key,dk);
  if(rec&&typeof rec.hours==='number') return rec.hours;
  return null;
}
/* أوقات الورديات مبتلمسش «ساعات اللودر» خالص: الرقم بيفضل زي ما هو كتبه. */
function syncDayHours(){}
function monthTotals(key){
  const days=monthDays(key); let mins=0,out=0,inc=0,logged=0;
  for(const dk of days){
    const rec=dayRecord(key,dk);
    if(rec||dayDiesel(dk)>0||state.rows.some(r=>r.date===dk)){
      mins+=logDayMinutes(dk);
      out+=dayOut(dk).total;
      if(rec&&typeof rec.in==='number') inc+=rec.in;
      logged++;
    }
  }
  return {hours:mins/60,out,in:inc,days:logged};
}
function balanceSeries(key){
  const m=monthRecord(key); const days=monthDays(key);
  let bal=m&&typeof m.opening==='number'?m.opening:null;
  const anyDiesel=bal!==null||days.some(dk=>{const r=dayRecord(key,dk);return (r&&(typeof r.out==='number'||typeof r.in==='number'))||dayDiesel(dk)>0;});
  const rows=[];
  for(const dk of days){
    const rec=dayRecord(key,dk);
    const o=dayOut(dk);
    const inc=rec&&typeof rec.in==='number'?rec.in:0;
    const open=bal;
    if(anyDiesel) bal=(open===null?0:open)+inc-o.total;
    rows.push({dk,open,out:(o.typed||o.shifts)?o.total:null,typed:o.typed||null,shifts:o.shifts||null,in:rec&&typeof rec.in==='number'?rec.in:null,bal:anyDiesel?bal:null});
  }
  return {rows,anyDiesel,last:bal};
}

/* ---- عرض الشهر ---- */
function renderMonth(){
  const box=$('month-view');
  const keys=monthKeys();
  if(!keys.length){
    box.innerHTML=`<div class="card empty"><span class="app-icon">${localIcon('table')}</span><h3>لسه مفيش بيانات</h3><p>استورد ملف الشيت بتاعك عشان تبدأ.</p><button type="button" class="primary" id="import-empty">${localIcon('import')} استيراد الشيت</button></div>`;
    $('import-empty').onclick=pickFile; return;
  }
  if(!R.month||!keys.includes(R.month)) R.month=keys.includes(dateKey().slice(0,7))?dateKey().slice(0,7):keys[keys.length-1];
  const key=R.month, m=monthRecord(key)||{days:{},summary:{}}, days=monthDays(key), bal=balanceSeries(key);
  const totals=monthTotals(key);
  const idx=keys.indexOf(key);
  const head=`<div class="card rep-card"><div class="rep-top"><div class="rep-title"><strong>${monthTitleWithYear(key)}</strong><span>${num(totals.days)} يوم فيه بيانات · الشيت: ${monthName(key)}</span></div><div class="rep-actions"><button type="button" class="export" id="rep-prev" aria-label="الشهر السابق">${localIcon('prev')}</button><button type="button" class="export" id="rep-next" aria-label="الشهر التالي">${localIcon('next')}</button></div></div>
  <div class="grid-scroll"><table class="rep"><colgroup><col style="width:40px"><col style="width:44px"><col style="width:44px"><col style="width:44px"><col style="width:44px"><col style="width:46px"><col style="width:52px"><col style="width:60px"><col style="width:66px"><col style="width:60px"><col style="width:46px"><col style="width:50px"><col style="width:50px"></colgroup><thead><tr><th>التاريخ</th><th colspan="2">مساء</th><th colspan="2">صباحية</th><th colspan="2">ساعات اللودر</th><th>الزيت</th><th>المنطقة</th><th>المنصرف</th><th>الوارد</th><th>الرصيد</th><th>أول المدة</th></tr><tr class="sub"><th></th><th>من</th><th>إلى</th><th>من</th><th>إلى</th><th>ساعات</th><th>دقايق</th><th></th><th></th><th></th><th></th><th></th><th></th></tr></thead><tbody>`;
  let body='';
  const today=dateKey();
  for(let i=0;i<days.length;i++){
    const dk=days[i], rec=dayRecord(key,dk)||{}, pm=shiftRow(dk,'pm'), am=shiftRow(dk,'am'), b=bal.rows[i];
    const has=Boolean(rec.area||rec.oil||typeof rec.hours==='number'||typeof rec.out==='number'||typeof rec.in==='number'||pm||am);
    const dm=(pm||am||typeof rec.hours==='number')?logDayMinutes(dk):null;
    body+=`<tr data-day="${dk}" class="${has?'has-data':''}${dk===today?' today':''}">
      <td class="c-date">${num(+dk.slice(8,10))}</td>
      <td class="c-num ${pm?'':'blank'}">${pm?timeString(pm.start):'·'}</td>
      <td class="c-num ${pm?'':'blank'}">${pm?timeString(pm.end):'·'}</td>
      <td class="c-num ${am?'':'blank'}">${am?timeString(am.start):'·'}</td>
      <td class="c-num ${am?'':'blank'}">${am?timeString(am.end):'·'}</td>
      <td class="c-num c-hours">${dm!==null?num(Math.floor(dm/60)):''}</td>
      <td class="c-num c-mins">${dm!==null?two(dm%60):''}</td>
      <td class="c-oil${rec.oil?' on':''}">${rec.oil?escHtml(rec.oil):''}</td>
      <td class="c-area">${rec.area?escHtml(rec.area):''}</td>
      <td class="c-num">${b.out!==null?fmtNum(b.out):''}</td>
      <td class="c-num">${typeof rec.in==='number'?fmtNum(rec.in):''}</td>
      <td class="c-num">${bal.anyDiesel&&b.bal!==null?fmtNum(b.bal):''}</td>
      <td class="c-num">${bal.anyDiesel&&b.open!==null?fmtNum(b.open):''}</td></tr>`;
  }
  const sn=summaryNumbers(key);
  const perHour=sn.perHour;
  const totMins=Math.round(totals.hours*60);
  const totalRow=`<tfoot><tr class="rep-total"><td class="c-date">الإجمالي</td><td colspan="4"></td><td class="c-num c-hours">${num(Math.floor(totMins/60))}</td><td class="c-num c-mins">${two(totMins%60)}</td><td colspan="6"></td></tr></tfoot>`;
  const foot=`</tbody>${totalRow}</table></div>
  <div class="rep-foot"><div><span class="kicker">إجمالي ساعات العمل</span><strong>${duration(Math.round(totals.hours*60))}</strong></div><div><span class="kicker">إجمالي المنصرف سولار</span><strong>${sn.spent===null?'—':fmtNum(sn.spent)}</strong></div><div><span class="kicker">استهلاك السولار لكل ساعة</span><strong>${perHour===null||perHour===undefined?'—':fmtNum(perHour)}</strong></div><div><span class="kicker">آخر رصيد سولار</span><strong>${bal.anyDiesel&&bal.last!==null?fmtNum(bal.last):'—'}</strong></div></div>
  <p class="imp-note">اضغط على أي يوم عشان تعدل الورديات والساعات والمنطقة والسولار. اسحب الجدول لليسار لباقي الأعمدة. الشيت الأصلي مش بيتعدل، والتطبيق بيحفظ نسخته.</p>
  </div>`;
  box.innerHTML=head+body+foot+summaryCard(key,m);
  $('rep-prev').onclick=()=>{const i=Math.max(0,keys.indexOf(R.month));R.month=keys[(i-1+keys.length)%keys.length];reportAuto=null;renderMonth();};
  $('rep-next').onclick=()=>{const i=Math.max(0,keys.indexOf(R.month));R.month=keys[(i+1)%keys.length];reportAuto=null;renderMonth();};
  box.querySelectorAll('tr[data-day]').forEach(tr=>tr.onclick=()=>openDay(tr.dataset.day));
  const sb=$('sum-edit'); if(sb) sb.onclick=()=>openSummaryEditor(key);
  const ib=$('rep-import'); if(ib) ib.onclick=pickWorkbook;
  const eb=$('rep-export'); if(eb) eb.onclick=exportReport;
}
function escHtml(s){ return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function summaryCard(key,m){
  /* نفس أرقام التصدير بالظبط، متحسبة في اللحظة دي */
  const n=summaryNumbers(key);
  const show=v=>v===null||v===undefined||v===''?'—':fmtNum(v);
  const row=(label,val,strong)=>`<div class="sum-row${strong?' strong':''}"><span>${label}</span><strong>${val}</strong></div>`;
  return `<div class="card sum-card"><div class="sum-head"><h2>ملخص الشهر</h2><button type="button" class="sum-pencil" id="sum-edit" aria-label="تعديل ملخص الشهر" title="تعديل ملخص الشهر">${localIcon('edit')}</button></div><div class="sum-list">
    ${row('إجمالي ساعات العمل',duration(n.mins),true)}
    ${row('إجمالي المنصرف سولار',show(n.spent))}
    ${row('عدد ساعات المقاول',show(n.contractorHours))}
    ${row('عدد ساعات علي الشركة',show(n.companyHours))}
    ${row('استهلاك السولار لكل ساعة',show(n.perHour))}
    ${row('غيار الزيت',show(n.oil))}
    ${row('السولار',show(n.diesel))}
    ${row('استحقاق الشركة',show(n.companyDue))}
    ${row('استحقاق المقاول',show(n.contractorDue))}
    ${row('الصافي',show(n.net),true)}
  </div>
  <p class="imp-note">الاستيراد بيقرا نسخة من الشيت ويشتغل عليها — ملفك الأصلي ما بيتعدلش ولا بيتمسح.</p>
  <button type="button" class="secondary" id="rep-import">${localIcon('import')} استيراد الشيت</button>
  <button type="button" class="secondary" id="rep-export">${localIcon('export')} تصدير الشيت (Excel)</button></div>`;
}

/* ---- محرر اليوم ---- */
const AREA_CHIPS=['فرد ولم','لم وفرد','هز وفرد ولم وتحميل','لم فرد','فرد','عطل مروحه ريداتير','عطل بطاريه'];
const OIL_CHIPS=['تغيير زيت','فلتر زيت','فلتر جاز'];
function openDay(dk){
  const key=dk.slice(0,7), rec=dayRecord(key,dk)||{};
  const pm=shiftRow(dk,'pm'), am=shiftRow(dk,'am');
  const t=v=>v?timeString(v.start).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))):'';
  const pmFrom=pm?`${pad(Math.floor(pm.start/60))}:${pad(pm.start%60)}`:'';
  const pmTo=pm?`${pad(Math.floor(pm.end/60))}:${pad(pm.end%60)}`:'';
  const amFrom=am?`${pad(Math.floor(am.start/60))}:${pad(am.start%60)}`:'';
  const amTo=am?`${pad(Math.floor(am.end/60))}:${pad(am.end%60)}`:'';
  const h=(pm||am||typeof rec.hours==='number')?logDayMinutes(dk):null;
  openSheet(dateFmt.format(fromDate(dk)),`<form id="day-form" novalidate>
    <div class="shift-block"><h3>${localIcon('sun')} وردية صباحية</h3><div class="day-times"><label>من الساعة<input type="time" id="am-from" value="${amFrom}"></label><label>إلى الساعة<input type="time" id="am-to" value="${amTo}"></label></div></div>
    <div class="shift-block"><h3>${localIcon('moon')} وردية مساء</h3><div class="day-times"><label>من الساعة<input type="time" id="pm-from" value="${pmFrom}"></label><label>إلى الساعة<input type="time" id="pm-to" value="${pmTo}"></label></div></div>
    <div class="day-num"><div><label for="day-diesel">المنصرف · صرف جاز اليوم</label><input id="day-diesel" type="text" inputmode="decimal" value="${dayDiesel(dk)?fmtNum(dayDiesel(dk)):''}" placeholder="مثال ١٦٠"></div><div></div></div><p class="day-hours-echo">رقم واحد لليوم كله، وهو نفسه «المنصرف» في جدول الشهر والتصدير. حركات الجاز بتتسجل من تاب «الجاز».</p>
    <div class="day-field"><label class="field-label" for="day-hours">ساعات اللودر</label><input id="day-hours" type="text" inputmode="decimal" value="${h!==null?fmtNum(encHours(h)):''}" placeholder="مثال ٤٫٠٤ أو ٤:٠٤"><p class="day-hours-echo" id="hours-echo"></p></div>
    <div class="day-field"><label class="field-label" for="day-area">منطقة العمل</label><input id="day-area" type="text" dir="auto" value="${escHtml(rec.area||'')}"><div class="chips" id="area-chips">${AREA_CHIPS.map(a=>`<button type="button" class="chip" data-area="${a}">${a}</button>`).join('')}</div></div>
    <div class="day-field"><label class="field-label" for="day-oil">تغير الزيت</label><input id="day-oil" type="text" dir="auto" value="${escHtml(rec.oil||'')}"><div class="chips" id="oil-chips">${OIL_CHIPS.map(a=>`<button type="button" class="chip" data-oil="${a}">${a}</button>`).join('')}</div></div>
    <div class="day-num"><div><label for="day-in">الوارد</label><input id="day-in" type="text" inputmode="decimal" value="${typeof rec.in==='number'?fmtNum(rec.in):''}"></div><div></div></div>
    <p class="message error" id="day-error" role="alert" hidden></p>
    <button type="submit" class="primary">حفظ اليوم</button>
    <button type="button" class="secondary" id="day-cancel">رجوع</button></form>`);
  $('day-cancel').onclick=closeSheet;
  const syncHours=()=>{
    const a=$('am-from').value,b=$('am-to').value,c=$('pm-from').value,d=$('pm-to').value;
    const t2m=v=>{const m=/^(\d\d):(\d\d)$/.exec(v);return m?(+m[1])*60+(+m[2]):null;};
    const p1=t2m(c),p2=t2m(d),a1=t2m(a),a2=t2m(b);
    const list=[];
    if(a1!==null&&a2!==null) list.push({shift:'am',start:a1,end:a2});
    if(p1!==null&&p2!==null) list.push({shift:'pm',start:p1,end:p2});
    const echo=$('hours-echo');
    if(list.length){
      const total=shiftsUnionMins(list);
      const parts=list.map(x=>`${shiftLabel(x.shift)} ${duration(span(x.start,x.end))}`).join(' · ');
      echo.textContent=`مدة اليوم ${duration(total)}${list.length>1?' · '+parts:''}`;
    } else echo.textContent='';
    return list.reduce((t,x)=>t+span(x.start,x.end),0);
  };
  ['pm-from','pm-to','am-from','am-to'].forEach(id=>$(id).addEventListener('input',()=>{ syncHours(); }));
  syncHours();
  $('area-chips').querySelectorAll('[data-area]').forEach(b=>b.onclick=()=>{$('day-area').value=b.dataset.area;});
  $('oil-chips').querySelectorAll('[data-oil]').forEach(b=>b.onclick=()=>{
    const cur=$('day-oil').value.trim(); const add=b.dataset.oil;
    if(add==='تغيير زيت'){ $('day-oil').value=cur?cur:'تغيير زيت'; return; }
    if(cur.includes(add)) return;
    $('day-oil').value=cur?`${cur} ${add}`:add;
  });
  $('day-form').onsubmit=e=>{
    e.preventDefault();
    const err=$('day-error'); const fail=m=>{err.textContent=m;err.hidden=false;};
    const t2m=v=>{const m=/^(\d\d):(\d\d)$/.exec(v);return m?(+m[1])*60+(+m[2]):null;};
    const pick=(f,t,label)=>{ const a=t2m(f),b=t2m(t);
      if(a===null&&b===null) return null;
      if(a===null||b===null){ fail(`كمّل وقت ${label} أو سيبه فاضي.`); return false; }
      if(a===b){ fail(`وقت ${label} العمل والرجوع زي بعض. عدّل واحد منهم.`); return false; }
      return {start:a,end:b}; };
    const pmNew=pick($('pm-from').value,$('pm-to').value,'مساء'); if(pmNew===false) return;
    const amNew=pick($('am-from').value,$('am-to').value,'صباحي'); if(amNew===false) return;
    let hours=$('day-hours').value.trim(); let hoursNum=null;
    if(hours){ const s=latin(hours);
      const hm=/^(\d{1,4}):(\d{1,2})$/.exec(s);
      if(hm){ const mm=+hm[2]; if(mm>59){fail('الدقايق من ٠ لـ٥٩.');return;} hoursNum=(+hm[1])+mm/60; }
      else { const n=Number(s); const mins=hoursToMins(n);
        if(!isFinite(n)||n<0||n>24*31||mins===null){fail('اكتب الساعات زي ٤٫٠٤ أو ٤:٠٤.');return;} hoursNum=mins/60; }
    }
    const parseAmt=v=>{ const s=latin(v).trim(); if(!s) return null; const n=Number(s); return isFinite(n)?n:NaN; };
    const inc=parseAmt($('day-in').value);
    if(Number.isNaN(inc)){ fail('الوارد أرقام بس.'); return; }
    const dayDz=parseAmt($('day-diesel').value);
    if(Number.isNaN(dayDz)){ fail('المنصرف أرقام بس.'); return; }
    const rep=JSON.parse(JSON.stringify(reportOf()));
    if(!rep.months[key]) rep.months[key]={sheet:Math.max(0,Math.min(11,(+key.slice(5,7))-1)),opening:null,days:{},summary:{}};
    const mrec=rep.months[key];
    if(!mrec.days||typeof mrec.days!=='object') mrec.days={};
    const day={area:$('day-area').value.trim().slice(0,200),oil:$('day-oil').value.trim().slice(0,200),hours:hoursNum,in:inc};
    if(day.in!==null) day.inSrc='day';
    if(dayDz!==null){ day.diesel=Math.round(dayDz*100)/100; day.dzSrc='day'; }
    if(!day.area&&!day.oil&&day.hours===null&&day.in===null&&typeof day.diesel!=='number') delete mrec.days[dk]; else mrec.days[dk]=day;
    if(!rep.order.includes(key)){ rep.order.push(key); rep.order.sort(); }
    const rows=state.rows.filter(r=>r.date!==dk);
    let seq=validSeq(state.seq)?state.seq:0;
    if(pmNew) rows.push({date:dk,shift:'pm',...pmNew,seq:++seq});
    if(amNew) rows.push({date:dk,shift:'am',...amNew,seq:++seq});
    const doSave=()=>{
      if(!saveState({...state,rows,seq,report:rep})){ fail('الحفظ ما تمش. جرّب تاني.'); return; }
      closeSheet(); renderMonth(); renderOil(); toast('تم حفظ اليوم.');
    };
    const warn=saveWarnings(dayShiftsWith(dk,[...(pmNew?[{shift:'pm',start:pmNew.start,end:pmNew.end}]:[]),...(amNew?[{shift:'am',start:amNew.start,end:amNew.end}]:[])]));
    if(warn.length){ warnSheet(warn,doSave); return; }
    doSave();
  };
}

/* ---- تعديل ملخص الشهر ---- */
function openSummaryEditor(key){
  const m=monthRecord(key)||{summary:{}}, s=m.summary||{};
  const v=x=>x===null||x===undefined?'':fmtNum(x);
  openSheet('ملخص الشهر · '+monthTitle(key),`<p class="sheet-copy">الأرقام دي بتظهر تحت الشيت وبتتصدّر معاه. اللي بتعدله هنا هو اللي هيتحفظ.</p>
  <form id="sum-form" novalidate>
    <div class="day-num"><div><label for="sum-open">رصيد أول المدة (سولار)</label><input id="sum-open" type="text" inputmode="decimal" value="${v(m.opening)}"></div><div><label for="sum-oil">غيار الزيت</label><input id="sum-oil" type="text" inputmode="decimal" value="${v(s.oilChange)}"></div></div>
    <div class="day-num"><div><label for="sum-diesel">السولار</label><input id="sum-diesel" type="text" inputmode="decimal" value="${v(s.diesel)}"></div><div><label for="sum-company-due">استحقاق الشركة</label><input id="sum-company-due" type="text" inputmode="decimal" value="${v(s.companyDue)}"></div></div>
    <div class="day-num"><div><label for="sum-contractor">عدد ساعات المقاول</label><input id="sum-contractor" type="text" inputmode="decimal" value="${v(s.contractor)}"></div><div><label for="sum-company">عدد ساعات علي الشركة</label><input id="sum-company" type="text" inputmode="decimal" value="${v(s.company)}"></div></div>
    <p class="message error" id="sum-error" role="alert" hidden></p>
    <button type="submit" class="primary">حفظ الملخص</button><button type="button" class="secondary" id="sum-cancel">رجوع</button></form>`);
  $('sum-cancel').onclick=closeSheet;
  const amt=id=>{const s2=latin($(id).value).trim(); if(!s2) return null; const n=Number(s2); return isFinite(n)?n:NaN;};
  $('sum-form').onsubmit=e=>{
    e.preventDefault();
    const vals={opening:amt('sum-open'),oilChange:amt('sum-oil'),diesel:amt('sum-diesel'),companyDue:amt('sum-company-due'),contractor:amt('sum-contractor'),company:amt('sum-company')};
    if(Object.values(vals).some(Number.isNaN)){ $('sum-error').textContent='الأرقام بس.'; $('sum-error').hidden=false; return; }
    const rep=JSON.parse(JSON.stringify(reportOf()));
    if(!rep.months[key]) rep.months[key]={sheet:0,opening:null,days:{},summary:{}};
    const mr=rep.months[key];
    mr.opening=vals.opening;
    mr.summary={...mr.summary,oilChange:vals.oilChange,diesel:vals.diesel,companyDue:vals.companyDue,contractor:vals.contractor,company:vals.company};
    if(!rep.order.includes(key)){ rep.order.push(key); rep.order.sort(); }
    if(!saveState({...state,report:rep})){ $('sum-error').textContent='الحفظ ما تمش. جرّب تاني.'; $('sum-error').hidden=false; return; }
    closeSheet(); renderMonth(); toast('تم حفظ ملخص الشهر.');
  };
}

/* ---- كاتب xlsx بنفس قالب الشيت ---- */
const CRC_TABLE=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?(0xEDB88320^(c>>>1))>>>0:(c>>>1)>>>0;t[n]=c;}return t;})();
function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=(CRC_TABLE[(c^u8[i])&0xFF]^(c>>>8))>>>0;return (c^0xFFFFFFFF)>>>0;}
const TE=new TextEncoder();
function zipStore(files){
  const chunks=[];const central=[];let offset=0;
  for(const f of files){
    const name=TE.encode(f.name),data=f.data,crc=crc32(data),n=name.length;
    const lh=new Uint8Array(30+n),dv=new DataView(lh.buffer);
    dv.setUint32(0,0x04034b50,true);dv.setUint16(4,20,true);dv.setUint16(6,0x0800,true);dv.setUint16(8,0,true);
    dv.setUint16(10,0,true);dv.setUint16(12,0x21,true);dv.setUint32(14,crc,true);dv.setUint32(18,data.length,true);
    dv.setUint32(22,data.length,true);dv.setUint16(26,n,true);dv.setUint16(28,0,true);lh.set(name,30);
    chunks.push(lh,data);
    const cd=new Uint8Array(46+n),cv=new DataView(cd.buffer);
    cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);
    cv.setUint16(10,0,true);cv.setUint16(12,0,true);cv.setUint16(14,0x21,true);cv.setUint32(16,crc,true);
    cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,n,true);
    cv.setUint16(30,0,true);cv.setUint16(32,0,true);cv.setUint16(34,0,true);cv.setUint16(36,0,true);
    cv.setUint32(38,0,true);cv.setUint32(42,offset,true);cd.set(name,46);
    central.push(cd);offset+=30+n+data.length;
  }
  const cdSize=central.reduce((a,c)=>a+c.length,0);
  const end=new Uint8Array(22),ev=new DataView(end.buffer);
  ev.setUint32(0,0x06054b50,true);ev.setUint16(4,0,true);ev.setUint16(6,0,true);
  ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);
  ev.setUint32(12,cdSize,true);ev.setUint32(16,offset,true);ev.setUint16(20,0,true);
  const total=offset+cdSize+22;const out=new Uint8Array(total);let p=0;
  for(const c of chunks){out.set(c,p);p+=c.length;}
  for(const c of central){out.set(c,p);p+=c.length;}
  out.set(end,p);return out;
}
function b64bytes(u8){let s='';const CH=0x8000;for(let i=0;i<u8.length;i+=CH)s+=String.fromCharCode.apply(null,u8.subarray(i,i+CH));return btoa(s);}
const xmlEsc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const serialOf=d=>Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-Date.UTC(1899,11,30))/864e5);
function isDataSlot(coord){
  const m=/^([A-L])(\d+)$/.exec(coord); if(!m) return false;
  const c=m[1], r=+m[2];
  if(r>=3&&r<=33) return true;
  if(r===34) return c==='J'||c==='K'||c==='L';
  if(r===36) return c==='H'||c==='J';
  if(r===37||r===38) return c==='J';
  if(r===39) return c==='D'||c==='J';
  if(r>=40&&r<=43) return c==='J';
  return false;
}
/* الخصم اللي هو كاتبه في سطر ٣٤ (زي SUM(J3:J33)-200). بنستخدمه في السولار لكل ساعة
   عشان يطلع بنفس رقمه هو، مش على إجمالي السولار قبل الخصم. */
function sumDeduct(sumF){
  const f=(sumF&&typeof sumF==='object')?String(sumF['J34']||''):'';
  const m=/^\s*SUM\s*\([^)]*\)\s*([+-])\s*(\d+(?:\.\d+)?)\s*$/i.exec(f);
  if(!m) return 0;
  const n=+m[2];
  return m[1]==='-'?n:-n;
}
/* تقييم معادلات ملخصه البسيطة (SUM وخانات وجمع وطرح وضرب وقسمة) على أرقام الملف نفسه،
   عشان لو عدّل يوم بعد آخر مزامنة ما تفضلش أرقام قديمة في التصدير.
   getCell(ref) بيرجّع رقم خانة في الملف، getHours(row) بيرجّع ساعات اليوم بالساعات العشرية. */
function evalSummaryFormula(f,getCell,getHours){
  let src=String(f||'').replace(/\s+/g,'');
  if(!src) return null;
  let bad=false;
  src=src.replace(/SUM\(([A-Z]{1,2})(\d+):([A-Z]{1,2})(\d+)\)/gi,(all,c1,r1,c2,r2)=>{
    if(String(c1).toUpperCase()!==String(c2).toUpperCase()){ bad=true; return '0'; }
    const a=+r1,b=+r2,parts=[];
    for(let r=Math.min(a,b);r<=Math.max(a,b);r++) parts.push(c1+r);
    return parts.length?('('+parts.join('+')+')'):'0';
  });
  if(bad) return null;
  src=src.replace(/([A-Z]{1,2})(\d+)/g,(all,col,row)=>{
    if(String(col).toUpperCase()==='H'){
      const v=getHours(+row);
      return String(typeof v==='number'&&isFinite(v)?v:0);
    }
    const v=getCell(String(col).toUpperCase()+row);
    return String(typeof v==='number'&&isFinite(v)?v:0);
  });
  if(!/^[-+*/().\d]+$/.test(src)) return null;
  const v=evalArithmetic(src);
  return (v!==null)?Math.round(v*100)/100:null;
}
/* حساب معادلة حسابية بسيطة (أرقام وأقواس وجمع وطرح وضرب وقسمة) من غير eval ولا new Function:
   التطبيق شغال تحت CSP بيمنعهم جوه الـWebView، وكانت النتيجة إن أرقام الملخص تفضل
   على القيمة القديمة المخزنة بدل ما تتحسب من بيانات الملف. */
function evalArithmetic(expr){
  const s=String(expr||''); let i=0;
  const skip=()=>{ while(i<s.length&&/\s/.test(s[i])) i++; };
  const digits=c=>c>='0'&&c<='9';
  function parseFactor(){
    skip();
    if(s[i]==='+'){ i++; return parseFactor(); }
    if(s[i]==='-'){ i++; return -parseFactor(); }
    if(s[i]==='('){ i++; const v=parseExpr(); skip(); if(s[i]===')') i++; else throw new Error('paren'); return v; }
    const start=i;
    while(i<s.length&&(digits(s[i])||s[i]==='.')) i++;
    if(i===start) throw new Error('num');
    const v=parseFloat(s.slice(start,i));
    if(!isFinite(v)) throw new Error('num');
    return v;
  }
  function parseTerm(){
    let v=parseFactor(); skip();
    while(i<s.length&&(s[i]==='*'||s[i]==='/')){ const op=s[i++]; const r=parseFactor(); v=(op==='*')?v*r:(r===0?NaN:v/r); skip(); }
    return v;
  }
  function parseExpr(){
    let v=parseTerm(); skip();
    while(i<s.length&&(s[i]==='+'||s[i]==='-')){ const op=s[i++]; const r=parseTerm(); v=(op==='+')?v+r:v-r; skip(); }
    return v;
  }
  try{
    const v=parseExpr(); skip();
    if(i!==s.length) return null;
    return (typeof v==='number'&&isFinite(v))?v:null;
  }catch(_){ return null; }
}
function monthCellMap(key){
  const m=monthRecord(key)||{days:{},summary:{}};
  const bal=balanceSeries(key), cells={};
  const set=(c,v)=>{cells[c]=v;};
  const r2=n=>Math.round(n*100)/100;
  const y=+key.slice(0,4), mo=+key.slice(5,7);
  const hoursRow={};
  const val=ref=>{ const c=cells[ref]; if(!c) return null; if(typeof c.n==='number') return c.n; if(typeof c.v==='number') return c.v; return null; };
  /* الصفوف: ٣ = أول يوم، ٣٣ = آخر يوم، والعمود A سلسلة تواريخ بتزيد يوم */
  for(let i=0;i<31;i++){
    const dt=new Date(y,mo-1,1+i), r=3+i, dk=dateKey(dt);
    /* v9.19: عمود التاريخ بقى نص ثابت 01-Jan … 31-Jan زي ملف ٢٠٢٧ بالظبط،
       عشان الشهر يطلع ٣١ صف على أي جهاز، وفبراير ما يدخلش في مارس */
    set('A'+r,{s:sheetDayText(mo,i+1)});
    const b=bal.rows[i];
    const inMonth=dk.slice(0,7)===key;
    const rec0=(inMonth?dayRecord(key,dk):null)||{};
    if(inMonth){
    const rec=dayRecord(key,dk)||{};
    const pm=shiftRow(dk,'pm'), am=shiftRow(dk,'am');
    if(pm){ set('C'+r,{n:encSheet(pm.start)}); set('B'+r,{n:encSheet(pm.end)}); }
    if(am){ set('E'+r,{n:encSheet(am.start)}); set('D'+r,{n:encSheet(am.end)}); }
    { const fTxt=fCellText(rec); if(fTxt) set('F'+r,{s:fTxt}); }
    if(rec.area) set('G'+r,{s:(rec.src&&typeof rec.src.area==='string'&&rec.src.area)?rec.src.area:rec.area});
    const dm=logDayMinutes(dk);
    if(pm||am||typeof rec.hours==='number'||dm>0){ set('H'+r,{n:encHours(dm)}); hoursRow[r]=dm/60; }
    const dOut=dayOut(dk);
    const outVal=dOut.total>0?r2(dOut.total):(typeof rec.out==='number'?rec.out:null);
    if(outVal!==null) set('J'+r,{n:outVal});
    if(typeof rec.in==='number') set('K'+r,{n:rec.in});
    if(inMonth&&Array.isArray(rec0.zeros)) for(const col of rec0.zeros){ if(!cells[col+r]) set(col+r,{n:0}); }
    }
    const openV=(b&&b.open!==null&&b.open!==undefined)?r2(b.open):(bal.last===null?0:r2(bal.last));
    const balV=(b&&b.bal!==null&&b.bal!==undefined)?r2(b.bal):(bal.last===null?0:r2(bal.last));
    if(i===0){ if(typeof m.opening==='number') set('L3',{n:m.opening}); }
    else set('L'+r,{f:`I${r-1}`,v:openV});
    set('I'+r,{f:`L${r}+K${r}-J${r}`,v:balV});
  }
  const t=monthTotals(key), totMins=Math.round(t.hours*60);
  let dieselCol=0;
  for(let rr=3;rr<=33;rr++){ const n=val('J'+rr); if(n!==null) dieselCol+=n; }
  dieselCol=r2(dieselCol);
  const dieselTotal=dieselCol>0?dieselCol:r2(t.out);
  const inTotal=r2(t.in);
  const hoursTotal=r2(totMins/60);
  /* سطر الإجمالي: مجموع بسيط زي معادلة الشركة، من غير أي خصم يدوي */
  /* J34 = المنصرف بعد خصم جاز لاستخدام تاني، زي معادلة شيت الشركة (=SUM(J3:J33)-200) */
  const otherTot=r2(monthOther(key));
  set('J34',otherTot>0?{f:`SUM(J3:J33)-${otherTot}`,v:r2(dieselTotal-otherTot)}:{f:'SUM(J3:J33)',v:dieselTotal});
  set('K34',{f:'SUM(K3:K33)',v:inTotal});
  set('L34',{f:'I33',v:bal.last===null?0:r2(bal.last)});
  /* سطر الإجمالي التاني والحقوق: نفس معادلات الشركة اللي في شيت ديسمبر */
  /* v9.20: H36 معادلة =SUM(H2:H33) زي ملفه بالظبط، عشان الإجمالي يتحدّث لو عدّل أي خانة بإيده.
     القيمة المخزنة جانبها = مجموع خانات H اللي اتكتبت فعلاً، فالملف ما بيعرضش رقم غير اللي معادلته بتطلعه. */
  let hoursColSum=0;
  for(let rr=2;rr<=33;rr++){ const hc=cells['H'+rr]; if(hc&&typeof hc.n==='number') hoursColSum+=hc.n; }
  hoursColSum=r2(hoursColSum);
  set('H36',{f:'SUM(H2:H33)',v:hoursColSum});
  set('J36',{f:'SUM(J3:J33)',v:dieselTotal});
  const h26=(cells['H26']&&typeof cells['H26'].n==='number')?cells['H26'].n:0;
  set('J37',{f:'H36-H26',v:r2(hoursColSum-h26)});
  set('J38',{f:'H36',v:hoursColSum});
  /* سولار/ساعة = J34/H36 (المنصرف بعد خصم جاز لاستخدام تاني ÷ الساعات)، نفس معادلة صفحة الجاز */
  const dieselNet=otherTot>0?r2(dieselTotal-otherTot):dieselTotal;
  set('D39',{f:'J34/H36',v:hoursColSum>0?r2(dieselNet/hoursColSum):0});
  const s=m.summary||{};
  const oil=typeof s.oilChange==='number'?s.oilChange:null;
  if(oil!==null) set('J39',{n:oil});
  const l28=val('L28'), l3=val('L3');
  /* زي شيت الشركة: L3 فاضي = صفر، فالسولار = L28 − L3 من غير ما نرجع لرقم مستورد قديم */
  const dieselDiff=(l28!==null)?r2(l28-(l3!==null?l3:0)):(typeof s.diesel==='number'?s.diesel:null);
  if(dieselDiff!==null) set('J40',{f:'(L28-L3)',v:dieselDiff});
  if(typeof s.companyDue==='number') set('J41',{n:s.companyDue});
  const contractorDue=r2((oil||0)+(dieselDiff||0));
  set('J42',{f:'(J39+J40)',v:contractorDue});
  set('J43',{f:'J41-J42',v:r2((s.companyDue||0)-contractorDue)});
  return cells;
}
function summaryNumbers(key){
  const cells=monthCellMap(key);
  const val=k=>{ const c=cells[k]; if(!c) return null; if('n' in c) return c.n; if('v' in c) return c.v; return null; };
  /* v9.20: H36 في الشيت معادلة SUM على خانات مكتوبة ٤.٠٤ (ساعات.دقايق)، ومجموعها مش الدقايق الحقيقية.
     الشاشة بتفضل على الدقايق الحقيقية عشان توافق سطر الإجمالي في الجدول وسجل اليوم. */
  const trueHours=Math.round(((monthTotals(key)||{}).hours||0)*100)/100;
  const hours=trueHours;
  return {mins:Math.round(hours*60),hours,spent:val('J36'),dieselNet:val('J34'),
    contractorHours:val('J37'),companyHours:val('J38'),perHour:val('D39'),
    oil:val('J39'),diesel:val('J40'),companyDue:val('J41'),contractorDue:val('J42'),net:val('J43')};
}
function buildSheetXml(layoutSheet,cells){
  const rows=[];
  for(const [rn,ht,list] of layoutSheet.rows){
    let body='';
    for(const [coord,s,text] of list){
      const raw=cells[coord];
      const keep=isDataSlot(coord)||(raw&&typeof raw==='object'&&'f' in raw);
      const v=keep?raw:undefined;
      /* لو التطبيق مش عنده حاجة في الخانة دي، نصه هو اللي بيفضل زي ما هو */
      const label=v?undefined:text;
      if(v&&typeof v==='object'&&'f' in v){ body+=`<c r="${coord}" s="${s}"><f>${xmlEsc(v.f)}</f><v>${v.v}</v></c>`; }
      else if(v&&typeof v==='object'&&'n' in v){ body+=`<c r="${coord}" s="${s}"><v>${v.n}</v></c>`; }
      else if(v&&typeof v==='object'&&'s' in v){ body+=`<c r="${coord}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v.s)}</t></is></c>`; }
      else if(label){ body+=`<c r="${coord}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(label)}</t></is></c>`; }
      else body+=`<c r="${coord}" s="${s}"/>`;
    }
    rows.push(`<row r="${rn}"${ht?` ht="${ht}" customHeight="1"`:''}>${body}</row>`);
  }
  return layoutSheet.head+rows.join('')+'</sheetData>'+layoutSheet.tail;
}
function buildWorkbook(year){
  const y=Number.isInteger(year)?year:(new Date().getFullYear());
  const files=[];
  /* v9.19: ١٢ شيت دايمًا — يناير = الشهر ١ … ديسمبر = الشهر ١٢ — وكل واحد ٣١ صف */
  const sheetParts=REPORT_LAYOUT.sheets.map((ls,i)=>{
    const key=`${y}-${pad(i+1)}`;
    const cells=monthCellMap(key);
    return {name:`sheet${i+1}.xml`, data:TE.encode(buildSheetXml(ls,cells))};
  });
  const n=REPORT_LAYOUT.sheets.length;
  let ct=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default ContentType="application/xml" Extension="xml"/><Default ContentType="application/vnd.openxmlformats-package.relationships+xml" Extension="rels"/><Override ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml" PartName="/xl/workbook.xml"/><Override ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml" PartName="/xl/styles.xml"/><Override ContentType="application/vnd.openxmlformats-officedocument.theme+xml" PartName="/xl/theme/theme1.xml"/><Override ContentType="application/vnd.openxmlformats-package.core-properties+xml" PartName="/docProps/core.xml"/>`;
  for(let i=1;i<=n;i++) ct+=`<Override ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml" PartName="/xl/worksheets/sheet${i}.xml"/>`;
  ct+='</Types>';
  const rootRels=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
  const nowIso=new Date().toISOString().replace(/\.\d+Z$/,'Z');
  const core=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlEsc(exportNameDefaultFor(y))}</dc:title><dc:creator>ساعات اللودر</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified></cp:coreProperties>`;
  let wb=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr/><sheets>`;
  REPORT_LAYOUT.sheets.forEach((ls,i)=>{ wb+=`<sheet state="visible" name="${xmlEsc(ls.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`; });
  wb+=`</sheets><definedNames/><calcPr fullCalcOnLoad="1"/></workbook>`;
  let rels=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`;
  REPORT_LAYOUT.sheets.forEach((ls,i)=>{ rels+=`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`; });
  rels+=`<Relationship Id="rId${n+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId${n+2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/></Relationships>`;
  files.push({name:'[Content_Types].xml',data:TE.encode(ct)});
  files.push({name:'_rels/.rels',data:TE.encode(rootRels)});
  files.push({name:'docProps/core.xml',data:TE.encode(core)});
  files.push({name:'xl/workbook.xml',data:TE.encode(wb)});
  files.push({name:'xl/_rels/workbook.xml.rels',data:TE.encode(rels)});
  files.push({name:'xl/styles.xml',data:TE.encode(REPORT_LAYOUT.styles)});
  files.push({name:'xl/theme/theme1.xml',data:TE.encode(REPORT_LAYOUT.theme)});
  for(const p of sheetParts) files.push({name:'xl/worksheets/'+p.name,data:p.data});
  return zipStore(files);
}
/* تصدير واحد بيستخدمه زرار التصدير و«ابدأ ملف جديد». بيرجع {name,folder,fromSheet} أو {name:null} */
/* ---------- التصدير من ملفه نفسه: بنكتب خانات البيانات بس، والمعادلات والتنسيق زي ما هي ---------- */
function srcXmlText(files,name){
  const f=(files||[]).find(x=>x.name===name);
  if(!f) return '';
  const data=f.data||f.content;
  if(!data) return '';
  try{ return new TextDecoder('utf-8').decode(data); }catch(_){ return ''; }
}
function srcParts(wb){
  const map=(wb&&wb.files)||{}, out=[];
  for(const k of Object.keys(map)){
    if(!k||k.charCodeAt(0)===1) continue;
    const e=map[k], data=e&&(e.content||e.data);
    if(data) out.push({name:k,data});
  }
  return out;
}
function srcSheetPaths(files){
  const wbx=srcXmlText(files,'xl/workbook.xml'), rels=srcXmlText(files,'xl/_rels/workbook.xml.rels');
  const relMap={};
  rels.replace(/<Relationship\b([^>]*)\/?>/g,(m,attrs)=>{
    const id=/Id="([^"]*)"/.exec(attrs), t=/Target="([^"]*)"/.exec(attrs);
    if(id&&t) relMap[id[1]]=t[1];
    return m;
  });
  const out=[];
  wbx.replace(/<sheet\b([^>]*)\/?>/g,(m,attrs)=>{
    const nm=/name="([^"]*)"/.exec(attrs), rid=/r:id="([^"]*)"/.exec(attrs);
    if(!nm||!rid) return m;
    let target=relMap[rid[1]]||'';
    if(target.startsWith('/')) target=target.slice(1);
    else if(!target.startsWith('xl/')) target='xl/'+target;
    out.push({name:nm[1],path:target});
    return m;
  });
  return out;
}
function srcColIndex(letters){ let n=0; for(const ch of letters) n=n*26+(ch.charCodeAt(0)-64); return n; }
function srcCellXml(ref,val){
  const esc=String(val).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return {num:v=>`<c r="${ref}"${v}><v>${numText2(val)}</v></c>`,
          str:v=>`<c r="${ref}"${v} t="inlineStr"><is><t xml:space="preserve">${esc}</t></is></c>`};
}
function numText2(n){ const v=Math.round(n*100)/100; return Number.isInteger(v)?String(v):String(v); }
/* بنكتب خانات البيانات في ورقته. أي خانة فيها معادلة في ملفه بتفضل زي ما هي */
function patchSheetXml(xml,cells){
  let out=xml;
  for(const ref of Object.keys(cells)){
    const m=/^([A-Z]+)(\d+)$/.exec(ref); if(!m) continue;
    const val=cells[ref], row=+m[2], col=srcColIndex(m[1]);
    const esc=ref.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const re=new RegExp('<c r="'+esc+'"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)');
    const hit=re.exec(out);
    const isStr=typeof val==='string';
    if(hit){
      if(hit[2]&&/<f[\s>]/.test(hit[2])) continue;
      const attrs=hit[1].replace(/\s+t="[^"]*"/g,'');
      const body=isStr
        ? `<c r="${ref}"${attrs} t="inlineStr"><is><t xml:space="preserve">${String(val).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}</t></is></c>`
        : `<c r="${ref}"${attrs}><v>${numText2(val)}</v></c>`;
      out=out.slice(0,hit.index)+body+out.slice(hit.index+hit[0].length);
      continue;
    }
    /* الخانة مش موجودة في الورقة: بنحطها في مكانها بالترتيب جوه الصف */
    const rowRe=new RegExp('<row r="'+row+'"([^>]*?)(/>|>([\\s\\S]*?)</row>)');
    const rh=rowRe.exec(out);
    if(!rh) continue;
    const attrs=rh[1];
    const body=isStr
      ? `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${String(val).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}</t></is></c>`
      : `<c r="${ref}"><v>${numText2(val)}</v></c>`;
    if(rh[2]==='/'){ out=out.slice(0,rh.index)+`<row r="${row}"${attrs}>${body}</row>`+out.slice(rh.index+rh[0].length); continue; }
    const inner=rh[3]||'';
    let insertAt=-1;
    const cre=/<c r="([A-Z]+)\d+"/g; let cm;
    while((cm=cre.exec(inner))){
      if(srcColIndex(cm[1])>col){ insertAt=cm.index; break; }
    }
    const newInner=insertAt>=0?inner.slice(0,insertAt)+body+inner.slice(insertAt):inner+body;
    out=out.slice(0,rh.index)+`<row r="${row}"${attrs}>${newInner}</row>`+out.slice(rh.index+rh[0].length);
  }
  return out;
}
/* كل خانات البيانات اللي التطبيق بيملكها في الشهر ده، بإحداثيات ورقته */
function sourceMonthCells(key,months,rows){
  const m=(months||{})[key]; if(!m||!m.days) return {};
  const cells={};
  const shiftsFor=dk=>rows.filter(r=>r&&r.date===dk);
  for(const dk of Object.keys(m.days)){
    const day=+dk.slice(8,10); if(!(day>=1&&day<=31)) continue;
    const r=2+day, rec=m.days[dk]||{};
    const sh=shiftsFor(dk);
    const pm=sh.find(x=>x.shift==='pm'), am=sh.find(x=>x.shift==='am');
    if(pm){ cells['C'+r]=encSheet(pm.start); cells['B'+r]=encSheet(pm.end); }
    if(am){ cells['E'+r]=encSheet(am.start); cells['D'+r]=encSheet(am.end); }
    const fTxt=fCellText(rec); if(fTxt) cells['F'+r]=fTxt;
    if(rec.area) cells['G'+r]=rec.area;
    let mins=null;
    if(typeof rec.hours==='number') mins=Math.round(rec.hours*60);
    else if(sh.length) mins=Math.round(sh.reduce((t,x)=>t+((x.end-x.start+1440)%1440),0));
    if(mins!==null&&mins>0) cells['H'+r]=encHours(mins);
    const outTotal=Math.round(dayOut(dk).total*100)/100;
    const outVal=outTotal>0?outTotal:(typeof rec.out==='number'?rec.out:null);
    if(outVal!==null&&outVal!==undefined) cells['J'+r]=outVal;
    if(typeof rec.in==='number') cells['K'+r]=rec.in;
    if(day===1&&typeof m.opening==='number') cells['L3']=m.opening;
  }
  return cells;
}
/* الملف اللي بيتبعت للشركة: نسخة من ملفه، خانات البيانات بس هي اللي بتتغير */
function exportFromSource(b64,months,rows){
  let wb=null;
  try{ wb=XLSX.read(b64,{type:'base64',bookFiles:true}); }catch(_){ return null; }
  const files=srcParts(wb);
  if(!files.length) return null;
  const paths=srcSheetPaths(files);
  if(!paths.length) return null;
  const byName=new Map(paths.map(p=>[p.name,p.path]));
  const patched=new Map();
  for(const key of Object.keys(months||{})){
    const m=months[key]; if(!m||typeof m.sheet!=='number') continue;
    const sheet=paths[m.sheet]; if(!sheet) continue;
    const cells=sourceMonthCells(key,months,rows||[]);
    if(!Object.keys(cells).length) continue;
    const xml=patched.has(sheet.path)?patched.get(sheet.path):srcXmlText(files,sheet.path);
    if(!xml) continue;
    patched.set(sheet.path,patchSheetXml(xml,cells));
  }
  if(!patched.size) return null;
  const outFiles=files.map(f=>patched.has(f.name)?{name:f.name,data:TE.encode(patched.get(f.name))}:f);
  const bytes=zipStore(outFiles);
  return b64bytes(bytes);
}

function runExport(chosenName,year){
  const name=cleanExportName(chosenName);
  const y=Number.isInteger(year)?year:exportYearOfKey(R.month||month||dateKey());
  const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  try {
    /* v8.8: التصدير بقى ورقة التطبيق نفسه، فيها عمود «دقايق» جانب ساعات اللودر.
       ملفه الأصلي ما ينفعش يتزاد فيه عمود (الكتابة عليه بتغيّر خانات بس)، فبنصدّر
       نفس التخطيط بأعمدته وشكل رؤوسه ومعادلاته. */
    const hasSource=false;
    if(hasSource){
      const updates=exportSourceUpdates(y);
      /* حتى لو مفيش أي خانة تتكتب، الملف بيتحفظ زي ما هو (نسخة من ملفه) */
      const raw=bridge.saveExportFromSource(JSON.stringify(updates),name);
      if(raw){
        let o={};
        try { o=JSON.parse(raw); } catch(_) {}
        return {name:o.name||name,folder:o.folder||'التنزيلات',fromSheet:true,publicOk:true};
      }
      return {name:null,fromSheet:false,publicOk:false};
    }
    const bytes=buildWorkbook(y);
    const b64=b64bytes(bytes);
    if(bridge){
      const saved=saveFilePublic(b64,name,mime);
      if(saved) return {name:saved.name,folder:saved.folder,fromSheet:false,publicOk:true};
      return {name:null,fromSheet:false,publicOk:false};
    }
    const blob=new Blob([bytes],{type:mime}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; a.click();
    return {name:name,folder:'',fromSheet:false,publicOk:true};
  } catch(_) {}
  return {name:null,fromSheet:false,publicOk:false};
}
/* بعد أي حفظ: نعرض اسم الملف وزر مشاركة يفتح شيت المشاركة (واتساب الأول) */
function exportResult(r){
  if(!r||!r.name){
    if(r&&r.publicOk===false){
      openSheet('مقدرتش أحفظ الملف',`<p class="sheet-copy">مقدرتش أحفظ ملف الإكسل في التنزيلات على الموبايل ده. جرّب تاني، ولو المشكلة فضلت قولّي.</p><button type="button" class="secondary" id="done-saved">تمام</button>`);
      $('done-saved').onclick=closeSheet;
      return r;
    }
    exportFailed(); return null;
  }
  saveState({...state,lastExport:{name:r.name,at:Date.now()}});
  const folder=r.folder||'التنزيلات';
  openSheet('ملف الإكسل اتحفظ',`<p class="sheet-copy">اتحفظ في ${escHtml(folder)} · <bdi class="file-name">${escHtml(r.name)}</bdi></p><p class="sheet-copy">ابعته على واتساب للزميل اللي معاك في الشيت.</p><button type="button" class="primary" id="do-share-saved">${localIcon('export')} مشاركة</button><button type="button" class="secondary" id="done-saved">تمام</button>`);
  $('done-saved').onclick=closeSheet;
  $('do-share-saved').onclick=()=>{closeSheet();shareSaved(r.name);};
  return r;
}
/* سبب فشل المشاركة بيتسجل مرتين: جملة بالمصري تبان في الإعدادات،
   وكود تقني قصير في shareTrace ما بيتعرضش، عشان لو احتاج نتتبعه بعدين. */
function rememberShareError(message,code){
  try { saveState({...state,shareErr:String(message||'').slice(0,300),shareTrace:String(code||'').slice(0,300)}); } catch(_) {}
}
/* اسم ملف المشاركة: نفس الاسم كل يوم، فالملف بيتستبدل مكانه بدل ما تتراكم نسخ (٢) (٣) في التنزيلات */
function shareFileName(){ return 'loader-hours-'+dateKey()+'.xlsx'; }
/* بيكتب ملف المشاركة: لو ملف اليوم موجود بيتستبدل، ولو مش موجود بيتكتب من الأول.
   بيرجع {name} لما ينجح، أو {err} بكود قصير لما يفشل. */
function writeShareFile(b64,name,mime){
  const replace=(bridge&&typeof bridge.saveExportReplace==='function')?bridge.saveExportReplace.bind(bridge):null;
  const plain=(bridge&&typeof bridge.saveExport==='function')?bridge.saveExport.bind(bridge):null;
  let code=(replace||plain)?'write':'no-bridge';
  const call=fn=>{
    if(!fn) return '';
    try { return String(fn(b64,name,mime)||''); }
    catch(err) { code='js:'+((err&&err.message)||err||''); return ''; }
  };
  let raw=call(replace);
  /* لو مسار الاستبدال ما رجعش ملف، بنرجع لمسار التصدير القديم بدل ما نفشل */
  if(!raw) raw=call(plain);
  if(!raw) return {err:code};
  let o=null; try { o=JSON.parse(raw); } catch(_) { o=null; }
  if(!o||!o.name) return {err:'write-json'};
  return {name:o.name,folder:o.folder||'التنزيلات'};
}
/* بيفتح شيت المشاركة من غير أي توست، عشان نعرف نجرّب تاني لو الملف مش موجود */
function shareQuiet(name){
  if(!name) return false;
  if(!(bridge&&typeof bridge.shareSaved==='function')) return false;
  try { return !!bridge.shareSaved(name); } catch(_) { return false; }
}
/* مشاركة ملف اتكتب قبل كده: لو لسه في التنزيلات بيتفتح على طول،
   ولو اتمسح (أو التطبيق اتثبت من جديد) بنعمل ملف النهاردة من بياناته الحالية ونشاركه */
function shareSaved(name){
  if(!name) return !!shareCurrent();
  if(shareQuiet(name)){ toast('اتفتح شيت المشاركة: ⁨'+name+'⁩'); return true; }
  return !!shareCurrent();
}
/* «مشاركة آخر ملف محفوظ» في الإعدادات: نفس القاعدة — آخر ملف لو موجود، وإلا ملف جديد من البيانات الحالية */
function shareLast(){
  const name=state.lastExport&&state.lastExport.name;
  if(name&&shareQuiet(name)){ toast('اتفتح شيت المشاركة: ⁨'+name+'⁩'); return true; }
  return !!shareCurrent();
}
/* مشاركة الشيت: بنعمل ملف النهاردة من البيانات الحالية ونفتح عليه شيت المشاركة.
   اسم الملف واحد لكل يوم، فالتنزيلات ما بتتراكمش؛ ولو الملف اتمسح بينا وبين المشاركة
   بنكتبه تاني ونحاول مرة كمان. الرسالة اللي بتظهرله دايمًا مفهومة، من غير أرقام بناء. */
function shareCurrent(){
  if(!state.rows.length && !Object.keys(dayTexts()).length){ toast('لسه مفيش بيانات تشاركها. سجّل وردية الأول.'); return null; }
  const y=exportYearOfKey(R.month||month||dateKey());
  const name=shareFileName();
  const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if(!(bridge&&typeof bridge.shareSaved==='function')){
    const msg='المشاركة مش متاحة في النسخة دي. جرّب تقفل التطبيق وتفتحه تاني.';
    rememberShareError(msg,'no-share-bridge'); toast(msg); return null;
  }
  let b64='';
  try { b64=b64bytes(buildWorkbook(y)); }
  catch(err){
    const msg='مقدرتش أجهّز ملف الإكسل من بياناتك. جرّب تاني.';
    rememberShareError(msg,'page:'+((err&&err.message)||err||'')); toast(msg); return null;
  }
  let lastCode='share';
  for(let attempt=0;attempt<2;attempt++){
    const w=writeShareFile(b64,name,mime);
    if(!w.name){
      const msg='مقدرتش أحفظ الملف في التنزيلات. جرّب تاني، ولو المشكلة فضلت قولّي.';
      rememberShareError(msg,w.err||'write'); toast(msg); return null;
    }
    if(shareQuiet(w.name)){
      saveState({...state,lastExport:{name:w.name,at:Date.now()},shareErr:null,shareTrace:null});
      toast('اتحفظ في التنزيلات واتبعته: ⁨'+w.name+'⁩');
      return {name:w.name};
    }
    lastCode='share:'+(attempt+1);
  }
  const msg='الملف اتحفظ في التنزيلات، بس شيت المشاركة ما فتحش. جرّب تاني من الإعدادات ← «مشاركة آخر ملف محفوظ».';
  rememberShareError(msg,lastCode); toast(msg);
  return null;
}
/* الحفظ العادي: ملف إكسل شيت الشركة (مش JSON) */
function saveExcel(){
  if(!state.rows.length && !Object.keys(dayTexts()).length){ toast('لسه مفيش بيانات تحفظها. سجّل وردية الأول.'); return null; }
  askExportName(exportYearOfKey(R.month||month||dateKey()));
  return null;
}
/* «ابدأ ملف جديد»: يحفظ نسخة من شيطه الأول، وبعد ما يتأكد إنها اتكتبت، يمسح كل البيانات ويسيب الإعدادات */
function startNewFile(){
  const name=cleanExportName('');
  openSheet('ابدأ ملف جديد',`<p class="sheet-copy">هيتم الأول حفظ نسخة من شيتك بكل بياناتك باسم:<br><bdi class="file-name">${escHtml(name)}</bdi><br>وبعد ما نتأكد إنها اتكتبت، تتمسح كل البيانات: الورديات، ملاحظات الأيام، الجاز، عداد الزيت وسجله، ونسخة الشيت اللي في التطبيق — والتطبيق يبقى فاضي جاهز للشيت الجديد.</p><p class="sheet-copy">الإعدادات بتفضل زي ما هي: المظهر، لون التطبيق، ترتيب التابات، ومدة الزيت.</p><button type="button" class="primary danger-btn" id="newfile-go">احفظ نسخة وامسح البيانات</button><button type="button" class="secondary" id="newfile-cancel">رجوع</button>`);
  $('newfile-cancel').onclick=closeSheet;
  $('newfile-go').onclick=()=>{
    closeSheet();
    const r=runExport();
    const needSheet=Boolean(bridge&&typeof bridge.saveExportFromSource==='function'&&typeof bridge.hasSource==='function'&&bridge.hasSource());
    if(!r.name||(needSheet&&!r.fromSheet)){ toast(r.publicOk===false?'مقدرتش أحفظ الملف في التنزيلات، فما اتمسحش أي حاجة. جرّب تاني.':'التصدير ما تمش، فما اتمسحش أي حاجة. جرّب تاني.'); return; }
    if(!clearAllData()){ toast('النسخة اتحفظت ('+r.name+') بس المسح ما تمش. جرّب تاني.'); return; }
    month=dateKey().slice(0,7); R.month=null;
    ensureYearSheet();
    month=dateKey().slice(0,7); R.month=month;
    resetEntry(); applyTabOrder(); renderOil(); renderMonth(); show('month');
    toast('اتحفظت النسخة: \u2068'+r.name+'\u2069 — التطبيق بقى فاضي وجاهز للشيت الجديد.');
  };
}
/* يمسح كل البيانات ويسيب الإعدادات */
function clearAllData(){
  const keepTheme=state.theme, keepAccent=state.accent, keepTabs=cleanTabs(state.tabs), keepLimit=state.oil&&state.oil.limit, keepArea=state.lastArea;
  const fresh={...freshState(),theme:keepTheme,accent:keepAccent,tabs:keepTabs,lastArea:keepArea,oil:{...initialOil(),limit:keepLimit||70}};
  if(!saveState(fresh)) return false;
  try { if(bridge&&typeof bridge.clearSources==='function') bridge.clearSources(); } catch(_) {}
  try { localStorage.removeItem(storeKey+'-draft'); } catch(_) {}
  applyTheme(); applyAccent();
  return true;
}
function exportReport(){
  const keys=monthKeys();
  if(!keys.length){ toast('لسه مفيش بيانات تتصدّر.'); return; }
  openSheet('تصدير الشيت',`<p class="sheet-copy">هيتعمل ملف Excel فيه الشهور كلها بنفس شكل شيتك (${num(keys.length)} شهر)، وتقدر تبعته واتس للشركة.</p><button type="button" class="primary" id="do-export">تصدير ومشاركة</button><button type="button" class="secondary" id="cancel-export">رجوع</button>`);
  $('cancel-export').onclick=closeSheet;
  $('do-export').onclick=()=>{
    closeSheet();
    askExportName(exportYearOfKey(R.month||month));
  };
}
/* شيت جديد من غير ملف: 12 شهر لسنة الموبايل، بنفس هيكل شيت الشركة وبلا أي بيانات */
function currentYearReport(year){
  const y=Number.isInteger(year)?year:new Date().getFullYear();
  const months={}, order=[];
  for(let i=0;i<12;i++){
    const key=`${y}-${pad(i+1)}`;
    months[key]={sheet:i,name:String(SHEET_NAMES[i]||'').trim(),opening:null,days:{},summary:{}};
    order.push(key);
  }
  return {months,order,autoYear:y,fileYear:y,yearNormalised:true,autoAt:Date.now()};
}
function ensureYearSheet(){
  try {
    if(!state||typeof state!=='object') return false;
    if(monthKeys().length) return false;      /* فيه شهور بالفعل: ممنوع نلمسها */
    if(state.rows.length) return false;        /* فيه ورديات: ممنوع نلمسها */
    if(state.report&&state.report.importedAt) return false; /* جه من ملف مستورد */
    const rep=currentYearReport(new Date().getFullYear());
    if(!saveState({...state,report:rep})) return false;
    const now=dateKey().slice(0,7);
    month=now; R.month=now; monthAuto=now; reportAuto=now;
    return true;
  } catch(_) { return false; }
}
/* مرة واحدة: بيانات اتستوردت قبل قاعدة السنة الواحدة بتتظبط على سنة ملفها */
function normaliseLegacyYears(){
  try {
    const rep=reportOf();
    if(rep.fileYear||rep.yearNormalised===true||!rep.importedAt) return false;
    const y=dominantYearOf(rep.months); if(!y) return false;
    const sh=shiftYearDates(rep,state.rows,y);
    return saveState({...state,rows:sh.rows,report:{...rep,months:sh.months,order:sh.order,fileYear:y,yearNormalised:true}});
  } catch(_) { return false; }
}
function initReport(){
  if(!state.report||typeof state.report!=='object') state.report={months:{},order:[]};
  const keys=monthKeys();
  const now=dateKey().slice(0,7);
  R.month=keys.includes(now)?now:(keys.length?keys[keys.length-1]:now);
  reportAuto=R.month;
  show("entry");
}
function bootStep(name,fn){ try { fn(); } catch(e) { console.error('boot:'+name,e); } }
bootStep('entry',resetEntry);
bootStep('theme',applyTheme);
bootStep('accent',applyAccent);
bootStep('oil',renderOil);
bootStep('prefill',()=>{ if(!draftRestored&&validDate(draftDate)){ loadEntryDay(draftDate); times=draftByShift[selectedShift()]; refreshEntry(); } });
bootStep('years',normaliseLegacyYears);
bootStep('autosheet',ensureYearSheet);
bootStep('report',initReport);
bootStep('tabs',applyTabOrder);
bootStep('midnight',scheduleMidnight);
bootStep('draft',restoreDraft);
bootStep('today',()=>{ rollFormToToday(); followTodayMonth(); });
bootStep('restartlog',()=>{
  let flag=null;
  try { flag=localStorage.getItem('loader-open-log-once'); localStorage.removeItem('loader-open-log-once'); } catch(_) { flag=null; }
  if(!flag) return;
  const keys=monthKeys(), now=dateKey().slice(0,7);
  month=keys.includes(now)?now:(keys.length?keys[keys.length-1]:now);
  R.month=month; monthAuto=month; reportAuto=month;
  show('log');
});
