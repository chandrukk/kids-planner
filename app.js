{
const TZ='America/New_York';
const CATS={class:'Class',exam:'Exam or contest',sport:'Sport',school:'School',meeting:'Meeting or event',appt:'Appointment',deadline:'Deadline',break:'No class or break',other:'Other'};
const LEAD_DEF={class:[60],exam:[1440,60],sport:[60],school:[1440],meeting:[1440],appt:[1440,60],deadline:[2880],break:[],other:[60]};
const COLORS=['#e4572e','#2e86ab','#3bb273','#8e44ad','#f2a541','#d81159'];
const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december'];
const TABS=[['today','Today'],['week','Week'],['month','Month'],['lunch','Lunch'],['add','Add'],['import','Import'],['photos','Photos'],['family','Family']];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,10);
const pad2=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());
const pd=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addD=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
const todayS=()=>{try{return new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}catch(e){return ymd(new Date())}};
const mon=s=>{const d=pd(s);const w=(d.getDay()+6)%7;return addD(s,-w)};
const fmtDay=s=>pd(s).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'});
const fmtShort=s=>pd(s).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
const fmtT=t=>{if(!t)return '';let[h,m]=t.split(':').map(Number);const ap=h>=12?'pm':'am';h=h%12||12;return h+(m?':'+pad2(m):'')+ap};
const toMin=t=>{const[h,m]=t.split(':').map(Number);return h*60+m};
const leadTxt=m=>(m=+m||0)>=1440?(m/1440)+(m===1440?' day':' days'):m>=60?(m/60)+(m===60?' hour':' hours'):m+' min';

let S={v:1,kids:[],programs:[],events:[],lunch:{},fav:[],lead:{}};
let canEdit=true,db=null,ref=null,mode='local',loaded=false,ready=false,loadErr='';
let tab='today',filter=new Set(),weekStart=mon(todayS()),monthCur=todayS().slice(0,7),monthSel=todayS(),lunchWeek=mon(todayS());
let importRows=[],importProg='';
let photos=[],photoRows=[],photoInfo=null,photoBusy='',photoErr='',photoFor='',photoTag='School calendar',photoProg='',photoFilter='';
try{const h=location.hash.slice(1);if(TABS.some(t=>t[0]===h))tab=h}catch(e){}

/* ---------- storage ---------- */
let saveTimer=null,saving=false,again=false,dirty=false;
function save(){if(!canEdit)return;if(mode==='db'&&!ready){toast('Still loading. Try again in a moment.');return}dirty=true;clearTimeout(saveTimer);saveTimer=setTimeout(()=>{saveTimer=null;flush()},500)}
async function flush(){
  if(saving){again=true;return}
  saving=true;
  try{
    const body=JSON.parse(JSON.stringify(S));
    if(mode==='db')await ref.set(body);
    else{try{localStorage.setItem('kidsplanner',JSON.stringify(body))}catch(e){}}
  }catch(e){toast('Could not save. Check your connection.');}
  saving=false;if(again){again=false;flush();return}
  if(!saveTimer)dirty=false;
}
function norm(x){
  const o=Object.assign({v:1,kids:[],programs:[],events:[],lunch:{},fav:[],lead:{}},x||{});
  ['kids','programs','events','fav'].forEach(k=>{if(!Array.isArray(o[k]))o[k]=[]});
  if(typeof o.lunch!=='object'||!o.lunch)o.lunch={};
  if(typeof o.lead!=='object'||!o.lead)o.lead={};
  const D=/^\d{4}-\d{2}-\d{2}$/,T=/^\d{2}:\d{2}$/;
  o.events=o.events.filter(e=>e&&typeof e==='object'&&D.test(e.date)).map(e=>Object.assign({},e,{endDate:D.test(e.endDate||'')?e.endDate:'',start:T.test(e.start||'')?e.start:'',end:T.test(e.end||'')?e.end:'',kids:Array.isArray(e.kids)?e.kids:[],skip:Array.isArray(e.skip)?e.skip.filter(x=>D.test(x)):[],rep:e.rep&&Array.isArray(e.rep.days)?{days:e.rep.days.map(Number).filter(x=>x>=0&&x<7),until:D.test(e.rep.until||'')?e.rep.until:'',count:+e.rep.count||0}:null}));
  o.events=o.events.map(e=>Object.assign(e,{id:String(e.id||uid()),title:String(e.title??''),cat:own(CATS,e.cat)?e.cat:'other',program:typeof e.program==='string'?e.program:'',place:String(e.place??''),notes:String(e.notes??''),kids:e.kids.map(String)}));
  o.events.forEach(e=>{if(e.rep){e.rep.interval=Math.max(1,Math.min(8,parseInt(e.rep.interval,10)||1));if(!e.rep.days.length)e.rep=null}});
  o.programs=o.programs.filter(p=>p&&typeof p==='object'&&p.id).map(p=>({id:String(p.id),name:String(p.name??'Program')}));
  o.fav=o.fav.filter(f=>typeof f==='string'&&f.trim());
  const L={};Object.entries(o.lunch).forEach(([w,v])=>{if(/^\d{4}-\d{2}-\d{2}$/.test(w)&&v&&typeof v==='object'){L[w]={};Object.entries(v).forEach(([k,a])=>{if(Array.isArray(a))L[w][k]=[0,1,2,3,4].map(i=>typeof a[i]==='string'?a[i]:'')})}});o.lunch=L;
  const LD={};Object.entries(o.lead).forEach(([c,a])=>{if(own(CATS,c)&&Array.isArray(a))LD[c]=a.map(Number).filter(n=>Number.isFinite(n)&&n>0&&n<=43200)});o.lead=LD;
  o.kids=o.kids.filter(k=>k&&typeof k==='object'&&k.id).map(k=>Object.assign({},k,{id:String(k.id),name:String(k.name??'Kid'),grade:String(k.grade??''),school:String(k.school??''),color:/^#[0-9a-f]{6}$/i.test(k.color||'')?k.color:'#888888'}));
  return o;
}
function boot(){
  loadLocal();
  photosLoad();
  if('serviceWorker' in navigator){try{navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}}
}
function loadLocal(){let r=null;try{r=localStorage.getItem('kidsplanner')}catch(e){}
  if(r){try{S=norm(JSON.parse(r))}catch(e){try{localStorage.setItem('kidsplanner-damaged-'+Date.now(),r)}catch(x){}S=norm({});loadErr='Your saved planner could not be read, so it was set aside on this phone. Restore a backup file from the Family tab.'}}
  loaded=true;safeRender()}
function safeRender(){try{render()}catch(e){console.error(e);try{localStorage.setItem('kidsplanner-damaged-'+Date.now(),JSON.stringify(S))}catch(x){}S=norm({});loadErr='Something in the saved planner was broken. Restore a backup file from the Family tab.';render()}}
function flushNow(){if(saveTimer){clearTimeout(saveTimer);saveTimer=null}if(dirty&&mode!=='db'){try{localStorage.setItem('kidsplanner',JSON.stringify(S))}catch(e){}dirty=false}}
addEventListener('pagehide',flushNow);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushNow()});

/* ---------- model ---------- */
const kid=id=>S.kids.find(k=>k.id===id);
const prog=id=>S.programs.find(p=>p.id===id);
const kidColor=id=>(kid(id)||{}).color||'#999';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const leadFor=c=>(own(S.lead,c)&&Array.isArray(S.lead[c]))?S.lead[c]:(own(LEAD_DEF,c)?LEAD_DEF[c]:[60]);
function blockedDates(){
  const m={};
  S.events.filter(e=>e.cat==='break'&&e.program).forEach(e=>{let d=e.date;const end=e.endDate&&e.endDate>e.date?e.endDate:e.date;let n=0;while(d<=end&&n<120){(m[e.program]=m[e.program]||new Set()).add(d);d=addD(d,1);n++}});
  return m;
}
function occ(from,to){
  const out=[],bl=blockedDates();
  for(const e of S.events){
    if(e.rep&&e.rep.days&&e.rep.days.length){
      let d=e.date,n=0,i=0;const until=e.rep.until||'9999-12-31',max=e.rep.count||0,iv=e.rep.interval||1,w0=mon(e.date);
      while(d<=to&&d<=until&&i<3000){
        i++;
        if(e.rep.days.includes(pd(d).getDay())&&(iv===1||Math.round((pd(mon(d))-pd(w0))/6048e5)%iv===0)){
          n++;if(max&&n>max)break;
          if(d>=from){
            const skipped=(e.skip||[]).includes(d);
            const blocked=e.program&&bl[e.program]&&bl[e.program].has(d);
            out.push({e,date:d,off:skipped||blocked,why:blocked?'No class':skipped?'Skipped':'',n,max});
          }
        }
        d=addD(d,1);
      }
    }else{
      const end=e.endDate&&e.endDate>e.date?e.endDate:e.date;
      if(end<from||e.date>to)continue;
      let d=e.date<from?from:e.date,i=0;
      while(d<=end&&d<=to&&i<120){out.push({e,date:d,multi:end!==e.date,first:d===e.date});d=addD(d,1);i++}
    }
  }
  const vis=out.filter(o=>!filter.size||!o.e.kids||!o.e.kids.length||o.e.kids.some(k=>filter.has(k)));
  vis.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.e.start||'00:00')<(b.e.start||'00:00')?-1:1);
  const byDay={};vis.forEach(o=>{if(o.e.start&&!o.off)(byDay[o.date]=byDay[o.date]||[]).push(o)});
  Object.values(byDay).forEach(arr=>{for(let i=0;i<arr.length;i++)for(let j=i+1;j<arr.length;j++){const a=arr[i],b=arr[j];const as=toMin(a.e.start),ae=a.e.end?toMin(a.e.end):as+60,bs=toMin(b.e.start),be=b.e.end?toMin(b.e.end):bs+60;if(as<be&&bs<ae){a.clash=b.e.title;b.clash=a.e.title}}});
  return vis;
}
function startDate(o){const[y,m,d]=o.date.split('-').map(Number);if(!o.e.start)return new Date(y,m-1,d,8,0);const[h,mi]=o.e.start.split(':').map(Number);return new Date(y,m-1,d,h,mi)}
function headsUp(o){if(o.off||(o.multi&&!o.first))return false;const now=Date.now(),st=startDate(o).getTime();if(st<now)return false;return leadFor(o.e.cat).some(l=>now>=st-l*60000)}

/* ---------- google calendar link ---------- */
function gcal(e,date){
  const p=new URLSearchParams();p.set('action','TEMPLATE');p.set('text',e.title);
  const d0=(date||e.date).replace(/-/g,'');
  if(e.start){const end=e.end||(()=>{const m=Math.min(toMin(e.start)+60,1439);return pad2(Math.floor(m/60))+':'+pad2(m%60)})();p.set('dates',d0+'T'+e.start.replace(':','')+'00/'+d0+'T'+end.replace(':','')+'00');p.set('ctz',TZ)}
  else{const last=e.endDate&&e.endDate>e.date&&!date?e.endDate:(date||e.date);p.set('dates',(date||e.date).replace(/-/g,'')+'/'+addD(last,1).replace(/-/g,''))}
  const kn=(e.kids||[]).map(k=>(kid(k)||{}).name).filter(Boolean).join(', ');
  const pr=prog(e.program);
  p.set('details',[kn&&('For: '+kn),pr&&('Program: '+pr.name),e.notes].filter(Boolean).join('\n'));
  if(e.place)p.set('location',e.place);
  if(e.rep&&e.rep.days&&e.rep.days.length&&!date){
    const by=e.rep.days.map(d=>['SU','MO','TU','WE','TH','FR','SA'][d]).join(',');
    let r='RRULE:FREQ=WEEKLY;'+((e.rep.interval||1)>1?'INTERVAL='+e.rep.interval+';':'')+'BYDAY='+by;if(e.rep.count)r+=';COUNT='+e.rep.count;else if(e.rep.until)r+=';UNTIL='+(e.start?addD(e.rep.until,1).replace(/-/g,'')+'T045959Z':e.rep.until.replace(/-/g,''));
    p.set('recur',r);
  }
  return 'https://calendar.google.com/calendar/render?'+p.toString();
}

/* ---------- render ---------- */
function render(){
  document.getElementById('today').textContent=fmtDay(todayS());
  document.getElementById('kidchips').innerHTML=S.kids.length>1?S.kids.map(k=>`<button class="chip" data-k="${esc(k.id)}" aria-pressed="${filter.has(k.id)}"><span class="dot" style="background:${esc(k.color)}"></span>${esc(k.name)}</button>`).join(''):'';
  const tabs=TABS.filter(t=>canEdit||!['add','import','photos'].includes(t[0]));
  if(!tabs.some(t=>t[0]===tab))tab='today';
  document.getElementById('tabs').innerHTML=tabs.map(t=>`<button data-tab="${t[0]}" ${t[0]===tab?'aria-current="page"':''}>${t[1]}</button>`).join('');
  let h='';
  if(loadErr)h+=`<div class="note warn">${esc(loadErr)}</div>`;
  if(loaded&&!S.kids.length&&canEdit&&tab!=='family')h+=`<div class="panel"><h2>Start by adding your kids</h2><p class="sub">Give each kid a colour and grade. Grades let the app match newsletter dates like "Gr 4-9" to the right kid.</p><div class="row"><button class="btn pri" data-go="family">Add kids</button></div></div>`;
  h+=({today:vToday,week:vWeek,month:vMonth,lunch:vLunch,add:()=>voicePromo()+vForm(null),import:vImport,photos:vPhotos,family:vFamily}[tab])();
  document.getElementById('main').innerHTML=h;
  const fab=document.getElementById('fab');if(fab)fab.hidden=!(canEdit&&S.kids.length&&['today','week','month'].includes(tab));
}
function itemHTML(o,showDate){
  const e=o.e,ks=(e.kids||[]).filter(kid);
  const bar=ks.length?ks.map(k=>`<i style="background:${esc(kidColor(k))}"></i>`).join(''):'<i style="background:var(--line)"></i>';
  const pr=prog(e.program);
  const tags=[];
  if(o.off)tags.push(`<span class="tag">${esc(o.why)}</span>`);
  if(o.clash)tags.push(`<span class="tag clash">Clashes with ${esc(o.clash)}</span>`);
  if(headsUp(o))tags.push(`<span class="tag soon">Coming up</span>`);
  if(e.cat==='exam')tags.push(`<span class="tag exam">Exam</span>`);
  if(e.cat==='break')tags.push(`<span class="tag">No class</span>`);
  if(o.max)tags.push(`<span class="tag">${o.n} of ${o.max}</span>`);
  const time=e.start?`${fmtT(e.start)}${e.end?`<small>to ${fmtT(e.end)}</small>`:''}`:`All day${o.multi?`<small>to ${esc(fmtShort(e.endDate).replace(/^\w+, /,''))}</small>`:''}`;
  const meta=[showDate?esc(fmtShort(o.date)):'',ks.map(k=>esc(kid(k).name)).join(', '),pr?esc(pr.name):'',e.place?esc(e.place):''].filter(Boolean).map(x=>`<span>${x}</span>`).join('');
  return `<button class="item${o.off?' off':''}" data-ev="${esc(e.id)}" data-date="${esc(o.date)}"><span class="t">${time}</span><span class="bar">${bar}</span><span><span class="ti">${esc(e.title)}</span><span class="me">${meta}${tags.join('')}</span></span></button>`;
}
function dayList(d,list){const arr=list.filter(o=>o.date===d);return arr.length?arr.map(o=>itemHTML(o)).join(''):'<div class="empty">Nothing planned</div>'}
function lunchLine(d){const wk=mon(d),w=(pd(d).getDay()+6)%7;if(w>4)return '';const L=S.lunch[wk]||{};const ks=S.kids.filter(k=>!filter.size||filter.has(k.id));const parts=ks.map(k=>L[k.id]&&L[k.id][w]?`<span><span class="dot" style="background:${esc(k.color)}"></span> ${esc(k.name)}: ${esc(L[k.id][w])}</span>`:'').filter(Boolean);return parts.length?`<div class="me" style="font-size:14px;color:var(--mute);display:flex;flex-wrap:wrap;gap:6px 14px">Lunch ${parts.join('')}</div>`:''}
function vToday(){
  const t=todayS(),tm=addD(t,1),list=occ(t,addD(t,14));
  const upcoming=list.filter(o=>o.date>tm&&!o.off&&(!o.multi||o.first)&&['exam','school','meeting','deadline','appt','break'].includes(o.e.cat)).slice(0,10);
  const todays=list.filter(o=>o.date===t),left=todays.filter(o=>!o.off&&startDate(o).getTime()>Date.now()).length;
  return `<div class="cols"><div>
    <div class="sect"><div class="spread"><h2>Today</h2><span class="sub">${todays.filter(o=>!o.off).length} planned, ${left} still to come</span></div>${lunchLine(t)}<div class="list">${dayList(t,list)}</div></div>
    <div class="sect"><h2>Tomorrow</h2>${lunchLine(tm)}<div class="list">${dayList(tm,list)}</div></div>
  </div><div>
    <div class="sect"><h2>Coming up</h2><p class="sub">Exams, school dates, meetings and deadlines in the next two weeks.</p><div class="list">${upcoming.length?upcoming.map(o=>itemHTML(o,true)).join(''):'<div class="empty">Nothing big in the next two weeks</div>'}</div></div>
  </div></div>`;
}
function vWeek(){
  const list=occ(weekStart,addD(weekStart,6)),t=todayS();let h=`<div class="spread"><h2>Week of ${esc(pd(weekStart).toLocaleDateString('en-US',{month:'long',day:'numeric'}))}</h2><div class="row"><button class="btn sm" data-wk="-7">Previous</button><button class="btn sm" data-wk="0">This week</button><button class="btn sm" data-wk="7">Next</button></div></div>`;
  let clashes=0;const tm=o=>{const s=toMin(o.e.start);return[s,o.e.end?toMin(o.e.end):s+60]};for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const a=list[i],b=list[j];if(a.date!==b.date||!a.e.start||!b.e.start||a.off||b.off)continue;const[as,ae]=tm(a),[bs,be]=tm(b);if(as<be&&bs<ae)clashes++}
  if(clashes)h+=`<div class="note warn" style="margin-top:12px">${clashes} clash${clashes>1?'es':''} this week. Check who is driving.</div>`;
  for(let i=0;i<7;i++){const d=addD(weekStart,i);h+=`<div class="dayhead${d===t?' today':''}"><h3>${esc(fmtDay(d))}</h3></div>${lunchLine(d)}<div class="list">${dayList(d,list)}</div>`}
  return h;
}
function vMonth(){
  const first=monthCur+'-01',gs=mon(first),list=occ(gs,addD(gs,41)),t=todayS();
  const title=pd(first).toLocaleDateString('en-US',{month:'long',year:'numeric'});
  let g='<div class="month">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>`<div class="h">${x}</div>`).join('');
  for(let i=0;i<42;i++){const d=addD(gs,i);if(i>=28&&i%7===0&&d.slice(0,7)!==monthCur)break;const ds=list.filter(o=>o.date===d&&!o.off);
    const dots=ds.slice(0,8).map(o=>`<span class="dot" style="background:${esc((o.e.kids||[]).length?kidColor(o.e.kids[0]):'var(--mute)')}"></span>`).join('');
    const key=ds.find(o=>['exam','break','school','meeting'].includes(o.e.cat));
    g+=`<button data-md="${esc(d)}" class="${d.slice(0,7)!==monthCur?'out':''}${d===monthSel?' sel':''}${d===t?' tod':''}"><b>${pd(d).getDate()}</b><span class="ds">${dots}</span>${key?`<span class="mt">${esc(key.e.title)}</span>`:''}</button>`}
  g+='</div>';
  return `<div class="spread" style="margin-bottom:12px"><h2>${esc(title)}</h2><div class="row"><button class="btn sm" data-mo="-1">Previous</button><button class="btn sm" data-mo="0">Today</button><button class="btn sm" data-mo="1">Next</button></div></div>${g}<div class="sect" style="margin-top:20px"><h3>${esc(fmtDay(monthSel))}</h3><div class="list">${dayList(monthSel,occ(monthSel,monthSel))}</div></div>`;
}
function vLunch(){
  const L=S.lunch[lunchWeek]||{};const ro=!canEdit;
  let h=`<div class="spread"><h2>Lunch for the week of ${esc(pd(lunchWeek).toLocaleDateString('en-US',{month:'short',day:'numeric'}))}</h2><div class="row"><button class="btn sm" data-lw="-7">Previous</button><button class="btn sm" data-lw="0">This week</button><button class="btn sm" data-lw="7">Next</button></div></div>`;
  if(!S.kids.length)return h+'<p class="sub" style="margin-top:12px">Add kids first.</p>';
  h+=`<datalist id="favs">${S.fav.map(f=>`<option value="${esc(f)}">`).join('')}</datalist><div class="scroll" style="margin-top:14px"><table class="lunch"><thead><tr><th>Day</th>${S.kids.map(k=>`<th><span class="dot" style="background:${esc(k.color)}"></span> ${esc(k.name)}</th>`).join('')}</tr></thead><tbody>`;
  for(let w=0;w<5;w++){const d=addD(lunchWeek,w);h+=`<tr><td><b>${WD[pd(d).getDay()]}</b> <span class="sub">${pd(d).getDate()}</span></td>${S.kids.map(k=>{const v=(L[k.id]||[])[w]||'';return ro?`<td>${esc(v)||'<span class="sub">Not set</span>'}</td>`:`<td><input list="favs" data-lunch="${esc(k.id)}" data-w="${w}" value="${esc(v)}" aria-label="${esc(k.name)} ${WD[pd(d).getDay()]} lunch" placeholder="Pick or type"></td>`}).join('')}</tr>`}
  h+='</tbody></table></div>';
  if(!ro)h+=`<div class="row" style="margin-top:14px"><button class="btn" data-act="copylunch">Copy last week</button><button class="btn" data-act="clearlunch">Clear this week</button></div>
  <div class="panel" style="margin-top:22px"><h3>Favorite lunches</h3><p class="sub">These show up as choices in every box. New lunches you type are added here automatically.</p><div class="row">${S.fav.map((f,i)=>`<span class="chip" style="cursor:default">${esc(f)} <button class="btn sm favx" data-delfav="${i}" aria-label="Remove ${esc(f)}">×</button></span>`).join('')||'<span class="sub">None yet</span>'}</div><form class="row" data-form="fav"><input name="f" aria-label="New favorite lunch" placeholder="Add a favorite, like pasta salad" style="flex:1;min-width:200px"><button class="btn">Add</button></form></div>`;
  return h;
}
function vForm(e,pre){
  const x=e||pre||{title:'',kids:filter.size?[...filter]:S.kids.length===1?[S.kids[0].id]:[],program:'',cat:'class',date:todayS(),endDate:'',start:'',end:'',place:'',notes:'',rep:null};
  const r=x.rep||{days:[],until:'',count:0,interval:1};
  return `<form class="form" data-form="event" data-id="${esc(e?e.id:'')}"${pre?' data-voice="1"':''}>
  ${e||pre?'':'<h2 class="full">Add an event</h2>'}
  <label class="full">What<input name="title" required value="${esc(x.title)}" placeholder="RSM math class"></label>
  <div class="full"><div style="font-size:14px;font-weight:600;margin-bottom:6px">For</div><div class="days">${S.kids.map(k=>`<label><input type="checkbox" name="kids" value="${esc(k.id)}" ${x.kids.includes(k.id)?'checked':''}><span class="dot" style="background:${esc(k.color)}"></span>${esc(k.name)}</label>`).join('')||'<span class="sub">Add kids on the Family tab</span>'}</div></div>
  <label>Type<select name="cat">${Object.entries(CATS).map(([k,v])=>`<option value="${k}" ${x.cat===k?'selected':''}>${v}</option>`).join('')}</select></label>
  <label>Program<select name="program"><option value="">None</option>${S.programs.map(p=>`<option value="${esc(p.id)}" ${x.program===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
  <label>Date<input type="date" name="date" required value="${esc(x.date)}"></label>
  <label>Last day (for breaks)<input type="date" name="endDate" value="${esc(x.endDate)}"></label>
  <label>Starts<input type="time" name="start" value="${esc(x.start)}"></label>
  <label>Ends<input type="time" name="end" value="${esc(x.end)}"></label>
  <label class="full">Where<input name="place" value="${esc(x.place)}" placeholder="RSM Edison"></label>
  <div class="full panel"><label class="ck"><input type="checkbox" name="repeat" ${x.rep?'checked':''}> Repeats weekly</label>
    <div class="days">${[1,2,3,4,5,6,0].map(d=>`<label><input type="checkbox" name="days" value="${d}" ${r.days.includes(d)?'checked':''}>${WD[d]}</label>`).join('')}</div>
    <div class="form"><label>Until<input type="date" name="until" value="${esc(r.until)}"></label><label>Or number of sessions<input type="number" min="0" max="200" name="count" value="${r.count||''}" placeholder="e.g. 10"></label><label>Every<select name="interval">${[1,2,3,4].map(n=>`<option value="${n}" ${(r.interval||1)===n?'selected':''}>${n===1?'week':n+' weeks'}</option>`).join('')}</select></label></div>
    <p class="sub">"No class or break" dates in the same program skip these sessions automatically.</p></div>
  <label class="full">Notes<textarea name="notes" style="min-height:80px" placeholder="Bring calculator">${esc(x.notes)}</textarea></label>
  <div class="full row"><button class="btn pri">${e?'Save changes':pre?'Looks good, save':'Add event'}</button>${pre&&pre.more?'<button type="button" class="btn" data-act="vskip">Skip this one</button>':''}${e||pre?'<button type="button" class="btn" data-act="close">Cancel</button>':''}</div></form>`;
}
function vImport(){
  let h=`<div class="cols"><div class="sect"><h2>Paste dates from an email</h2><p class="sub">Paste a newsletter like RSM's "Important Dates". Each line that starts with a date becomes an event you can review before saving.</p>
  <textarea id="paste" aria-label="Pasted newsletter text" placeholder="November 5: CML for Gr 4-9; Round 1&#10;November 8: Diwali. No classes&#10;November 25 - 28: Thanksgiving Break"></textarea>
  <label>From program<select id="impprog"><option value="">None</option>${S.programs.map(p=>`<option value="${esc(p.id)}" ${importProg===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
  <div class="row"><button class="btn pri" data-act="parse">Read dates</button></div></div>
  <div class="sect"><h2>Only have it on paper?</h2><p class="sub">Take a photo of a school calendar or a flyer, and the app reads the dates for you.</p><div class="row"><button class="btn" data-go="photos">Read a photo</button></div></div>
  <div class="sect"><h2>Or load a calendar file</h2><p class="sub">School districts often offer an .ics calendar file. Download it on your phone, then pick it here.</p><input type="file" id="icsfile" aria-label="Calendar file" accept=".ics,text/calendar"></div></div>`;
  if(importRows.length){
    const n=importRows.filter(r=>r.on).length;
    h+=`<div class="sect"><div class="spread"><h2>Review ${importRows.length} dates</h2><button class="btn pri" data-act="saveimport" ${n?'':'disabled'}>Save ${n} event${n===1?'':'s'}</button></div><p class="sub">Unticked rows are skipped. Rows for grades none of your kids are in start unticked. Rows already in the planner start unticked too.</p>${!importProg&&importRows.some(r=>r.on&&r.cat==='break')?'<div class="note warn">Pick the program these dates are from (above), or the "No class" dates won\'t skip its weekly classes.</div>':''}<div class="rcards">${importRows.map((r,i)=>{const yr=d=>esc(fmtShort(d))+(d.slice(0,4)!==todayS().slice(0,4)?', '+d.slice(0,4):'');return `<div class="rcard${r.on?'':' no'}"><label class="ck rdate"><input type="checkbox" data-ir="${i}" ${r.on?'checked':''} aria-label="Keep this date"><b>${yr(r.date)}${r.endDate?' to '+yr(r.endDate):''}</b>${r.start?' <span class="sub">'+fmtT(r.start)+'</span>':''}${r.rep?' <span class="sub">weekly</span>':''}${r.dup?' <span class="tag">Already added</span>':''}</label><label>Event<input data-it="${i}" value="${esc(r.title)}"></label><label>Type<select data-ic="${i}">${Object.entries(CATS).map(([k,v])=>`<option value="${k}" ${r.cat===k?'selected':''}>${v}</option>`).join('')}</select></label>${S.kids.length?`<div class="days">${S.kids.map(k=>`<label><input type="checkbox" data-ik="${i}" value="${esc(k.id)}" ${r.kids.includes(k.id)?'checked':''}>${esc(k.name)}</label>`).join('')}</div>`:''}</div>`}).join('')}</div></div>`;
  }
  return h;
}
function vFamily(){
  const ro=!canEdit;
  let h=`<div class="sect"><h2>Kids</h2>`;
  if(ro)h+=S.kids.map(k=>`<div class="row"><span class="dot" style="background:${esc(k.color)}"></span><b>${esc(k.name)}</b><span class="sub">Grade ${esc(k.grade||'?')} ${esc(k.school||'')}</span></div>`).join('');
  else{h+=S.kids.map(k=>`<div class="kidrow" data-kid="${esc(k.id)}"><label>Color<input type="color" data-kf="color" value="${esc(k.color)}"></label><label>Name<input data-kf="name" value="${esc(k.name)}"></label><label>Grade<input data-kf="grade" value="${esc(k.grade||'')}" placeholder="4 or K"></label><label class="sch">School<input data-kf="school" value="${esc(k.school||'')}" placeholder="School name"></label><button class="btn sm bad del" data-delkid="${esc(k.id)}">Remove</button></div>`).join('');
  h+=`<form class="row" data-form="kid"><input name="name" aria-label="Kid's name" placeholder="Kid's name" required style="flex:2;min-width:160px"><input name="grade" aria-label="Grade" placeholder="Grade" style="flex:1;min-width:80px"><button class="btn pri">Add kid</button></form>`}
  h+=`</div><div class="sect"><h2>Programs</h2><p class="sub">Group a provider's classes and exams, like RSM, soccer or piano. Its "No class" dates skip its weekly sessions.</p>`;
  const nowS=todayS(),list=occ(nowS,addD(nowS,90));
  h+=S.programs.map(p=>{const next=list.filter(o=>o.e.program===p.id&&!o.off&&(!o.multi||o.first)).slice(0,4);return `<div class="panel"><div class="spread"><h3>${esc(p.name)}</h3>${ro?'':`<button class="btn sm bad" data-delprog="${esc(p.id)}">Remove</button>`}</div><div class="list">${next.length?next.map(o=>itemHTML(o,true)).join(''):'<div class="empty">No upcoming dates</div>'}</div></div>`}).join('');
  if(!ro)h+=`<form class="row" data-form="prog"><input name="name" aria-label="Program name" placeholder="Program name, like RSM Edison" required style="flex:1;min-width:200px"><button class="btn pri">Add program</button></form>`;
  h+='</div>';
  if(!ro){h+=`<div class="sect"><h2>Reminders</h2><p class="sub">How long before each type of event your phone alerts you, and when it shows as "Coming up" in the app. Alerts are set when you add events to iPhone Calendar, so change these first.</p><div class="scroll"><table><tbody>${Object.entries(CATS).filter(([k])=>k!=='break').map(([k,v])=>`<tr><td>${v}</td><td><select data-lead="${k}" aria-label="${v} reminder">${[[],[30],[60],[120],[1440],[1440,60],[2880],[10080]].map(a=>`<option value="${a.join(',')}" ${a.join(',')===leadFor(k).join(',')?'selected':''}>${a.length?a.map(leadTxt).join(' and ')+' before':'No reminder'}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div></div>
  <div class="sect"><h2>iPhone Calendar</h2><p class="sub">Adds every upcoming event and series, with alerts and without the no-class dates. Make a shared calendar called "Kids" in the Calendar app, share it with your wife, and pick it when iPhone asks. Adding twice makes duplicates, so delete the old copies first if you add everything again.</p><div class="row"><button class="btn pri" data-act="icsall">Add everything to iPhone Calendar</button></div></div>
  ${vKey()}
  <div class="sect"><h2>Backup</h2><p class="sub">Your planner is saved on this phone only. Photos are not in the backup file. Save a backup file now and then (to Files or iCloud Drive), and use it to move to a new phone. Restoring replaces what is here now, so it asks first.</p><div class="row"><button class="btn" data-act="export">Save backup file</button><label class="btn" style="flex-direction:row">Restore from file<input type="file" id="restore" accept=".json,application/json" hidden></label></div></div>`}
  return h;
}

/* ---------- detail dialog ---------- */
const dlg=document.getElementById('dlg'),dlgb=document.getElementById('dlgbody');
function openDlg(html){dlgb.innerHTML=html;try{if(!dlg.open)dlg.showModal()}catch(e){dlg.setAttribute("open","")}dlgb.scrollTop=0}
function closeDlg(){try{dlg.close()}catch(e){dlg.removeAttribute('open')}}
function detail(id,date){
  const e=S.events.find(x=>x.id===id);if(!e)return;
  const pr=prog(e.program),ks=(e.kids||[]).filter(kid).map(k=>kid(k).name).join(', ');
  const rep=e.rep&&e.rep.days&&e.rep.days.length?`Every ${(e.rep.interval||1)>1?e.rep.interval+' weeks on ':''}${e.rep.days.map(d=>WD[d]).join(', ')}${e.rep.count?`, ${e.rep.count} sessions`:e.rep.until?` until ${fmtShort(e.rep.until)}`:''}`:'';
  const skipped=(e.skip||[]).includes(date);
  const offs=rep?occ(todayS(),addD(todayS(),366)).filter(o=>o.e===e&&o.off).map(o=>fmtShort(o.date)):[];
  openDlg(`<h2>${esc(e.title)}</h2><dl class="kv"><dt>When</dt><dd>${esc(fmtDay(e.endDate&&e.endDate>e.date&&!rep?e.date:date))}${e.endDate&&e.endDate>e.date&&!rep?' to '+esc(fmtShort(e.endDate)):''}${e.start?', '+fmtT(e.start)+(e.end?' to '+fmtT(e.end):'')+(e.endDate&&e.endDate>e.date&&!rep?' each day':''):''}</dd>${rep?`<dt>Repeats</dt><dd>${esc(rep)}</dd>`:''}${ks?`<dt>For</dt><dd>${esc(ks)}</dd>`:''}<dt>Type</dt><dd>${CATS[e.cat]||'Other'}</dd>${pr?`<dt>Program</dt><dd>${esc(pr.name)}</dd>`:''}${e.place?`<dt>Where</dt><dd>${esc(e.place)}</dd>`:''}${e.notes?`<dt>Notes</dt><dd style="white-space:pre-wrap">${esc(e.notes)}</dd>`:''}<dt>Reminder</dt><dd>${esc(leadFor(e.cat).length?leadFor(e.cat).map(leadTxt).join(' and ')+' before':'None')}</dd></dl>
  ${offs.length?`<p class="sub">The ${offs.length} skipped or no-class date${offs.length>1?'s are':' is'} left out for you (${esc(offs.slice(0,6).join('; '))}${offs.length>6?'; ...':''}). If you skip more dates later, add the series again.</p>`:''}
  <div class="row"><button class="btn pri" data-ics="${esc(e.id)}">Add to iPhone Calendar${rep?' (whole series)':''}</button>${rep?`<button class="btn" data-ics="${esc(e.id)}" data-only="${esc(date)}">Just this date</button>`:''}</div>
  <p class="sub">Alerts come with it: ${esc(leadFor(e.cat).length?leadFor(e.cat).map(leadTxt).join(' and ')+' before':'none for this type')}${e.start?'':' (8am for all-day dates)'}. Pick your shared family calendar when iPhone asks. <a href="${esc(gcal(e))}" target="_blank" rel="noopener">Use Google Calendar instead</a></p>
  ${e.photo&&photos.some(p=>p.id===e.photo)?`<div class="row"><button class="btn" data-pid="${esc(e.photo)}">See the photo it came from</button></div>`:''}
  ${canEdit?`<div class="row">${rep?`<button class="btn" data-skip="${esc(e.id)}" data-date="${esc(date)}">${skipped?'Restore this date':'Skip this date'}</button>`:''}<button class="btn" data-edit="${esc(e.id)}">Edit</button><button class="btn bad" data-del="${esc(e.id)}">Delete${rep?' whole series':''}</button></div>`:''}
  <div class="row"><button class="btn" data-act="close">Close</button></div>`);
}

/* ---------- parsing ---------- */
const MRE='(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const mIdx=s=>MONTHS.findIndex(m=>m.startsWith(s.toLowerCase().slice(0,3)));
function guessCat(t){t=t.toLowerCase();if(/no class|no school|break\b|closed|recess|day off/.test(t)||(/holiday/.test(t)&&!/concert|party|show|fair|sale|market|celebration|program\b|performance/.test(t)))return 'break';if(/practice night|parent night|info night/.test(t))return 'meeting';if(/exam|contest|test\b|round|olympiad|moems|cml|amc|competition|quiz|mathcounts/.test(t))return 'exam';if(/registration|deadline|due\b|last day/.test(t))return 'deadline';if(/night|meeting|conference|pta|pto|curriculum|open house|orientation/.test(t))return 'meeting';if(/practice|game|match|tournament|swim|soccer|basketball/.test(t))return 'sport';if(/class|lesson/.test(t))return 'class';return 'other'}
const gnum=g=>/^k$/i.test(g)?0:parseInt(g,10);
function gradeKids(t){
  const m=t.match(/\b(?:gr(?:ades?)?|grade)\.?\s*(k|\d{1,2})(?:\s*(?:-|–|to)\s*(k|\d{1,2}))?/i);
  if(!m)return null;
  const lo=gnum(m[1]),hi=m[2]!=null?gnum(m[2]):lo;
  return S.kids.filter(k=>{const g=String(k.grade||'').trim();if(g==='')return false;const n=gnum(g);return !isNaN(n)&&n>=lo&&n<=hi}).map(k=>k.id);
}
function yearFor(mi,base,bm){const now=pd(todayS());if(base)return bm!=null&&mi<bm-3?base+1:base;let y=now.getFullYear();if(mi<now.getMonth()-3)y++;return y}
const realDate=(y,m,d)=>{const x=new Date(y,m,d);return x.getFullYear()===y&&x.getMonth()===m&&x.getDate()===d?x:null};
function parsePaste(txt){
  let baseY=0,baseM=null;
  const DASH='(?:-|–|—|to|through|thru)';
  const rows=[];
  const re1=new RegExp('^\\s*(?:[-•*]\\s*)?(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\\s+)?'+MRE+'\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*'+DASH+'\\s*(?:'+MRE+'\\s+)?(\\d{1,2})(?:st|nd|rd|th)?)?\\s*(?:,\\s*(20\\d\\d))?(?:\\s*[:\\-–—]\\s*|\\s+)(.+)$','i');
  const reH=new RegExp('^\\s*'+MRE+'\\s*,?\\s*(20\\d\\d)\\s*$','i');
  const re2=/^\s*(?:[-•*]\s*)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\s*(?:-|–|—|to|through)\s*(\d{1,2})\/(\d{1,2}))?(?:\s*[:\-–—]\s*|\s+)(.+)$/;
  const DT=new RegExp('(?<!(?:[-–—]|\\bto|\\bthrough|\\bthru)\\s*)\\s(?=(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\\s+)?'+MRE+'\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?:\\s*'+DASH+'\\s*(?:'+MRE+'\\s+)?\\d{1,2})?\\s*:)','gi');
  const lines=txt.split(/\r?\n/).flatMap(l=>l.split(/\s+[\/|]\s+/)).flatMap(l=>l.replace(DT,'\n').split('\n'));
  for(const line of lines){
    let d1,d2,title,m;
    if((m=line.match(reH))){baseY=parseInt(m[2],10);baseM=mIdx(m[1]);continue}
    if((m=line.match(re1))){const mi=mIdx(m[1]);if(mi<0)continue;const y=m[5]?+m[5]:yearFor(mi,baseY,baseM);d1=realDate(y,mi,+m[2]);if(m[4]){const mi2=m[3]?mIdx(m[3]):mi;d2=realDate(mi2<mi?y+1:y,mi2,+m[4])}title=m[6]}
    else if((m=line.match(re2))){const mi=+m[1]-1,y=m[3]?(+m[3]<100?2000+ +m[3]:+m[3]):yearFor(mi,baseY,baseM);d1=realDate(y,mi,+m[2]);if(m[4]){const mi2=+m[4]-1;d2=realDate(mi2<mi?y+1:y,mi2,+m[5])}title=m[6]}
    else continue;
    if(!d1)continue;if(m[4]&&!d2)continue;
    {const pre=line.slice(0,line.length-title.length).trimEnd();if(!/[:\-–—]$/.test(pre)&&!/^[A-Z0-9(]/.test(title.trim()))continue}
    title=title.trim().replace(/\s+/g,' ');
    let start='',end='';const hm=(h,mi,ap)=>{h=+h%12;if(/pm/i.test(ap))h+=12;return pad2(h)+':'+(mi||'00')};
    let tr=title.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|—|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
    if(tr){start=hm(tr[1],tr[2],tr[3]||tr[6]);end=hm(tr[4],tr[5],tr[6]);if(!tr[3]&&end<=start)start=hm(tr[1],tr[2],'am');if(end<=start)end=''}
    else{const tm=title.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);if(tm)start=hm(tm[1],tm[2],tm[3])}
    const cat=guessCat(title),gk=gradeKids(title);
    let date=ymd(d1),endDate=d2&&!isNaN(d2)&&ymd(d2)>date?ymd(d2):'';
    let t2=title,notes='';
    if(endDate&&cat!=='break'&&(pd(endDate)-pd(date))/864e5>7){notes='Opens '+fmtShort(date)+'.';t2='Last day: '+title;date=endDate;endDate=''}
    const kids=gk===null?S.kids.map(k=>k.id):gk;
    rows.push({title:t2,date,endDate,start,end,notes,cat:t2!==title?'deadline':cat,kids,on:gk===null||gk.length>0||!S.kids.length});
  }
  return markDups(rows);
}
const dupKey=(d,t)=>d+'|'+String(t).toLowerCase().replace(/[^a-z0-9]+/g,'');
function markDups(rows){const have=new Set(S.events.map(e=>dupKey(e.date,e.title))),seen=new Set();rows.forEach(r=>{const k=dupKey(r.date,r.title);if(have.has(k)||seen.has(k)){r.dup=true;r.on=false}seen.add(k)});return rows}
function parseICS(txt){
  const lines=txt.replace(/\r?\n[ \t]/g,'').split(/\r?\n/),rows=[];let cur=null;
  const dt=(v,p)=>{if(/VALUE=DATE(?!-)/.test(p)||/^\d{8}$/.test(v))return{d:v.slice(0,4)+'-'+v.slice(4,6)+'-'+v.slice(6,8),t:''};const m=v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/);if(!m)return null;let D=new Date(+m[1],+m[2]-1,+m[3],+m[4],+m[5]);if(/Z$/.test(v))D=new Date(Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5]));return{d:ymd(D),t:pad2(D.getHours())+':'+pad2(D.getMinutes())}};
  for(const l of lines){
    if(l==='BEGIN:VEVENT'){cur={};continue}
    if(l==='END:VEVENT'){if(cur&&cur.s){const r={title:(cur.sum||'Event').replace(/\\,/g,',').replace(/\\n/g,' ').replace(/\\;/g,';'),date:cur.s.d,start:cur.s.t,end:cur.e&&cur.e.t?cur.e.t:'',endDate:'',place:(cur.loc||'').replace(/\\,/g,','),cat:'school',kids:S.kids.map(k=>k.id),on:true};
      if(!cur.s.t&&cur.e&&cur.e.d){const last=addD(cur.e.d,-1);if(last>r.date)r.endDate=last}
      r.cat=guessCat(r.title);if(r.cat==='other')r.cat='school';
      if(cur.rr){const by=(cur.rr.match(/BYDAY=([^;]+)/)||[])[1];if(/FREQ=WEEKLY/.test(cur.rr)){r.rep={days:by?by.split(',').map(x=>['SU','MO','TU','WE','TH','FR','SA'].indexOf(x.slice(-2))).filter(x=>x>=0):[pd(r.date).getDay()],until:'',count:0,interval:Math.max(1,+((cur.rr.match(/INTERVAL=(\d+)/)||[])[1])||1)};r.skip=cur.ex||[];const u=cur.rr.match(/UNTIL=(\d{8})/),c=cur.rr.match(/COUNT=(\d+)/);if(u)r.rep.until=u[1].slice(0,4)+'-'+u[1].slice(4,6)+'-'+u[1].slice(6,8);if(c)r.rep.count=+c[1]}else r.notes='Repeats in the original calendar ('+((cur.rr.match(/FREQ=(\w+)/)||[])[1]||'').toLowerCase()+'); only the first date was added.'}
      if(r.rep&&r.rep.days.length){let d=r.date,i=0;while(!r.rep.days.includes(pd(d).getDay())&&i<7){d=addD(d,1);i++}r.date=d}
      const recent=addD(todayS(),-31);if(r.rep?(r.rep.count||!r.rep.until||r.rep.until>=recent):r.date>=recent)rows.push(r)}cur=null;continue}
    if(!cur)continue;
    const i=l.indexOf(':');if(i<0)continue;const k=l.slice(0,i),v=l.slice(i+1),name=k.split(';')[0];
    if(name==='DTSTART')cur.s=dt(v,k);else if(name==='DTEND')cur.e=dt(v,k);else if(name==='SUMMARY')cur.sum=v;else if(name==='LOCATION')cur.loc=v;else if(name==='RRULE')cur.rr=v;else if(name==='EXDATE'){cur.ex=(cur.ex||[]).concat(v.split(',').map(x=>(dt(x,k)||{}).d).filter(Boolean))}
  }
  rows.sort((a,b)=>a.date<b.date?-1:1);return markDups(rows);
}

/* ---------- events ---------- */
let toastT;function toast(m){const t=document.getElementById('toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,2600)}
function go(t){tab=t;try{if(location.hash!=='#'+t)history.pushState(null,'','#'+t)}catch(e){}render();window.scrollTo(0,0)}
addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(TABS.some(t=>t[0]===h)&&h!==tab){tab=h;closeDlg();render();window.scrollTo(0,0)}});
dlg.addEventListener('click',ev=>{if(ev.target===dlg)closeDlg()});
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button,a');if(!b)return;const d=b.dataset;
  if(d.tab)return go(d.tab);
  if(d.go)return go(d.go);
  if(d.k){filter.has(d.k)?filter.delete(d.k):filter.add(d.k);return render()}
  if(d.ev)return detail(d.ev,d.date);
  if(d.ics){const e=S.events.find(x=>x.id===d.ics);if(e)addToCalendar([{e,only:d.only||''}],slug(e.title));return}
  if(d.wk!=null){weekStart=d.wk==='0'?mon(todayS()):addD(weekStart,+d.wk);return render()}
  if(d.lw!=null){lunchWeek=d.lw==='0'?mon(todayS()):addD(lunchWeek,+d.lw);return render()}
  if(d.mo!=null){if(d.mo==='0'){monthCur=todayS().slice(0,7);monthSel=todayS()}else{const x=pd(monthCur+'-01');x.setMonth(x.getMonth()+ +d.mo);monthCur=ymd(x).slice(0,7);monthSel=monthCur+'-01'}return render()}
  if(d.md){monthSel=d.md;return render()}
  if(d.skip){const e=S.events.find(x=>x.id===d.skip);e.skip=e.skip||[];const i=e.skip.indexOf(d.date);i<0?e.skip.push(d.date):e.skip.splice(i,1);save();closeDlg();render();return toast(i<0?'Date skipped':'Date restored')}
  if(d.edit){const e=S.events.find(x=>x.id===d.edit);openDlg('<h2>Edit event</h2>'+vForm(e));return}
  if(d.del){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to delete';return}S.events=S.events.filter(x=>x.id!==d.del);save();closeDlg();render();return toast('Deleted')}
  if(d.delkid){const only=S.events.filter(e=>e.kids&&e.kids.length===1&&e.kids[0]===d.delkid).length;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent=only?`Tap again (deletes ${only} of their event${only>1?'s':''})`:'Tap again';return}S.kids=S.kids.filter(k=>k.id!==d.delkid);S.events=S.events.filter(e=>!(e.kids&&e.kids.length===1&&e.kids[0]===d.delkid));S.events.forEach(e=>e.kids=(e.kids||[]).filter(k=>k!==d.delkid));Object.values(S.lunch).forEach(w=>delete w[d.delkid]);filter.delete(d.delkid);save();return render()}
  if(d.delprog){const used=S.events.filter(e=>e.program===d.delprog).length;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent=used?`Tap again (${used} event${used>1?'s stay':' stays'}, but no-class dates stop skipping)`:'Tap again';return}S.programs=S.programs.filter(p=>p.id!==d.delprog);S.events.forEach(e=>{if(e.program===d.delprog)e.program=''});save();return render()}
  if(d.delfav!=null){S.fav.splice(+d.delfav,1);save();return render()}
  const a=d.act;
  if(a==='close'){voiceQ=[];return closeDlg()}
  if(a==='voice')return openVoice();
  if(a==='vlisten')return startRec();
  if(a==='vstop'){try{rec&&rec.stop()}catch(e){}return}
  if(a==='vread')return readVoice();
  if(a==='vskip')return voiceQ.length?showNextVoice():closeDlg();
  if(a==='parse'){const txt=document.getElementById('paste').value;importProg=document.getElementById('impprog').value;importRows=parsePaste(txt);if(!importProg&&S.programs.length===1&&importRows.some(r=>r.cat==='break'||/rsm/i.test(S.programs[0].name)))importProg=S.programs[0].id;render();document.getElementById('paste').value=txt;if(!importRows.length)toast('No dated lines found. Lines should start like "November 5:"');return}
  if(a==='saveimport'){const keep=importRows.filter(r=>r.on);keep.forEach(r=>S.events.push({id:uid(),title:r.title.trim()||'Event',kids:r.kids,program:importProg,cat:r.cat,date:r.date,endDate:r.endDate||'',start:r.start||'',end:r.end||'',place:r.place||'',notes:r.notes||'',rep:r.rep||null,skip:r.skip||[]}));if(keep.length){monthCur=keep[0].date.slice(0,7);monthSel=keep[0].date}importRows=[];save();toast(keep.length+' events saved');return go('month')}
  if(a==='copylunch'){const prev=S.lunch[addD(lunchWeek,-7)];if(!prev)return toast('Last week has no lunches');const cur=S.lunch[lunchWeek];if(cur&&Object.values(cur).some(a=>a.some(Boolean))&&b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to replace this week';return}S.lunch[lunchWeek]=JSON.parse(JSON.stringify(prev));save();render();return toast('Copied last week')}
  if(a==='clearlunch'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to clear';return}delete S.lunch[lunchWeek];save();return render()}
  if(a==='export')return exportBackup();
  if(a==='icsall')return addToCalendar(upcomingEvents().map(e=>({e,only:''})),'kids-planner-all');
});
document.addEventListener('submit',ev=>{
  ev.preventDefault();const f=ev.target,k=f.dataset.form,fd=new FormData(f);
  if(k==='kid'){const n=String(fd.get('name')||'').trim();if(!n)return;S.kids.push({id:uid(),name:n,grade:String(fd.get('grade')||'').trim(),school:'',color:COLORS.find(c=>!S.kids.some(k=>k.color.toLowerCase()===c))||COLORS[S.kids.length%COLORS.length]});save();return render()}
  if(k==='prog'){const n=String(fd.get('name')||'').trim();if(!n)return;S.programs.push({id:uid(),name:n});save();return render()}
  if(k==='fav'){const n=String(fd.get('f')||'').trim();if(n&&!S.fav.includes(n))S.fav.push(n);save();return render()}
  if(k==='event'){
    const id=f.dataset.id,old=S.events.find(x=>x.id===id);
    const days=fd.getAll('days').map(Number),repeat=fd.get('repeat')==='on';
    const date=String(fd.get('date'));
    const e={id:id||uid(),title:String(fd.get('title')).trim(),kids:fd.getAll('kids').map(String),program:String(fd.get('program')||''),cat:String(fd.get('cat')),date,endDate:String(fd.get('endDate')||''),start:String(fd.get('start')||''),end:String(fd.get('end')||''),place:String(fd.get('place')||'').trim(),notes:String(fd.get('notes')||'').trim(),rep:null,skip:old?old.skip||[]:[]};
    if(!e.title){toast('Give the event a name');return}
    if(!repeat&&days.length){toast('Tick "Repeats weekly" to use the days, or untick them');return}
    if(!repeat&&e.endDate&&e.endDate<date){toast('Last day is before the date');return}
    if(e.endDate===date)e.endDate='';
    if(repeat){e.rep={days:days.length?days:[pd(date).getDay()],until:String(fd.get('until')||''),count:parseInt(fd.get('count'),10)||0,interval:Math.max(1,parseInt(fd.get('interval'),10)||1)};
      if(e.rep.until&&e.rep.until<date){toast('"Until" is before the start date');return}
      if(e.rep.until&&e.rep.count){toast('Use either "Until" or a number of sessions, not both');return}e.endDate='';let i=0;while(!e.rep.days.includes(pd(e.date).getDay())&&i<7){e.date=addD(e.date,1);i++}}
    if(e.end&&e.start&&e.end<=e.start){toast('End time is before the start time');return}
    if(old)Object.assign(old,e);else S.events.push(e);
    save();closeDlg();toast(old?'Saved':'Event added');
    if(!old){weekStart=mon(e.date);go('week');if(f.dataset.voice&&voiceQ.length)showNextVoice()}else render();
  }
});
document.addEventListener('change',ev=>{
  const t=ev.target,d=t.dataset;
  if(d.lunch!=null){const wk=S.lunch[lunchWeek]=S.lunch[lunchWeek]||{};const arr=wk[d.lunch]=wk[d.lunch]||['','','','',''];const v=t.value.trim();arr[+d.w]=v;if(v&&!S.fav.includes(v))S.fav.push(v);save();return}
  if(d.kf){const k=kid(t.closest('[data-kid]').dataset.kid);if(d.kf==='name'&&!t.value.trim()){t.value=k.name;return toast('A kid needs a name')}k[d.kf]=t.value.trim();save();if(d.kf!=='school')render();return}
  if(d.lead){S.lead[d.lead]=t.value?t.value.split(',').map(Number):[];save();return}
  if(d.ir!=null){importRows[+d.ir].on=t.checked;return render()}
  if(d.it!=null){importRows[+d.it].title=t.value;return}
  if(d.ic!=null){importRows[+d.ic].cat=t.value;return}
  if(d.ik!=null){const r=importRows[+d.ik];r.kids=t.checked?[...new Set([...r.kids,t.value])]:r.kids.filter(x=>x!==t.value);return}
  if(t.id==='impprog'){importProg=t.value;return}
  if(t.id==='icsfile'&&t.files[0]){t.files[0].text().then(txt=>{importRows=parseICS(txt);render();toast(importRows.length?importRows.length+' dates found':'No upcoming events in that file')});return}
  if(t.id==='restore'&&t.files[0]){const f=t.files[0];t.value='';f.text().then(txt=>{let n;try{const o=JSON.parse(txt);if(!o||typeof o!=='object'||!Array.isArray(o.events))throw 0;n=norm(o)}catch(e){return toast('That file is not a Kids Planner backup')}
    if(!confirm(`Replace this planner with the backup (${n.kids.length} kids, ${n.events.length} events)?`))return;const old=S;S=n;try{render()}catch(e){S=old;render();return toast('That backup could not be opened. Nothing changed.')}save();toast('Backup restored')});return}
});
function saveFile(name,text,type){
  try{const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);return true}catch(e){toast('Could not save the file');return false}
}
function exportBackup(){if(saveFile('kids-planner-backup-'+todayS()+'.json',JSON.stringify(S,null,1),'application/json'))toast('Backup saved')}

/* ---------- iPhone / Apple Calendar (.ics) ---------- */
const VTZ=['BEGIN:VTIMEZONE','TZID:America/New_York','BEGIN:DAYLIGHT','TZOFFSETFROM:-0500','TZOFFSETTO:-0400','TZNAME:EDT','DTSTART:19700308T020000','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU','END:DAYLIGHT','BEGIN:STANDARD','TZOFFSETFROM:-0400','TZOFFSETTO:-0500','TZNAME:EST','DTSTART:19701101T020000','RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU','END:STANDARD','END:VTIMEZONE'];
const icsTxt=t=>String(t||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
const u8=c=>{const n=c.codePointAt(0);return n<128?1:n<2048?2:n<65536?3:4};
function fold(l){const out=[];let cur='',len=0;for(const ch of l){const b=u8(ch);if(len+b>75){out.push(cur);cur=' ';len=1}cur+=ch;len+=b}out.push(cur);return out.join('\r\n')}
function plusHour(t){const m=Math.min(toMin(t)+60,1439);return pad2(Math.floor(m/60))+':'+pad2(m%60)}
function vevent(e,only){
  const L=['BEGIN:VEVENT','UID:'+e.id+(only?'-'+only.replace(/-/g,''):'')+'@kids-planner','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','SUMMARY:'+icsTxt(e.title)];
  const d0=(only||e.date).replace(/-/g,'');
  if(e.start){L.push('DTSTART;TZID=America/New_York:'+d0+'T'+e.start.replace(':','')+'00','DTEND;TZID=America/New_York:'+d0+'T'+(e.end||plusHour(e.start)).replace(':','')+'00');if(!only&&!(e.rep&&e.rep.days&&e.rep.days.length)&&e.endDate&&e.endDate>e.date)L.push('RRULE:FREQ=DAILY;COUNT='+(Math.round((pd(e.endDate)-pd(e.date))/864e5)+1))}
  else{const last=!only&&e.endDate&&e.endDate>e.date?e.endDate:(only||e.date);L.push('DTSTART;VALUE=DATE:'+d0,'DTEND;VALUE=DATE:'+addD(last,1).replace(/-/g,''))}
  const rep=!only&&e.rep&&e.rep.days&&e.rep.days.length;
  if(rep){
    let r='RRULE:FREQ=WEEKLY;'+((e.rep.interval||1)>1?'INTERVAL='+e.rep.interval+';':'')+'BYDAY='+e.rep.days.map(d=>['SU','MO','TU','WE','TH','FR','SA'][d]).join(',');
    let cnt=e.rep.count;if(e.rep.count&&e.rep.until){const all=(()=>{const k=filter;filter=new Set();const x=occ(e.date,e.rep.until).filter(o=>o.e===e);filter=k;return x})();if(all.length<e.rep.count)cnt=0}
    if(cnt)r+=';COUNT='+cnt;else if(e.rep.until)r+=';UNTIL='+(e.start?addD(e.rep.until,1).replace(/-/g,'')+'T045959Z':e.rep.until.replace(/-/g,''));
    L.push(r);
    const keep=filter;filter=new Set();const offs=occ(e.date,e.rep.until||addD(todayS(),730)).filter(o=>o.e===e&&o.off).map(o=>o.date);filter=keep;
    if(offs.length)L.push(e.start?'EXDATE;TZID=America/New_York:'+offs.map(d=>d.replace(/-/g,'')+'T'+e.start.replace(':','')+'00').join(','):'EXDATE;VALUE=DATE:'+offs.map(d=>d.replace(/-/g,'')).join(','));
  }
  const kn=(e.kids||[]).map(k=>(kid(k)||{}).name).filter(Boolean).join(', '),pr=prog(e.program);
  const desc=[kn&&('For: '+kn),pr&&('Program: '+pr.name),e.notes].filter(Boolean).join('\n');
  if(desc)L.push('DESCRIPTION:'+icsTxt(desc));
  if(e.place)L.push('LOCATION:'+icsTxt(e.place));
  leadFor(e.cat).forEach(m=>{const off=e.start?-m:480-m;L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsTxt(e.title),'TRIGGER:'+(off<0?'-':'')+'PT'+Math.abs(off)+'M','END:VALARM')});
  L.push('END:VEVENT');return L;
}
function icsFor(list){return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kids Planner//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH',...VTZ,...list.flatMap(x=>vevent(x.e,x.only)),'END:VCALENDAR'].map(fold).join('\r\n')+'\r\n'}
function slug(t){return String(t).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'event'}
function addToCalendar(list,name){if(!list.length)return toast('Nothing to add');if(saveFile(name+'.ics',icsFor(list),'text/calendar'))toast('Opening Calendar')}
function upcomingEvents(){const t=todayS();return S.events.filter(e=>e.rep&&e.rep.days&&e.rep.days.length?(!e.rep.until||e.rep.until>=t):((e.endDate||e.date)>=t))}
/* ---------- voice entry ---------- */
let rec=null,recOn=false,voiceQ=[],voiceTotal=0,recErr=false;
const MIC='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 1 0-7 0v6A3.5 3.5 0 0 0 12 15Zm6-3.5a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.91V20H8.5a1 1 0 1 0 0 2h7a1 1 0 1 0 0-2H13v-2.59a6 6 0 0 0 5-5.91Z"/></svg>';
const voiceOK=()=>!!(window.SpeechRecognition||window.webkitSpeechRecognition);
const voiceEx=()=>{const k=S.kids[0]?S.kids[0].name:'Sam',p=S.programs[0]?S.programs[0].name.split(/\s+/)[0]:'piano';return `${k} has ${p} every Wednesday 5 to 7`};
function voicePromo(){if(!S.kids.length)return '';return `<div class="panel voicep"><div class="spread"><div><h3>Rather say it?</h3><p class="sub">Tap and talk, like "${esc(voiceEx())}". You check everything before it's saved.</p></div><button class="btn pri" data-act="voice">${MIC} Say it</button></div></div>`}
function openVoice(){
  voiceQ=[];
  openDlg(`<h2>Say it</h2><p class="sub">Who, what, when. For example: "${esc(voiceEx())}", or "${esc(S.kids[1]?S.kids[1].name:S.kids[0].name)} has a class today 6:30 to 8:30".</p>
  <div class="vstat" id="vstat" role="status" aria-live="polite"></div>
  <textarea id="vtext" class="vtext" aria-label="What you said" placeholder="Your words show up here. You can also type, or tap the mic on your keyboard."></textarea>
  <div class="row"><button class="btn" id="vbtn" data-act="vlisten">${MIC} Listen</button><button class="btn pri" data-act="vread">Next: check it</button><button class="btn" data-act="close">Cancel</button></div>`);
  startRec();
}
function setVoiceUI(){const b=document.getElementById('vbtn');if(!b)return;b.dataset.act=recOn?'vstop':'vlisten';b.innerHTML=recOn?'<span class="recdot"></span> Stop':MIC+' Listen again';b.classList.toggle('live',recOn)}
function vStatus(t,warn){const s=document.getElementById('vstat');if(s){s.textContent=t;s.classList.toggle('warn',!!warn)}}
function startRec(){
  const ta=document.getElementById('vtext');if(!ta)return;
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){vStatus('Voice is not built into this browser. Tap the box, then tap the mic on your keyboard and talk.',true);ta.focus();return}
  try{rec&&rec.abort()}catch(e){}
  const r=new SR();rec=r;recErr=false;
  r.lang='en-US';r.interimResults=true;r.continuous=false;r.maxAlternatives=1;
  const before=ta.value.trim();
  r.onresult=ev=>{let parts=[];for(let i=0;i<ev.results.length;i++){const t=ev.results[i][0].transcript.trim();if(!t)continue;
      // Safari can repeat the words so far in each new result: keep the longer one
      const last=parts[parts.length-1];if(last&&t.toLowerCase().startsWith(last.toLowerCase()))parts[parts.length-1]=t;else parts.push(t)}
    if(rec===r)ta.value=(before?before+' ':'')+parts.join(' ')};
  r.onerror=ev=>{if(rec!==r)return;recErr=true;const c=ev.error;
    vStatus(c==='not-allowed'||c==='service-not-allowed'?'The microphone is blocked for this app. Tap the box and use the mic on your keyboard instead, or allow the microphone for Safari in Settings.':c==='no-speech'?'I didn\'t hear anything. Tap Listen again.':c==='aborted'?'':'Voice stopped ('+c+'). Tap Listen again, or type.',c!=='aborted')};
  r.onend=()=>{if(rec!==r)return;recOn=false;setVoiceUI();if(!recErr){const v=ta.value.trim();if(v&&v!==before)readVoice();else if(!v)vStatus('I didn\'t hear anything. Tap Listen again.',true)}};
  try{r.start();recOn=true;vStatus('Listening… speak now. It stops when you pause.');setVoiceUI()}catch(e){recOn=false;vStatus('Voice could not start. Tap the box and use the mic on your keyboard.',true);ta.focus()}
}
function stopRec(){if(rec){const r=rec;rec=null;recOn=false;try{r.abort()}catch(e){}}}
function readVoice(){
  const ta=document.getElementById('vtext');if(!ta)return;const txt=ta.value.trim();
  if(!txt){vStatus('Say or type something first.',true);return}
  stopRec();
  const rows=KPVoice.parse(txt,{kids:S.kids,programs:S.programs,today:todayS(),guessCat});
  if(!rows.length){vStatus('I couldn\'t find a kid, day or time in that. Try "'+voiceEx()+'".',true);return}
  voiceQ=rows;voiceTotal=rows.length;showNextVoice();
}
function showNextVoice(){
  const r=voiceQ.shift();if(!r)return closeDlg();
  const i=voiceTotal-voiceQ.length;
  const pre={title:r.title,kids:r.kids,program:r.program,cat:r.cat,date:r.date,endDate:'',start:r.start,end:r.end,place:'',notes:'',rep:r.rep,more:voiceQ.length>0};
  const miss=r.missing.map(m=>m==='kid'?'which kid':'the time').join(' or ');
  openDlg(`<h2>Check and save${voiceTotal>1?` <span class="sub">(${i} of ${voiceTotal})</span>`:''}</h2><p class="sub heard">Heard: "${esc(r.heard)}"</p>${miss?`<div class="note warn">I didn't catch ${miss}. Fill it in below.</div>`:''}${r.rep?`<p class="sub">Weekly on ${esc(r.rep.days.map(d=>WD[d]).join(' and '))}, starting ${esc(fmtShort(r.date))}.</p>`:''}${vForm(null,pre)}`);
}
/* ---------- photo import and photo library ---------- */
// Photos live on this phone only, in IndexedDB: 'meta' holds the tag, date and a small thumbnail, 'full' holds the readable photo.
const TAGS=['School calendar','RSM flyer','Scholars flyer','Sports schedule','Other'];
const KEYK='kidsplanner-gemini-key';
const rq=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
let pdb=null;
function pOpen(){return pdb||(pdb=new Promise((ok,no)=>{try{const r=indexedDB.open('kidsplanner-photos',1);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('meta'))d.createObjectStore('meta',{keyPath:'id'});if(!d.objectStoreNames.contains('full'))d.createObjectStore('full',{keyPath:'id'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}catch(e){no(e)}}))}
async function pStore(name,mode){const d=await pOpen();return d.transaction(name,mode).objectStore(name)}
const thumbURL=new Map();
function thumbOf(p){if(!thumbURL.has(p.id)&&p.thumb)try{thumbURL.set(p.id,URL.createObjectURL(p.thumb))}catch(e){}return thumbURL.get(p.id)||''}
async function photosLoad(){try{const all=await rq((await pStore('meta','readonly')).getAll());photos=all.sort((a,b)=>a.added<b.added?1:-1);if(tab==='photos'||dlg.open)safeRender()}catch(e){console.warn('photos',e)}}
async function photoPut(meta,full){const d=await pOpen();await new Promise((ok,no)=>{const t=d.transaction(['meta','full'],'readwrite');t.objectStore('meta').put(meta);if(full)t.objectStore('full').put({id:meta.id,blob:full});t.oncomplete=ok;t.onerror=()=>no(t.error);t.onabort=()=>no(t.error||new Error('Storage is full'))})}
async function photoFull(id){const r=await rq((await pStore('full','readonly')).get(id));return r&&r.blob}
async function photoDel(id){const d=await pOpen();await new Promise((ok,no)=>{const t=d.transaction(['meta','full'],'readwrite');t.objectStore('meta').delete(id);t.objectStore('full').delete(id);t.oncomplete=ok;t.onerror=()=>no(t.error)});const u=thumbURL.get(id);if(u){URL.revokeObjectURL(u);thumbURL.delete(id)}photos=photos.filter(p=>p.id!==id)}
const gKey=()=>{try{return localStorage.getItem(KEYK)||''}catch(e){return ''}};
function foundKey(){try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k===KEYK)continue;const m=(localStorage.getItem(k)||'').match(/AIza[0-9A-Za-z_-]{35}/);if(m)return m[0]}}catch(e){}return ''}
const forKids=f=>f==='both'?S.kids.map(k=>k.id):f?[f]:[];
const forLabel=ids=>ids.length>1&&ids.length===S.kids.length?(S.kids.length===2?'Both kids':'All kids'):ids.map(i=>(kid(i)||{}).name).filter(Boolean).join(', ');
const tagList=()=>[...new Set([...TAGS,...photos.map(p=>p.tag).filter(Boolean)])];
const dateLbl=d=>esc(fmtShort(d))+(d.slice(0,4)!==todayS().slice(0,4)?', '+d.slice(0,4):'');
function vKey(){
  const k=gKey(),f=k?'':foundKey();
  return `<div class="sect" id="gkey"><h2>Photo reading</h2><p class="sub">Photos of calendars and flyers are read by Google Gemini with your own free Gemini API key, the same kind your price estimator uses. Only the photo goes to Google. Your planner stays on this phone. Get a key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>.</p>
  ${k?`<div class="row"><span>Key saved, ending in <b>${esc(k.slice(-4))}</b></span><button class="btn sm" data-pa="keytest">Test it</button><button class="btn sm bad" data-pa="keydel">Remove</button></div>`:''}
  ${f?`<div class="note">Found a Gemini key from another of your apps on this phone (ending in ${esc(f.slice(-4))}). <button class="btn sm pri" data-pa="keyuse">Use it</button></div>`:''}
  <form class="row" data-form="gkey"><input name="k" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Gemini API key" placeholder="${k?'Paste a new key to replace it':'Paste your Gemini API key'}" style="flex:1;min-width:220px"><button class="btn${k?'':' pri'}">Save key</button></form></div>`;
}
function vPhotos(){
  if(S.kids.length===1)photoFor=S.kids[0].id;
  const key=gKey(),tags=tagList();
  const who=S.kids.length>1?[...S.kids.map(k=>[k.id,k.name,k.color]),['both',S.kids.length===2?'Both':'All kids','']]:S.kids.map(k=>[k.id,k.name,k.color]);
  let h=`<datalist id="ptags">${tags.map(t=>`<option value="${esc(t)}">`).join('')}</datalist>`;
  h+=`<div class="cols"><div class="sect"><h2>Read a photo</h2><p class="sub">Snap a school calendar or a flyer (RSM, Scholars and so on). The app reads every date, and you check them all before they're saved. The photo is kept in your library below.</p>
  <div><div class="lbl">Who is it for?</div><div class="row">${who.map(([id,n,c])=>`<button class="chip pick" data-pfor="${esc(id)}" aria-pressed="${photoFor===id}">${c?`<span class="dot" style="background:${esc(c)}"></span>`:''}${esc(n)}</button>`).join('')}</div><p class="sub" style="margin-top:6px">School holidays and early dismissals go on every kid's calendar anyway.</p></div>
  <div class="form"><label>Tag<input id="ptag" list="ptags" value="${esc(photoTag)}" placeholder="School calendar"></label>
  <label>From program<select id="pprog"><option value="">None</option>${S.programs.map(p=>`<option value="${esc(p.id)}" ${photoProg===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label></div>
  ${key?'':`<div class="note warn">Add your Gemini key on the Family tab so the app can read photos. Until then, photos are only saved to the library. <button class="btn sm" data-pa="gokey">Add key</button></div>`}
  ${photoBusy?`<div class="vstat" role="status">${esc(photoBusy)}</div>`:`<div class="row"><label class="btn pri" style="flex-direction:row">Take a photo<input type="file" id="pcam" accept="image/*" capture="environment" hidden></label><label class="btn" style="flex-direction:row">Choose from Photos<input type="file" id="ppick" accept="image/*" hidden></label></div>`}
  ${photoErr?`<div class="note warn" role="alert">${esc(photoErr)}</div>`:''}
  </div><div class="sect"><h2>How it works</h2><p class="sub">1. Pick who it's for and a tag. 2. Take or choose the photo. 3. Gemini reads the dates (10 to 30 seconds for a full-year calendar). 4. Check and fix each date, remove any you don't want, then save them all.</p><p class="sub">Dates that already passed, and dates already in your planner, are left out for you.</p></div></div>`;
  if(photoInfo&&photoRows.length){
    const n=photoRows.length,extra=[photoInfo.past&&`${photoInfo.past} past date${photoInfo.past>1?'s':''}`,photoInfo.dups&&`${photoInfo.dups} already in your planner`].filter(Boolean).join(' and ');
    h+=`<div class="sect" id="preview"><div class="spread"><h2>Check ${n} date${n>1?'s':''}</h2><div class="row"><button class="btn pri" data-pa="psave">Save all ${n}</button><button class="btn" data-pa="pcancel">Discard</button></div></div><p class="sub">From "${esc(photoInfo.tag)}"${photoInfo.source?` (${esc(photoInfo.source)})`:''}. Fix anything Gemini got wrong, and tap Remove on dates you don't want.${extra?` Left out: ${esc(extra)}.`:''}</p>
    <div class="rcards">${photoRows.map((r,i)=>`<div class="rcard"><div class="spread"><b>${dateLbl(r.date)}${r.endDate?' to '+dateLbl(r.endDate):''}</b><button class="btn sm bad" data-prdel="${i}">Remove</button></div>
      ${r.whole||r.rep?`<div class="row">${r.whole?'<span class="tag">Whole school</span>':''}${r.rep?`<span class="tag">Weekly on ${esc(r.rep.days.map(d=>WD[d]).join(', '))}${r.rep.until?' until '+esc(fmtShort(r.rep.until)):''}</span>`:''}</div>`:''}
      <label>Event<input data-pf="title" data-pi="${i}" value="${esc(r.title)}"></label>
      <div class="pgrid"><label>Date<input type="date" data-pf="date" data-pi="${i}" value="${esc(r.date)}"></label>${r.rep?'':`<label>Last day<input type="date" data-pf="endDate" data-pi="${i}" value="${esc(r.endDate)}"></label>`}<label>Starts<input type="time" data-pf="start" data-pi="${i}" value="${esc(r.start)}"></label><label>Ends<input type="time" data-pf="end" data-pi="${i}" value="${esc(r.end)}"></label></div>
      <label>Type<select data-pf="cat" data-pi="${i}">${Object.entries(CATS).map(([k,v])=>`<option value="${k}" ${r.cat===k?'selected':''}>${v}</option>`).join('')}</select></label>
      ${S.kids.length?`<div class="days">${S.kids.map(k=>`<label><input type="checkbox" data-pk="${i}" value="${esc(k.id)}" ${r.kids.includes(k.id)?'checked':''}>${esc(k.name)}</label>`).join('')}</div>`:''}
      ${r.notes?`<p class="sub">${esc(r.notes)}</p>`:''}</div>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn pri" data-pa="psave">Save all ${n}</button></div></div>`;
  }else if(photoInfo){h+=`<div class="note">${photoInfo.empty?'Gemini found no dates in that photo.':'Every date in that photo is already in your planner or has passed.'} The photo is saved in your library.</div>`}
  const shown=photos.filter(p=>!photoFilter||p.tag===photoFilter),used=[...new Set(photos.map(p=>p.tag).filter(Boolean))];
  h+=`<div class="sect"><div class="spread"><h2>Photo library</h2><span class="sub">${photos.length} photo${photos.length===1?'':'s'}, saved on this phone only</span></div>
  ${used.length>1?`<div class="row"><button class="chip" data-ptag="" aria-pressed="${!photoFilter}">All</button>${used.map(t=>`<button class="chip" data-ptag="${esc(t)}" aria-pressed="${photoFilter===t}">${esc(t)}</button>`).join('')}</div>`:''}
  ${shown.length?`<div class="pgal">${shown.map(p=>`<button class="pcard" data-pid="${esc(p.id)}"><img src="${esc(thumbOf(p))}" alt="${esc(p.tag||'Photo')}" loading="lazy"><span class="ti">${esc(p.tag||'Photo')}</span><span class="sub">${esc(new Date(p.added).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}))}${p.count?` · ${p.count} date${p.count>1?'s':''}`:''}</span></button>`).join('')}</div>`:'<div class="empty">No photos yet. Your school calendar is a good first one.</div>'}</div>`;
  return h;
}
let bigURL='';
async function openPhoto(id){
  const p=photos.find(x=>x.id===id);if(!p)return;
  if(bigURL){URL.revokeObjectURL(bigURL);bigURL=''}
  openDlg(`<h2>${esc(p.tag||'Photo')}</h2><p class="sub">Added ${esc(new Date(p.added).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'}))}${p.kids&&p.kids.length?' · for '+esc(forLabel(p.kids)):''}${p.count?` · ${p.count} date${p.count>1?'s':''} saved`:''}</p>
  <div class="pbig" id="pbig"><img src="${esc(thumbOf(p))}" alt="${esc(p.tag||'Photo')}" data-pa="pzoom"></div><p class="sub">Tap the photo to zoom in, then scroll around.</p>
  <label>Tag<input list="ptags2" data-ptagedit="${esc(p.id)}" value="${esc(p.tag||'')}"></label><datalist id="ptags2">${tagList().map(t=>`<option value="${esc(t)}">`).join('')}</datalist>
  <div class="row"><button class="btn pri" data-pa="pread" data-id="${esc(p.id)}">Read dates again</button><button class="btn bad" data-pa="pdel" data-id="${esc(p.id)}">Delete photo</button><button class="btn" data-act="close">Close</button></div>`);
  try{const b=await photoFull(id);if(b){bigURL=URL.createObjectURL(b);const im=document.querySelector('#pbig img');if(im)im.src=bigURL}}catch(e){}
}
async function onPhotoFile(file){
  if(!file)return;
  if(!S.kids.length){toast('Add your kids on the Family tab first');return}
  if(!photoFor){toast('Pick who the photo is for first');return}
  photoErr='';photoInfo=null;photoRows=[];photoBusy='Saving the photo…';render();
  let full,thumb;
  try{full=await KPPhoto.shrink(file,2048,.82);thumb=await KPPhoto.shrink(file,400,.7);if(!full)throw new Error('This phone could not shrink that photo')}catch(e){photoBusy='';photoErr=e.message;return render()}
  const meta={id:uid(),tag:photoTag.trim()||'Other',kids:forKids(photoFor),program:photoProg,added:new Date().toISOString(),count:0,thumb};
  try{await photoPut(meta,full);photos.unshift(meta);try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}}
  catch(e){photoBusy='';photoErr='Could not save the photo on this phone ('+(e&&e.name||'storage')+'). Delete a few old photos and try again.';return render()}
  if(!gKey()){photoBusy='';render();return toast('Photo saved. Add a Gemini key to read its dates.')}
  await readPhoto(meta,full);
}
async function readPhoto(meta,blob){
  photoErr='';photoRows=[];photoInfo=null;photoBusy='Reading the dates… this can take up to 30 seconds.';if(tab!=='photos')go('photos');else render();
  try{
    blob=blob||await photoFull(meta.id);if(!blob)throw new Error('That photo is missing from this phone');
    const txt=await KPPhoto.read(blob,gKey(),{today:todayS(),tag:meta.tag},localStorage);
    const have=new Set(S.events.map(e=>dupKey(e.date,e.title)));
    const res=KPPhoto.toRows(txt,{today:todayS(),kids:S.kids,pickedKids:meta.kids,program:meta.program,schoolCal:/school/i.test(meta.tag||''),dupKey:(d,t)=>have.has(dupKey(d,t))});
    const seen=new Set();res.rows.forEach(r=>{const k=dupKey(r.date,r.title);if(seen.has(k))r.dup=true;seen.add(k)});
    photoRows=res.rows.filter(r=>!r.dup);
    photoInfo={id:meta.id,tag:meta.tag,source:res.source,past:res.past,dups:res.rows.length-photoRows.length,empty:!res.rows.length&&!res.past};
  }catch(e){photoErr=e.message||String(e)}
  photoBusy='';render();
  const pv=document.getElementById('preview');if(pv)pv.scrollIntoView({behavior:'smooth',block:'start'});
}
function savePhotoRows(){
  if(!photoInfo||!photoRows.length)return;
  const pid=photoInfo.id,meta=photos.find(p=>p.id===pid);let n=0;
  for(const r of photoRows){
    const date=/^\d{4}-\d{2}-\d{2}$/.test(r.date)?r.date:'';if(!date)continue;
    const e={id:uid(),title:String(r.title||'').trim()||'Event',kids:r.kids.slice(),program:r.program||'',cat:own(CATS,r.cat)?r.cat:'other',date,endDate:!r.rep&&r.endDate>date?r.endDate:'',start:r.start||'',end:r.start&&r.end>r.start?r.end:'',place:'',notes:[r.notes,'From photo: '+(photoInfo.tag||'Photo')].filter(Boolean).join('\n'),rep:r.rep?{...r.rep,days:r.rep.days.slice()}:null,skip:[],photo:pid};
    if(e.rep){let i=0;while(!e.rep.days.includes(pd(e.date).getDay())&&i<7){e.date=addD(e.date,1);i++}if(e.rep.until&&e.rep.until<e.date)e.rep.until=''}
    S.events.push(e);n++;
  }
  const first=photoRows.map(r=>r.date).filter(Boolean).sort()[0];
  if(meta){meta.count=(meta.count||0)+n;photoPut(meta).catch(()=>{})}
  photoRows=[];photoInfo=null;save();toast(n+' date'+(n===1?'':'s')+' saved');
  if(first){monthCur=first.slice(0,7);monthSel=first}go('month');
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button,img[data-pa]');if(!b)return;const d=b.dataset;
  if(d.pfor!=null){photoFor=photoFor===d.pfor?'':d.pfor;return render()}
  if(d.ptag!=null){photoFilter=d.ptag;return render()}
  if(d.pid){if(dlg.open)closeDlg();return openPhoto(d.pid)}
  if(d.prdel!=null){photoRows.splice(+d.prdel,1);if(!photoRows.length)photoInfo=null;return render()}
  const a=d.pa;if(!a)return;
  if(a==='pzoom')return document.getElementById('pbig').classList.toggle('zoom');
  if(a==='gokey'){go('family');setTimeout(()=>{const g=document.getElementById('gkey');if(g)g.scrollIntoView({block:'start'})},50);return}
  if(a==='keyuse'){const f=foundKey();if(f){try{localStorage.setItem(KEYK,f)}catch(e){}toast('Gemini key saved')}return render()}
  if(a==='keydel'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to remove';return}try{localStorage.removeItem(KEYK)}catch(e){}toast('Key removed');return render()}
  if(a==='keytest'){b.disabled=true;b.textContent='Testing…';fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',{headers:{'x-goog-api-key':gKey()}}).then(r=>toast(r.ok?'The key works':r.status===429?'The key works, but the free limit is used up for now':'Google did not accept this key')).catch(()=>toast('Could not reach Google. Check your connection.')).finally(()=>{b.disabled=false;b.textContent='Test it'});return}
  if(a==='psave')return savePhotoRows();
  if(a==='pcancel'){photoRows=[];photoInfo=null;return render()}
  if(a==='pread'){const p=photos.find(x=>x.id===d.id);if(!p)return;if(!gKey()){closeDlg();return go('family')}closeDlg();return readPhoto(p)}
  if(a==='pdel'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to delete the photo';return}photoDel(d.id).then(()=>{closeDlg();if(photoInfo&&photoInfo.id===d.id){photoInfo=null;photoRows=[]}render();toast('Photo deleted. Its dates stay in the planner.')}).catch(()=>toast('Could not delete the photo'));return}
});
document.addEventListener('submit',ev=>{const f=ev.target;if(f.dataset.form!=='gkey')return;const v=String(new FormData(f).get('k')||'').trim();if(!v)return toast('Paste the key first');if(!KPPhoto.looksLikeKey(v))return toast('That does not look like a Gemini key. It starts with AIza.');try{localStorage.setItem(KEYK,v)}catch(e){}toast('Gemini key saved');render()});
document.addEventListener('change',ev=>{
  const t=ev.target,d=t.dataset;
  if(t.id==='pcam'||t.id==='ppick'){const f=t.files&&t.files[0];t.value='';photoTag=(document.getElementById('ptag')||{}).value||photoTag;photoProg=(document.getElementById('pprog')||{}).value||'';return onPhotoFile(f)}
  if(t.id==='ptag'){photoTag=t.value;return}
  if(t.id==='pprog'){photoProg=t.value;return}
  if(d.pf){const r=photoRows[+d.pi];if(r)r[d.pf]=t.value;return}
  if(d.pk!=null){const r=photoRows[+d.pk];if(r)r.kids=t.checked?[...new Set([...r.kids,t.value])]:r.kids.filter(x=>x!==t.value);return}
  if(d.ptagedit){const p=photos.find(x=>x.id===d.ptagedit);if(p){p.tag=t.value.trim()||'Other';photoPut(p).then(()=>{toast('Tag saved');render()}).catch(()=>toast('Could not save the tag'))}return}
});
dlg.addEventListener('close',()=>{if(bigURL){URL.revokeObjectURL(bigURL);bigURL=''}});
dlg.addEventListener('close',()=>{stopRec()});
setInterval(()=>{if(tab==='today'&&!dlg.open&&!document.activeElement.matches('input,select,textarea'))render()},60000);
boot();
}
