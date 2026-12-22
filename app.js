{
const TZ='America/New_York';
const APP_VERSION='2026-12-22 (v13)';
const CATS={class:'Class',exam:'Exam or contest',sport:'Sport',school:'School',meeting:'Meeting or event',appt:'Appointment',deadline:'Deadline',break:'No class or break',other:'Other'};
const LEAD_DEF={class:[60],exam:[1440,60],sport:[60],school:[1440],meeting:[1440],appt:[1440,60],deadline:[2880],break:[],other:[60]};
const COLORS=['#e4572e','#2e86ab','#3bb273','#8e44ad','#f2a541','#d81159'];
const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december'];
const TABS=[['today','Today'],['week','Week'],['month','Month'],['homework','Homework'],['scores','Scores'],['lunch','Lunch'],['add','Add'],['import','Import'],['photos','Photos'],['family','Family']];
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

let S={v:1,kids:[],programs:[],events:[],homework:[],scores:[],lunch:{},fav:[],lunchItems:{},lead:{},drivers:[],pickLead:15,digest:{morning:'07:00',sunday:'18:00'},rev:0};
let canEdit=true,db=null,ref=null,mode='local',loaded=false,ready=false,loadErr='';
let tab='today',filter=new Set(),weekStart=mon(todayS()),monthCur=todayS().slice(0,7),monthSel=todayS(),lunchWeek=mon(todayS());
let importRows=[],importProg='',pasteText='',impFor='both',aiSrc='';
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
    else{try{localStorage.setItem('kidsplanner',JSON.stringify(body))}catch(e){}schedulePush()}
  }catch(e){toast('Could not save. Check your connection.');}
  saving=false;if(again){again=false;flush();return}
  if(!saveTimer)dirty=false;
}
function norm(x){
  const o=Object.assign({v:1,kids:[],programs:[],events:[],lunch:{},fav:[],lunchItems:{},lead:{},drivers:[],pickLead:15,digest:null,rev:0},x||{});
  ['kids','programs','events','fav'].forEach(k=>{if(!Array.isArray(o[k]))o[k]=[]});
  if(typeof o.lunch!=='object'||!o.lunch)o.lunch={};
  if(typeof o.lead!=='object'||!o.lead)o.lead={};
  const D=/^\d{4}-\d{2}-\d{2}$/,T=/^\d{2}:\d{2}$/;
  o.events=o.events.filter(e=>e&&typeof e==='object'&&D.test(e.date)).map(e=>Object.assign({},e,{endDate:D.test(e.endDate||'')?e.endDate:'',start:T.test(e.start||'')?e.start:'',end:T.test(e.end||'')?e.end:'',kids:Array.isArray(e.kids)?e.kids:[],skip:Array.isArray(e.skip)?e.skip.filter(x=>D.test(x)):[],rep:e.rep&&Array.isArray(e.rep.days)?{days:e.rep.days.map(Number).filter(x=>x>=0&&x<7),until:D.test(e.rep.until||'')?e.rep.until:'',count:+e.rep.count||0,interval:e.rep.interval}:null}));
  o.events=o.events.map(e=>Object.assign(e,{id:String(e.id||uid()),title:String(e.title??''),cat:own(CATS,e.cat)?e.cat:'other',program:typeof e.program==='string'?e.program:'',place:String(e.place??''),notes:String(e.notes??''),kids:e.kids.map(String)}));
  o.events.forEach(e=>{if(e.rep){e.rep.interval=Math.max(1,Math.min(8,parseInt(e.rep.interval,10)||1));if(!e.rep.days.length)e.rep=null}});
  if(!Array.isArray(o.drivers))o.drivers=[];o.drivers=o.drivers.filter(d=>d&&typeof d==='object'&&d.id).map(d=>({id:String(d.id),name:String(d.name??'Driver').slice(0,40)}));
  const dv=id=>typeof id==='string'&&o.drivers.some(d=>d.id===id)?id:'';
  o.events.forEach(e=>{e.bring=KPFamily.cleanBring(e.bring);e.got=KPFamily.cleanGot(e.got,e.bring,todayS());e.drop=dv(e.drop);e.pick=dv(e.pick);if(e.rep){e.ovr=KPFamily.cleanOvr(e.ovr);Object.values(e.ovr).forEach(v=>{if(v.drop&&!dv(v.drop))delete v.drop;if(v.pick&&!dv(v.pick))delete v.pick})}else delete e.ovr});
  o.pickLead=[0,5,10,15,20,30,45,60].includes(+o.pickLead)?+o.pickLead:15;
  const T5=/^\d{2}:\d{2}$/,dg=o.digest&&typeof o.digest==='object'?o.digest:{morning:'07:00',sunday:'18:00'};o.digest={morning:T5.test(dg.morning||'')?dg.morning:'',sunday:T5.test(dg.sunday||'')?dg.sunday:''};
  o.rev=Math.max(0,parseInt(o.rev,10)||0);
  o.programs=o.programs.filter(p=>p&&typeof p==='object'&&p.id).map(p=>({id:String(p.id),name:String(p.name??'Program')}));
  o.fav=o.fav.filter(f=>typeof f==='string'&&f.trim());
  o.lunchItems=KPLunch.cleanCustom(o.lunchItems);
  o.homework=KPStudy.cleanHomework(o.homework);o.scores=KPStudy.cleanScores(o.scores);
  const L={};Object.entries(o.lunch).forEach(([w,v])=>{if(/^\d{4}-\d{2}-\d{2}$/.test(w)&&v&&typeof v==='object'){L[w]={};Object.entries(v).forEach(([k,a])=>{if(Array.isArray(a))L[w][k]=[0,1,2,3,4].map(i=>typeof a[i]==='string'?a[i]:'')})}});o.lunch=L;
  const LD={};Object.entries(o.lead).forEach(([c,a])=>{if(own(CATS,c)&&Array.isArray(a))LD[c]=a.map(Number).filter(n=>Number.isFinite(n)&&n>0&&n<=43200)});o.lead=LD;
  o.kids=o.kids.filter(k=>k&&typeof k==='object'&&k.id).map(k=>Object.assign({},k,{id:String(k.id),name:String(k.name??'Kid'),grade:String(k.grade??''),school:String(k.school??''),color:/^#[0-9a-f]{6}$/i.test(k.color||'')?k.color:'#888888'}));
  o.kids.forEach(k=>{k.aliases=Array.isArray(k.aliases)?k.aliases.map(x=>String(x||'').trim().slice(0,40)).filter(Boolean).slice(0,8):[]});
  return o;
}
function boot(){
  loadLocal();
  photosLoad();
  if(SY&&SY.role==='edit'&&SY.pending)schedulePush(0);else if(SY)syncPull(true);
  if('serviceWorker' in navigator){try{navigator.serviceWorker.register('sw.js').then(r=>{try{r.update()}catch(e){}}).catch(()=>{})}catch(e){}}
  checkUpdate();
}
// iPhone keeps a home-screen app paused in the background, so it can run an old copy for days.
// Each time the app comes to the front it asks the site for the latest version and reloads when it's newer
// (only when nothing is open or being typed, and at most once a minute so it can never loop).
let updBusy=false;
async function checkUpdate(){
  if(updBusy||!navigator.onLine)return;updBusy=true;
  try{
    const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)return;
    const v=(await r.json()).v;if(!v||v===APP_VERSION)return;
    let last=0;try{last=+sessionStorage.getItem('kidsplanner-reloaded')||0}catch(e){}
    if(Date.now()-last<60e3){showUpdBar(v);return}
    const busy=dlg.open||document.activeElement&&document.activeElement.matches('input,textarea,select')||dirty;
    if(busy){showUpdBar(v);return}
    reloadNow();
  }catch(e){}finally{updBusy=false}
}
function reloadNow(){try{sessionStorage.setItem('kidsplanner-reloaded',String(Date.now()))}catch(e){}flushNow();
  const go=()=>location.reload();
  try{navigator.serviceWorker.getRegistration().then(r=>r&&r.update()).catch(()=>{}).finally(()=>setTimeout(go,300))}catch(e){go()}}
function showUpdBar(v){if(document.getElementById('updbar'))return;const b=document.createElement('button');b.id='updbar';b.className='updbar';b.textContent='A new version of Kids Planner is ready. Tap to update.';b.onclick=reloadNow;document.body.appendChild(b)}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkUpdate()});
function loadLocal(){let r=null;try{r=localStorage.getItem('kidsplanner')}catch(e){}
  if(r){try{S=norm(JSON.parse(r))}catch(e){try{localStorage.setItem('kidsplanner-damaged-'+Date.now(),r)}catch(x){}S=norm({});loadErr='Your saved planner could not be read, so it was set aside on this phone. Restore a backup file from the Family tab.'}}
  loaded=true;safeRender()}
function safeRender(){try{render()}catch(e){console.error(e);try{localStorage.setItem('kidsplanner-damaged-'+Date.now(),JSON.stringify(S))}catch(x){}S=norm({});loadErr='Something in the saved planner was broken. Restore a backup file from the Family tab.';render()}}
function flushNow(){if(saveTimer){clearTimeout(saveTimer);saveTimer=null}if(dirty&&mode!=='db'){try{localStorage.setItem('kidsplanner',JSON.stringify(S))}catch(e){}dirty=false;schedulePush(0)}}
addEventListener('pagehide',flushNow);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushNow()});

/* ---------- model ---------- */
const kid=id=>S.kids.find(k=>k.id===id);
const prog=id=>S.programs.find(p=>p.id===id);
const kidColor=id=>(kid(id)||{}).color||'#999';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const drv=id=>(S.drivers.find(d=>d.id===id)||{}).name||'';
const bringLeft=(e,d)=>(e.bring||[]).filter(b=>!((e.got||{})[d]||[]).includes(b));
const needsDriver=e=>!!(e.start&&(e.kids||[]).length&&['class','sport','exam','appt','meeting'].includes(e.cat));
function driveTxt(e){const a=drv(e.drop),b=drv(e.pick);if(!a&&!b)return S.drivers.length&&needsDriver(e)?'No driver yet':'';if(a&&a===b)return a+' drives';return [a&&a+' drops',b&&b+' picks up'].filter(Boolean).join(', ')}
const leadFor=c=>(own(S.lead,c)&&Array.isArray(S.lead[c]))?S.lead[c]:(own(LEAD_DEF,c)?LEAD_DEF[c]:[60]);
// Programs whose name (or its first word, like RSM) is written in a pasted email. A school email that never says RSM stays out of RSM.
function progsIn(txt){const t=String(txt||'');return S.programs.filter(p=>{const n=String(p.name||'').trim();if(!n)return false;const w=n.split(/\s+/)[0].replace(/[^A-Za-z0-9]+$/,'');const alt=[n,w.length>=3?w:''].filter(Boolean).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));return new RegExp('\\b(?:'+alt.join('|')+')\\b','i').test(t)})}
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
      // A date moved later or earlier than the range still has to be reached, so look past "to" for moved dates.
      const ov=e.ovr||{};let lim=to;for(const k in ov)if(k>lim&&ov[k].date&&ov[k].date<=to)lim=k;
      while(d<=lim&&d<=until&&i<3000){
        i++;
        if(e.rep.days.includes(pd(d).getDay())&&(iv===1||Math.round((pd(mon(d))-pd(w0))/6048e5)%iv===0)){
          n++;if(max&&n>max)break;
          const shown=ov[d]&&ov[d].date||d;
          if(shown>=from&&shown<=to){
            const skipped=(e.skip||[]).includes(d);
            const blocked=e.program&&bl[e.program]&&bl[e.program].has(shown);
            out.push({e:KPFamily.onDate(e,d),date:shown,orig:d,off:skipped||blocked,why:blocked?'No class':skipped?'Skipped':'',n,max});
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
// The phone keeps the app paused for days, so when the date has moved on, Week, Month and Lunch go back to the current week.
let viewDay=todayS();
function rollDay(){const t=todayS();if(t===viewDay)return false;viewDay=t;weekStart=mon(t);lunchWeek=mon(t);monthCur=t.slice(0,7);monthSel=t;return true}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&rollDay()&&!dlg.open)safeRender()});
function render(){
  rollDay();
  document.getElementById('today').textContent=fmtDay(todayS());
  document.getElementById('kidchips').innerHTML=S.kids.length>1?S.kids.map(k=>`<button class="chip" data-k="${esc(k.id)}" aria-pressed="${filter.has(k.id)}"><span class="dot" style="background:${esc(k.color)}"></span>${esc(k.name)}</button>`).join(''):'';
  const tabs=TABS.filter(t=>canEdit||!['add','import','photos'].includes(t[0]));
  if(!tabs.some(t=>t[0]===tab))tab='today';
  document.getElementById('tabs').innerHTML=tabs.map(t=>`<button data-tab="${t[0]}" ${t[0]===tab?'aria-current="page"':''}>${t[1]}</button>`).join('');
  let h='';
  if(loadErr)h+=`<div class="note warn">${esc(loadErr)}</div>`;
  // A sharing problem that won't fix itself (like an expired token) shows on every tab, not just Family.
  if(SY&&syncErr&&syncStuck&&tab!=='family')h+=`<div class="note warn" role="alert">${esc(SY.role==='edit'?'Sharing stopped: changes are not reaching the other phone or the Kids calendar. ':'This phone can\'t get updates from the other phone. ')}${esc(syncErr)} <button class="btn sm" data-go="family">Fix it in Family</button></div>`;
  if(loaded&&!S.kids.length&&canEdit&&tab!=='family')h+=`<div class="panel"><h2>Start by adding your kids</h2><p class="sub">Give each kid a colour and grade. Grades let the app match newsletter dates like "Gr 4-9" to the right kid.</p><div class="row"><button class="btn pri" data-go="family">Add kids</button></div></div>`;
  h+=({today:vToday,week:vWeek,month:vMonth,homework:vHomework,scores:vScores,lunch:vLunch,add:()=>voicePromo()+vForm(null),import:vImport,photos:vPhotos,family:vFamily}[tab])();
  document.getElementById('main').innerHTML=h;
  const fab=document.getElementById('fab');if(fab)fab.hidden=!(canEdit&&S.kids.length&&['today','week','month','homework','scores'].includes(tab));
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
  if(e.changed&&!o.off)tags.push(`<span class="tag chg">Changed this time</span>`);
  if(!o.off){const left=bringLeft(e,o.orig||o.date);if(left.length)tags.push(`<span class="tag bring">Bring ${left.length}</span>`);
    const dr=driveTxt(e);if(dr)tags.push(`<span class="tag drv">${esc(dr)}</span>`)}
  const time=e.start?`${fmtT(e.start)}${e.end?`<small>to ${fmtT(e.end)}</small>`:''}`:`All day${o.multi?`<small>to ${esc(fmtShort(e.endDate).replace(/^\w+, /,''))}</small>`:''}`;
  const meta=[showDate?esc(fmtShort(o.date)):'',ks.map(k=>esc(kid(k).name)).join(', '),pr?esc(pr.name):'',e.place?esc(e.place):''].filter(Boolean).map(x=>`<span>${x}</span>`).join('');
  return `<button class="item${o.off?' off':''}" data-ev="${esc(e.id)}" data-date="${esc(o.orig||o.date)}"><span class="t">${time}</span><span class="bar">${bar}</span><span><span class="ti">${esc(e.title)}</span><span class="me">${meta}${tags.join('')}</span></span></button>`;
}
function dayList(d,list){const arr=list.filter(o=>o.date===d);return arr.length?arr.map(o=>itemHTML(o)).join(''):'<div class="empty">Nothing planned</div>'}
// A day's events with the homework due that day under them.
function dayBlock(d,list,off){const hw=hwDay(d,off);return hw&&!list.some(o=>o.date===d)?hw:`<div class="list">${dayList(d,list)}</div>`+hw}
function lunchLine(d){const wk=mon(d),w=(pd(d).getDay()+6)%7;if(w>4)return '';const L=S.lunch[wk]||{};const ks=S.kids.filter(k=>!filter.size||filter.has(k.id));const parts=ks.map(k=>L[k.id]&&L[k.id][w]?`<span><span class="dot" style="background:${esc(k.color)}"></span> ${esc(k.name)}: ${esc(L[k.id][w])}</span>`:'').filter(Boolean);return parts.length?`<div class="me" style="font-size:14px;color:var(--mute);display:flex;flex-wrap:wrap;gap:6px 14px">Lunch ${parts.join('')}</div>`:''}
function vToday(){
  const t=todayS(),tm=addD(t,1),list=occ(t,addD(t,14));
  const upcoming=list.filter(o=>o.date>tm&&!o.off&&(!o.multi||o.first)&&['exam','school','meeting','deadline','appt','break'].includes(o.e.cat)).slice(0,10);
  const todays=list.filter(o=>o.date===t),left=todays.filter(o=>!o.off&&startDate(o).getTime()>Date.now()).length;
  return `<div class="cols"><div>
    <div class="sect"><div class="spread"><h2>Today</h2><span class="sub">${todays.filter(o=>!o.off).length} planned, ${left} still to come</span></div>${lunchLine(t)}<div class="list">${dayList(t,list)}</div></div>
    ${hwToday()}
    <div class="sect"><h2>Tomorrow</h2>${lunchLine(tm)}<div class="list">${dayList(tm,list)}</div></div>
  </div><div>
    ${drivingToday(list,t)}
    <div class="sect"><h2>Summaries</h2><p class="sub">A note of today, or the week ahead, to read or send.</p>${vDigestBtns()}</div>
    <div class="sect"><h2>Coming up</h2><p class="sub">Exams, school dates, meetings and deadlines in the next two weeks.</p><div class="list">${upcoming.length?upcoming.map(o=>itemHTML(o,true)).join(''):'<div class="empty">Nothing big in the next two weeks</div>'}</div></div>
  </div></div>`;
}
function vWeek(){
  const list=occ(weekStart,addD(weekStart,6)),t=todayS();let h=`<div class="spread"><h2>Week of ${esc(pd(weekStart).toLocaleDateString('en-US',{month:'long',day:'numeric'}))}</h2><div class="row"><button class="btn sm" data-wk="-7">Previous</button><button class="btn sm" data-wk="0">This week</button><button class="btn sm" data-wk="7">Next</button></div></div>`;
  let clashes=0;const tm=o=>{const s=toMin(o.e.start);return[s,o.e.end?toMin(o.e.end):s+60]};for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const a=list[i],b=list[j];if(a.date!==b.date||!a.e.start||!b.e.start||a.off||b.off)continue;const[as,ae]=tm(a),[bs,be]=tm(b);if(as<be&&bs<ae)clashes++}
  if(clashes)h+=`<div class="note warn" style="margin-top:12px">${clashes} clash${clashes>1?'es':''} this week. Check who is driving.</div>`;
  const off=hwOff();
  for(let i=0;i<7;i++){const d=addD(weekStart,i);h+=`<div class="dayhead${d===t?' today':''}"><h3>${esc(fmtDay(d))}</h3></div>${lunchLine(d)}${dayBlock(d,list,off)}`}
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
  return `<div class="spread" style="margin-bottom:12px"><h2>${esc(title)}</h2><div class="row"><button class="btn sm" data-mo="-1">Previous</button><button class="btn sm" data-mo="0">Today</button><button class="btn sm" data-mo="1">Next</button></div></div>${g}<div class="sect" style="margin-top:20px"><h3>${esc(fmtDay(monthSel))}</h3>${dayBlock(monthSel,occ(monthSel,monthSel))}</div>`;
}
function vLunch(){
  const L=S.lunch[lunchWeek]||{};const ro=!canEdit;
  let h=`<div class="spread"><h2>Lunch for the week of ${esc(pd(lunchWeek).toLocaleDateString('en-US',{month:'short',day:'numeric'}))}</h2><div class="row"><button class="btn sm" data-lw="-7">Previous</button><button class="btn sm" data-lw="0">This week</button><button class="btn sm" data-lw="7">Next</button></div></div>`;
  if(!S.kids.length)return h+'<p class="sub" style="margin-top:12px">Add kids first.</p>';
  h+=`<datalist id="favs">${S.fav.map(f=>`<option value="${esc(f)}">`).join('')}</datalist><div class="scroll" style="margin-top:14px"><table class="lunch"><thead><tr><th>Day</th>${S.kids.map(k=>`<th><span class="dot" style="background:${esc(k.color)}"></span> ${esc(k.name)}</th>`).join('')}</tr></thead><tbody>`;
  for(let w=0;w<5;w++){const d=addD(lunchWeek,w);h+=`<tr><td><b>${WD[pd(d).getDay()]}</b> <span class="sub">${pd(d).getDate()}</span></td>${S.kids.map(k=>{const v=(L[k.id]||[])[w]||'';return ro?`<td>${esc(v)||'<span class="sub">Not set</span>'}</td>`:`<td><input list="favs" data-lunch="${esc(k.id)}" data-w="${w}" value="${esc(v)}" aria-label="${esc(k.name)} ${WD[pd(d).getDay()]} lunch" placeholder="Pick or type"></td>`}).join('')}</tr>`}
  h+='</tbody></table></div>';
  if(!ro)h+=`<div class="row" style="margin-top:14px"><button class="btn pri" data-act="filllunch">Fill empty days with ideas</button><button class="btn" data-act="copylunch">Copy last week</button><button class="btn" data-act="clearlunch">Clear this week</button></div>`;
  h+=vGrocery();
  if(!ro)h+=vIdeas()+`
  <div class="panel" style="margin-top:22px"><h3>Favorite lunches</h3><p class="sub">These show up as choices in every box. New lunches you type are added here automatically.</p><div class="row">${S.fav.map((f,i)=>`<span class="chip" style="cursor:default">${esc(f)} <button class="btn sm favx" data-delfav="${i}" aria-label="Remove ${esc(f)}">×</button></span>`).join('')||'<span class="sub">None yet</span>'}</div><form class="row" data-form="fav"><input name="f" aria-label="New favorite lunch" placeholder="Add a favorite, like pasta salad" style="flex:1;min-width:200px"><button class="btn">Add</button></form></div>`;
  return h;
}
function vForm(e,pre){
  const x=e||pre||{title:'',kids:filter.size?[...filter]:S.kids.length===1?[S.kids[0].id]:[],program:'',cat:'class',date:todayS(),endDate:'',start:'',end:'',place:'',notes:'',rep:null};
  const r=x.rep||{days:[],until:'',count:0,interval:1};
  return `<form class="form" data-form="event" novalidate data-id="${esc(e?e.id:'')}"${pre?' data-voice="1"':''}>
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
  <div class="full"><label>What to bring<textarea name="bring" style="min-height:70px" placeholder="One per line, like calculator">${esc((x.bring||[]).join('\n'))}</textarea></label>${bringChips(x)}</div>
  ${S.drivers.length?`<label>Drops off<select name="drop"><option value="">Not set</option>${S.drivers.map(d=>`<option value="${esc(d.id)}" ${x.drop===d.id?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label><label>Picks up<select name="pick"><option value="">Not set</option>${S.drivers.map(d=>`<option value="${esc(d.id)}" ${x.pick===d.id?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label>`:`<p class="full sub">Add drivers on the Family tab to say who drops off and picks up.</p>`}
  <label class="full">Notes<textarea name="notes" style="min-height:80px" placeholder="Room 204">${esc(x.notes)}</textarea></label>
  <div class="full note warn ferr" role="alert" hidden></div>
  <div class="full row"><button class="btn pri">${e?'Save changes':pre?'Looks good, save':'Add event'}</button>${pre&&pre.more?'<button type="button" class="btn" data-act="vskip">Skip this one</button>':''}${e||pre?'<button type="button" class="btn" data-act="close">Cancel</button>':''}</div></form>`;
}
function bringChips(x){const sg=KPFamily.suggestBring(x.title,x.cat,x.bring);return `<div class="row bsug" data-bsug>${sg.length?'<span class="sub">Ideas:</span>'+sg.map(b=>`<button type="button" class="chip" data-addbring="${esc(b)}">+ ${esc(b)}</button>`).join(''):''}</div>`}
function whoChips(cur,attr){const who=S.kids.length>1?[...S.kids.map(k=>[k.id,k.name,k.color]),['both',S.kids.length===2?'Both':'All kids','']]:S.kids.map(k=>[k.id,k.name,k.color]);return `<div><div class="lbl">Who is it for?</div><div class="row">${who.map(([id,n,c])=>`<button class="chip pick" ${attr}="${esc(id)}" aria-pressed="${cur===id}">${c?`<span class="dot" style="background:${esc(c)}"></span>`:''}${esc(n)}</button>`).join('')}</div></div>`}
function vImport(){
  if(S.kids.length===1)impFor=S.kids[0].id;else if(impFor!=='both'&&!kid(impFor))impFor='both';
  const key=gKey(),busy=!!photoBusy;
  let h=`<div class="cols"><div class="sect"><h2>Paste an email or newsletter</h2><p class="sub">In Mail or Gmail, tap and hold the email text, Select All, Copy, then tap Paste here. RSM, school, coach and club emails all work. ${key?'Gemini reads the dates, times and weekly classes, and you check them before saving.':'Lines that start with a date are read. Add a Gemini key to read any email.'}</p>
  <div class="row"><button class="btn" data-act="pastecb">Paste</button>${pasteText?'<button class="btn" data-act="pasteclr">Clear</button>':''}</div>
  <textarea id="paste" aria-label="Pasted email or newsletter text" placeholder="November 5: CML for Gr 4-9; Round 1&#10;November 8: Diwali. No classes&#10;November 25 - 28: Thanksgiving Break">${esc(pasteText)}</textarea>
  ${S.kids.length?whoChips(impFor,'data-ifor'):''}
  <label>From program<select id="impprog"><option value="">None</option>${S.programs.map(p=>`<option value="${esc(p.id)}" ${importProg===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
  ${busy?`<div class="vstat" role="status">${esc(aiSrc==='photo'?'Still reading a photo on the Photos tab…':photoBusy)}</div>`:`<div class="row">${key?'<button class="btn pri" data-act="aitext">Read with Gemini</button><button class="btn" data-act="parse">Quick read, no Gemini</button>':'<button class="btn pri" data-act="parse">Read dates</button><button class="btn" data-pa="gokey">Add Gemini key</button>'}</div>`}
  ${photoErr&&aiSrc!=='photo'?`<div class="note warn" role="alert">${esc(photoErr)}</div>`:''}</div>
  <div class="sect"><h2>School calendar PDF</h2><p class="sub">Download the Edison district calendar PDF to Files (from the district website or an email), then choose it here. Gemini reads the holidays, closings and early dismissals, and they go on every kid. Dates that passed, and dates already in the planner, are left out.</p>
  ${key?(busy?'':`<div class="row"><label class="btn pri" style="flex-direction:row">Choose a PDF<input type="file" id="pdffile" accept="application/pdf,.pdf" hidden></label></div>`):'<div class="note warn">Reading a PDF needs your Gemini key. <button class="btn sm" data-pa="gokey">Add key</button></div>'}
  <h2 style="margin-top:12px">Only have it on paper?</h2><p class="sub">Take a photo of a school calendar or a flyer, and the app reads the dates for you.</p><div class="row"><button class="btn" data-go="photos">Read a photo</button></div>
  <h2 style="margin-top:12px">Or load a calendar file</h2><p class="sub">School districts often offer an .ics calendar file. Download it on your phone, then pick it here.</p><input type="file" id="icsfile" aria-label="Calendar file" accept=".ics,text/calendar"></div></div>`;
  if(aiSrc&&aiSrc!=='photo')h+=aiReview();
  if(importRows.length){
    const n=importRows.filter(r=>r.on).length;
    h+=`<div class="sect" id="irev"><div class="spread"><h2>Review ${importRows.length} dates</h2><button class="btn pri" data-act="saveimport" ${n?'':'disabled'}>Save ${n} event${n===1?'':'s'}</button></div><p class="sub">Unticked rows are skipped. Rows for grades none of your kids are in start unticked. Rows already in the planner start unticked too.</p>${!importProg&&importRows.some(r=>r.on&&r.cat==='break')?'<div class="note warn">Pick the program these dates are from (above), or the "No class" dates won\'t skip its weekly classes.</div>':''}<div class="rcards">${importRows.map((r,i)=>{const yr=d=>esc(fmtShort(d))+(d.slice(0,4)!==todayS().slice(0,4)?', '+d.slice(0,4):'');return `<div class="rcard${r.on?'':' no'}"><label class="ck rdate"><input type="checkbox" data-ir="${i}" ${r.on?'checked':''} aria-label="Keep this date"><b>${yr(r.date)}${r.endDate?' to '+yr(r.endDate):''}</b>${r.start?' <span class="sub">'+fmtT(r.start)+'</span>':''}${r.rep?' <span class="sub">weekly</span>':''}${r.dup?' <span class="tag">Already added</span>':''}</label><label>Event<input data-it="${i}" value="${esc(r.title)}"></label><label>Type<select data-ic="${i}">${Object.entries(CATS).map(([k,v])=>`<option value="${k}" ${r.cat===k?'selected':''}>${v}</option>`).join('')}</select></label>${S.kids.length?`<div class="days">${S.kids.map(k=>`<label><input type="checkbox" data-ik="${i}" value="${esc(k.id)}" ${r.kids.includes(k.id)?'checked':''}>${esc(k.name)}</label>`).join('')}</div>`:''}</div>`}).join('')}</div></div>`;
  }
  return h;
}
function vFamily(){
  const ro=!canEdit;
  let h=`<div class="sect"><h2>Kids</h2>`;
  if(ro)h+=S.kids.map(k=>`<div class="row"><span class="dot" style="background:${esc(k.color)}"></span><b>${esc(k.name)}</b><span class="sub">Grade ${esc(k.grade||'?')} ${esc(k.school||'')}</span></div>`).join('');
  else{h+=S.kids.map(k=>`<div class="kidrow" data-kid="${esc(k.id)}"><label>Color<input type="color" data-kf="color" value="${esc(k.color)}"></label><label>Name<input data-kf="name" value="${esc(k.name)}"></label><label>Grade<input data-kf="grade" value="${esc(k.grade||'')}" placeholder="4 or K"></label><label class="sch">School<input data-kf="school" value="${esc(k.school||'')}" placeholder="School name"></label><label class="sch">Also called (for voice)<input data-kf="aliases" value="${esc((k.aliases||[]).join(', '))}" placeholder="Nicknames, or how your phone spells the name"></label><button class="btn sm bad del" data-delkid="${esc(k.id)}">Remove</button></div>`).join('');
  h+=`<form class="row" data-form="kid"><input name="name" aria-label="Kid's name" placeholder="Kid's name" required style="flex:2;min-width:160px"><input name="grade" aria-label="Grade" placeholder="Grade" style="flex:1;min-width:80px"><button class="btn pri">Add kid</button></form>`}
  h+=`</div><div class="sect"><h2>Programs</h2><p class="sub">Group a provider's classes and exams, like RSM, soccer or piano. Its "No class" dates skip its weekly sessions.</p>`;
  const nowS=todayS(),list=occ(nowS,addD(nowS,90));
  h+=S.programs.map(p=>{const next=list.filter(o=>o.e.program===p.id&&!o.off&&(!o.multi||o.first)).slice(0,4);return `<div class="panel"><div class="spread"><h3>${esc(p.name)}</h3>${ro?'':`<button class="btn sm bad" data-delprog="${esc(p.id)}">Remove</button>`}</div><div class="list">${next.length?next.map(o=>itemHTML(o,true)).join(''):'<div class="empty">No upcoming dates</div>'}</div></div>`}).join('');
  if(!ro)h+=`<form class="row" data-form="prog"><input name="name" aria-label="Program name" placeholder="Program name, like RSM Edison" required style="flex:1;min-width:200px"><button class="btn pri">Add program</button></form>`;
  h+='</div>';
  h+=vDrivers()+vSummaries()+vSync();
  if(!ro){h+=`<div class="sect"><h2>Reminders</h2><p class="sub">How long before each type of event your phone alerts you, and when it shows as "Coming up" in the app. Alerts are set when you add events to iPhone Calendar, so change these first.</p><div class="scroll"><table><tbody>${Object.entries(CATS).filter(([k])=>k!=='break').map(([k,v])=>`<tr><td>${v}</td><td><select data-lead="${k}" aria-label="${v} reminder">${[[],[30],[60],[120],[1440],[1440,60],[2880],[10080]].map(a=>`<option value="${a.join(',')}" ${a.join(',')===leadFor(k).join(',')?'selected':''}>${a.length?a.map(leadTxt).join(' and ')+' before':'No reminder'}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div></div>
  <div class="sect"><h2>iPhone Calendar</h2><p class="sub">Adds every upcoming event and series, with alerts and without the no-class dates. Make a shared calendar called "Kids" in the Calendar app, share it with your wife, and pick it when iPhone asks. Adding twice makes duplicates, so delete the old copies first if you add everything again.</p><div class="row"><button class="btn pri" data-act="icsall">Add everything to iPhone Calendar</button></div></div>
  ${vKey()}
  <div class="sect"><h2>Backup</h2><p class="sub">Your planner, with homework and scores, is saved on this phone only. Photos are not in the backup file. Save a backup file now and then (to Files or iCloud Drive), and use it to move to a new phone. Restoring replaces what is here now, so it asks first.</p><div class="row"><button class="btn" data-act="export">Save backup file</button><label class="btn" style="flex-direction:row">Restore from file<input type="file" id="restore" accept=".json,application/json" hidden></label></div></div>`}
  h+=`<p class="sub" style="margin-top:20px">App version ${APP_VERSION}</p>`;
  return h;
}

/* ---------- detail dialog ---------- */
const dlg=document.getElementById('dlg'),dlgb=document.getElementById('dlgbody');
function openDlg(html){dlgb.innerHTML=html;try{if(!dlg.open)dlg.showModal()}catch(e){dlg.setAttribute("open","")}dlgb.scrollTop=0}
function closeDlg(){try{dlg.close()}catch(e){dlg.removeAttribute('open')}}
function detail(id,date){
  const base=S.events.find(x=>x.id===id);if(!base)return;
  const isRep=!!(base.rep&&base.rep.days&&base.rep.days.length);
  const e=isRep?KPFamily.onDate(base,date):base;
  const ov=isRep&&base.ovr&&base.ovr[date];
  const shown=ov&&ov.date||date;
  const pr=prog(e.program),ks=(e.kids||[]).filter(kid).map(k=>kid(k).name).join(', ');
  const rep=isRep?`Every ${(e.rep.interval||1)>1?e.rep.interval+' weeks on ':''}${e.rep.days.map(d=>WD[d]).join(', ')}${e.rep.count?`, ${e.rep.count} sessions`:e.rep.until?` until ${fmtShort(e.rep.until)}`:''}`:'';
  const skipped=(base.skip||[]).includes(date);
  const offs=rep?occ(todayS(),addD(todayS(),366)).filter(o=>o.e.id===e.id&&o.off).map(o=>fmtShort(o.date)):[];
  const chg=ov?KPFamily.describeChange(base,date,{day:fmtShort,time:fmtT}):'';
  const got=(base.got||{})[date]||[];
  const bring=(e.bring||[]).length?`<div class="sect bringbox"><h3>What to bring</h3><div class="blist">${e.bring.map(b=>canEdit?`<label class="ck"><input type="checkbox" data-got="${esc(base.id)}" data-gd="${esc(date)}" value="${esc(b)}" ${got.includes(b)?'checked':''}> ${esc(b)}</label>`:`<div>${got.includes(b)?'✓ ':'• '}${esc(b)}</div>`).join('')}</div>${isRep?'<p class="sub">Ticks are for this date only.</p>':''}</div>`:'';
  const dr=[drv(e.drop)&&'Drops off: '+drv(e.drop),drv(e.pick)&&'Picks up: '+drv(e.pick)+(e.start?` (leave by ${fmtT(KPFamily.pickupAt(e.start,e.end,S.pickLead))})`:'')].filter(Boolean).join('. ');
  const feed=syncFeed();
  openDlg(`<h2>${esc(e.title)}</h2>${chg?`<div class="note chgnote">Changed for ${esc(fmtShort(date))} only: ${esc(chg)}</div>`:''}<dl class="kv"><dt>When</dt><dd>${esc(fmtDay(e.endDate&&e.endDate>e.date&&!rep?e.date:shown))}${e.endDate&&e.endDate>e.date&&!rep?' to '+esc(fmtShort(e.endDate)):''}${e.start?', '+fmtT(e.start)+(e.end?' to '+fmtT(e.end):'')+(e.endDate&&e.endDate>e.date&&!rep?' each day':''):''}</dd>${rep?`<dt>Repeats</dt><dd>${esc(rep)}</dd>`:''}${ks?`<dt>For</dt><dd>${esc(ks)}</dd>`:''}<dt>Type</dt><dd>${CATS[e.cat]||'Other'}</dd>${pr?`<dt>Program</dt><dd>${esc(pr.name)}</dd>`:''}${e.place?`<dt>Where</dt><dd>${esc(e.place)}</dd>`:''}${dr?`<dt>Driving</dt><dd>${esc(dr)}</dd>`:''}${e.notes?`<dt>Notes</dt><dd style="white-space:pre-wrap">${esc(e.notes)}</dd>`:''}<dt>Reminder</dt><dd>${esc(leadFor(e.cat).length?leadFor(e.cat).map(leadTxt).join(' and ')+' before':'None')}${drv(e.pick)&&e.start&&S.pickLead?esc(', and a pick-up alert '+S.pickLead+' min before it ends'):''}</dd></dl>
  ${bring}
  ${feed?`<p class="sub">This is in the shared Kids calendar feed, so both phones get it with alerts. Changes show up there within an hour or so.</p>`:`${offs.length?`<p class="sub">The ${offs.length} skipped or no-class date${offs.length>1?'s are':' is'} left out for you (${esc(offs.slice(0,6).join('; '))}${offs.length>6?'; ...':''}). If you skip more dates later, add the series again.</p>`:''}
  <div class="row"><button class="btn pri" data-ics="${esc(e.id)}">Add to iPhone Calendar${rep?' (whole series)':''}</button>${rep?`<button class="btn" data-ics="${esc(e.id)}" data-only="${esc(date)}">Just this date</button>`:''}</div>
  <p class="sub">Alerts come with it: ${esc(leadFor(e.cat).length?leadFor(e.cat).map(leadTxt).join(' and ')+' before':'none for this type')}${e.start?'':' (8am for all-day dates)'}. Pick your shared family calendar when iPhone asks. <a href="${esc(gcal(base))}" target="_blank" rel="noopener">Use Google Calendar instead</a></p>`}
  ${e.photo&&photos.some(p=>p.id===e.photo)?`<div class="row"><button class="btn" data-pid="${esc(e.photo)}">See the photo it came from</button></div>`:''}
  ${canEdit&&e.cat==='exam'&&shown<=todayS()&&ks?`<div class="row"><button class="btn" data-scev="${esc(base.id)}|${esc(date)}" data-sckid="${esc(e.kids.filter(kid).length===1?e.kids.filter(kid)[0]:'')}">Add the score</button></div>`:''}
  ${canEdit&&e.cat==='class'&&ks?`<div class="row"><button class="btn" data-hwfor="${esc(base.id)}" data-hd="${esc(shown)}">Add homework for the next class</button></div>`:''}
  ${canEdit&&rep?`<div class="row"><button class="btn" data-one="${esc(e.id)}" data-date="${esc(date)}">Change this date only</button>${ov?`<button class="btn" data-unone="${esc(e.id)}" data-date="${esc(date)}">Undo the change</button>`:''}<button class="btn" data-skip="${esc(e.id)}" data-date="${esc(date)}">${skipped?'Restore this date':'Skip this date'}</button></div>`:''}
  ${canEdit?`<div class="row"><button class="btn" data-edit="${esc(e.id)}">Edit${rep?' whole series':''}</button><button class="btn bad" data-del="${esc(e.id)}">Delete${rep?' whole series':''}</button></div>`:''}
  <div class="row"><button class="btn" data-act="close">Close</button></div>`);
}
// Change one date of a weekly series: a new date, time, place, a note, or a different driver.
function oneForm(id,date){
  const e=S.events.find(x=>x.id===id);if(!e)return;const o=(e.ovr||{})[date]||{};
  const dsel=(n,v,def)=>`<select name="${n}"><option value="">Same as usual${def?' ('+esc(drv(def))+')':''}</option>${S.drivers.map(d=>`<option value="${esc(d.id)}" ${v===d.id?'selected':''}>${esc(d.name)}</option>`).join('')}</select>`;
  openDlg(`<h2>Change ${esc(fmtShort(date))} only</h2><p class="sub">${esc(e.title)}. The rest of the series stays as it is. Leave a box as it is to keep the usual.</p>
  <form class="form" data-form="one" novalidate data-id="${esc(id)}" data-date="${esc(date)}">
  <label>Date<input type="date" name="date" value="${esc(o.date||date)}" required></label><span></span>
  <label>Starts<input type="time" name="start" value="${esc(o.start||e.start)}"></label>
  <label>Ends<input type="time" name="end" value="${esc(o.end||e.end)}"></label>
  <label class="full">Where<input name="place" value="${esc(o.place||e.place)}"></label>
  ${S.drivers.length?`<label>Drops off${dsel('drop',o.drop,e.drop)}</label><label>Picks up${dsel('pick',o.pick,e.pick)}</label>`:''}
  <label class="full">Note for this date<input name="note" value="${esc(o.note||'')}" placeholder="Makeup class, room 204"></label>
  <div class="full note warn ferr" role="alert" hidden></div>
  <div class="full row"><button class="btn pri">Save this date</button><button type="button" class="btn" data-act="close">Cancel</button></div></form>`);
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
let toastT;function toast(m){const t=document.getElementById('toast');
  // An open dialog covers the page, so the toast moves inside it to stay visible.
  const host=dlg.open?dlg:document.body;if(t.parentNode!==host)host.appendChild(t);t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,2600)}
// Keep the chosen tab in view: the row of tabs is wider than the phone.
function showTab(){const n=document.getElementById('tabs'),b=n.querySelector('[aria-current]');if(b)n.scrollLeft=b.offsetLeft-n.offsetLeft-(n.clientWidth-b.offsetWidth)/2}
function go(t){tab=t;try{if(location.hash!=='#'+t)history.pushState(null,'','#'+t)}catch(e){}render();showTab();window.scrollTo(0,0)}
addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(TABS.some(t=>t[0]===h)&&h!==tab){tab=h;closeDlg();render();showTab();window.scrollTo(0,0)}});
dlg.addEventListener('click',ev=>{if(ev.target===dlg)closeDlg()});
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button,a');if(!b)return;const d=b.dataset;
  if(d.tab)return go(d.tab);
  if(d.go)return go(d.go);
  if(d.k){filter.has(d.k)?filter.delete(d.k):filter.add(d.k);return render()}
  if(d.ev)return detail(d.ev,d.date);
  if(d.ics){const e=S.events.find(x=>x.id===d.ics);if(e){const o=d.only&&e.ovr&&e.ovr[d.only];addToCalendar([{e:d.only?KPFamily.onDate(e,d.only):e,only:d.only?(o&&o.date)||d.only:''}],slug(e.title))}return}
  if(d.wk!=null){weekStart=d.wk==='0'?mon(todayS()):addD(weekStart,+d.wk);return render()}
  if(d.lw!=null){lunchWeek=d.lw==='0'?mon(todayS()):addD(lunchWeek,+d.lw);return render()}
  if(d.mo!=null){if(d.mo==='0'){monthCur=todayS().slice(0,7);monthSel=todayS()}else{const x=pd(monthCur+'-01');x.setMonth(x.getMonth()+ +d.mo);monthCur=ymd(x).slice(0,7);monthSel=monthCur+'-01'}return render()}
  if(d.md){monthSel=d.md;return render()}
  if(d.skip){const e=S.events.find(x=>x.id===d.skip);e.skip=e.skip||[];const i=e.skip.indexOf(d.date);i<0?e.skip.push(d.date):e.skip.splice(i,1);save();closeDlg();render();return toast(i<0?'Date skipped':'Date restored')}
  if(d.one)return oneForm(d.one,d.date);
  if(d.unone){const e=S.events.find(x=>x.id===d.unone);if(e&&e.ovr)delete e.ovr[d.date];save();closeDlg();render();return toast('Back to the usual for '+fmtShort(d.date))}
  if(d.addbring!=null){const f=b.closest('form'),ta=f&&f.querySelector('[name=bring]');if(ta){const have=KPFamily.parseBring(ta.value);if(!have.some(x=>x.toLowerCase()===d.addbring.toLowerCase()))ta.value=[...have,d.addbring].join('\n');b.remove()}return}
  if(d.edit){const e=S.events.find(x=>x.id===d.edit);openDlg('<h2>Edit event</h2>'+vForm(e));return}
  if(d.del){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to delete';return}S.events=S.events.filter(x=>x.id!==d.del);save();closeDlg();render();return toast('Deleted')}
  if(d.delkid){const only=S.events.filter(e=>e.kids&&e.kids.length===1&&e.kids[0]===d.delkid).length,study=S.homework.filter(h=>h.kid===d.delkid).length+S.scores.filter(x=>x.kid===d.delkid).length;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent=only||study?`Tap again (deletes ${[only&&only+' of their event'+(only>1?'s':''),study&&study+' homework and score entr'+(study>1?'ies':'y')].filter(Boolean).join(' and ')})`:'Tap again';return}S.kids=S.kids.filter(k=>k.id!==d.delkid);S.homework=S.homework.filter(h=>h.kid!==d.delkid);S.scores=S.scores.filter(x=>x.kid!==d.delkid);S.events=S.events.filter(e=>!(e.kids&&e.kids.length===1&&e.kids[0]===d.delkid));S.events.forEach(e=>e.kids=(e.kids||[]).filter(k=>k!==d.delkid));Object.values(S.lunch).forEach(w=>delete w[d.delkid]);filter.delete(d.delkid);save();return render()}
  if(d.delprog){const used=S.events.filter(e=>e.program===d.delprog).length;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent=used?`Tap again (${used} event${used>1?'s stay':' stays'}, but no-class dates stop skipping)`:'Tap again';return}S.programs=S.programs.filter(p=>p.id!==d.delprog);S.events.forEach(e=>{if(e.program===d.delprog)e.program=''});save();return render()}
  if(d.delfav!=null){S.fav.splice(+d.delfav,1);save();return render()}
  if(d.ifor!=null){impFor=d.ifor;return render()}
  if(d.vwho!=null){const f=document.querySelector('#dlgbody form[data-form=event]');const c=f&&f.querySelector(`input[name=kids][value="${CSS.escape(d.vwho)}"]`);if(c){c.checked=!c.checked;voiceMiss(f);const e=f.querySelector('.ferr');if(e)e.hidden=true}return}
  if(d.idea!=null){if(!S.fav.includes(d.idea))S.fav.push(d.idea);save();render();return toast('Added to favorites')}
  if(d.litems!=null)return itemsForm(d.litems);
  const a=d.act;
  if(a==='close'){voiceQ=[];return closeDlg()}
  if(a==='voice')return openVoice();
  if(a==='vlisten')return startRec();
  if(a==='vstop'){try{rec&&rec.stop()}catch(e){}return}
  if(a==='vread')return readVoice();
  if(a==='vskip')return voiceQ.length?showNextVoice():closeDlg();
  if(a==='parse'){const txt=pasteText=document.getElementById('paste').value;importProg=document.getElementById('impprog').value;if(aiSrc!=='photo'){photoRows=[];photoInfo=null;photoErr='';aiSrc=''}importRows=parsePaste(txt);if(!importProg){const m=progsIn(txt);if(m.length===1)importProg=m[0].id}render();if(!importRows.length)toast('No dated lines found. Lines should start like "November 5:"');return}
  if(a==='aitext'){const txt=pasteText=document.getElementById('paste').value;importProg=document.getElementById('impprog').value;if(!importProg){const m=progsIn(txt);if(m.length===1)importProg=m[0].id}if(!txt.trim())return toast('Paste the email first');if(!S.kids.length)return toast('Add your kids on the Family tab first');if(photoBusy)return;
    const ks=forKids(impFor);return readAI('text',{tag:'Pasted email',text:txt,kids:ks.length?ks:S.kids.map(k=>k.id),program:importProg,schoolCal:false},()=>KPPhoto.readText(txt,gKey(),{today:todayS()},localStorage))}
  if(a==='pastecb'){if(!navigator.clipboard||!navigator.clipboard.readText){document.getElementById('paste').focus();return toast('Tap and hold in the box, then Paste')}navigator.clipboard.readText().then(t=>{if(!t||!t.trim())return toast('Nothing copied yet. Copy the email text first.');pasteText=t;render()}).catch(()=>{const p=document.getElementById('paste');if(p)p.focus();toast('Tap and hold in the box, then Paste')});return}
  if(a==='pasteclr'){pasteText='';importRows=[];if(aiSrc!=='photo'){photoRows=[];photoInfo=null;photoErr='';aiSrc=''}return render()}
  if(a==='filllunch'){if(!S.kids.length)return;const off=[0,1,2,3,4].filter(w=>{const d=addD(lunchWeek,w);return occ(d,d).some(o=>o.e.cat==='break'&&!o.off)});const r=KPLunch.fill(S.lunch[lunchWeek]||{},S.kids.map(k=>k.id),S.fav,Date.now(),off);if(!r.filled)return toast('Every day already has a lunch');S.lunch[lunchWeek]=r.week;save();render();return toast('Filled '+r.filled+' lunch'+(r.filled>1?'es':'')+'. Tap any box to change it.')}
  if(a==='grocshare')return shareGrocery();
  if(a==='grocreset'){grocTick(lunchWeek,null);return render()}
  if(a==='grocai')return askItems(b);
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
  if(k==='litems'){const name=f.dataset.name,items=KPLunch.parseItems(fd.get('items'));const kk=KPLunch.key(name);if(items.length)S.lunchItems[kk]=items;else delete S.lunchItems[kk];save();closeDlg();render();return toast(items.length?'Saved':'Back to the app\'s guess')}
  if(k==='fav'){const n=String(fd.get('f')||'').trim();if(n&&!S.fav.includes(n))S.fav.push(n);save();return render()}
  if(k==='one'){
    const e=S.events.find(x=>x.id===f.dataset.id),orig=f.dataset.date;if(!e)return closeDlg();
    const g=n=>String(fd.get(n)||'').trim(),o={};
    const nd=g('date');if(nd&&nd!==orig)o.date=nd;
    if(g('start')&&g('start')!==e.start)o.start=g('start');
    if(g('end')&&g('end')!==e.end)o.end=g('end');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(nd||orig)){formErr(f,'Pick a date');return}
    const st=o.start||e.start,en=o.end||e.end;if(st&&en&&en<=st){formErr(f,'End time is before the start time');return}
    if(g('place')!==e.place&&g('place'))o.place=g('place');
    if(g('drop'))o.drop=g('drop');if(g('pick'))o.pick=g('pick');if(g('note'))o.note=g('note').slice(0,200);
    e.ovr=e.ovr||{};if(Object.keys(o).length)e.ovr[orig]=o;else delete e.ovr[orig];
    save();closeDlg();render();toast(Object.keys(o).length?'Changed '+fmtShort(orig)+' only':'No change, still the usual');return
  }
  if(k==='event'){const n=S.events.length;try{saveEventForm(f,fd)}catch(err){console.error(err);if(S.events.length>n||!dlg.open){try{render()}catch(x){}toast('Saved, but the screen had trouble updating. Pull down or reopen the app.')}else formErr(f,'Could not save: '+(err&&err.message||err)+'. Please send a screenshot of this.')}return}
});
// Shows a problem right above the Save button (and as a toast), so it can't be missed on a phone.
function formErr(f,msg){const b=f.querySelector('.ferr');if(b){b.textContent=msg;b.hidden=false;b.scrollIntoView({block:'nearest'})}toast(msg)}
// The voice check note says what's still missing, and goes away once it's filled in.
function voiceMiss(f){const n=document.getElementById('vmiss');if(!n||!f||!f.dataset.voice)return;const m=[];if(S.kids.length&&!f.querySelector('input[name=kids]:checked'))m.push('which kid');if(!f.querySelector('[name=start]').value)m.push('the time');n.textContent=m.length?"I didn't catch "+m.join(' or ')+'. Fill it in below.':'';n.hidden=!m.length;
  document.querySelectorAll('[data-vwho]').forEach(b=>{const c=f.querySelector(`input[name=kids][value="${CSS.escape(b.dataset.vwho)}"]`);b.setAttribute('aria-pressed',c&&c.checked?'true':'false')})}
document.addEventListener('change',ev=>{const f=ev.target.closest&&ev.target.closest('form[data-form=event]');if(!f)return;delete f.dataset.clearok;voiceMiss(f);const b=f.querySelector('.ferr');if(b)b.hidden=true});
function saveEventForm(f,fd){
  {
    const id=f.dataset.id,old=S.events.find(x=>x.id===id);
    const days=fd.getAll('days').map(Number),repeat=fd.get('repeat')==='on';
    const date=String(fd.get('date'));
    const e={id:id||uid(),title:String(fd.get('title')).trim(),kids:fd.getAll('kids').map(String),program:String(fd.get('program')||''),cat:String(fd.get('cat')),date,endDate:String(fd.get('endDate')||''),start:String(fd.get('start')||''),end:String(fd.get('end')||''),place:String(fd.get('place')||'').trim(),notes:String(fd.get('notes')||'').trim(),rep:null,skip:old?old.skip||[]:[],bring:KPFamily.parseBring(fd.get('bring')),got:old?old.got||{}:{},drop:String(fd.get('drop')||''),pick:String(fd.get('pick')||''),ovr:old&&old.ovr?old.ovr:{}};
    const err=m=>formErr(f,m);
    if(!e.title){err('Give the event a name');return}
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){err('Pick a date');return}
    if(S.kids.length&&!e.kids.length&&(!old||(old.kids||[]).length)){err('Tick who it\'s for');return}
    if(!repeat&&days.length){err('Tick "Repeats weekly" to use the days, or untick them');return}
    if(!repeat&&e.endDate&&e.endDate<date){err('Last day is before the date');return}
    if(e.endDate===date)e.endDate='';
    if(repeat){e.rep={days:days.length?days:[pd(date).getDay()],until:String(fd.get('until')||''),count:parseInt(fd.get('count'),10)||0,interval:Math.max(1,parseInt(fd.get('interval'),10)||1)};
      if(e.rep.until&&e.rep.until<date){err('"Until" is before the start date');return}
      if(e.rep.until&&e.rep.count){err('Use either "Until" or a number of sessions, not both');return}e.endDate='';let i=0;while(!e.rep.days.includes(pd(e.date).getDay())&&i<7){e.date=addD(e.date,1);i++}}
    if(e.end&&e.start&&e.end<=e.start){err('End time is before the start time');return}
    let cleared=0;
    if(!e.rep)delete e.ovr;else if(old&&old.rep&&(old.date!==e.date||old.rep.days.join()!==e.rep.days.join()||(old.rep.interval||1)!==e.rep.interval)){const n=Object.keys(e.ovr).length;if(n){
      // One-date changes belong to the old days, so they go. Ask first: Save once shows the warning, Save again goes ahead.
      if(f.dataset.clearok!=='1'){f.dataset.clearok='1';err('Changing the days or first date removes '+n+' one-date change'+(n>1?'s':'')+' in this series. Tap Save again to go ahead, or Cancel.');return}
      e.ovr={};cleared=n}}
    if(old)Object.assign(old,e);else S.events.push(e);
    // If the kid filter would hide the new event, show everyone so it doesn't look lost.
    if(filter.size&&!e.kids.some(k=>filter.has(k)))filter.clear();
    save();closeDlg();toast(old?(cleared?'Saved. '+cleared+' one-date change'+(cleared>1?'s':'')+' removed':'Saved'):'Added '+e.title+', '+fmtShort(e.date)+(e.rep?', weekly':''));
    if(!old){weekStart=mon(e.date);go('week');if(f.dataset.voice&&voiceQ.length)showNextVoice()}else render();
  }
}
document.addEventListener('change',ev=>{
  const t=ev.target,d=t.dataset;
  if(d.lunch!=null){const wk=S.lunch[lunchWeek]=S.lunch[lunchWeek]||{};const arr=wk[d.lunch]=wk[d.lunch]||['','','','',''];const v=t.value.trim();arr[+d.w]=v;if(v&&!S.fav.includes(v))S.fav.push(v);save();const g=document.getElementById('groc');if(g)g.outerHTML=vGrocery();return}
  if(d.kf){const k=kid(t.closest('[data-kid]').dataset.kid);if(d.kf==='name'&&!t.value.trim()){t.value=k.name;return toast('A kid needs a name')}if(d.kf==='aliases'){k.aliases=t.value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,8);save();return}k[d.kf]=t.value.trim();save();if(d.kf!=='school')render();return}
  if(d.got){const e=S.events.find(x=>x.id===d.got);if(!e)return;e.got=e.got||{};const a=e.got[d.gd]=e.got[d.gd]||[];const i=a.indexOf(t.value);if(t.checked&&i<0)a.push(t.value);if(!t.checked&&i>=0)a.splice(i,1);if(!a.length)delete e.got[d.gd];save();return render()}
  if(d.lead){S.lead[d.lead]=t.value?t.value.split(',').map(Number):[];save();return}
  if(d.ir!=null){importRows[+d.ir].on=t.checked;return render()}
  if(d.it!=null){importRows[+d.it].title=t.value;return}
  if(d.ic!=null){importRows[+d.ic].cat=t.value;return}
  if(d.ik!=null){const r=importRows[+d.ik];r.kids=t.checked?[...new Set([...r.kids,t.value])]:r.kids.filter(x=>x!==t.value);return}
  if(t.id==='impprog'){importProg=t.value;return}
  if(d.gk!=null){grocTick(lunchWeek,d.gk,t.checked);return render()}
  if(t.id==='pdffile'){const f=t.files&&t.files[0];t.value='';return onPdf(f)}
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
function vevent(e,only,recurId){
  const L=['BEGIN:VEVENT','UID:'+e.id+(only&&!recurId?'-'+only.replace(/-/g,''):'')+'@kids-planner','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','SUMMARY:'+icsTxt(e.title)];
  const d0=(only||e.date).replace(/-/g,'');
  if(e.start){L.push('DTSTART;TZID=America/New_York:'+d0+'T'+e.start.replace(':','')+'00','DTEND;TZID=America/New_York:'+d0+'T'+(e.end||plusHour(e.start)).replace(':','')+'00');if(!only&&!(e.rep&&e.rep.days&&e.rep.days.length)&&e.endDate&&e.endDate>e.date)L.push('RRULE:FREQ=DAILY;COUNT='+(Math.round((pd(e.endDate)-pd(e.date))/864e5)+1))}
  else{const last=!only&&e.endDate&&e.endDate>e.date?e.endDate:(only||e.date);L.push('DTSTART;VALUE=DATE:'+d0,'DTEND;VALUE=DATE:'+addD(last,1).replace(/-/g,''))}
  const rep=!only&&e.rep&&e.rep.days&&e.rep.days.length,extra=[];
  if(rep){
    let r='RRULE:FREQ=WEEKLY;'+((e.rep.interval||1)>1?'INTERVAL='+e.rep.interval+';':'')+'BYDAY='+e.rep.days.map(d=>['SU','MO','TU','WE','TH','FR','SA'][d]).join(',');
    let cnt=e.rep.count;if(e.rep.count&&e.rep.until){const all=(()=>{const k=filter;filter=new Set();const x=occ(e.date,e.rep.until).filter(o=>o.e.id===e.id);filter=k;return x})();if(all.length<e.rep.count)cnt=0}
    if(cnt)r+=';COUNT='+cnt;else if(e.rep.until)r+=';UNTIL='+(e.start?addD(e.rep.until,1).replace(/-/g,'')+'T045959Z':e.rep.until.replace(/-/g,''));
    L.push(r);
    const keep=filter;filter=new Set();const mine=occ(e.date,e.rep.until||addD(todayS(),730)).filter(o=>o.e.id===e.id);filter=keep;
    const offs=mine.filter(o=>o.off).map(o=>o.orig||o.date),real=new Set(mine.map(o=>o.orig||o.date));
    if(offs.length)L.push(e.start?'EXDATE;TZID=America/New_York:'+offs.map(d=>d.replace(/-/g,'')+'T'+e.start.replace(':','')+'00').join(','):'EXDATE;VALUE=DATE:'+offs.map(d=>d.replace(/-/g,'')).join(','));
    // Dates changed on their own go in as their own events with the series' UID and RECURRENCE-ID.
    Object.keys(e.ovr||{}).filter(k=>real.has(k)&&!offs.includes(k)).forEach(k=>{const x=KPFamily.onDate(e,k);const o=e.ovr[k];extra.push(...vevent(x,o.date||k,e.start?'RECURRENCE-ID;TZID=America/New_York:'+k.replace(/-/g,'')+'T'+e.start.replace(':','')+'00':'RECURRENCE-ID;VALUE=DATE:'+k.replace(/-/g,'')))});
  }
  if(recurId)L.push(recurId);
  const kn=(e.kids||[]).map(k=>(kid(k)||{}).name).filter(Boolean).join(', '),pr=prog(e.program);
  const dr=[drv(e.drop)&&'Drops off: '+drv(e.drop),drv(e.pick)&&'Picks up: '+drv(e.pick)].filter(Boolean).join(', ');
  const desc=[kn&&('For: '+kn),pr&&('Program: '+pr.name),(e.bring||[]).length&&('Bring: '+e.bring.join(', ')),dr,e.notes].filter(Boolean).join('\n');
  if(desc)L.push('DESCRIPTION:'+icsTxt(desc));
  if(e.place)L.push('LOCATION:'+icsTxt(e.place));
  leadFor(e.cat).forEach(m=>{const off=e.start?-m:480-m;L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsTxt(e.title),'TRIGGER:'+(off<0?'-':'')+'PT'+Math.abs(off)+'M','END:VALARM')});
  if(e.start&&drv(e.pick)&&S.pickLead!=null)L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsTxt(drv(e.pick)+': pick up '+(kn||'the kids')+' from '+e.title),'TRIGGER;RELATED=END:'+(S.pickLead?'-':'')+'PT'+S.pickLead+'M','END:VALARM');
  L.push('END:VEVENT');return L.concat(extra);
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
  openDlg(`<h2>Say it</h2><p class="sub">Who, what, when. For example: "${esc(voiceEx())}", or "${esc(S.kids[1]?S.kids[1].name:S.kids[0].name)} has a class today 6:30 to 8:30". Homework and scores work too: "math homework due Friday", "got 24 out of 30 on CML".</p>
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
  const rows=studyVoice(txt)||KPVoice.parse(txt,{kids:S.kids,programs:S.programs,today:todayS(),guessCat}).map(r=>KPStudy.isHomework(r.heard)&&!r.start?hwFromVoice(r):r);
  if(!rows.length){vStatus('I couldn\'t find a kid, day or time in that. Try "'+voiceEx()+'".',true);return}
  voiceQ=rows;voiceTotal=rows.length;showNextVoice();
}
function showNextVoice(){
  const r=voiceQ.shift();if(!r)return closeDlg();
  const i=voiceTotal-voiceQ.length;
  if(r.kind)return studyCheck(r,i);
  const pre={title:r.title,kids:r.kids,program:r.program,cat:r.cat,date:r.date,endDate:'',start:r.start,end:r.end,place:'',notes:'',rep:r.rep,more:voiceQ.length>0};
  const miss=r.missing.map(m=>m==='kid'?'which kid':'the time').join(' or ');
  openDlg(`<h2>Check and save${voiceTotal>1?` <span class="sub">(${i} of ${voiceTotal})</span>`:''}</h2><p class="sub heard">Heard: "${esc(r.heard)}"</p><div class="note warn" id="vmiss"${miss?'':' hidden'}>${miss?`I didn't catch ${miss}. Fill it in below.`:''}</div>${r.missing.includes('kid')&&S.kids.length>1?`<div class="vwho" id="vwho"><div class="lbl">Who is it for? Tap one</div><div class="row">${S.kids.map(k=>`<button type="button" class="chip pick" data-vwho="${esc(k.id)}" aria-pressed="false"><span class="dot" style="background:${esc(k.color)}"></span>${esc(k.name)}</button>`).join('')}</div><p class="sub">Tip: if your phone spells a name differently, add that spelling under Family, "Also called".</p></div>`:''}${r.rep?`<p class="sub">Weekly on ${esc(r.rep.days.map(d=>WD[d]).join(' and '))}, starting ${esc(fmtShort(r.date))}.</p>`:''}${vForm(null,pre)}`);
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
  return `<div class="sect" id="gkey"><h2>Gemini reading</h2><p class="sub">Photos, calendar PDFs and pasted emails are read by Google Gemini with your own free Gemini API key, the same kind your price estimator uses. Only that photo, PDF or email text goes to Google. Your planner stays on this phone. Get a key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>.</p>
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
  ${photoBusy?`<div class="vstat" role="status">${esc(aiSrc==='photo'?photoBusy:'Still reading the '+(aiSrc==='pdf'?'PDF':'email')+' on the Import tab…')}</div>`:`<div class="row"><label class="btn pri" style="flex-direction:row">Take a photo<input type="file" id="pcam" accept="image/*" capture="environment" hidden></label><label class="btn" style="flex-direction:row">Choose from Photos<input type="file" id="ppick" accept="image/*" hidden></label></div>`}
  ${photoErr&&aiSrc==='photo'?`<div class="note warn" role="alert">${esc(photoErr)}</div>`:''}
  </div><div class="sect"><h2>How it works</h2><p class="sub">1. Pick who it's for and a tag. 2. Take or choose the photo. 3. Gemini reads the dates (10 to 30 seconds for a full-year calendar). 4. Check and fix each date, remove any you don't want, then save them all.</p><p class="sub">Dates that already passed, and dates already in your planner, are left out for you.</p></div></div>`;
  if(aiSrc==='photo')h+=aiReview();
  const shown=photos.filter(p=>!photoFilter||p.tag===photoFilter),used=[...new Set(photos.map(p=>p.tag).filter(Boolean))];
  h+=`<div class="sect"><div class="spread"><h2>Photo library</h2><span class="sub">${photos.length} photo${photos.length===1?'':'s'}, saved on this phone only</span></div>
  ${used.length>1?`<div class="row"><button class="chip" data-ptag="" aria-pressed="${!photoFilter}">All</button>${used.map(t=>`<button class="chip" data-ptag="${esc(t)}" aria-pressed="${photoFilter===t}">${esc(t)}</button>`).join('')}</div>`:''}
  ${shown.length?`<div class="pgal">${shown.map(p=>`<button class="pcard" data-pid="${esc(p.id)}"><img src="${esc(thumbOf(p))}" alt="${esc(p.tag||'Photo')}" loading="lazy"><span class="ti">${esc(p.tag||'Photo')}</span><span class="sub">${esc(new Date(p.added).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}))}${p.count?` · ${p.count} date${p.count>1?'s':''}`:''}</span></button>`).join('')}</div>`:'<div class="empty">No photos yet. Your school calendar is a good first one.</div>'}</div>`;
  return h;
}
// Review list for anything Gemini read (photo, PDF or email). Shown on the tab it came from.
function aiReview(){
  let h='';
  if(photoInfo&&photoRows.length){
    const n=photoRows.length,extra=[photoInfo.past&&`${photoInfo.past} past date${photoInfo.past>1?'s':''}`,photoInfo.dups&&`${photoInfo.dups} already in your planner`,photoInfo.other&&`${photoInfo.other} for other grades`].filter(Boolean).join(' and ');
    h+=`<div class="sect" id="preview"><div class="spread"><h2>Check ${n} date${n>1?'s':''}</h2><div class="row"><button class="btn pri" data-pa="psave">Save all ${n}</button><button class="btn" data-pa="pcancel">Discard</button></div></div><p class="sub">From ${photoInfo.src==='text'?'the pasted email':`"${esc(photoInfo.tag)}"`}${photoInfo.source?` (${esc(photoInfo.source)})`:''}. Fix anything Gemini got wrong, and tap Remove on dates you don't want.${extra?` Left out: ${esc(extra)}.`:''}</p>
    <div class="rcards">${photoRows.map((r,i)=>`<div class="rcard"><div class="spread"><b>${dateLbl(r.date)}${r.endDate?' to '+dateLbl(r.endDate):''}</b><button class="btn sm bad" data-prdel="${i}">Remove</button></div>
      ${r.whole||r.rep?`<div class="row">${r.whole?'<span class="tag">Whole school</span>':''}${r.rep?`<span class="tag">Weekly on ${esc(r.rep.days.map(d=>WD[d]).join(', '))}${r.rep.until?' until '+esc(fmtShort(r.rep.until)):''}</span>`:''}</div>`:''}
      <label>Event<input data-pf="title" data-pi="${i}" value="${esc(r.title)}"></label>
      <div class="pgrid"><label>Date<input type="date" data-pf="date" data-pi="${i}" value="${esc(r.date)}"></label>${r.rep?'':`<label>Last day<input type="date" data-pf="endDate" data-pi="${i}" value="${esc(r.endDate)}"></label>`}<label>Starts<input type="time" data-pf="start" data-pi="${i}" value="${esc(r.start)}"></label><label>Ends<input type="time" data-pf="end" data-pi="${i}" value="${esc(r.end)}"></label></div>
      <label>Type<select data-pf="cat" data-pi="${i}">${Object.entries(CATS).map(([k,v])=>`<option value="${k}" ${r.cat===k?'selected':''}>${v}</option>`).join('')}</select></label>
      ${S.kids.length?`<div class="days">${S.kids.map(k=>`<label><input type="checkbox" data-pk="${i}" value="${esc(k.id)}" ${r.kids.includes(k.id)?'checked':''}>${esc(k.name)}</label>`).join('')}</div>`:''}
      ${r.notes?`<p class="sub">${esc(r.notes)}</p>`:''}</div>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn pri" data-pa="psave">Save all ${n}</button></div></div>`;
  }else if(photoInfo){const th={photo:'photo',pdf:'PDF',text:'email'}[photoInfo.src]||'photo';h+=`<div class="note">${photoInfo.empty?`Gemini found no dates in that ${th}.`:`Every date in that ${th} is already in your planner, has passed, or is for other grades.`}${photoInfo.src==='photo'?' The photo is saved in your library.':''}</div>`}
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
  photoBusy='';await readPhoto(meta,full);
}
async function readPhoto(meta,blob){
  if(tab!=='photos')go('photos');
  return readAI('photo',{id:meta.id,tag:meta.tag,kids:meta.kids,program:meta.program,schoolCal:/school/i.test(meta.tag||'')},async()=>{
    blob=blob||await photoFull(meta.id);if(!blob)throw new Error('That photo is missing from this phone');
    return KPPhoto.read(blob,gKey(),{today:todayS(),tag:meta.tag,kind:'photo'},localStorage)});
}
// Grade ranges from Gemini, like "4-9". When a kid has no grade set, don't use grades to leave things out.
const gradeFit=g=>{const r=gradeKids('grade '+g);return r&&!r.length&&S.kids.some(k=>!String(k.grade||'').trim())?null:r};
const BUSY={photo:'Reading the dates… this can take up to 30 seconds.',pdf:'Reading the PDF… a full-year calendar can take up to a minute.',text:'Reading the email…'};
async function readAI(src,info,getText){
  if(photoBusy){toast('Still reading the last one. Wait for it to finish.');return}
  if(photoRows.length&&aiSrc&&aiSrc!==src&&(aiSrc==='photo'||src==='photo')&&!confirm('You have dates from the '+({photo:'photo',pdf:'PDF',text:'email'}[aiSrc])+' you haven\'t saved. Discard them?'))return;
  aiSrc=src;photoErr='';photoRows=[];photoInfo=null;if(src!=='photo')importRows=[];photoBusy=BUSY[src];render();
  let ok=false;
  try{
    const txt=await getText();
    const have=new Set(S.events.map(e=>dupKey(e.date,e.title)));
    const res=KPPhoto.toRows(txt,{today:todayS(),kids:S.kids,pickedKids:info.kids,program:info.program,schoolCal:!!info.schoolCal,gradeKids:gradeFit,dupKey:(d,t)=>have.has(dupKey(d,t))});
    const seen=new Set();res.rows.forEach(r=>{const k=dupKey(r.date,r.title);if(seen.has(k))r.dup=true;seen.add(k)});
    photoRows=res.rows.filter(r=>!r.dup);
    photoInfo={id:info.id||'',src,tag:info.tag,source:res.source,past:res.past,other:res.other,dups:res.rows.length-photoRows.length,empty:!res.rows.length&&!res.past&&!res.other};ok=true;
  }catch(e){photoErr=e.message||String(e)}
  photoBusy='';
  // Email text: when Gemini fails or finds nothing, fall back to the simple line reader.
  if(src==='text'&&(!ok||photoInfo.empty)){const rows=parsePaste(info.text||'');if(rows.length){importRows=rows;photoInfo=null;photoErr=(ok?'Gemini found no dates in the email':'Gemini couldn\'t read it')+', so here are the lines that start with a date.'}}
  render();
  const pv=document.getElementById(importRows.length&&src==='text'?'irev':'preview');if(pv)pv.scrollIntoView({behavior:'smooth',block:'start'});
}
function savePhotoRows(){
  if(!photoInfo||!photoRows.length)return;
  const src=photoInfo.src||'photo',pid=src==='photo'?photoInfo.id:'',meta=pid&&photos.find(p=>p.id===pid);let n=0;
  const from=src==='text'?'From an email':src==='pdf'?'From PDF: '+(photoInfo.tag||'calendar'):'From photo: '+(photoInfo.tag||'Photo');
  for(const r of photoRows){
    const date=/^\d{4}-\d{2}-\d{2}$/.test(r.date)?r.date:'';if(!date)continue;
    const e={id:uid(),title:String(r.title||'').trim()||'Event',kids:r.kids.slice(),program:r.program||'',cat:own(CATS,r.cat)?r.cat:'other',date,endDate:!r.rep&&r.endDate>date?r.endDate:'',start:r.start||'',end:r.start&&r.end>r.start?r.end:'',place:'',notes:[r.notes,from].filter(Boolean).join('\n'),rep:r.rep?{...r.rep,days:r.rep.days.slice()}:null,skip:[]};if(pid)e.photo=pid;
    if(e.rep){let i=0;while(!e.rep.days.includes(pd(e.date).getDay())&&i<7){e.date=addD(e.date,1);i++}if(e.rep.until&&e.rep.until<e.date)e.rep.until=''}
    S.events.push(e);n++;
  }
  const first=photoRows.map(r=>r.date).filter(Boolean).sort()[0];
  if(meta){meta.count=(meta.count||0)+n;photoPut(meta).catch(()=>{})}
  photoRows=[];photoInfo=null;aiSrc='';if(src==='text')pasteText='';save();toast(n+' date'+(n===1?'':'s')+' saved');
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
  if(a==='pcancel'){photoRows=[];photoInfo=null;photoErr='';return render()}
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
/* ---------- summaries (B4), drivers (B6) ---------- */
const FMT={day:fmtDay,short:fmtShort,time:fmtT};
function digestItems(from,to){const k=filter;filter=new Set();let l;try{l=occ(from,to)}finally{filter=k}
  return l.filter(o=>!o.off&&(!o.multi||o.first)).map(o=>({date:o.date,title:o.e.title,start:o.e.start,end:o.e.end,kids:(o.e.kids||[]).map(x=>(kid(x)||{}).name).filter(Boolean),place:o.e.place,bring:o.e.bring||[],got:(o.e.got||{})[o.orig||o.date]||[],drop:drv(o.e.drop),pick:drv(o.e.pick),changed:!!o.e.changed,note:o.e.changed&&o.e.ovr&&o.e.ovr[o.orig]?o.e.ovr[o.orig].note||'':'',cat:o.e.cat,needsDriver:S.drivers.length>0&&needsDriver(o.e)}))}
function lunchFor(d){const w=(pd(d).getDay()+6)%7;if(w>4)return [];const L=S.lunch[mon(d)]||{};return S.kids.map(k=>L[k.id]&&L[k.id][w]?k.name+': '+L[k.id][w]:'').filter(Boolean)}
const digestWeek=()=>{const t=todayS(),wd=pd(t).getDay();return wd===0||wd===6?mon(addD(t,7-((wd+6)%7))):mon(t)};
function morningText(d){return KPFamily.morning(digestItems(d,addD(d,8)),d,FMT,lunchFor(d),hwItems(d,addD(d,1)),d===todayS()?KPStudy.overdue(S.homework,d,hwOff()).map(o=>o.h.title+(kid(o.h.kid)?' ('+kid(o.h.kid).name+')':'')):[])}
function weekText(ws){return KPFamily.week(digestItems(ws,addD(ws,6)),ws,FMT,hwItems(ws,addD(ws,6)))}
function showDigest(kind){
  const txt=kind==='week'?weekText(digestWeek()):morningText(todayS());
  openDlg(`<h2>${kind==='week'?'Week ahead':'Today\'s summary'}</h2><pre class="digest">${esc(txt)}</pre><div class="row">${navigator.share?'<button class="btn pri" data-act="dshare">Send it</button>':''}<button class="btn" data-act="dcopy">Copy</button><button class="btn" data-act="close">Close</button></div>${syncFeed()&&(S.digest.morning||S.digest.sunday)?`<p class="sub">This also arrives as an alert from the shared Kids calendar${S.digest.morning?' every morning at '+fmtT(S.digest.morning):''}${S.digest.sunday?(S.digest.morning?' and':'')+' on Sundays at '+fmtT(S.digest.sunday):''}.</p>`:''}`);
  dlgb.dataset.digest=txt;
}
function drivingToday(list,t){
  const today=list.filter(o=>o.date===t&&!o.off&&needsDriver(o.e));if(!S.drivers.length||!today.length)return '';
  const rows=today.map(o=>{const e=o.e,ks=(e.kids||[]).map(x=>(kid(x)||{}).name).filter(Boolean).join(' and ');const a=drv(e.drop),b=drv(e.pick);
    return `<button class="item" data-ev="${esc(e.id)}" data-date="${esc(o.orig||o.date)}"><span class="t">${fmtT(e.start)}</span><span class="bar"><i style="background:${esc(kidColor((e.kids||[])[0]))}"></i></span><span><span class="ti">${esc(e.title)}${ks?' · '+esc(ks):''}</span><span class="me">${a?`<span>To: ${esc(a)}</span>`:'<span class="tag clash">No one dropping off</span>'}${b?`<span>Back: ${esc(b)}, leave ${fmtT(KPFamily.pickupAt(e.start,e.end,S.pickLead))}</span>`:'<span class="tag clash">No one picking up</span>'}</span></span></button>`}).join('');
  return `<div class="sect"><h2>Driving today</h2><div class="list">${rows}</div></div>`;
}
function vDigestBtns(){return `<div class="row digestbtns"><button class="btn" data-act="dtoday">Today's summary</button><button class="btn" data-act="dweek">Week ahead</button></div>`}
function vDrivers(){
  if(!canEdit)return S.drivers.length?`<div class="sect"><h2>Drivers</h2><p class="sub">${esc(S.drivers.map(d=>d.name).join(', '))}</p></div>`:'';
  return `<div class="sect" id="drivers"><h2>Drivers</h2><p class="sub">Who takes the kids places: you, your wife, a grandparent or a carpool. Pick them on each event, or for one date only.</p>
  ${S.drivers.map(d=>`<div class="row" data-drv="${esc(d.id)}"><input data-drvname value="${esc(d.name)}" aria-label="Driver name" style="flex:1;min-width:160px"><button class="btn sm bad" data-deldrv="${esc(d.id)}">Remove</button></div>`).join('')}
  <form class="row" data-form="drv"><input name="name" aria-label="Driver name" placeholder="Name, like Dad or Smith carpool" required style="flex:1;min-width:180px"><button class="btn pri">Add driver</button></form>
  <label style="margin-top:10px">Pick-up alert<select data-picklead>${[0,5,10,15,20,30,45,60].map(m=>`<option value="${m}" ${S.pickLead===m?'selected':''}>${m?m+' min before it ends':'When it ends'}</option>`).join('')}</select></label></div>`;
}
function vSummaries(){
  if(!canEdit)return '';
  const opt=(v,list)=>list.map(([x,l])=>`<option value="${x}" ${v===x?'selected':''}>${l}</option>`).join('');
  return `<div class="sect"><h2>Morning summary and Sunday digest</h2><p class="sub">A short note of the day (classes, what to bring, who drives, lunch) and on Sundays a look at the week ahead. Both phones get them as alerts from the shared Kids calendar (turn on sharing below). You can also open them on the Today tab and send them by text.</p>
  <div class="form"><label>Every morning at<select data-digest="morning">${opt(S.digest.morning,[['','Off'],['06:00','6am'],['06:30','6:30am'],['07:00','7am'],['07:30','7:30am'],['08:00','8am']])}</select></label>
  <label>Sundays at<select data-digest="sunday">${opt(S.digest.sunday,[['','Off'],['09:00','9am'],['17:00','5pm'],['18:00','6pm'],['19:00','7pm'],['20:00','8pm']])}</select></label></div></div>`;
}

/* ---------- calendar feed (B4) ---------- */
function summaryVevents(){
  const t=todayS(),items=digestItems(t,addD(t,22)),hw=hwItems(t,addD(t,22)),L=[],stamp='DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const ev=(uid,d,tm,title,text)=>{const end=toMin(tm)+15;L.push('BEGIN:VEVENT','UID:'+uid+'@kids-planner',stamp,'SUMMARY:'+icsTxt(title),'DTSTART;TZID=America/New_York:'+d.replace(/-/g,'')+'T'+tm.replace(':','')+'00','DTEND;TZID=America/New_York:'+d.replace(/-/g,'')+'T'+pad2(Math.floor(end/60))+pad2(end%60)+'00','DESCRIPTION:'+icsTxt(text),'TRANSP:TRANSPARENT','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsTxt(title),'TRIGGER:PT0M','END:VALARM','END:VEVENT')};
  for(let i=0;i<14;i++){const d=addD(t,i);
    if(S.digest.morning){const day=items.filter(x=>x.date===d);const due=hw.filter(x=>x.date===d||x.date===addD(d,1)).length;if(day.length||due){const head=day.slice(0,3).map(x=>x.title+(x.start?' '+fmtT(x.start):'')).join(', ')+(day.length>3?' +'+(day.length-3):'')+(due?(day.length?', ':'')+'homework due':'');ev('am-'+d,d,S.digest.morning,'Kids today: '+head,morningText(d))}}
    if(S.digest.sunday&&pd(d).getDay()===0){const ws=addD(d,1);ev('wk-'+d,d,S.digest.sunday,'Kids this week',KPFamily.week(items.filter(x=>x.date>=ws&&x.date<=addD(ws,6)),ws,FMT,hw.filter(x=>x.date>=ws&&x.date<=addD(ws,6))))}
  }
  return L;
}
function feedICS(){
  const since=addD(todayS(),-30),evs=S.events.filter(e=>e.rep&&e.rep.days&&e.rep.days.length?(!e.rep.until||e.rep.until>=since):((e.endDate||e.date)>=since));
  const k=filter;filter=new Set();let body;try{body=evs.flatMap(e=>vevent(e,''))}finally{filter=k}
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kids Planner//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Kids','X-WR-TIMEZONE:America/New_York','REFRESH-INTERVAL;VALUE=DURATION:PT1H','X-PUBLISHED-TTL:PT1H',...VTZ,...body,...summaryVevents(),'END:VCALENDAR'].map(fold).join('\r\n')+'\r\n';
}

/* ---------- sharing between phones (B1) ---------- */
const SYK='kidsplanner-sync';
let SY=null,syncBusy=false,syncErr='',syncStuck=false,syncAt=0,pushTimer=null,lastPull=0;
// Offline and rate limits retry by themselves; anything else needs the person (new token, new join code).
// Redraw after a sync: on Family always; elsewhere only when the sharing warning appears or goes, and never while typing.
let syncShown=false;function syncShow(){const now=!!(syncErr&&syncStuck);if(dlg.open)return;if(tab==='family'||(now!==syncShown&&!(document.activeElement&&document.activeElement.matches('input,textarea,select')))){syncShown=now;safeRender()}}
function syncFail(e){syncErr=KPSync.why(e);syncStuck=!(e&&(e.message==='offline'||e.message==='rate-limit'))}
try{SY=JSON.parse(localStorage.getItem(SYK)||'null')}catch(e){SY=null}
if(SY&&!(SY.gist&&SY.key))SY=null;
if(SY&&SY.role==='view')canEdit=false;
const GH=KPSync.client();
function sySave(){try{SY?localStorage.setItem(SYK,JSON.stringify(SY)):localStorage.removeItem(SYK)}catch(e){}}
function syncFeed(){return SY&&SY.owner?KPSync.feedURL(SY.owner,SY.gist):''}
function applyRemote(obj){const n=norm(obj);S=n;try{localStorage.setItem('kidsplanner',JSON.stringify(S))}catch(e){}if(!dlg.open||!canEdit)safeRender()}
async function syncPull(force){
  if(!SY||syncBusy)return;if(!force&&Date.now()-lastPull<60000)return;
  if(canEdit&&(dirty||pushTimer))return;
  syncBusy=true;lastPull=Date.now();
  try{
    const r=await GH.pull(SY.gist,SY.role==='edit'?SY.token:'');
    if(r.owner&&r.owner!==SY.owner){SY.owner=r.owner;sySave()}
    if((r.env.rev||0)>(SY.rev||0)||(!canEdit&&(r.env.rev||0)!==(SY.rev||0))){const obj=await KPSync.open(r.env,SY.key);if(!canEdit||!(dirty||pushTimer||SY.pending)){SY.rev=r.env.rev||0;sySave();applyRemote(obj)}}
    else if(canEdit&&(!r.hasFeed||Date.now()-Date.parse(r.env.at||0)>20*3600e3))schedulePush(0);
    syncErr='';syncAt=Date.now();
  }catch(e){syncFail(e)}
  syncBusy=false;syncShow();
}
function schedulePush(ms){if(!SY||SY.role!=='edit')return;if(!SY.pending){SY.pending=true;sySave()}clearTimeout(pushTimer);pushTimer=setTimeout(syncPush,ms==null?2500:ms)}
async function syncPush(){
  pushTimer=null;if(!SY||SY.role!=='edit')return;
  if(syncBusy){return schedulePush(3000)}
  syncBusy=true;
  try{
    const r=await GH.pull(SY.gist,SY.token);
    if((r.env.rev||0)>(SY.rev||0)){
      // Another editing phone saved first: keep its planner, lay this phone's events on top by id, and keep a copy of this phone's version.
      const obj=norm(await KPSync.open(r.env,SY.key));try{localStorage.setItem('kidsplanner-conflict-'+Date.now(),JSON.stringify(S))}catch(e){}
      const byId=new Map(obj.events.map(e=>[e.id,e]));S.events.forEach(e=>byId.set(e.id,e));obj.events=[...byId.values()];
      ['homework','scores'].forEach(k=>{const m=new Map(obj[k].map(x=>[x.id,x]));S[k].forEach(x=>m.set(x.id,x));obj[k]=[...m.values()]});
      S=norm(obj);SY.rev=r.env.rev;toast('Merged with changes from your other phone. Check your last change.');safeRender();
    }
    S.rev=(SY.rev||0)+1;
    const env=await KPSync.seal(S,SY.key,S.rev);
    const p=await GH.push(SY.token,SY.gist,env,feedICS());
    SY.rev=S.rev;SY.pending=false;if(p.owner)SY.owner=p.owner;sySave();try{localStorage.setItem('kidsplanner',JSON.stringify(S))}catch(e){}
    syncErr='';syncAt=Date.now();
  }catch(e){syncFail(e);if(!syncStuck)schedulePush(5*60e3)}
  syncBusy=false;syncShow();
}
async function syncStart(token){
  token=String(token||'').trim();
  if(!KPSync.looksLikeToken(token))return toast('That does not look like a GitHub token. It starts with ghp_ or github_pat_.');
  syncBusy=true;render();
  try{
    const key=KPSync.newKey();S.rev=1;
    const env=await KPSync.seal(S,key,1);
    const c=await GH.create(token,env,'');
    SY={gist:c.gist,key,token,role:'edit',owner:c.owner||'',rev:1};sySave();
    syncBusy=false;await syncPush();
    syncErr='';toast('Sharing is on');
  }catch(e){syncErr=KPSync.why(e);toast(syncErr)}
  syncBusy=false;render();
}
async function syncJoin(code,token){
  const j=KPSync.parseJoin(code);if(!j)return toast('That is not a join code. It starts with KP1.');
  token=String(token||'').trim();if(token&&!KPSync.looksLikeToken(token))return toast('That does not look like a GitHub token.');
  syncBusy=true;render();
  try{
    const r=await GH.pull(j.gist,token);const obj=await KPSync.open(r.env,j.key);
    syncBusy=false;
    if((S.events.length||S.homework.length||S.scores.length)&&!confirm('Replace the '+S.events.length+' events'+(S.homework.length||S.scores.length?', homework and scores':'')+' on this phone with the shared planner ('+(obj.events||[]).length+' events)?')){render();return}
    SY={gist:j.gist,key:j.key,token:token||'',role:token?'edit':'view',owner:r.owner||'',rev:r.env.rev||0};sySave();
    canEdit=SY.role==='edit';applyRemote(obj);syncAt=Date.now();syncErr='';toast(canEdit?'Joined. You can edit too.':'Joined. This phone shows the family planner.');
  }catch(e){syncErr=KPSync.why(e);toast(syncErr)}
  syncBusy=false;render();
}
function vSync(){
  const ago=syncAt?Math.max(0,Math.round((Date.now()-syncAt)/60000)):null;
  const status=`${syncBusy?'<p class="sub">Syncing…</p>':''}${syncErr?`<div class="note warn">${esc(syncErr)}</div>`:''}${SY&&ago!=null&&!syncErr?`<p class="sub">Last synced ${ago<1?'just now':ago+' min ago'}.</p>`:''}`;
  const feed=syncFeed();
  const feedHTML=feed?`<h3 style="margin-top:14px">Kids calendar on this phone</h3><p class="sub">Subscribe once on each phone. Every class, exam and date shows up in the Calendar app with alerts, plus the morning summary and Sunday digest, and it updates itself (about every hour). If you added events to iPhone Calendar before, delete those copies so nothing shows twice.</p><div class="row"><a class="btn pri" href="${esc(KPSync.webcal(feed))}">Subscribe in Calendar</a></div><p class="sub">When iPhone shows the subscription, turn <b>Remove Alerts</b> off (Calendar, Calendars, the "i" next to Kids), or no alerts will ring. Summaries are made two weeks ahead each time the planner changes or is opened, so open Kids Planner at least once a week.</p><p class="sub">Anyone with the calendar link can read the schedule, so don't post it publicly. The planner itself is encrypted.</p>`:'';
  if(!SY){
    if(!canEdit)return '';
    return `<div class="sect" id="sync"><h2>Share with your wife's phone</h2>${status}<p class="sub">Your planner is copied to a private GitHub gist, locked with a key only your phones have. Her phone shows it (view only) and stays up to date, and both phones can subscribe to the Kids calendar for alerts.</p>
    <ol class="sub steps"><li>On GitHub, open <a href="https://github.com/settings/tokens/new?scopes=gist&description=Kids%20Planner" target="_blank" rel="noopener">New token (classic)</a>. Only "gist" is ticked. Set Expiration to "No expiration" (or a date you'll remember), then Generate token and copy it.</li><li>Paste it here and tap Turn on sharing.</li><li>Send her the join code that appears. On her phone, open Kids Planner from the home screen, go to Family, and paste it under "Join a shared planner".</li></ol>
    <form class="row" data-form="syncon"><input name="t" type="password" autocomplete="off" aria-label="GitHub token" placeholder="ghp_..." style="flex:1;min-width:200px"><button class="btn pri" ${syncBusy?'disabled':''}>Turn on sharing</button></form>
    <details style="margin-top:14px"><summary>Join a shared planner</summary><p class="sub">Paste the join code from the other phone. This phone then shows that planner. Add your GitHub token too only if this phone should also edit.</p><form class="form" data-form="syncjoin"><label class="full">Join code<input name="c" autocomplete="off" placeholder="KP1...."></label><label class="full">GitHub token (only to edit)<input name="t" type="password" autocomplete="off" placeholder="Leave empty to view only"></label><div class="full row"><button class="btn pri" ${syncBusy?'disabled':''}>Join</button></div></form></details></div>`;
  }
  const code=KPSync.joinCode(SY.gist,SY.key);
  return `<div class="sect" id="sync"><h2>${SY.role==='edit'?'Sharing is on':'Shared planner'}</h2>${status}
  <p class="sub">${SY.role==='edit'?'Changes you make are sent to the other phones a few seconds later.':'This phone shows the family planner and updates when you open it. Changes are made on the other phone.'}</p>
  <div class="row"><button class="btn" data-act="syncnow">Sync now</button></div>
  ${SY.role==='edit'?`<h3 style="margin-top:14px">Join code for another phone</h3><p class="sub">Send it only to family: it opens the planner. On her phone: Kids Planner from the home screen, Family, "Join a shared planner".</p><div class="code">${esc(code)}</div><div class="row">${navigator.share?'<button class="btn" data-act="syncshare">Send it</button>':''}<button class="btn" data-act="synccopy">Copy</button></div>`:''}
  ${feedHTML}
  <div class="row" style="margin-top:14px"><button class="btn bad" data-act="syncoff">Stop sharing on this phone</button></div></div>`;
}
function copyText(t){try{navigator.clipboard.writeText(t).then(()=>toast('Copied'),()=>toast('Could not copy'))}catch(e){toast('Could not copy')}}
function shareText(t){try{navigator.share({text:t}).catch(()=>{})}catch(e){copyText(t)}}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b)return;const a=b.dataset.act,d=b.dataset;
  if(d.deldrv){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again';return}S.drivers=S.drivers.filter(x=>x.id!==d.deldrv);S.events.forEach(e=>{if(e.drop===d.deldrv)e.drop='';if(e.pick===d.deldrv)e.pick='';Object.values(e.ovr||{}).forEach(o=>{if(o.drop===d.deldrv)delete o.drop;if(o.pick===d.deldrv)delete o.pick})});save();return render()}
  if(a==='dtoday')return showDigest('today');
  if(a==='dweek')return showDigest('week');
  if(a==='dshare')return shareText(dlgb.dataset.digest||'');
  if(a==='dcopy')return copyText(dlgb.dataset.digest||'');
  if(a==='syncnow'){lastPull=0;return SY&&SY.role==='edit'&&!dirty?syncPull(true).then(()=>schedulePush(0)):syncPull(true)}
  if(a==='synccopy'&&SY)return copyText(KPSync.joinCode(SY.gist,SY.key));
  if(a==='syncshare'&&SY)return shareText('Kids Planner join code: '+KPSync.joinCode(SY.gist,SY.key));
  if(a==='syncoff'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent=SY&&SY.role==='edit'?'Tap again (other phones stop updating)':'Tap again';return}SY=null;sySave();canEdit=true;syncErr='';toast('Sharing is off on this phone');return render()}
});
document.addEventListener('submit',ev=>{const f=ev.target,k=f.dataset.form;if(!['drv','syncon','syncjoin'].includes(k))return;const fd=new FormData(f);
  if(k==='drv'){const n=String(fd.get('name')||'').trim().slice(0,40);if(!n)return;S.drivers.push({id:uid(),name:n});save();return render()}
  if(k==='syncon')return syncStart(fd.get('t'));
  if(k==='syncjoin')return syncJoin(fd.get('c'),fd.get('t'));
});
document.addEventListener('change',ev=>{const t=ev.target,d=t.dataset;
  if(d.drvname!=null){const x=S.drivers.find(y=>y.id===t.closest('[data-drv]').dataset.drv);if(!x)return;if(!t.value.trim()){t.value=x.name;return}x.name=t.value.trim().slice(0,40);save();return}
  if(d.picklead!=null){S.pickLead=+t.value;save();return}
  if(d.digest){S.digest[d.digest]=t.value;save();return}
});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')return;if(SY&&SY.role==='edit'&&SY.pending&&!pushTimer)schedulePush(0);else syncPull()});
// Refresh the "what to bring" ideas as the event name or type changes.
let bsugT;document.addEventListener('input',ev=>{const t=ev.target,f=t.closest&&t.closest('form[data-form=event]');if(!f||!['title','cat','bring'].includes(t.name))return;clearTimeout(bsugT);bsugT=setTimeout(()=>{const box=f.querySelector('[data-bsug]');if(box)box.outerHTML=bringChips({title:f.elements.title.value,cat:f.elements.cat.value,bring:KPFamily.parseBring(f.elements.bring.value)})},250)});
document.addEventListener('change',ev=>{const t=ev.target;if(t.name==='cat'&&t.closest('form[data-form=event]'))t.dispatchEvent(new Event('input',{bubbles:true}))});
/* ---------- school calendar PDF (B3) ---------- */
async function onPdf(file){
  if(!file)return;
  if(!S.kids.length)return toast('Add your kids on the Family tab first');
  if(!/pdf$/i.test(file.type)&&!/\.pdf$/i.test(file.name||''))return toast('That file is not a PDF');
  if(file.size>14e6){if(photoBusy)return toast('Still reading. Wait for it to finish.');aiSrc='pdf';photoRows=[];photoInfo=null;photoErr='That PDF is over 14 MB, too big to send to Gemini. Take a photo of the calendar page instead, or find a smaller version of the file.';return render()}
  return readAI('pdf',{tag:(file.name||'School calendar').replace(/\.pdf$/i,''),kids:S.kids.map(k=>k.id),program:'',schoolCal:true},()=>KPPhoto.read(new Blob([file],{type:'application/pdf'}),gKey(),{today:todayS(),tag:'School district calendar',kind:'pdf'},localStorage));
}
/* ---------- lunch ideas and grocery list (B8) ---------- */
// Ticks on the grocery list are kept on this phone only, so whoever is shopping can tick things off.
const GROCK='kidsplanner-grocery';let lunchWhatOpen=false;
document.addEventListener('toggle',ev=>{if(ev.target.id==='lwhat')lunchWhatOpen=ev.target.open},true);
function grocTicks(wk){try{const o=JSON.parse(localStorage.getItem(GROCK)||'{}');return Array.isArray(o[wk])?o[wk]:[]}catch(e){return []}}
function grocTick(wk,key,on){let o={};try{o=JSON.parse(localStorage.getItem(GROCK)||'{}')||{}}catch(e){}
  let a=Array.isArray(o[wk])?o[wk]:[];if(key===null)a=[];else if(on&&!a.includes(key))a.push(key);else if(!on)a=a.filter(x=>x!==key);
  if(a.length)o[wk]=a;else delete o[wk];Object.keys(o).sort().slice(0,-6).forEach(k=>delete o[k]);try{localStorage.setItem(GROCK,JSON.stringify(o))}catch(e){}}
const weekLunches=wk=>{const L=S.lunch[wk]||{},out=[];S.kids.forEach(k=>(L[k.id]||[]).forEach(v=>{v=String(v||'').trim();if(v&&!out.some(x=>KPLunch.key(x)===KPLunch.key(v)))out.push(v)}));return out};
function grocList(){return KPLunch.grocery(S.lunch[lunchWeek]||{},S.kids.map(k=>k.id),S.lunchItems)}
function vGrocery(){
  const g=grocList(),tk=grocTicks(lunchWeek),names=weekLunches(lunchWeek);
  let h=`<div class="sect" id="groc" style="margin-top:22px"><div class="spread"><h2>Grocery list for this week</h2>${g.count?`<div class="row"><button class="btn sm pri" data-act="grocshare">Send list</button>${tk.length?'<button class="btn sm" data-act="grocreset">Untick all</button>':''}</div>`:''}</div>`;
  if(!names.length)return h+'<p class="sub">Plan some lunches above, and the things to buy show up here.</p></div>';
  h+=`<p class="sub">Built from this week's lunches. Tick things off as you shop (ticks stay on this phone).</p>`;
  h+=g.aisles.map(a=>`<div class="gaisle"><h3>${esc(a.aisle)}</h3>${a.items.map(x=>`<label class="gitem${tk.includes(x.key)?' got':''}"><input type="checkbox" data-gk="${esc(x.key)}" ${tk.includes(x.key)?'checked':''}><span><b>${esc(x.name)}</b><span class="sub"> for ${esc(x.lunches.join(', '))}${x.uses>1?` (${x.uses} lunches)`:''}</span></span></label>`).join('')}</div>`).join('');
  if(g.unknown.length)h+=`<div class="note">Not sure what goes into ${g.unknown.map(u=>'<b>'+esc(u)+'</b>').join(', ')}.${canEdit?` ${gKey()?'<button class="btn sm pri" data-act="grocai">Ask Gemini</button> or tap':'Tap'} a lunch below to say what's in it.`:''}</div>`;
  h+=`<details class="panel" id="lwhat" ${lunchWhatOpen?'open':''}><summary><b>What's in each lunch</b></summary>${names.map(n=>{const r=KPLunch.itemsFor(n,S.lunchItems);return `<div class="spread"><span><b>${esc(n)}</b><br><span class="sub">${r.known?esc(r.items.map(i=>i.name).join(', ')):'Not known yet'}</span></span>${canEdit?`<button class="btn sm" data-litems="${esc(n)}">Change</button>`:''}</div>`}).join('')}</details></div>`;
  return h;
}
function vIdeas(){
  const have=new Set(S.fav.map(f=>KPLunch.key(f)));
  return `<div class="panel" style="margin-top:22px"><h3>Lunch ideas</h3><p class="sub">Tap one to add it to your favorites, so it shows up as a choice in every box. "Fill empty days" uses your favorites first, then these.</p>${KPLunch.IDEAS.map(([g,list])=>{const l=list.filter(x=>!have.has(KPLunch.key(x)));return l.length?`<div><div class="lbl">${esc(g)}</div><div class="row bsug">${l.map(x=>`<button class="chip" data-idea="${esc(x)}">+ ${esc(x)}</button>`).join('')}</div></div>`:''}).join('')||'<p class="sub">All the ideas are in your favorites.</p>'}</div>`;
}
function itemsForm(name){
  const r=KPLunch.itemsFor(name,S.lunchItems),own=!!S.lunchItems[KPLunch.key(name)];
  openDlg(`<h2>What's in ${esc(name)}?</h2><form data-form="litems" data-name="${esc(name)}" class="sect"><label>Things to buy, one per line<textarea name="items" style="min-height:150px" placeholder="Tortillas&#10;Paneer&#10;Bell peppers">${esc(r.items.map(i=>i.name).join('\n'))}</textarea></label><p class="sub">${own?'You set this list. Clear the box and save to go back to the app\'s guess.':r.known?'This is the app\'s guess. Change it to fit how you make it.':'The app doesn\'t know this one yet.'}</p><div class="row"><button class="btn pri">Save</button><button type="button" class="btn" data-act="close">Cancel</button></div></form>`);
}
function shareGrocery(){
  const t=KPLunch.asText(grocList(),'Groceries for lunches, week of '+pd(lunchWeek).toLocaleDateString('en-US',{month:'short',day:'numeric'}),grocTicks(lunchWeek));
  if(navigator.share)return shareText(t);copyText(t);
}
async function askItems(b){
  const names=grocList().unknown;if(!names.length)return;if(!gKey())return go('family');
  b.disabled=true;b.textContent='Asking…';
  try{
    const txt=await KPPhoto.ask({contents:[{role:'user',parts:[{text:KPLunch.itemsPrompt(names)}]}],generationConfig:{temperature:0,responseMimeType:'application/json',responseSchema:KPLunch.ITEMS_SCHEMA}},gKey(),localStorage,'text');
    const got=KPLunch.itemsFromGemini(txt,names),n=Object.keys(got).length;
    Object.assign(S.lunchItems,got);if(n)save();render();toast(n?'Added what goes into '+n+' lunch'+(n>1?'es':'')+'. Tap Change to fix any.':'Gemini could not tell. Tap a lunch to say what\'s in it.');
  }catch(e){b.disabled=false;b.textContent='Ask Gemini';toast(e.message||'Gemini did not answer')}
}
/* ---------- homework (B9) ---------- */
const subjList=()=>[...new Set([...S.programs.map(p=>p.name),...KPStudy.SUBJECTS,...S.homework.map(h=>h.subject).filter(Boolean)])];
// Weekly homework that names a program takes its "No class" dates off, the same way its classes do.
function hwOff(){const bl=blockedDates(),m={};S.programs.forEach(p=>{if(bl[p.id])m[KPStudy.key(p.name)]=bl[p.id]});return (h,d)=>{const s=m[KPStudy.key(h.subject)];return !!(s&&s.has(d))}}
const hwShown=()=>S.homework.filter(h=>!filter.size||filter.has(h.kid));
function hwRow(o,from){
  const h=o.h,k=kid(h.kid),t=todayS(),late=!o.done&&o.date<t;
  const when=o.date===t?'Due today':o.date===addD(t,1)?'Due tomorrow':(late?'Was due ':'Due ')+fmtShort(o.date);
  return `<div class="hw${o.done?' done':''}" data-hwrow="${esc(h.id)}|${o.date}">${canEdit?`<label class="hwck"><input type="checkbox" data-hwdone="${esc(h.id)}" data-hd="${o.date}" ${o.done?'checked':''} aria-label="${esc(h.title)}${k?', '+esc(k.name):''}, done"></label>`:`<span class="hwck" aria-label="${o.done?'Done':'Not done'}">${o.done?'✓':'○'}</span>`}
  <span class="bar"><i style="background:${esc(kidColor(h.kid))}"></i></span><button class="hwt" data-hw="${esc(h.id)}" data-hd="${o.date}"><span class="ti">${esc(h.title)}</span><span class="me">${k?`<span>${esc(k.name)}</span>`:''}${h.subject&&!KPStudy.key(h.title).includes(KPStudy.key(h.subject))?`<span>${esc(h.subject)}</span>`:''}${from==='day'?'<span>Homework due</span>':`<span class="${late?'late':''}">${esc(when)}</span>`}${h.rep?'<span class="tag">Weekly</span>':''}</span></button></div>`;
}
const hwRows=(a,from)=>`<div class="list">${a.map(o=>hwRow(o,from)).join('')}</div>`;
// Homework due on one day, for the Week and Month tabs.
function hwDay(d,off){const a=KPStudy.homeworkOn(hwShown(),d,d,off||hwOff());return a.length?hwRows(a,'day'):''}
function hwToday(){
  const t=todayS(),l=hwShown(),off=hwOff(),a=[...KPStudy.overdue(l,t,off),...KPStudy.homeworkOn(l,t,addD(t,1),off)];
  if(!a.length)return '';
  const left=a.filter(o=>!o.done).length;
  return `<div class="sect" id="hwtoday"><div class="spread"><h2>Homework</h2><button class="btn sm" data-go="homework">See all</button></div><p class="sub">${left?left+' to finish, due by tomorrow':'All done through tomorrow'}</p>${hwRows(a)}</div>`;
}
function vHomework(){
  const l=hwShown(),g=KPStudy.groups(l,todayS(),hwOff());
  let h=`<div class="spread"><h2>Homework</h2>${canEdit&&S.kids.length?'<button class="btn pri" data-act="hwadd">Add homework</button>':''}</div>`;
  if(!S.kids.length)return h+'<p class="sub" style="margin-top:12px">Add kids first.</p>';
  if(!l.length)return h+`<div class="note" style="margin-top:14px">${canEdit?`Nothing here yet. Tap Add homework, or tap the mic and say "${esc(S.kids[0].name)} has math homework due Friday". Homework can repeat every week too, like RSM.`:'No homework yet.'}</div>`;
  const sec=(t,a)=>a.length?`<div class="sect" style="margin:20px 0 0"><h3>${t} <span class="sub">${a.length}</span></h3>${hwRows(a)}</div>`:'';
  const open=sec('Overdue',g.overdue)+sec('Due today',g.today)+sec('Due tomorrow',g.tomorrow)+sec('Next 7 days',g.week)+sec('Later',g.later);
  h+=open||'<div class="note" style="margin-top:14px">All done. Nothing left to finish.</div>';
  if(g.done.length)h+=`<details class="panel" id="hwold" style="margin-top:22px" ${hwDoneOpen?'open':''}><summary>Done in the last two weeks (${g.done.length})</summary>${hwRows(g.done)}</details>`;
  return h;
}
let hwDoneOpen=false;document.addEventListener('toggle',ev=>{if(ev.target.id==='hwold')hwDoneOpen=ev.target.open},true);
const kidTicks=on=>`<div class="full"><div class="lbl">For</div><div class="days">${S.kids.map(k=>`<label><input type="checkbox" name="kids" value="${esc(k.id)}" ${on.includes(k.id)?'checked':''}><span class="dot" style="background:${esc(k.color)}"></span>${esc(k.name)}</label>`).join('')}</div></div>`;
const defKids=()=>filter.size?[...filter]:S.kids.length===1?[S.kids[0].id]:[];
function hwForm(h,pre){
  const x=h?Object.assign({},h,{kids:[h.kid]}):Object.assign({title:'',subject:'',kids:defKids(),due:addD(todayS(),1),rep:null,note:''},pre||{}),r=x.rep||{days:[],until:''};
  return `<form class="form" data-form="hw" novalidate data-id="${esc(h?h.id:'')}"${pre&&pre.heard?' data-voice="1"':''}>
  <label class="full">Homework<input name="title" value="${esc(x.title)}" placeholder="Worksheet pages 4 and 5"></label>
  ${kidTicks(x.kids)}
  <label>Subject or program<input name="subject" list="subjs" value="${esc(x.subject)}" placeholder="Math, or RSM"></label><datalist id="subjs">${subjList().map(s=>`<option value="${esc(s)}">`).join('')}</datalist>
  <label>${x.rep?'First due date':'Due'}<input type="date" name="due" value="${esc(x.due)}"></label>
  <div class="full panel"><label class="ck"><input type="checkbox" name="repeat" ${x.rep?'checked':''}> Repeats every week</label>
    <div class="days">${[1,2,3,4,5,6,0].map(d=>`<label><input type="checkbox" name="days" value="${d}" ${r.days.includes(d)?'checked':''}>${WD[d]}</label>`).join('')}</div>
    <label>Until<input type="date" name="until" value="${esc(r.until)}"></label><p class="sub">Pick a program above and its "No class" dates are left out.</p></div>
  <label class="full">Notes<textarea name="note" style="min-height:70px" placeholder="Bring the graph paper">${esc(x.note)}</textarea></label>
  <div class="full note warn ferr" role="alert" hidden></div>
  <div class="full row"><button class="btn pri">${h?'Save changes':'Add homework'}</button>${pre&&pre.more?'<button type="button" class="btn" data-act="vskip">Skip this one</button>':''}<button type="button" class="btn" data-act="close">Cancel</button>${h?`<button type="button" class="btn bad" data-delhw="${esc(h.id)}">Delete${h.rep?' every week':''}</button>`:''}</div></form>`;
}
function hwDetail(id,date){
  const h=S.homework.find(x=>x.id===id);if(!h)return;
  if(canEdit)return openDlg('<h2>Edit homework</h2>'+hwForm(h));
  openDlg(`<h2>${esc(h.title)}</h2><dl class="kv"><dt>Due</dt><dd>${esc(fmtDay(date))}</dd>${kid(h.kid)?`<dt>For</dt><dd>${esc(kid(h.kid).name)}</dd>`:''}${h.subject?`<dt>Subject</dt><dd>${esc(h.subject)}</dd>`:''}${h.rep?`<dt>Repeats</dt><dd>Every ${esc(h.rep.days.map(d=>WD[d]).join(', '))}${h.rep.until?' until '+esc(fmtShort(h.rep.until)):''}</dd>`:''}<dt>Status</dt><dd>${KPStudy.isDone(h,date)?'Done':'Not done yet'}</dd>${h.note?`<dt>Notes</dt><dd style="white-space:pre-wrap">${esc(h.note)}</dd>`:''}</dl><div class="row"><button class="btn" data-act="close">Close</button></div>`);
}
// Homework given in a class is due at the next class.
function nextClass(e,date){const k=filter;filter=new Set();let l;try{l=occ(addD(date,1),addD(date,70))}finally{filter=k}const o=l.find(o=>o.e.id===e.id&&!o.off);return o?o.date:addD(date,7)}
function saveHw(f,fd){
  const old=S.homework.find(x=>x.id===f.dataset.id),g=n=>String(fd.get(n)||'').trim(),kids=fd.getAll('kids').map(String),repeat=fd.get('repeat')==='on';
  let due=g('due');const title=g('title')||(g('subject')?g('subject')+' homework':''),picked=fd.getAll('days').map(Number);
  if(!title)return formErr(f,'Say what the homework is');
  if(!kids.length)return formErr(f,'Tick who it\'s for');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(due))return formErr(f,'Pick the due date');
  if(!repeat&&picked.length)return formErr(f,'Tick "Repeats every week" to use the days, or untick them');
  let rep=null;
  if(repeat){rep={days:picked.length?picked:[pd(due).getDay()],until:g('until')};let i=0;while(!rep.days.includes(pd(due).getDay())&&i<7){due=addD(due,1);i++}
    if(rep.until&&rep.until<due)return formErr(f,'"Until" is before the first due date')}
  const base={title,subject:g('subject'),due,rep,note:g('note')};
  // Each kid gets their own copy, so they can be ticked off one by one.
  const ks=old&&kids.includes(old.kid)?[old.kid,...kids.filter(k=>k!==old.kid)]:kids;
  ks.forEach((k,i)=>{const o=i===0&&old,wasDone=o&&!o.rep&&o.done.includes(o.due);
    const n=KPStudy.cleanHomework([Object.assign({id:o?o.id:uid(),kid:k,done:o?(o.rep&&rep?o.done:!rep&&wasDone?[due]:[]):[]},base)])[0];
    if(o)Object.assign(o,n);else S.homework.push(n)});
  if(filter.size&&!kids.some(k=>filter.has(k)))filter.clear();
  save();closeDlg();toast(old?'Saved':'Added '+title+', due '+fmtShort(due)+(rep?', weekly':''));
  if(old)render();else{go('homework');if(f.dataset.voice&&voiceQ.length)showNextVoice()}
}
// Lines for the morning summary and the Sunday digest. Only homework that isn't done yet.
function hwItems(from,to){return KPStudy.homeworkOn(S.homework,from,to,hwOff()).filter(o=>!o.done).map(o=>({date:o.date,text:o.h.title+(kid(o.h.kid)?' ('+kid(o.h.kid).name+')':'')}))}

/* ---------- exam scores (B10) ---------- */
const examList=()=>[...new Map([...S.scores.map(s=>s.exam),...S.events.filter(e=>e.cat==='exam').map(e=>KPStudy.examOf(e.title).exam),'CML','MOEMS','RSM'].map(x=>[KPStudy.key(x),x]).reverse()).values()].reverse();
const scTxt=s=>s.score==null?'No score':s.max?`${s.score} of ${s.max}`:String(s.score);
const scPct=s=>s.score!=null&&s.max?Math.round(s.score/s.max*100)+'%':'';
// Exams in the planner from the last 45 days that have no score for a kid yet.
function scMissing(){
  const t=todayS(),have=new Set(S.scores.map(s=>s.ev+'|'+s.kid)),out=[];
  occ(addD(t,-45),t).filter(o=>o.e.cat==='exam'&&!o.off&&(!o.multi||o.first)).forEach(o=>(o.e.kids||[]).filter(k=>kid(k)&&(!filter.size||filter.has(k))).forEach(k=>{const ev=o.e.id+'|'+(o.orig||o.date);if(!have.has(ev+'|'+k))out.push({e:o.e,date:o.date,ev,kid:k})}));
  return out.reverse();
}
function scRow(s){return `<button class="scr" data-sc="${esc(s.id)}"><span><b>${esc(s.label||fmtShort(s.date))}</b>${s.label?`<span class="sub"> ${dateLbl(s.date)}</span>`:s.date.slice(0,4)!==todayS().slice(0,4)?`<span class="sub"> ${s.date.slice(0,4)}</span>`:''}${s.note?`<span class="sub scn">${esc(s.note)}</span>`:''}</span><span class="num">${esc(scTxt(s))}${scPct(s)?`<small>${scPct(s)}</small>`:''}</span></button>`}
const ptTxt=p=>`<b>${esc(scTxt(p.r))}${scPct(p.r)?' ('+scPct(p.r)+')':''}</b> ${esc(p.r.label?p.r.label+', ':'')}${dateLbl(p.date)}`;
const trKey=g=>g.kid+'|'+KPStudy.key(g.exam);
let trNow={},scOpen=new Set();document.addEventListener('toggle',ev=>{const k=ev.target.dataset&&ev.target.dataset.trall;if(k!=null)ev.target.open?scOpen.add(k):scOpen.delete(k)},true);
function trCard(g){
  const n=g.pts.length,k=kid(g.kid),v=x=>KPStudy.show(x,g.pct),id=trKey(g);trNow[id]=g;
  const rows=g.rows.slice().reverse();
  return `<div class="panel trc" data-tr="${esc(id)}"><div class="spread"><h3><span class="dot" style="background:${esc(k.color)}"></span> ${esc(g.exam)}</h3>${canEdit?`<button class="btn sm" data-scadd="${esc(id)}">Add result</button>`:''}</div>
  ${n?`<div class="stats"><div><span class="sub">Latest</span><b>${v(g.latest)}</b></div>${n>1?`<div><span class="sub">Average</span><b>${v(g.average)}</b></div><div><span class="sub">Best</span><b>${v(g.best)}</b></div>`:''}</div>`:''}
  <p class="trw">${esc(KPStudy.words(g))}</p>
  ${n>1?KPStudy.chart(g,{color:k.color,label:k.name+', '+g.exam+': '+n+' results. '+KPStudy.words(g),date:d=>pd(d).toLocaleDateString('en-US',{month:'short',day:'numeric'})})+`<p class="sub trp" aria-live="polite">${ptTxt(g.pts[n-1])}</p>`:''}
  ${g.left?`<p class="sub">${g.left} result${g.left>1?'s have':' has'} no total, so ${g.left>1?'they are':'it is'} not on the chart.</p>`:''}
  ${rows.length>3?`<div class="list">${rows.slice(0,2).map(scRow).join('')}</div><details data-trall="${esc(id)}" ${scOpen.has(id)?'open':''}><summary>${rows.length-2} earlier results</summary><div class="list">${rows.slice(2).map(scRow).join('')}</div></details>`:`<div class="list">${rows.map(scRow).join('')}</div>`}</div>`;
}
function vScores(){
  trNow={};
  let h=`<div class="spread"><h2>Exam scores</h2>${canEdit&&S.kids.length?'<button class="btn pri" data-act="scadd">Add a score</button>':''}</div>`;
  if(!S.kids.length)return h+'<p class="sub" style="margin-top:12px">Add kids first.</p>';
  const miss=canEdit?scMissing():[],shown=S.scores.filter(s=>kid(s.kid)&&(!filter.size||filter.has(s.kid)));
  if(miss.length)h+=`<div class="sect" style="margin:18px 0 0"><h3>Waiting for a score</h3><p class="sub">Exams from the last 45 days. Tap one when the result comes in.</p><div class="list">${miss.slice(0,6).map(m=>`<button class="scr" data-scev="${esc(m.ev)}" data-sckid="${esc(m.kid)}"><span><b>${esc(m.e.title)}</b><span class="sub scn">${esc(kid(m.kid).name)}, ${dateLbl(m.date)}</span></span><span class="num">Add</span></button>`).join('')}</div></div>`;
  if(!shown.length)return h+`<div class="note" style="margin-top:14px">${canEdit?`No scores yet. Tap Add a score, or tap the mic and say "${esc(S.kids[0].name)} got 24 out of 30 on CML". With two or more results in the same test you see the trend.`:'No scores yet.'}</div>`;
  const tr=KPStudy.trends(shown);
  S.kids.forEach(k=>{const a=tr.filter(g=>g.kid===k.id);if(a.length)h+=`<div class="sect" style="margin:22px 0 0"><h3>${esc(k.name)}</h3><div class="trs">${a.map(trCard).join('')}</div></div>`});
  return h;
}
function scForm(s,pre){
  const x=s||Object.assign({kid:defKids()[0]||'',exam:'',label:'',date:todayS(),score:null,max:null,note:'',ev:''},pre||{});
  return `<form class="form" data-form="score" novalidate data-id="${esc(s?s.id:'')}" data-ev-ref="${esc(x.ev)}"${pre&&pre.heard?' data-voice="1"':''}>
  <div class="full"><div class="lbl">For</div><div class="days">${S.kids.map(k=>`<label><input type="radio" name="kid" value="${esc(k.id)}" ${x.kid===k.id?'checked':''}><span class="dot" style="background:${esc(k.color)}"></span>${esc(k.name)}</label>`).join('')}</div></div>
  <label>Test or program<input name="exam" list="exams" value="${esc(x.exam)}" placeholder="CML, MOEMS or RSM"></label><datalist id="exams">${examList().map(e=>`<option value="${esc(e)}">`).join('')}</datalist>
  <label>Which one<input name="label" value="${esc(x.label)}" placeholder="Round 2 (optional)"></label>
  <div class="full pgrid"><label>Score<input name="score" inputmode="decimal" autocomplete="off" value="${x.score??''}" placeholder="24"></label><label>Out of<input name="max" inputmode="decimal" autocomplete="off" value="${x.max??''}" placeholder="30"></label></div>
  <label>Date<input type="date" name="date" value="${esc(x.date)}"></label>
  <label class="full">Progress note<textarea name="note" style="min-height:70px" placeholder="Needs more practice with fractions">${esc(x.note)}</textarea></label>
  <p class="full sub">Use the same test name each time to see the trend. No score yet? Leave it empty and save just a note.</p>
  <div class="full note warn ferr" role="alert" hidden></div>
  <div class="full row"><button class="btn pri">${s?'Save changes':'Save'}</button>${pre&&pre.more?'<button type="button" class="btn" data-act="vskip">Skip this one</button>':''}<button type="button" class="btn" data-act="close">Cancel</button>${s?`<button type="button" class="btn bad" data-delsc="${esc(s.id)}">Delete</button>`:''}</div></form>`;
}
// The total from the last result in the same test, so it doesn't have to be typed again.
const lastMax=(k,exam)=>{const a=S.scores.filter(s=>s.kid===k&&KPStudy.key(s.exam)===KPStudy.key(exam)&&s.max).sort((a,b)=>a.date<b.date?1:-1);return a.length?a[0].max:null};
const addScore=pre=>openDlg('<h2>Add a score</h2>'+scForm(null,pre));
function addScoreFor(ev,k){const[id,date]=ev.split('|'),b=S.events.find(e=>e.id===id);if(!b)return;const x=KPStudy.examOf(b.title);addScore({kid:k||'',exam:x.exam,label:x.label,date:(b.ovr&&b.ovr[date]&&b.ovr[date].date)||date,max:k?lastMax(k,x.exam):null,ev})}
function saveScore(f,fd){
  const old=S.scores.find(x=>x.id===f.dataset.id),g=n=>String(fd.get(n)||'').trim(),score=KPStudy.num(g('score')),max=KPStudy.num(g('max'));
  if(!g('kid'))return formErr(f,'Tick who it\'s for');
  if(!g('exam'))return formErr(f,'Say which test, like CML');
  if(g('score')&&score==null)return formErr(f,'The score should be a number, like 24');
  if(g('max')&&!(max>0))return formErr(f,'"Out of" should be a number above zero, like 30');
  if(score==null&&!g('note'))return formErr(f,'Add a score or a note');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(g('date')))return formErr(f,'Pick the date');
  if(g('date')>todayS())return formErr(f,'That date hasn\'t happened yet');
  if(score!=null&&max&&score>max&&f.dataset.over!=='1'){f.dataset.over='1';return formErr(f,'The score is more than the total. Fix it, or tap Save again if there was extra credit.')}
  const n=KPStudy.cleanScores([{id:old?old.id:uid(),kid:g('kid'),exam:g('exam'),label:g('label'),date:g('date'),score,max,note:g('note'),ev:f.dataset.evRef||''}])[0];
  if(old)Object.assign(old,n);else S.scores.push(n);
  if(filter.size&&!filter.has(n.kid))filter.clear();
  save();closeDlg();toast(old?'Saved':score==null?'Note added':'Added '+n.exam+', '+scTxt(n));
  if(old)render();else{go('scores');if(f.dataset.voice&&voiceQ.length)showNextVoice()}
}
// Scores and homework in a spoken sentence. Anything else goes on to the event form as before.
function studyVoice(txt){
  const ctx={kids:S.kids,programs:S.programs,today:todayS(),guessCat},t=todayS();
  const names='(?:'+S.kids.flatMap(k=>[k.name,...(k.aliases||[])]).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')',bits=txt.split(new RegExp('[.;]\\s+|\\s*,?\\s+and\\s+(?='+names+'\\b.*\\d)','i')).filter(x=>x.trim());
  const sc=bits.map(b=>({b,s:KPStudy.scoreFrom(b)}));
  if(sc.length&&sc.every(x=>x.s))return sc.map(({b,s})=>{
    const yd=/\byesterday\b/i.test(s.rest),r=KPVoice.parse(s.rest.replace(/\b(yesterday|last)\b/ig,' '),ctx)[0]||{kids:[],title:'',date:t};
    const x=KPStudy.examOf(r.title==='Class'?'':r.title),same=S.scores.find(y=>KPStudy.key(y.exam)===KPStudy.key(x.exam));
    return {kind:'score',heard:b.trim(),kid:r.kids[0]||'',exam:r.title&&r.title!=='Class'?(same?same.exam:x.exam):'',label:x.label,date:yd?addD(t,-1):KPStudy.pastDate(r.date||t,t),score:s.score,max:s.max}});
  return null;
}
function hwFromVoice(r){
  const p=prog(r.program);
  return {kind:'hw',heard:r.heard,title:KPStudy.homeworkTitle(r.title),subject:p?p.name:KPStudy.subjectIn(r.title),kids:r.kids,due:r.date,rep:r.rep?{days:r.rep.days,until:r.rep.until||(r.rep.count?addD(r.date,7*(r.rep.count-1)):'')}:null};
}
function studyCheck(r,i){
  const pre=Object.assign({},r,{more:voiceQ.length>0}),miss=r.kind==='hw'?!r.kids.length&&'which kid':[!r.kid&&'which kid',!r.exam&&'which test'].filter(Boolean).join(' or ');
  openDlg(`<h2>Check and save${voiceTotal>1?` <span class="sub">(${i} of ${voiceTotal})</span>`:''}</h2><p class="sub heard">Heard: "${esc(r.heard)}"</p>${miss?`<div class="note warn">I didn't catch ${miss}. Fill it in below.</div>`:''}${r.kind==='hw'?hwForm(null,pre):scForm(null,pre)}`);
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.act==='hwadd')return openDlg('<h2>Add homework</h2>'+hwForm(null));
  if(d.act==='scadd')return addScore();
  if(d.hw)return hwDetail(d.hw,d.hd);
  if(d.hwfor){const e=S.events.find(x=>x.id===d.hwfor);if(!e)return;const p=prog(e.program),n=p?p.name:e.title;return openDlg('<h2>Add homework</h2>'+hwForm(null,{title:n.split(/\s+/)[0]+' homework',subject:n,kids:(e.kids||[]).slice(),due:nextClass(e,d.hd)}))}
  if(d.sc){if(!canEdit)return;const s=S.scores.find(x=>x.id===d.sc);if(s)openDlg('<h2>Edit result</h2>'+scForm(s));return}
  if(d.scev)return addScoreFor(d.scev,d.sckid||'');
  if(d.scadd){const g=trNow[d.scadd];if(g)addScore({kid:g.kid,exam:g.exam,max:lastMax(g.kid,g.exam)});return}
  if(d.delhw||d.delsc){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to delete';return}if(d.delhw)S.homework=S.homework.filter(x=>x.id!==d.delhw);else S.scores=S.scores.filter(x=>x.id!==d.delsc);save();closeDlg();render();return toast('Deleted')}
});
document.addEventListener('submit',ev=>{const f=ev.target,k=f.dataset.form;if(k==='hw')return saveHw(f,new FormData(f));if(k==='score')return saveScore(f,new FormData(f))});
document.addEventListener('change',ev=>{const t=ev.target,d=t.dataset;
  if(d.hwdone){const h=S.homework.find(x=>x.id===d.hwdone);if(!h)return;h.done=h.done.filter(x=>x!==d.hd);if(t.checked)h.done=[...h.done,d.hd].sort();save();render();return toast(t.checked?'Done: '+h.title:'Back on the list')}
  const f=t.closest&&t.closest('form[data-form=hw],form[data-form=score]');if(!f)return;delete f.dataset.over;const b=f.querySelector('.ferr');if(b)b.hidden=true;
  // Fill in the usual total once the kid and test are known.
  if(f.dataset.form==='score'&&(t.name==='exam'||t.name==='kid')&&!f.elements.max.value){const m=lastMax(f.elements.kid.value,f.elements.exam.value);if(m)f.elements.max.value=m}
});
// Slide or tap on a score chart to read each result under it.
function trPick(ev){const svg=ev.target.closest&&ev.target.closest('svg.trend');if(!svg)return;const card=svg.closest('[data-tr]'),g=trNow[card.dataset.tr];if(!g)return;
  const box=svg.getBoundingClientRect(),x=(ev.clientX-box.left)/box.width*340,cs=[...svg.querySelectorAll('circle')];let bi=0,bd=1e9;cs.forEach((c,i)=>{const dd=Math.abs(+c.getAttribute('cx')-x);if(dd<=bd){bd=dd;bi=i}});
  cs.forEach((c,i)=>c.setAttribute('r',i===bi?6:4.5));const l=svg.querySelector('.cross'),cx=cs[bi].getAttribute('cx');l.setAttribute('x1',cx);l.setAttribute('x2',cx);card.querySelector('.trp').innerHTML=ptTxt(g.pts[bi])}
document.addEventListener('pointermove',trPick);document.addEventListener('pointerdown',trPick);
document.addEventListener('input',ev=>{if(ev.target.id==='paste')pasteText=ev.target.value});
setInterval(()=>{if(document.visibilityState==='visible')syncPull()},5*60e3);
boot();showTab();
}
