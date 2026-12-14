import React,{useState,useMemo,useEffect,useRef} from 'react';
import {supabase} from '../lib/supabase';
import {emptyRow,finalizeDraft,chooseRace,seasonId} from '../utils/raceDraft.mjs';
import {scoreEntry} from '../utils/season2RaceScoring.mjs';
import './Season2RaceDraft.css';

const labels={finished:'Present',absent:'Absent',dnf:'DNF',did_not_start:'DNS'};
const steps=['Field','Stages','Finish','Review'];
const starter=r=>['finished','dnf'].includes(r.status);
const fields=['finishPos','stage1Pos','stage2Pos','stage3Pos'];
function updateStatus(r,status){
 const next={...r,status,penaltyPoints:0};
 if(!starter(next))fields.forEach(f=>next[f]='');
 if(status!=='finished')next.fastestLap=false;
 if(status==='absent')next.pole=false;
 return next;
}
function restore(key,eligible,rosterKey,track){
 const base={rows:eligible.map(emptyRow),stages:Number(track.stageCount)||2,notice:''};
 try{
  const saved=JSON.parse(localStorage.getItem(key)||localStorage.getItem(key.replace('draft-v2','draft-v1')));
  if(!saved)return base;
  if(saved.rosterKey!==rosterKey||saved.race!==track.name||!Array.isArray(saved.rows))return {...base,notice:'Roster changed. Check the new starting list.'};
  const rows=base.rows.map(fresh=>{
   const old=saved.rows.find(r=>String(r.driverId)===fresh.driverId);
   if(!old)return fresh;
   const row={...fresh,pole:!!old.pole,fastestLap:!!old.fastestLap};
   fields.forEach(f=>row[f]=old[f]??'');
   return updateStatus(row,Object.hasOwn(labels,old.status)?old.status:'finished');
  });
  return {rows,stages:[1,2,3].includes(saved.stages)?saved.stages:base.stages,notice:'Draft restored. Check attendance before submitting.'};
 }catch{return {...base,notice:'Could not restore the draft. Check this roster before continuing.'}}
}
export default function Season2RaceDraft({drivers=[],tracks=[],raceHistory=[],activeSeasonId,access,onPublish}){
 const owner=access?.userId==='820c1b04-a87d-4c0e-a834-d172bc1d9f68';
 const [verified,verify]=useState(null);
 const [published,announce]=useState('');
 useEffect(()=>{
  let live=true;
  verify(null);
  if(owner)supabase.rpc('brl_is_super_admin').then(({data,error})=>{
   if(live)verify(!error&&data===true);
  }).catch(()=>{if(live)verify(false)});
  return ()=>{live=false};
 },[owner,access?.userId]);
 const checking=owner&&verified===null;
 const direct=owner&&verified===true&&typeof onPublish==='function';
 const eligible=useMemo(()=>drivers.filter(d=>!d.retired&&!d.isSubstitute&&!d.partTime&&!d.isPartTime&&!d.isGuest),[drivers]);
 const available=tracks.filter(t=>!raceHistory.some(r=>r.raceName===t.name));
 const [chosen,choose]=useState('');
 const race=chosen||chooseRace(tracks,raceHistory);
 const track=available.find(t=>t.name===race);
 const rosterKey=JSON.stringify(eligible.map(d=>[String(d.id),d.number,d.team,d.manufacturer]).sort());
 if(activeSeasonId!==seasonId||!access?.userId)return <p>Sign in to record Season 2.</p>;
 const storageKey='brl-race-draft-v2:'+access.userId+':'+activeSeasonId+':'+race;
 return <main className="rr2">
  {published&&<p className="rr-ok" role="status">{published} published. Standings updated.</p>}
  <header><div><small>BRL / SEASON 2</small><h1>Race Recorder</h1></div>
  <label>Scheduled race<select value={track?race:''} onChange={e=>choose(e.target.value)}><option value="" disabled>Choose a race</option>{available.map(t=><option key={t.name}>{t.name}</option>)}</select></label></header>
  {!track?<p>{!available.length?'No unpublished races available.':chosen?'This race is no longer available. Choose another race.':'Choose a scheduled race to begin.'}</p>:
   <Recorder key={storageKey+rosterKey} {...{storageKey,rosterKey,track,eligible,access,direct,checking,onPublish,announce}}/>}
 </main>
}
function Recorder({storageKey,rosterKey,track,eligible,access,direct,checking,onPublish,announce}){
 const [draft,setDraft]=useState(()=>restore(storageKey,eligible,rosterKey,track));
 const {rows,stages}=draft;
 const [step,setStep]=useState(0),[query,search]=useState(''),[team,filter]=useState(''),[sort,order]=useState('number'),[desc,reverse]=useState(false);
 const [saved,save]=useState(false),[busy,lock]=useState(false),[sent,send]=useState(false),[error,fail]=useState('');
 const nav=useRef(null),guard=useRef(false);
 const race=track.name;
 useEffect(()=>{
  try{localStorage.setItem(storageKey,JSON.stringify({rosterKey,race,stages,rows}));save(true)}catch{save(false)}
 },[storageKey,rosterKey,race,rows,stages]);
 const byId=new Map(eligible.map(d=>[String(d.id),d]));
 const starters=rows.filter(starter);
 const counts=Object.keys(labels).map(k=>rows.filter(r=>r.status===k).length);
 const used=f=>rows.map(r=>Number(r[f])).filter(Boolean);
 const missing=Array.from({length:starters.length},(_,i)=>i+1).filter(i=>!used('finishPos').includes(i));
 const duplicate=(r,f)=>!!Number(r[f])&&used(f).filter(n=>n===Number(r[f])).length>1;
 const invalid=(r,f)=>duplicate(r,f)||(r[f]!==''&&(!Number.isInteger(+r[f])||+r[f]<1||+r[f]>(f==='finishPos'?starters.length:40)));
 const stageFields=fields.slice(1,stages+1);
 const issues=[];
 stageFields.forEach((f,i)=>{
  const seen=new Set();
  for(const r of starters){
   if(!invalid(r,f))continue;
   const n=Number(r[f]), bad=!Number.isInteger(n)||n<1||n>40;
   if(!bad&&seen.has(n))continue;
   seen.add(n);
   const affected=bad?[r]:starters.filter(x=>+x[f]===n);
   const names=affected.map(x=>{const d=byId.get(x.driverId);return '#'+d.number+' '+d.name}).join(', ');
   issues.push({id:'rr-'+f+'-'+r.driverId,message:'Stage '+(i+1)+' · '+(bad?names+' entered '+r[f]+'. Use 1–40 or leave blank.':'P'+n+' is shared by '+names+'. Give each place to one driver.')});
  }
 });
 const invalidStages=issues.length>0;
 function jumpToStage(id){
  setStep(1);search('');filter('');
  requestAnimationFrame(()=>{const el=document.getElementById(id);el?.focus({preventScroll:true});el?.scrollIntoView({block:'center'})});
 }
 const points=r=>{try{return starter(r)&&!r.finishPos?null:scoreEntry(r,stages).totalRacePoints}catch{return null}};
 let results,problem='';
 try{results=finalizeDraft(rows,eligible.map(d=>d.id),stages)}catch(e){problem=invalidStages?issues[0].message:missing.length?'Check finish positions. Missing P'+missing.join(', P')+'.':e.message}
 function go(i){
  setStep(i);fail('');search('');filter('');order(i===3?'finishPos':'number');reverse(false);
  requestAnimationFrame(()=>nav.current?.scrollIntoView({block:'start'}));
 }
 function edit(id,k,v){
  if(sent||busy)return;
  fail('');
  setDraft(old=>({...old,notice:'',rows:old.rows.map(r=>{
   if(id!==r.driverId)return v&&['pole','fastestLap'].includes(k)?{...r,[k]:false}:r;
   return k==='status'?updateStatus(r,v):{...r,[k]:v};
  })}));
 }
 function changeStages(n){
  if(n<stages&&!confirm('Clear results for removed stages?'))return;
  setDraft(old=>({...old,stages:n,rows:old.rows.map(r=>({...r,...(n<3?{stage3Pos:''}:{}),...(n<2?{stage2Pos:''}:{})}))}));
  order('number');
 }
 async function submit(){
  if(checking||guard.current||sent||!results||step!==3)return;
  if(!confirm((direct?'Publish '+race+' now and update standings? ':'Submit '+race+' for admin approval? ')+starters.length+' starters including '+counts[2]+' DNF. '+counts[1]+' absent, '+counts[3]+' DNS.'))return;
  guard.current=true;lock(true);fail('');
  try{
   if(direct){
    const check=await supabase.rpc('brl_is_super_admin');
    if(check.error||check.data!==true)throw Error('Could not verify super admin. Reload and try again.');
   }
   const request=supabase.from('brl_race_submissions').insert({season_id:seasonId,race_name:race,submitted_by:access.userId,entries:results.map(r=>{
    const d=byId.get(r.driverId);
    return {...r,recorderVersion:2,stageCount:stages,driverName:d.name,number:d.number,team:d.team,manufacturer:d.manufacturer};
   })});
   const {data,error}=await (direct?request.select('id,season_id,submitted_by,status').single():request);
   if(error)throw error;
   send(true);window.scrollTo(0,0);
   if(direct){
    try{
     if(!data?.id||data.submitted_by!==access.userId||data.status!=='pending'||data.season_id!==seasonId)
      throw Error('Unexpected submission details.');
     await onPublish(data);
     announce(race);
     send('published');
    }catch(e){
     send('check');
     fail('Submission saved. Check Race Operations and the approval queue before trying again. '+e.message);
    }
   }
  }catch(e){fail(e.message)}finally{lock(false);guard.current=false}
 }
 const value=r=>sort==='points'?points(r):sort==='number'?Number(byId.get(r.driverId).number):['team','name'].includes(sort)?byId.get(r.driverId)[sort]:r[sort]?Number(r[sort]):null;
 const shown=rows.filter(r=>{
  const d=byId.get(r.driverId);
  return step===3||((!team||team===d.team)&&(d.name+' #'+d.number).toLowerCase().includes(query.toLowerCase().trim()));
 }).sort((a,b)=>{
  const x=value(a),y=value(b);
  if(x==null||y==null)return Number(x==null)-Number(y==null);
  return (desc?-1:1)*String(x).localeCompare(String(y),undefined,{numeric:true,sensitivity:'base'});
 });
 const toggle=(r,k,title,disabled)=><label className="rr-toggle"><input type="checkbox" disabled={disabled} checked={r[k]} onChange={e=>edit(r.driverId,k,e.target.checked)}/>{title}</label>;
 const pos=(r,f,title)=><label key={f}>{title}<input id={'rr-'+f+'-'+r.driverId} aria-label={title+' for '+byId.get(r.driverId).name} type="number" inputMode="numeric" min="1" max={f==='finishPos'?starters.length:40} placeholder="—" aria-invalid={invalid(r,f)} value={r[f]} onChange={e=>edit(r.driverId,f,e.target.value)}/></label>;
 return <>
  <section className="rr-hero">
   <div><small>{track.phase||'CUP SERIES'} · {track.date||'Date pending'}</small><h2>{race}</h2></div>
   <div className="rr-count">{Object.values(labels).map((label,i)=><div key={label}><b>{counts[i]}</b>{label}</div>)}</div>
  </section>
  {sent==='check'&&<p role="alert">{error}</p>}
  {sent===true&&!direct&&<p role="status" className="rr-ok">Submitted for full admin approval. Standings update after approval.</p>}
  <nav ref={nav} aria-label="Race entry steps">{steps.map((s,i)=><button key={s} disabled={busy||sent} aria-current={step===i?'step':undefined} onClick={()=>go(i)}><b>{i+1}</b>{s}</button>)}</nav>
  <section className="rr-panel">
   <div className="rr-line"><h2>{['Check the field','Qualifying & stages','Classify the field','Review results'][step]}</h2><small role="status">{saved?'Saved on device':'Draft not saved'}</small></div>
   <p>{['Everyone starts present. Tap only the exceptions. DNS means the driver did not start.','Choose one pole winner and record every stage position from 1–40 for interviews. Only the top 10 earn stage points.','Enter a position for every starter, including DNFs. Only finishers can earn fastest lap.',direct?'Publishing updates standings immediately. Check the full field first.':'Check the full field before submitting for admin approval.'][step]}</p>
   {draft.notice&&<p>{draft.notice}</p>}
   {step===1&&<label>Scoring stages <select aria-label="Scoring stages" value={stages} onChange={e=>changeStages(+e.target.value)}>{[1,2,3].map(n=><option key={n}>{n}</option>)}</select></label>}
   {step!==3&&<div className="rr-filters">
    <input type="search" aria-label="Search driver or number" placeholder="Driver or car #" value={query} onChange={e=>search(e.target.value)}/>
    <select aria-label="Team" value={team} onChange={e=>filter(e.target.value)}><option value="">All teams</option>{[...new Set(eligible.map(d=>d.team).filter(Boolean))].sort().map(t=><option key={t}>{t}</option>)}</select>
    <select aria-label="Sort by" value={sort} onChange={e=>order(e.target.value)}>{[['number','Car number'],['name','Name'],['team','Team'],['finishPos','Finish'],...stageFields.map((f,i)=>[f,'Stage '+(i+1)]),['points','Points']].map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
    <button onClick={()=>reverse(!desc)}>{desc?'↓ Descending':'↑ Ascending'}</button>
   </div>}
   <div className="rr-line"><b>{shown.length} of {rows.length} drivers</b>{step!==3&&(team||query)?<button onClick={()=>{filter('');search('')}}>Clear filters</button>:<span>{step>=2?starters.length-missing.length+' / '+starters.length+' placed':stages+' stages'}</span>}</div>
   {step>=1&&invalidStages&&<div className="rr-errors" role="alert"><strong>Select a stage issue to edit it</strong>{issues.map(issue=><button type="button" key={issue.id} onClick={()=>jumpToStage(issue.id)}>{issue.message}</button>)}</div>}
   {step>=2&&problem&&!invalidStages&&<div role="alert">{problem}</div>}
   {step===3&&problem&&!invalidStages&&<button onClick={()=>go(2)}>Fix entries</button>}
   {shown.map(r=>{
    const d=byId.get(r.driverId),start=starter(r);
    return <article key={r.driverId} aria-label={d.name}>
     <div className="rr-driver"><b>#{d.number}</b><div><strong>{d.name}</strong><small>{d.team}{' · '+(step===3&&r.status==='finished'?'Finished':labels[r.status])}</small></div></div>
     {step===0?<div className="rr-choices">{Object.entries(labels).map(([k,l])=><button key={k} type="button" aria-pressed={r.status===k} data-choice={k} onClick={()=>edit(r.driverId,'status',k)}>{l}</button>)}</div>:
      step===1?<div className="rr-fields">{toggle(r,'pole','Pole',r.status==='absent')}{start&&stageFields.map((f,i)=>pos(r,f,'Stage '+(i+1)))}</div>:
      step===2&&start?<div className="rr-fields">{pos(r,'finishPos','Finish')}{!r.finishPos&&missing.length>0&&<button onClick={()=>edit(r.driverId,'finishPos',String(missing[0]))}>Set P{missing[0]}</button>}{toggle(r,'fastestLap','Fast lap',r.status!=='finished')}</div>:
      <div className="rr-summary">{[start?'P'+(r.finishPos||'?'):labels[r.status],r.pole&&'Pole',...stageFields.map((f,i)=>r[f]&&'S'+(i+1)+' P'+r[f]),r.fastestLap&&'Fast lap'].filter(Boolean).join(' · ')}</div>}
     {step>=2&&<strong className="rr-pts">{points(r)??'—'} pts</strong>}
    </article>
   })}
   {!shown.length&&<p>No matching drivers.</p>}
  </section>
  <p>DNF is the only penalty. It removes finish points and fastest lap eligibility. Earned pole and stage points stay.</p>
  {error&&!sent&&<p role="alert">{error}</p>}
  {!sent&&<footer>{step>0&&<button disabled={busy} onClick={()=>go(step-1)}>Back</button>}
   {step<3?<button onClick={()=>go(step+1)}>Next · {steps[step+1]} →</button>:<button disabled={!!problem||busy||checking} onClick={submit}>{checking?'Checking access…':direct?(busy?'Publishing…':'Publish results'):busy?'Submitting…':'Submit for approval'}</button>}
  </footer>}
 </>;
}
