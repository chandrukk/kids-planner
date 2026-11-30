{
const TZ='America/New_York';
const CATS={class:'Class',exam:'Exam or contest',sport:'Sport',school:'School',meeting:'Meeting or event',appt:'Appointment',deadline:'Deadline',break:'No class or break',other:'Other'};
const LEAD_DEF={class:[60],exam:[1440,60],sport:[60],school:[1440],meeting:[1440],appt:[1440,60],deadline:[2880],break:[],other:[60]};
const COLORS=['#e4572e','#2e86ab','#3bb273','#8e44ad','#f2a541','#d81159'];
const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december'];
const TABS=[['today','Today'],['week','Week'],['month','Month'],['lunch','Lunch'],['add','Add'],['import','Import'],['family','Family']];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,10);
const pad2=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());
const pd=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addD=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
const todayS=()=>ymd(new Date());
const mon=s=>{const d=pd(s);const w=(d.getDay()+6)%7;return addD(s,-w)};
const fmtDay=s=>pd(s).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'});
const fmtShort=s=>pd(s).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
const fmtT=t=>{if(!t)return '';let[h,m]=t.split(':').map(Number);const ap=h>=12?'pm':'am';h=h%12||12;return h+(m?':'+pad2(m):'')+ap};
const toMin=t=>{const[h,m]=t.split(':').map(Number);return h*60+m};
const leadTxt=m=>m>=1440?(m/1440)+(m===1440?' day':' days'):m>=60?(m/60)+(m===60?' hour':' hours'):m+' min';

let S={v:1,kids:[],programs:[],events:[],lunch:{},fav:[],lead:{}};
let canEdit=true,db=null,ref=null,mode='local',loaded=false,ready=false,loadErr='';
let tab='today',filter=new Set(),weekStart=mon(todayS()),monthCur=todayS().slice(0,7),monthSel=todayS(),lunchWeek=mon(todayS());
let importRows=[],importProg='';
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
  o.kids=o.kids.filter(k=>k&&k.id).map(k=>Object.assign({},k,{color:/^#[0-9a-f]{6}$/i.test(k.color||'')?k.color:'#888888'}));
  return o;
}
function boot(){
  loadLocal();
  if('serviceWorker' in navigator){try{navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}}
}
function loadLocal(){try{const r=localStorage.getItem('kidsplanner');if(r)S=norm(JSON.parse(r))}catch(e){}loaded=true;render()}

/* ---------- model ---------- */
const kid=id=>S.kids.find(k=>k.id===id);
const prog=id=>S.programs.find(p=>p.id===id);
const kidColor=id=>(kid(id)||{}).color||'#999';
const leadFor=c=>(S.lead[c]&&Array.isArray(S.lead[c]))?S.lead[c]:(LEAD_DEF[c]||[60]);
function blockedDates(){
  const m={};
  S.events.filter(e=>e.cat==='break'&&e.program).forEach(e=>{let d=e.date;const end=e.endDate&&e.endDate>e.date?e.endDate:e.date;let n=0;while(d<=end&&n<120){(m[e.program]=m[e.program]||new Set()).add(d);d=addD(d,1);n++}});
  return m;
}
function occ(from,to){
  const out=[],bl=blockedDates();
  for(const e of S.events){
    if(e.rep&&e.rep.days&&e.rep.days.length){
      let d=e.date,n=0,i=0;const until=e.rep.until||'9999-12-31',max=e.rep.count||0;
      while(d<=to&&d<=until&&i<800){
        i++;
        if(e.rep.days.includes(pd(d).getDay())){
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
function headsUp(o){if(o.off)return false;const now=Date.now(),st=startDate(o).getTime();if(st<now)return false;return leadFor(o.e.cat).some(l=>now>=st-l*60000)}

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
    let r='RRULE:FREQ=WEEKLY;BYDAY='+by;if(e.rep.count)r+=';COUNT='+e.rep.count;else if(e.rep.until)r+=';UNTIL='+(e.start?addD(e.rep.until,1).replace(/-/g,'')+'T045959Z':e.rep.until.replace(/-/g,''));
    p.set('recur',r);
  }
  return 'https://calendar.google.com/calendar/render?'+p.toString();
}

/* ---------- render ---------- */
function render(){
  document.getElementById('today').textContent=fmtDay(todayS());
  document.getElementById('kidchips').innerHTML=S.kids.length>1?S.kids.map(k=>`<button class="chip" data-k="${esc(k.id)}" aria-pressed="${filter.has(k.id)}"><span class="dot" style="background:${esc(k.color)}"></span>${esc(k.name)}</button>`).join(''):'';
  const tabs=TABS.filter(t=>canEdit||!['add','import'].includes(t[0]));
  if(!tabs.some(t=>t[0]===tab))tab='today';
  document.getElementById('tabs').innerHTML=tabs.map(t=>`<button data-tab="${t[0]}" ${t[0]===tab?'aria-current="page"':''}>${t[1]}</button>`).join('');
  let h='';
  if(loadErr)h+=`<div class="note warn">${esc(loadErr)}</div>`;
  if(loaded&&!S.kids.length&&canEdit&&tab!=='family')h+=`<div class="panel"><h2>Start by adding your kids</h2><p class="sub">Give each kid a colour and grade. Grades let the app match newsletter dates like "Gr 4-9" to the right kid.</p><div class="row"><button class="btn pri" data-go="family">Add kids</button></div></div>`;
  h+=({today:vToday,week:vWeek,month:vMonth,lunch:vLunch,add:()=>vForm(null),import:vImport,family:vFamily}[tab])();
  document.getElementById('main').innerHTML=h;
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
  for(let i=0;i<42;i++){const d=addD(gs,i);if(i===35&&d.slice(0,7)!==monthCur)break;const ds=list.filter(o=>o.date===d&&!o.off);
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
  <div class="panel" style="margin-top:22px"><h3>Favorite lunches</h3><p class="sub">These show up as choices in every box. New lunches you type are added here automatically.</p><div class="row">${S.fav.map((f,i)=>`<span class="chip" style="cursor:default">${esc(f)} <button class="btn sm" style="min-height:24px;padding:0 6px;border:0" data-delfav="${i}" aria-label="Remove ${esc(f)}">×</button></span>`).join('')||'<span class="sub">None yet</span>'}</div><form class="row" data-form="fav"><input name="f" placeholder="Add a favorite, like pasta salad" style="flex:1;min-width:200px"><button class="btn">Add</button></form></div>`;
  return h;
}
function vForm(e){
  const x=e||{title:'',kids:filter.size?[...filter]:S.kids.length===1?[S.kids[0].id]:[],program:'',cat:'class',date:todayS(),endDate:'',start:'',end:'',place:'',notes:'',rep:null};
  const r=x.rep||{days:[],until:'',count:0};
  return `<form class="form" data-form="event" data-id="${esc(e?e.id:'')}">
  ${e?'':'<h2 class="full">Add an event</h2>'}
  <label class="full">What<input name="title" required value="${esc(x.title)}" placeholder="RSM math class"></label>
  <div class="full"><div style="font-size:14px;font-weight:600;margin-bottom:6px">For</div><div class="days">${S.kids.map(k=>`<label><input type="checkbox" name="kids" value="${esc(k.id)}" ${x.kids.includes(k.id)?'checked':''}><span class="dot" style="background:${esc(k.color)}"></span>${esc(k.name)}</label>`).join('')||'<span class="sub">Add kids on the Family tab</span>'}</div></div>
  <label>Type<select name="cat">${Object.entries(CATS).map(([k,v])=>`<option value="${k}" ${x.cat===k?'selected':''}>${v}</option>`).join('')}</select></label>
  <label>Program<select name="program"><option value="">None</option>${S.programs.map(p=>`<option value="${esc(p.id)}" ${x.program===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
  <label>Date<input type="date" name="date" required value="${esc(x.date)}"></label>
  <label>Last day (for breaks)<input type="date" name="endDate" value="${esc(x.endDate)}"></label>
  <label>Starts<input type="time" name="start" value="${esc(x.start)}"></label>
  <label>Ends<input type="time" name="end" value="${esc(x.end)}"></label>
  <label class="full">Where<input name="place" value="${esc(x.place)}" placeholder="RSM Edison"></label>
  <div class="full panel"><label class="ck"><input type="checkbox" name="repeat" ${x.rep?'checked':''}> Repeats every week</label>
    <div class="days">${[1,2,3,4,5,6,0].map(d=>`<label><input type="checkbox" name="days" value="${d}" ${r.days.includes(d)?'checked':''}>${WD[d]}</label>`).join('')}</div>
    <div class="form"><label>Until<input type="date" name="until" value="${esc(r.until)}"></label><label>Or number of sessions<input type="number" min="0" max="200" name="count" value="${r.count||''}" placeholder="6"></label></div>
    <p class="sub">"No class or break" dates in the same program skip these sessions automatically.</p></div>
  <label class="full">Notes<textarea name="notes" style="min-height:80px" placeholder="Bring calculator">${esc(x.notes)}</textarea></label>
  <div class="full row"><button class="btn pri">${e?'Save changes':'Add event'}</button>${e?'<button type="button" class="btn" data-act="close">Cancel</button>':''}</div></form>`;
}
function vImport(){
  let h=`<div class="cols"><div class="sect"><h2>Paste dates from an email</h2><p class="sub">Paste a newsletter like RSM's "Important Dates". Each line that starts with a date becomes an event you can review before saving.</p>
  <textarea id="paste" placeholder="November 5: CML for Gr 4-9; Round 1&#10;November 8: Diwali. No classes&#10;November 25 - 28: Thanksgiving Break"></textarea>
  <label>From program<select id="impprog"><option value="">None</option>${S.programs.map(p=>`<option value="${esc(p.id)}" ${importProg===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
  <div class="row"><button class="btn pri" data-act="parse">Read dates</button></div></div>
  <div class="sect"><h2>Or load a calendar file</h2><p class="sub">School districts often offer an .ics calendar file. Download it on your phone, then pick it here.</p><input type="file" id="icsfile" accept=".ics,text/calendar"></div></div>`;
  if(importRows.length){
    const n=importRows.filter(r=>r.on).length;
    h+=`<div class="sect"><div class="spread"><h2>Review ${importRows.length} dates</h2><button class="btn pri" data-act="saveimport" ${n?'':'disabled'}>Save ${n} event${n===1?'':'s'}</button></div><p class="sub">Unticked rows are skipped. Rows for grades none of your kids are in start unticked.</p><div class="scroll"><table class="review"><thead><tr><th></th><th>Date</th><th>Event</th><th>Type</th><th>For</th></tr></thead><tbody>${importRows.map((r,i)=>`<tr class="${r.on?'':'no'}"><td><input type="checkbox" data-ir="${i}" ${r.on?'checked':''} aria-label="Keep"></td><td style="white-space:nowrap">${esc(fmtShort(r.date))}${r.endDate?'<br><span class="sub">to '+esc(fmtShort(r.endDate))+'</span>':''}${r.start?'<br><span class="sub">'+fmtT(r.start)+'</span>':''}</td><td><input data-it="${i}" value="${esc(r.title)}" aria-label="Title"></td><td><select data-ic="${i}" aria-label="Type">${Object.entries(CATS).map(([k,v])=>`<option value="${k}" ${r.cat===k?'selected':''}>${v}</option>`).join('')}</select></td><td><div class="days">${S.kids.map(k=>`<label><input type="checkbox" data-ik="${i}" value="${esc(k.id)}" ${r.kids.includes(k.id)?'checked':''}>${esc(k.name)}</label>`).join('')}</div></td></tr>`).join('')}</tbody></table></div></div>`;
  }
  return h;
}
function vFamily(){
  const ro=!canEdit;
  let h=`<div class="sect"><h2>Kids</h2>`;
  if(ro)h+=S.kids.map(k=>`<div class="row"><span class="dot" style="background:${esc(k.color)}"></span><b>${esc(k.name)}</b><span class="sub">Grade ${esc(k.grade||'?')} ${esc(k.school||'')}</span></div>`).join('');
  else{h+=S.kids.map(k=>`<div class="kidrow" data-kid="${esc(k.id)}"><label>Color<input type="color" data-kf="color" value="${esc(k.color)}"></label><label>Name<input data-kf="name" value="${esc(k.name)}"></label><label>Grade<input data-kf="grade" value="${esc(k.grade||'')}" placeholder="4 or K"></label><label class="sch">School<input data-kf="school" value="${esc(k.school||'')}" placeholder="School name"></label><button class="btn sm bad del" data-delkid="${esc(k.id)}">Remove</button></div>`).join('');
  h+=`<form class="row" data-form="kid"><input name="name" placeholder="Kid's name" required style="flex:2;min-width:160px"><input name="grade" placeholder="Grade" style="flex:1;min-width:80px"><button class="btn pri">Add kid</button></form>`}
  h+=`</div><div class="sect"><h2>Programs</h2><p class="sub">Group a provider's classes and exams, like RSM, soccer or piano. Its "No class" dates skip its weekly sessions.</p>`;
  const nowS=todayS(),list=occ(nowS,addD(nowS,90));
  h+=S.programs.map(p=>{const next=list.filter(o=>o.e.program===p.id&&!o.off&&(!o.multi||o.first)).slice(0,4);return `<div class="panel"><div class="spread"><h3>${esc(p.name)}</h3>${ro?'':`<button class="btn sm bad" data-delprog="${esc(p.id)}">Remove</button>`}</div><div class="list">${next.length?next.map(o=>itemHTML(o,true)).join(''):'<div class="empty">No upcoming dates</div>'}</div></div>`}).join('');
  if(!ro)h+=`<form class="row" data-form="prog"><input name="name" placeholder="Program name, like RSM Edison" required style="flex:1;min-width:200px"><button class="btn pri">Add program</button></form>`;
  h+='</div>';
  if(!ro){h+=`<div class="sect"><h2>Reminders</h2><p class="sub">How long before each type of event your phone alerts you, and when it shows as "Coming up" in the app. Alerts are set when you add events to iPhone Calendar, so change these first.</p><div class="scroll"><table><tbody>${Object.entries(CATS).filter(([k])=>k!=='break').map(([k,v])=>`<tr><td>${v}</td><td><select data-lead="${k}" aria-label="${v} reminder">${[[],[30],[60],[120],[1440],[1440,60],[2880],[10080]].map(a=>`<option value="${a.join(',')}" ${a.join(',')===leadFor(k).join(',')?'selected':''}>${a.length?a.map(leadTxt).join(' and ')+' before':'No reminder'}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div></div>
  <div class="sect"><h2>iPhone Calendar</h2><p class="sub">Adds every upcoming event and series, with alerts and without the no-class dates. Make a shared calendar called "Kids" in the Calendar app, share it with your wife, and pick it when iPhone asks. Adding twice makes duplicates, so delete the old copies first if you add everything again.</p><div class="row"><button class="btn pri" data-act="icsall">Add everything to iPhone Calendar</button></div></div>
  <div class="sect"><h2>Backup</h2><p class="sub">Your planner is saved on this phone only. Save a backup file now and then (to Files or iCloud Drive), and use it to move to a new phone. Restoring replaces what is here now.</p><div class="row"><button class="btn" data-act="export">Save backup file</button><label class="btn" style="flex-direction:row">Restore from file<input type="file" id="restore" accept=".json,application/json" hidden></label></div></div>`}
  return h;
}

/* ---------- detail dialog ---------- */
const dlg=document.getElementById('dlg'),dlgb=document.getElementById('dlgbody');
function openDlg(html){dlgb.innerHTML=html;try{dlg.showModal()}catch(e){dlg.setAttribute('open','')}}
function closeDlg(){try{dlg.close()}catch(e){dlg.removeAttribute('open')}}
function detail(id,date){
  const e=S.events.find(x=>x.id===id);if(!e)return;
  const pr=prog(e.program),ks=(e.kids||[]).filter(kid).map(k=>kid(k).name).join(', ');
  const rep=e.rep&&e.rep.days&&e.rep.days.length?`Every ${e.rep.days.map(d=>WD[d]).join(', ')}${e.rep.count?`, ${e.rep.count} sessions`:e.rep.until?` until ${fmtShort(e.rep.until)}`:''}`:'';
  const skipped=(e.skip||[]).includes(date);
  const offs=rep?occ(todayS(),addD(todayS(),366)).filter(o=>o.e===e&&o.off).map(o=>fmtShort(o.date)):[];
  openDlg(`<h2>${esc(e.title)}</h2><dl class="kv"><dt>When</dt><dd>${esc(fmtDay(date))}${e.start?', '+fmtT(e.start)+(e.end?' to '+fmtT(e.end):''):''}${e.endDate&&e.endDate>e.date?' to '+esc(fmtShort(e.endDate)):''}</dd>${rep?`<dt>Repeats</dt><dd>${esc(rep)}</dd>`:''}${ks?`<dt>For</dt><dd>${esc(ks)}</dd>`:''}<dt>Type</dt><dd>${CATS[e.cat]||'Other'}</dd>${pr?`<dt>Program</dt><dd>${esc(pr.name)}</dd>`:''}${e.place?`<dt>Where</dt><dd>${esc(e.place)}</dd>`:''}${e.notes?`<dt>Notes</dt><dd style="white-space:pre-wrap">${esc(e.notes)}</dd>`:''}<dt>Reminder</dt><dd>${leadFor(e.cat).length?leadFor(e.cat).map(leadTxt).join(' and ')+' before':'None'}</dd></dl>
  ${offs.length?`<p class="sub">The ${offs.length} skipped or no-class date${offs.length>1?'s are':' is'} left out for you (${esc(offs.slice(0,6).join('; '))}${offs.length>6?'; ...':''}). If you skip more dates later, add the series again.</p>`:''}
  <div class="row"><button class="btn pri" data-ics="${esc(e.id)}">Add to iPhone Calendar${rep?' (whole series)':''}</button>${rep?`<button class="btn" data-ics="${esc(e.id)}" data-only="${esc(date)}">Just this date</button>`:''}</div>
  <p class="sub">Alerts come with it: ${leadFor(e.cat).length?leadFor(e.cat).map(leadTxt).join(' and ')+' before':'none for this type'}. Pick your shared family calendar when iPhone asks. <a href="${esc(gcal(e))}" target="_blank" rel="noopener">Use Google Calendar instead</a></p>
  ${canEdit?`<div class="row">${rep?`<button class="btn" data-skip="${esc(e.id)}" data-date="${esc(date)}">${skipped?'Restore this date':'Skip this date'}</button>`:''}<button class="btn" data-edit="${esc(e.id)}">Edit</button><button class="btn bad" data-del="${esc(e.id)}">Delete${rep?' whole series':''}</button></div>`:''}
  <div class="row"><button class="btn" data-act="close">Close</button></div>`);
}

/* ---------- parsing ---------- */
const MRE='(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const mIdx=s=>MONTHS.findIndex(m=>m.startsWith(s.toLowerCase().slice(0,3)));
function guessCat(t){t=t.toLowerCase();if(/no class|no school|break|closed|holiday|recess/.test(t))return 'break';if(/practice night|parent night|info night/.test(t))return 'meeting';if(/exam|contest|test\b|round|olympiad|moems|cml|amc|competition|quiz|mathcounts/.test(t))return 'exam';if(/registration|deadline|due\b|last day/.test(t))return 'deadline';if(/night|meeting|conference|pta|pto|curriculum|open house|orientation/.test(t))return 'meeting';if(/practice|game|match|tournament|swim|soccer|basketball/.test(t))return 'sport';if(/class|lesson/.test(t))return 'class';return 'other'}
const gnum=g=>/^k$/i.test(g)?0:parseInt(g,10);
function gradeKids(t){
  const m=t.match(/\b(?:gr(?:ades?)?|grade)\.?\s*(k|\d{1,2})(?:\s*(?:-|–|to)\s*(k|\d{1,2}))?/i);
  if(!m)return null;
  const lo=gnum(m[1]),hi=m[2]!=null?gnum(m[2]):lo;
  return S.kids.filter(k=>{const g=String(k.grade||'').trim();if(g==='')return false;const n=gnum(g);return !isNaN(n)&&n>=lo&&n<=hi}).map(k=>k.id);
}
function yearFor(mi,base){const now=new Date();let y=base||now.getFullYear();if(!base&&mi<now.getMonth()-3)y++;return y}
function parsePaste(txt){
  let baseY=0;
  const rows=[];
  const re1=new RegExp('^\\s*(?:[-•*]\\s*)?(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\\s+)?'+MRE+'\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*(?:-|–|to)\\s*(?:'+MRE+'\\s+)?(\\d{1,2})(?:st|nd|rd|th)?)?\\s*(?:,\\s*(20\\d\\d))?\\s*[:\\-–]\\s*(.+)$','i');
  const reH=new RegExp('^\\s*'+MRE+'\\s*,?\\s*(20\\d\\d)\\s*$','i');
  const re2=/^\s*(?:[-•*]\s*)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\s*(?:-|–)\s*(\d{1,2})\/(\d{1,2}))?\s*[:\-–]\s*(.+)$/;
  for(const line of txt.split(/\r?\n/)){
    let d1,d2,title,m;
    if((m=line.match(reH))){baseY=parseInt(m[2],10);continue}
    if((m=line.match(re1))){const mi=mIdx(m[1]);if(mi<0)continue;const y=m[5]?+m[5]:yearFor(mi,baseY);d1=new Date(y,mi,+m[2]);if(m[4]){const mi2=m[3]?mIdx(m[3]):mi;d2=new Date(mi2<mi?y+1:y,mi2,+m[4])}title=m[6]}
    else if((m=line.match(re2))){const mi=+m[1]-1,y=m[3]?(+m[3]<100?2000+ +m[3]:+m[3]):yearFor(mi,baseY);d1=new Date(y,mi,+m[2]);if(m[4]){const mi2=+m[4]-1;d2=new Date(mi2<mi?y+1:y,mi2,+m[5])}title=m[6]}
    else continue;
    if(isNaN(d1))continue;
    title=title.trim().replace(/\s+/g,' ');
    let start='',tm=title.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
    if(tm){let h=+tm[1]%12;if(/pm/i.test(tm[3]))h+=12;start=pad2(h)+':'+(tm[2]||'00')}
    const cat=guessCat(title),gk=gradeKids(title);
    let date=ymd(d1),endDate=d2&&!isNaN(d2)&&ymd(d2)>date?ymd(d2):'';
    let t2=title;
    if(endDate&&cat!=='break'&&(pd(endDate)-pd(date))/864e5>7){t2='Last day: '+title;date=endDate;endDate=''}
    const kids=gk===null?S.kids.map(k=>k.id):gk;
    rows.push({title:t2,date,endDate,start,cat:t2!==title?'deadline':cat,kids,on:gk===null||gk.length>0||!S.kids.length});
  }
  return rows;
}
function parseICS(txt){
  const lines=txt.replace(/\r?\n[ \t]/g,'').split(/\r?\n/),rows=[];let cur=null;
  const dt=(v,p)=>{if(/VALUE=DATE(?!-)/.test(p)||/^\d{8}$/.test(v))return{d:v.slice(0,4)+'-'+v.slice(4,6)+'-'+v.slice(6,8),t:''};const m=v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/);if(!m)return null;let D=new Date(+m[1],+m[2]-1,+m[3],+m[4],+m[5]);if(/Z$/.test(v))D=new Date(Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5]));return{d:ymd(D),t:pad2(D.getHours())+':'+pad2(D.getMinutes())}};
  for(const l of lines){
    if(l==='BEGIN:VEVENT'){cur={};continue}
    if(l==='END:VEVENT'){if(cur&&cur.s){const r={title:(cur.sum||'Event').replace(/\\,/g,',').replace(/\\n/g,' ').replace(/\\;/g,';'),date:cur.s.d,start:cur.s.t,end:cur.e&&cur.e.t?cur.e.t:'',endDate:'',place:(cur.loc||'').replace(/\\,/g,','),cat:'school',kids:S.kids.map(k=>k.id),on:true};
      if(!cur.s.t&&cur.e&&cur.e.d){const last=addD(cur.e.d,-1);if(last>r.date)r.endDate=last}
      r.cat=guessCat(r.title);if(r.cat==='other')r.cat='school';
      if(cur.rr){const by=(cur.rr.match(/BYDAY=([^;]+)/)||[])[1];if(/FREQ=WEEKLY/.test(cur.rr)){r.rep={days:by?by.split(',').map(x=>['SU','MO','TU','WE','TH','FR','SA'].indexOf(x.slice(-2))).filter(x=>x>=0):[pd(r.date).getDay()],until:'',count:0};const u=cur.rr.match(/UNTIL=(\d{8})/),c=cur.rr.match(/COUNT=(\d+)/);if(u)r.rep.until=u[1].slice(0,4)+'-'+u[1].slice(4,6)+'-'+u[1].slice(6,8);if(c)r.rep.count=+c[1]}}
      if(r.rep&&r.rep.days.length){let d=r.date,i=0;while(!r.rep.days.includes(pd(d).getDay())&&i<7){d=addD(d,1);i++}r.date=d}
      const recent=addD(todayS(),-31);if(r.rep?(r.rep.count||!r.rep.until||r.rep.until>=recent):r.date>=recent)rows.push(r)}cur=null;continue}
    if(!cur)continue;
    const i=l.indexOf(':');if(i<0)continue;const k=l.slice(0,i),v=l.slice(i+1),name=k.split(';')[0];
    if(name==='DTSTART')cur.s=dt(v,k);else if(name==='DTEND')cur.e=dt(v,k);else if(name==='SUMMARY')cur.sum=v;else if(name==='LOCATION')cur.loc=v;else if(name==='RRULE')cur.rr=v;
  }
  rows.sort((a,b)=>a.date<b.date?-1:1);return rows;
}

/* ---------- events ---------- */
let toastT;function toast(m){const t=document.getElementById('toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,2600)}
function go(t){tab=t;try{history.replaceState(null,'','#'+t)}catch(e){}render();window.scrollTo(0,0)}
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
  if(d.delkid){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again';return}S.kids=S.kids.filter(k=>k.id!==d.delkid);S.events.forEach(e=>e.kids=(e.kids||[]).filter(k=>k!==d.delkid));filter.delete(d.delkid);save();return render()}
  if(d.delprog){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again';return}S.programs=S.programs.filter(p=>p.id!==d.delprog);S.events.forEach(e=>{if(e.program===d.delprog)e.program=''});save();return render()}
  if(d.delfav!=null){S.fav.splice(+d.delfav,1);save();return render()}
  const a=d.act;
  if(a==='close')return closeDlg();
  if(a==='parse'){const txt=document.getElementById('paste').value;importProg=document.getElementById('impprog').value;importRows=parsePaste(txt);render();document.getElementById('paste').value=txt;if(!importRows.length)toast('No dated lines found. Lines should start like "November 5:"');return}
  if(a==='saveimport'){const keep=importRows.filter(r=>r.on);keep.forEach(r=>S.events.push({id:uid(),title:r.title,kids:r.kids,program:importProg,cat:r.cat,date:r.date,endDate:r.endDate||'',start:r.start||'',end:r.end||'',place:r.place||'',notes:'',rep:r.rep||null,skip:[]}));if(keep.length){monthCur=keep[0].date.slice(0,7);monthSel=keep[0].date}importRows=[];save();toast(keep.length+' events saved');return go('month')}
  if(a==='copylunch'){const prev=S.lunch[addD(lunchWeek,-7)];if(!prev)return toast('Last week has no lunches');S.lunch[lunchWeek]=JSON.parse(JSON.stringify(prev));save();render();return toast('Copied last week')}
  if(a==='clearlunch'){delete S.lunch[lunchWeek];save();return render()}
  if(a==='export')return exportBackup();
  if(a==='icsall')return addToCalendar(upcomingEvents().map(e=>({e,only:''})),'kids-planner-all');
});
document.addEventListener('submit',ev=>{
  ev.preventDefault();const f=ev.target,k=f.dataset.form,fd=new FormData(f);
  if(k==='kid'){const n=String(fd.get('name')||'').trim();if(!n)return;S.kids.push({id:uid(),name:n,grade:String(fd.get('grade')||'').trim(),school:'',color:COLORS[S.kids.length%COLORS.length]});save();return render()}
  if(k==='prog'){const n=String(fd.get('name')||'').trim();if(!n)return;S.programs.push({id:uid(),name:n});save();return render()}
  if(k==='fav'){const n=String(fd.get('f')||'').trim();if(n&&!S.fav.includes(n))S.fav.push(n);save();return render()}
  if(k==='event'){
    const id=f.dataset.id,old=S.events.find(x=>x.id===id);
    const days=fd.getAll('days').map(Number),repeat=fd.get('repeat')==='on';
    const date=String(fd.get('date'));
    const e={id:id||uid(),title:String(fd.get('title')).trim(),kids:fd.getAll('kids').map(String),program:String(fd.get('program')||''),cat:String(fd.get('cat')),date,endDate:String(fd.get('endDate')||''),start:String(fd.get('start')||''),end:String(fd.get('end')||''),place:String(fd.get('place')||'').trim(),notes:String(fd.get('notes')||'').trim(),rep:null,skip:old?old.skip||[]:[]};
    if(repeat){e.rep={days:days.length?days:[pd(date).getDay()],until:String(fd.get('until')||''),count:parseInt(fd.get('count'),10)||0};e.endDate='';let i=0;while(!e.rep.days.includes(pd(e.date).getDay())&&i<7){e.date=addD(e.date,1);i++}}
    if(e.end&&e.start&&e.end<=e.start){toast('End time is before the start time');return}
    if(old)Object.assign(old,e);else S.events.push(e);
    save();closeDlg();toast(old?'Saved':'Event added');
    if(!old){weekStart=mon(date);go('week')}else render();
  }
});
document.addEventListener('change',ev=>{
  const t=ev.target,d=t.dataset;
  if(d.lunch!=null){const wk=S.lunch[lunchWeek]=S.lunch[lunchWeek]||{};const arr=wk[d.lunch]=wk[d.lunch]||['','','','',''];const v=t.value.trim();arr[+d.w]=v;if(v&&!S.fav.includes(v))S.fav.push(v);save();return}
  if(d.kf){const k=kid(t.closest('[data-kid]').dataset.kid);k[d.kf]=t.value.trim();save();if(d.kf!=='school')render();return}
  if(d.lead){S.lead[d.lead]=t.value?t.value.split(',').map(Number):[];save();return}
  if(d.ir!=null){importRows[+d.ir].on=t.checked;return render()}
  if(d.it!=null){importRows[+d.it].title=t.value;return}
  if(d.ic!=null){importRows[+d.ic].cat=t.value;return}
  if(d.ik!=null){const r=importRows[+d.ik];r.kids=t.checked?[...new Set([...r.kids,t.value])]:r.kids.filter(x=>x!==t.value);return}
  if(t.id==='impprog'){importProg=t.value;return}
  if(t.id==='icsfile'&&t.files[0]){t.files[0].text().then(txt=>{importRows=parseICS(txt);render();toast(importRows.length?importRows.length+' dates found':'No upcoming events in that file')});return}
  if(t.id==='restore'&&t.files[0]){t.files[0].text().then(txt=>{try{const o=JSON.parse(txt);if(!o||!Array.isArray(o.events))throw 0;S=norm(o);save();render();toast('Backup restored')}catch(e){toast('That file is not a Kids Planner backup')}});return}
});
function saveFile(name,text,type){
  try{const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);return true}catch(e){toast('Could not save the file');return false}
}
function exportBackup(){if(saveFile('kids-planner-backup-'+todayS()+'.json',JSON.stringify(S,null,1),'application/json'))toast('Backup saved')}

/* ---------- iPhone / Apple Calendar (.ics) ---------- */
const VTZ=['BEGIN:VTIMEZONE','TZID:America/New_York','BEGIN:DAYLIGHT','TZOFFSETFROM:-0500','TZOFFSETTO:-0400','TZNAME:EDT','DTSTART:19700308T020000','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU','END:DAYLIGHT','BEGIN:STANDARD','TZOFFSETFROM:-0400','TZOFFSETTO:-0500','TZNAME:EST','DTSTART:19701101T020000','RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU','END:STANDARD','END:VTIMEZONE'];
const icsTxt=t=>String(t||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
function fold(l){const out=[];while(l.length>73){out.push(l.slice(0,73));l=' '+l.slice(73)}out.push(l);return out.join('\r\n')}
function plusHour(t){const m=Math.min(toMin(t)+60,1439);return pad2(Math.floor(m/60))+':'+pad2(m%60)}
function vevent(e,only){
  const L=['BEGIN:VEVENT','UID:'+e.id+(only?'-'+only.replace(/-/g,''):'')+'@kids-planner','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','SUMMARY:'+icsTxt(e.title)];
  const d0=(only||e.date).replace(/-/g,'');
  if(e.start){L.push('DTSTART;TZID=America/New_York:'+d0+'T'+e.start.replace(':','')+'00','DTEND;TZID=America/New_York:'+d0+'T'+(e.end||plusHour(e.start)).replace(':','')+'00')}
  else{const last=!only&&e.endDate&&e.endDate>e.date?e.endDate:(only||e.date);L.push('DTSTART;VALUE=DATE:'+d0,'DTEND;VALUE=DATE:'+addD(last,1).replace(/-/g,''))}
  const rep=!only&&e.rep&&e.rep.days&&e.rep.days.length;
  if(rep){
    let r='RRULE:FREQ=WEEKLY;BYDAY='+e.rep.days.map(d=>['SU','MO','TU','WE','TH','FR','SA'][d]).join(',');
    if(e.rep.count)r+=';COUNT='+e.rep.count;else if(e.rep.until)r+=';UNTIL='+(e.start?addD(e.rep.until,1).replace(/-/g,'')+'T045959Z':e.rep.until.replace(/-/g,''));
    L.push(r);
    const keep=filter;filter=new Set();const offs=occ(e.date,e.rep.until||addD(todayS(),730)).filter(o=>o.e===e&&o.off).map(o=>o.date);filter=keep;
    if(offs.length)L.push(e.start?'EXDATE;TZID=America/New_York:'+offs.map(d=>d.replace(/-/g,'')+'T'+e.start.replace(':','')+'00').join(','):'EXDATE;VALUE=DATE:'+offs.map(d=>d.replace(/-/g,'')).join(','));
  }
  const kn=(e.kids||[]).map(k=>(kid(k)||{}).name).filter(Boolean).join(', '),pr=prog(e.program);
  const desc=[kn&&('For: '+kn),pr&&('Program: '+pr.name),e.notes].filter(Boolean).join('\n');
  if(desc)L.push('DESCRIPTION:'+icsTxt(desc));
  if(e.place)L.push('LOCATION:'+icsTxt(e.place));
  leadFor(e.cat).forEach(m=>L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsTxt(e.title),'TRIGGER:-PT'+m+'M','END:VALARM'));
  L.push('END:VEVENT');return L;
}
function icsFor(list){return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kids Planner//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH',...VTZ,...list.flatMap(x=>vevent(x.e,x.only)),'END:VCALENDAR'].map(fold).join('\r\n')+'\r\n'}
function slug(t){return String(t).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'event'}
function addToCalendar(list,name){if(!list.length)return toast('Nothing to add');if(saveFile(name+'.ics',icsFor(list),'text/calendar'))toast('Opening Calendar')}
function upcomingEvents(){const t=todayS();return S.events.filter(e=>e.rep&&e.rep.days&&e.rep.days.length?(!e.rep.until||e.rep.until>=t):((e.endDate||e.date)>=t))}
setInterval(()=>{if(tab==='today'&&!dlg.open&&!document.activeElement.matches('input,select,textarea'))render()},60000);
boot();
}
