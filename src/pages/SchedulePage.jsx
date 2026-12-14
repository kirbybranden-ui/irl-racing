import React,{useMemo,useState} from 'react';
import TrackGuide from '../components/TrackGuide';
import {getTrackOverview} from '../data/trackOverview';
import {buildScheduleView,filterSchedule} from '../utils/scheduleView';
import '../styles/schedule.css';
const statusLabels={next:'Next race',scheduled:'Scheduled',completed:'Results posted',date_pending:'Date to be announced',awaiting_results:'Awaiting results'};
const guideHref=event=>`/schedule?selected=${encodeURIComponent(event.name)}`;
function TrackPhoto({src,name,featured=false}){const [failed,setFailed]=useState(false);if(!src||failed)return null;return <img className={featured?'schedule-feature-photo':'schedule-track-photo'} src={src} alt={`${name} track`} loading="lazy" decoding="async" width={featured?480:144} height={featured?270:88} onError={()=>setFailed(true)}/>;}
function EventDate({event}){return <div className="schedule-date">{event.date?<time dateTime={event.date.iso} aria-label={event.date.full}><span>{event.date.month}</span><strong>{event.date.day}</strong><small>{event.date.year}</small></time>:<span className="schedule-date-tba">Date<br/>TBA</span>}</div>;}
export function ScheduleEventCard({event}){
 const overview=getTrackOverview(event.track),stages=event.track.stageCount??2;
 return <article className={`schedule-event schedule-event--${event.status}`} id={event.id} aria-label={`${event.name} — ${statusLabels[event.status]}`}>
  <EventDate event={event}/><div className="schedule-event-body"><div className="schedule-event-top"><span className="schedule-eyebrow">Event {String(event.index+1).padStart(2,'0')} · {event.phase}</span><span className={`schedule-status schedule-status--${event.status}`}>{statusLabels[event.status]}</span></div><h3>{event.name}</h3>{event.track.eventLabel&&<p className="schedule-event-label">{event.track.eventLabel}</p>}<div className="schedule-event-facts">{event.date&&<span>{event.date.weekday}</span>}{event.track.time&&<span>{event.track.time}</span>}<span>{stages} {Number(stages)===1?'stage':'stages'}</span>{overview.type&&<span>{overview.type}</span>}{overview.length&&<span>{overview.length}</span>}</div><a className="schedule-guide-link" href={guideHref(event)} aria-label={`Track guide and strategy for ${event.name}`}>Track guide &amp; strategy <span aria-hidden="true">→</span></a></div><TrackPhoto src={overview.imageUrl} name={event.name}/>
 </article>;
}
import useIsMobile from '../mobile/useIsMobile';
import '../styles/schedulePhone.css';
const filters=[
 ['all','All races','M3 5h18v16H3zM3 10h18M8 3v4m8-4v4'],
 ['upcoming','Upcoming','M5 22V3m0 1c6-6 9 5 15 0v10c-6 5-9-6-15 0'],
 ['completed','Posted','M4 4h16v16H4zM7 12l3 3 7-7'],
 ['awaiting_results','Awaiting','M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l4 2']
];
function PhoneSchedule({view,seasonName,status,setStatus,phase,setPhase,search,setSearch,filtered,reset}){
 const race=view.next,info=race&&getTrackOverview(race.track);
 const waiting=view.events.some(e=>e.status==='awaiting_results');
 const facts=e=>[e.track.time,e.track.stageCount===1?'1 stage':(e.track.stageCount??2)+' stages'].filter(Boolean);
 return <section className="sp-brl" aria-label="Season schedule">
  <header><h1>Schedule</h1><b>{seasonName}</b></header>
  <div className="sp-hero">
   {info?.imageUrl&&<TrackPhoto key={info.imageUrl} src={info.imageUrl} name={race.name} featured/>}
   {race?<><div className="sp-eyebrow">Next race · {race.phase}</div>
    <h2>{race.name}</h2>
    {race.track.eventLabel&&<p>{race.track.eventLabel}</p>}
    <time dateTime={race.date.iso}>{race.date.full}</time>
    <p>{[...facts(race),info?.type,info?.length].filter(Boolean).join(' · ')}</p>
    <a href={guideHref(race)}>Track guide &amp; strategy <span aria-hidden="true">›</span></a></>
    :<><div className="sp-eyebrow">Season overview</div><h2>{!view.events.length?'Schedule coming soon':view.events.some(e=>!e.date&&e.status==='date_pending')?'Race dates pending':waiting?'Awaiting results':'Season complete'}</h2></>}
   <div className="sp-totals">{[['Events',view.events.length],['Upcoming',view.upcoming],['Results posted',view.completed]].map(([label,n])=><div key={label}><b>{n}</b>{label}</div>)}</div>
  </div>
  {view.events.length>0&&<>
   <nav aria-label="Filter races by status">{filters.filter(([k])=>waiting||k!=='awaiting_results').map(([k,label,path])=><button type="button" key={k} aria-label={k==='completed'?'Results posted':k==='awaiting_results'?'Awaiting results':label} aria-pressed={status===k} onClick={()=>setStatus(k)}>
    <svg aria-hidden="true" viewBox="0 0 24 24" height="21" width="21" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={path}/></svg>{label}</button>)}</nav>
   <div className="sp-find"><input type="search" aria-label="Find an event" placeholder="Search tracks" value={search} onChange={e=>setSearch(e.target.value)}/>
    {view.phases.length>1&&<select aria-label="Season phase" value={phase} onChange={e=>setPhase(e.target.value)}><option value="all">All phases</option>{view.phases.map(v=><option key={v}>{v}</option>)}</select>}</div>
   <div className="sp-heading"><h2>Race calendar</h2><span role="status">{filtered.length} of {view.events.length}</span></div>
   {!filtered.length&&<div className="sp-empty">No matching events. <button type="button" onClick={reset}>Show all events</button></div>}
   {filtered.map(e=>{
    const track=getTrackOverview(e.track);
    return <a key={e.id} id={e.id} href={guideHref(e)} className={'sp-event sp-'+e.status}>
     <div className="sp-date">{e.date?<time dateTime={e.date.iso}><b>{e.date.month}</b><strong>{e.date.day}</strong>{e.date.weekday}</time>:'TBA'}</div>
     <div><small>{e.phase} · {String(e.index+1).padStart(2,'0')}</small>
     <h3>{e.name}</h3>{e.track.eventLabel&&<p>{e.track.eventLabel}</p>}
     <p>{[...facts(e),track.type,track.length].filter(Boolean).join(' · ')}</p>
     <b className="sp-status">{statusLabels[e.status]}</b>
     </div><span aria-hidden="true">›</span></a>
   })}
   <p>Tap a race for its track guide and strategy. Past races stay marked “Awaiting results” until results are posted.</p>
  </>}
 </section>
}

export function ScheduleCalendar({view,seasonName='',initialStatus='all'}){
 const [status,setStatus]=useState(initialStatus),[phase,setPhase]=useState('all'),[search,setSearch]=useState('');
 const filtered=filterSchedule(view.events,{status,phase,search}),next=view.next,overview=next?getTrackOverview(next.track):null;
 const reset=()=>{setStatus('all');setPhase('all');setSearch('');};
 const phone=useIsMobile();
 if(phone)return <PhoneSchedule {...{view,seasonName,status,setStatus,phase,setPhase,search,setSearch,filtered,reset}}/>;
 return <main className="league-schedule"><header className="schedule-header"><div><span className="schedule-eyebrow">Budweiser Racing League</span><h1>Season schedule</h1><p>{seasonName||'League calendar'} <span aria-hidden="true">/</span> Every event. One calendar.</p></div><dl className="schedule-totals" aria-label="Season overview"><div><dt>Events</dt><dd>{view.events.length}</dd></div><div><dt>Results posted</dt><dd>{view.completed}</dd></div><div><dt>Upcoming</dt><dd>{view.upcoming}</dd></div></dl></header>
 {next&&<section className="schedule-feature" aria-labelledby="schedule-next-title"><div className="schedule-feature-copy"><div className="schedule-feature-kicker"><span className="schedule-status schedule-status--next">Next race</span><span>Event {String(next.index+1).padStart(2,'0')} · {next.phase}</span></div><h2 id="schedule-next-title">{next.name}</h2>{next.track.eventLabel&&<p className="schedule-feature-label">{next.track.eventLabel}</p>}<p className="schedule-feature-date"><time dateTime={next.date.iso}>{next.date.full}</time>{next.track.time&&<> · {next.track.time}</>}</p><div className="schedule-feature-facts">{overview.type&&<span>{overview.type}</span>}{overview.length&&<span>{overview.length}</span>}<span>{next.track.stageCount??2} {Number(next.track.stageCount??2)===1?'stage':'stages'}</span></div><a className="schedule-feature-link" href={guideHref(next)}>Prepare for this race <span aria-hidden="true">→</span></a></div><TrackPhoto src={overview.imageUrl} name={next.name} featured/></section>}
 <section className="schedule-calendar" aria-labelledby="schedule-calendar-title"><div className="schedule-section-header"><div><h2 id="schedule-calendar-title">Race calendar</h2><p>Published dates, event status and track preparation.</p></div><p className="schedule-result-count" role="status" aria-live="polite">{filtered.length} of {view.events.length} {view.events.length===1?'event':'events'}</p></div>
 <div className="schedule-toolbar"><nav className="schedule-filter-tabs" aria-label="Filter races by status">{[['all','All events'],['upcoming','Upcoming'],['completed','Results posted'],...(view.events.some(e=>e.status==='awaiting_results')?[['awaiting_results','Awaiting results']]:[])].map(([value,label])=><button type="button" key={value} aria-pressed={status===value} onClick={()=>setStatus(value)}>{label}</button>)}</nav><div className="schedule-filter-fields"><label><span>Find an event</span><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Track or event name"/></label>{view.phases.length>1&&<label><span>Season phase</span><select value={phase} onChange={e=>setPhase(e.target.value)}><option value="all">All phases</option>{view.phases.map(value=><option key={value} value={value}>{value}</option>)}</select></label>}</div></div>
 <div className="schedule-events">{filtered.map(event=><ScheduleEventCard key={`${event.name}-${event.track.date||'tba'}-${event.index}`} event={event}/>)}{!view.events.length?<div className="schedule-empty"><h3>Schedule coming soon</h3><p>The league has not published any events yet.</p></div>:!filtered.length?<div className="schedule-empty"><h3>No matching events</h3><p>Try another track name, phase or status.</p><button type="button" onClick={reset}>Show all events</button></div>:null}</div>
 <p className="schedule-footnote">Dates and event details reflect the published league schedule. A past date is marked “Awaiting results” until a result is recorded.</p></section>
 </main>;
}
export default function SchedulePage({tracks=[],raceHistory=[],seasons=[],activeSeasonId=''}){
 const view=useMemo(()=>buildScheduleView(tracks,raceHistory),[tracks,raceHistory]);
 const selected=typeof window!=='undefined'?new URLSearchParams(window.location.search).get('selected'):'';
 const selectedTrack=(Array.isArray(tracks)?tracks:[]).find(t=>t&&(t.name||t.track)===selected);
 if(selectedTrack)return <TrackGuide track={selectedTrack} seasons={seasons} activeSeasonId={activeSeasonId}/>;
 const season=(Array.isArray(seasons)?seasons:[]).find(s=>s.id===activeSeasonId)||(Array.isArray(seasons)?seasons[0]:null);
 return <ScheduleCalendar view={view} seasonName={season?.name||''}/>;
}
