import React,{useState,useEffect,useContext,createContext,useRef} from 'react';
import {careerRead} from '../../lib/career';
import {supabase} from '../../lib/supabase';
import {visibleAdminTasks,ADMIN_GROUPS} from '../../lib/adminNavigation';

export const Navigation=createContext(()=>{});
const paths={
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
 star:'M12 2l3 6.5 7 1-5 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5-5 7-1z',
 flag:'M4 22V3c6-4 10 4 16 0v11c-6 4-10-4-16 0',
 people:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-2c0-6 16-6 16 0v2M17 4q6 4 0 8m2 3q4 1 3 6',
 cash:'M3 6h18v12H3z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M6 12h.1 M18 12h.1',
 mail:'M3 5h18v14H3z M3 6l9 7 9-7',
 check:'M5 4h14v17H5z M9 3h6v3H9z M8 13l3 3 5-6',
 settings:'M3 6h5m4 0h9M3 12h12m4 0h2M3 18h3m4 0h11M8 4h4v4H8zM15 10h4v4h-4zM6 16h4v4H6z',
 calendar:'M3 5h18v16H3z M7 3v5m10-5v5M3 10h18M7 15h3m4 0h3',
 shield:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8 11l3 3 5-5',
 next:'M9 5l7 7-7 7'
};
export function Icon({name,fill=false}){return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill={fill?'currentColor':'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]||paths.grid}/></svg>}
const groups=ADMIN_GROUPS.slice(1);
const labels=['People','Racing','Finance','Media','Governance','Settings'];
const symbols=['people','flag','cash','mail','shield','settings'];
const icon=t=>({tracks:'calendar','race-reviews':'check',passwords:'shield',roles:'shield',contracts:'check',issues:'check'}[t.id]||symbols[groups.indexOf(t.group)]);
const aliases={record:'race recorder scoring dnf results', 'race-reviews':'approve pending results submissions publish',join:'sign up register applicants',funding:'salary budget money pending number requests',roster:'members gamertags driver numbers',numbers:'car number',settings:'restore export import',votes:'vote polls',tracks:'calendar race dates',media:'photo video'};
function Link({task,children,...props}){
 const navigate=useContext(Navigation);
 return <a {...props} href={task.path} onClick={e=>navigate(e,task)}>{children}</a>
}
export function Directory({access,compact,active,pins=[],toggle,department='',onDepartment}){
 const [query,search]=useState(''),[local,setLocal]=useState('');
 useEffect(()=>{if(department)search('')},[department]);const group=onDepartment?department:local;const setGroup=onDepartment||setLocal;
 const tools=visibleAdminTasks(access).filter(t=>t.id!=='home');
 const visible=groups.filter(g=>tools.some(t=>t.group===g));
 const words=query.toLowerCase().trim().split(/\s+/);
 const matches=tools.filter(t=>(!group||t.group===group)&&words.every(w=>[t.label,t.group,t.description,aliases[t.id],labels[groups.indexOf(t.group)]].join(' ').toLowerCase().includes(w)));
 const root=useRef(null);
 return <div ref={root} className={'brla-dir'+(compact?' compact':'')}>
  <label className="brla-find"><Icon name="search"/><input type="search" aria-label="Search admin tools" placeholder="Find a tool by name or task…" value={query} onChange={e=>{search(e.target.value);setGroup('')}} onKeyDown={e=>{if(e.key==='Enter'&&matches.length===1){e.preventDefault();root.current.querySelector('.brla-item a')?.click()}}}/></label>
  {visible.length>1&&!compact&&<div className="brla-filters">{['',...visible].map(g=><button type="button" key={g} aria-pressed={group===g} onClick={()=>{setGroup(g);search('')}}>{g?labels[groups.indexOf(g)]:'All tools'}</button>)}</div>}
  {!matches.length&&<p role="status">No matching tools. <button type="button" onClick={()=>{search('');setGroup('')}}>Clear search</button></p>}
  <div className="brla-groups">{visible.map(g=>{
   const list=matches.filter(t=>t.group===g);
   return !!list.length&&<section key={g}><h3><Icon name={symbols[groups.indexOf(g)]}/>{g}<small>{list.length}</small></h3>
   {list.map(t=><div className="brla-item" key={t.id}>
    <Link task={t} aria-current={t.id===active?'page':undefined}><strong>{t.label}</strong>{!compact&&<span>{t.description}</span>}</Link>
    {toggle&&<button type="button" aria-pressed={pins.includes(t.id)} aria-label={'Pin '+t.label} onClick={()=>toggle(t.id)}><Icon name="star" fill={pins.includes(t.id)}/></button>}
   </div>)}</section>
  })}</div>
 </div>
}
const defaults=['record','race-reviews','tracks','roster','funding','messages'];
export default function AdminHome(props){return <Dashboard key={props.access?.userId} {...props}/>}
function Dashboard({access,seasonName,pendingDrivers,unread,issues,tracks=[],history=[]}){
 const tasks=visibleAdminTasks(access).filter(t=>t.id!=='home');
 const find=id=>tasks.find(t=>t.id===id);
 const storage='brl:admin:pins:v1:'+access?.userId;
 const [pins,setPins]=useState(()=>{
  try{const saved=JSON.parse(localStorage.getItem(storage));if(Array.isArray(saved))return saved.filter(id=>typeof id==='string')}catch{}
  return defaults.filter(find).length?defaults:tasks.slice(0,3).map(t=>t.id);
 });
 const [warning,warn]=useState('');
 function toggle(id){
  const next=pins.includes(id)?pins.filter(x=>x!==id):[...pins,id];
  setPins(next);
  try{localStorage.setItem(storage,JSON.stringify(next));warn('')}catch{warn('Shortcuts are available for this visit only.')}
 }
 const [finance,setFinance]=useState(null),[error,setError]=useState(''),[pending,count]=useState(null);
 useEffect(()=>{let live=true;const refresh=()=>{if(access?.isSuperAdmin)careerRead().then(value=>{if(live){setFinance(value);setError('');}}).catch(e=>{if(live)setError(e.message);});};refresh();const timer=setInterval(refresh,20000);window.addEventListener('focus',refresh);window.addEventListener('brl:applications-changed',refresh);return()=>{live=false;clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('brl:applications-changed',refresh);};},[access?.userId,access?.isSuperAdmin]);
 const [passwords,setPasswords]=useState(null);
 const canReset=!!find('passwords');
 const review=!!find('race-reviews');
 useEffect(()=>{
  if(!review&&!canReset)return;
  let live=true;
  async function refresh(){
   if(document.hidden)return;
   if(canReset)supabase.rpc('brl_password_admin_queue').then(({data,error})=>{
    if(live)setPasswords(!error&&Array.isArray(data)?data.filter(r=>r.status==='revoking'||(r.status==='pending'&&new Date(r.expiresAt)>new Date())).length:null);
   },()=>{if(live)setPasswords(null)});
   if(!review)return;
   try{
    const res=await supabase.from('brl_race_submissions').select('id',{count:'exact',head:true}).eq('status','pending');
    if(live)count(res.error?null:res.count);
   }catch{if(live)count(null)}
  }
  const timer=setInterval(refresh,60000);refresh();window.addEventListener('focus',refresh);
  return ()=>{live=false;clearInterval(timer);window.removeEventListener('focus',refresh)}
 },[review,canReset]);
 const queues=[
  ['race-reviews','Race approvals',pending],
  ['join','Applications',access?.isSuperAdmin?(finance&&pendingDrivers!=null?pendingDrivers+(finance.members||[]).filter(m=>m.status==='applicant').length:null):pendingDrivers],
  ['funding','Number requests',finance?.leases?.filter(l=>l.status==='requested').length],
  ['funding','Loan requests',finance?.loans?.filter(l=>l.status==='pending').length],
  ['messages','Unread messages',unread],['issues','Open issues',issues],['passwords','Password resets',passwords]
 ].filter(([id])=>find(id));
 const shortcuts=pins.map(find).filter(Boolean);
 const [dept,department]=useState('');
 const [filterQueue,onlyPending]=useState(false);
 const [view,setView]=useState('overview');
 const [recents,remember]=useState([]);
 useEffect(()=>{
  function read(){try{const ids=JSON.parse(localStorage.getItem('brl:recent:'+access?.userId)||'[]');if(Array.isArray(ids))remember(ids)}catch{}}
  read();window.addEventListener('brl:recent-tool',read);return()=>window.removeEventListener('brl:recent-tool',read);
 },[access?.userId]);
 const recent=recents.map(find).filter(Boolean);
 const open=queues.filter(q=>q[2]>0);
 const queueRows=queues.filter(q=>!filterQueue||q[2]>0).sort((a,b)=>Number(b[2]>0)-Number(a[2]>0));
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date());
 const posted=new Set(history.filter(r=>r.status==='Posted').map(r=>r.raceName));
 const scheduled=tracks.filter(t=>t.date>=today&&!posted.has(t.name)).sort((a,b)=>a.date.localeCompare(b.date));
 const [slide,setSlide]=useState(0);
 const race=scheduled[slide]||scheduled[0];
 const day=t=>new Date(t.date.slice(0,10)+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
 const role=access?.isSuperAdmin?'Super Admin':access?.roles?.includes('full_admin')?'League Admin':access?.roles?.includes('race_recorder')?'Race Recorder':'League Staff';
 const pageRef=useRef(null);
 function switchView(next,g=''){
  setView(next);department(g);
  requestAnimationFrame(()=>{pageRef.current?.scrollIntoView({block:'start'});if(next==="tools"&&!g)pageRef.current?.querySelector('input')?.focus({preventScroll:true})});
 }
 const tab=(key,label,symbol,g='')=><button key={key+g} type="button" aria-pressed={view===key&&dept===g} onClick={()=>switchView(key,g)}><Icon name={symbol}/>{label}</button>
 return <main className="brla-home ops">
  <aside className="ops-rail">
   <div className="ops-role"><Icon name="shield"/><div><b>{role}</b><small>{seasonName||'League operations'}</small></div></div>
   <div className="ops-mainnav">{tab('overview','Overview','grid')}{tab('tools','All tools','search')}{queues.length>0&&tab('inbox','Inbox','mail')}</div>
   <div className="ops-depts"><small>Departments</small>{groups.map((g,i)=>tasks.some(t=>t.group===g)&&tab('tools',labels[i],symbols[i],g))}</div>
   {!!recent.length&&<div className="ops-railrecent"><small>Recently opened</small>{recent.map(t=><Link task={t} key={t.id}>{t.label}</Link>)}</div>}
  </aside>
  <div ref={pageRef} className="ops-body">
   <div className="ops-title"><div><small>{seasonName||'BRL'} &nbsp; / &nbsp; {role}</small><h1>{view==='tools'?'Tool directory':view==='inbox'?'Review inbox':'League operations'}</h1></div>
    {view==='overview'&&<button type="button" className="ops-find" onClick={()=>switchView('tools')}><Icon name="search"/>Find a tool</button>}</div>
   {view==='tools'?<>
    <p>Star a tool to keep it on your overview. Shortcuts are saved on this device.</p>
    <Directory access={access} pins={pins} toggle={toggle} department={dept} onDepartment={department}/>
   </>:<div className={'ops-board '+(view==='inbox'||!queues.length?'single':'')}>
    {view==='overview'&&<div className="ops-left">
     <section className="brla-hero">
      <div className="ops-heading"><small><i/>{race?(race.date===today?'Race day':slide?'Upcoming race':'Next race'):'Race operations'}</small>
      {scheduled.length>1&&<div className="ops-arrows">{[-1,1].map(n=><button type="button" key={n} aria-label={n<0?'Previous scheduled race':'Next scheduled race'} onClick={()=>setSlide((slide+scheduled.length+n)%scheduled.length)}><Icon name="next"/></button>)}</div>}</div>
      <h2>{race?.name.replace(/^Preseason - /i,'')||'Race control'}</h2>
      {race?<div className="ops-date"><Icon name="calendar"/>{day(race)}<span>{race.phase}</span>{!!race.stageCount&&<span>{race.stageCount} stages</span>}</div>:<div className="ops-date">{tracks.length?'No more scheduled races.':'Choose a workspace to get started.'}</div>}
      <div className="ops-action">{['record','tracks','support'].map(id=>find(id)&&((id!=='support'||!find('tracks'))&&<Link task={find(id)} key={id}>{id==='record'?'Race recorder':id==='tracks'?'Schedule':'Manufacturer support'}<Icon name="next"/></Link>))}</div>
     </section>
     <section className="ops-panel"><div className="ops-heading"><h2>Pinned tools</h2><button type="button" className="ops-link" onClick={()=>switchView('tools')}>Customize</button></div>
     <div className="brla-short">{shortcuts.map(t=><Link task={t} key={t.id}><Icon name={icon(t)}/><span>{t.label}</span><Icon name="next"/></Link>)}</div>
     {!shortcuts.length&&<p>Choose Customize to pin tools here.</p>}</section>
     {scheduled.length>1&&<section className="ops-panel"><div className="ops-heading"><h2>On the calendar</h2>{find('tracks')&&<Link task={find('tracks')}>Edit schedule</Link>}</div>
     {scheduled.slice(0,3).map((t,i)=><button type="button" className="ops-event" key={t.date+t.name} onClick={()=>{setSlide(i);pageRef.current?.scrollIntoView()}}><time>{day(t)}</time><strong>{t.name.replace(/^Preseason - /i,'')}</strong><span>{t.phase}</span><Icon name="next"/></button>)}</section>}
    </div>}
    {queues.length>0&&<div className="ops-right">
     <section className="ops-panel ops-inbox">
      <div className="ops-heading"><h2>Needs review</h2><b>{open.reduce((s,q)=>s+Number(q[2]),0)} pending</b></div>
      <div className="ops-segment">{[false,true].map(f=><button key={String(f)} type="button" aria-pressed={filterQueue===f} onClick={()=>onlyPending(f)}>{f?'Pending only':'All queues'}</button>)}</div>
      {queueRows.map(([id,label,n])=><Link key={label} task={find(id)} className="ops-queue"><Icon name={icon(find(id))}/><strong>{label}</strong><b className={n>0?'hot':''}>{n??'Open'}</b><Icon name="next"/></Link>)}
      {!queueRows.length&&<p>No reported pending items.</p>}
      {queues.some(q=>q[2]==null)&&<small>Some counts are unavailable. Check all queues for details.</small>}
      {error&&<small>Open Funding center to check requests.</small>}
     </section>
     <section className="ops-panel ops-recent"><h2>Recently opened</h2>{recent.length?recent.map(t=><Link key={t.id} task={t}>{t.label}<Icon name="next"/></Link>):<span>Tools you open will appear here.</span>}</section>
    </div>}
   </div>}
   {warning&&<p role="status">{warning}</p>}
  </div>
 </main>
}
