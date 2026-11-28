import React,{useEffect,useRef,useState} from 'react';
import useIsMobile from '../../mobile/useIsMobile';
import {ADMIN_GROUPS,visibleAdminTasks,adminTaskForLocation} from '../../lib/adminNavigation';
import {useLeagueAccess} from '../../lib/roleAccess';
import '../../styles/adminWorkspaces.css';
function MobileToolDirectory({ tasks, navigate }) {
  return ADMIN_GROUPS.map(group => {
    const tools = tasks.filter(task => task.group === group && task.id !== 'home');
    if (!tools.length) return null;
    return (
      <section className="admin-phone-group" key={group}>
        <h2>{group}</h2>
        <div>
          {tools.map(task => (
            <a href={task.path} key={task.id} onClick={event => navigate(event, task)}>
              <span><strong>{task.label}</strong><small>{task.description}</small></span>
              <span aria-hidden="true">›</span>
            </a>
          ))}
        </div>
      </section>
    );
  });
}

export default function AdminWorkspaceNav({access,children,home=false,embedded=false,currentTask,onNavigate}){
 const [search,setSearch]=useState(''),[menu,setMenu]=useState(false),[expanded,setExpanded]=useState({});
 const isMobile = useIsMobile(900);
 const toolSheet = useRef(null);
 const toolTrigger = useRef(null);
 useEffect(() => {
   const dialog = toolSheet.current;
   if (!isMobile || !dialog) return;
   if (menu && !dialog.open) dialog.showModal();
   if (!menu && dialog.open) dialog.close();
 }, [isMobile, menu]);
 const {error:connectionError}=useLeagueAccess();
 const tasks=visibleAdminTasks(access,search),active= currentTask||adminTaskForLocation(typeof window==='undefined'?'/admin':window.location.pathname,typeof window==='undefined'?'':window.location.search)?.id||'home';
 const navigate=(event,t)=>{if(onNavigate&&t.path.startsWith('/admin?task=')&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey&&event.button===0){event.preventDefault();onNavigate(t.id);}setMenu(false);};
 const activeTask = visibleAdminTasks(access).find(task => task.id === active);
 const activeGroup=activeTask?.group;
 const navigation=<><label className="admin-search">Find a tool<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search tools…"/></label><nav aria-label="Admin workspaces">{ADMIN_GROUPS.map(group=>{const rows=tasks.filter(t=>t.group===group);return rows.length?<section key={group}><button type="button" className="admin-department-toggle" aria-expanded={Boolean(search.trim())|| (expanded[group] ?? (group===activeGroup||group==='Overview'))} onClick={()=>setExpanded(prev=>({...prev,[group]:!(prev[group] ?? (group===activeGroup||group==='Overview'))}))}><span>{group}</span><span aria-hidden="true">{(Boolean(search.trim())||(expanded[group] ?? (group===activeGroup||group==='Overview')))?'−':'+'}</span></button>{(Boolean(search.trim())||(expanded[group] ?? (group===activeGroup||group==='Overview')))&&<div>{rows.map(t=><a key={t.id} href={t.path} aria-current={active===t.id?'page':undefined} onClick={e=>navigate(e,t)}>{t.label}</a>)}</div>}</section>:null;})}{!tasks.length&&<p role="status">No tools match your search.</p>}</nav></>;
 if(embedded)return <div className="admin-workspaces--embedded">{navigation}</div>;
 if (isMobile) return (
   <div className="admin-workspaces admin-phone">
     <header className="admin-phone-header">
       <div><a href="/admin">Admin Portal</a>{!home && <p>{activeTask?.label || 'Workspace'}</p>}</div>
       <button ref={toolTrigger} type="button" aria-haspopup="dialog" aria-expanded={menu} onClick={() => setMenu(true)}>Tools</button>
     </header>
     {connectionError && <div role="status" className="admin-connection">
       Connection interrupted. <button type="button" onClick={() => window.dispatchEvent(new Event('brl:retry-access'))}>Retry connection</button>
     </div>}
     <div className="admin-content" id="admin-workspace-content">
       {home ? <main className="admin-phone-home">
         <h1>Admin tools</h1>
         <label className="admin-search">Find a tool<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search tools…" /></label>
         <MobileToolDirectory tasks={tasks} navigate={navigate} />
         {!tasks.some(task => task.id !== 'home') && <p role="status">No tools match your search.</p>}
       </main> : children}
     </div>
     <dialog ref={toolSheet} className="admin-phone-sheet" aria-labelledby="admin-phone-sheet-title"
       onClose={() => { setMenu(false); toolTrigger.current?.focus(); }}
       onClick={event => { if (event.target === event.currentTarget) setMenu(false); }}>
       <div className="admin-phone-sheet-content">
         <header><h2 id="admin-phone-sheet-title">Admin tools</h2><button type="button" onClick={() => setMenu(false)}>Done</button></header>
         {navigation}
         <footer><a href="/standings">League home</a><a href="/career">My Career</a></footer>
       </div>
     </dialog>
   </div>
 );

 return <div className="admin-workspaces"><header className="admin-workspaces-header"><a className="admin-brand" href="/admin"><span>BRL / League operations</span><strong>Admin Portal</strong></a><div className="admin-header-actions"><a href="/standings">League home</a><a href="/career">My Career</a><button aria-expanded={menu} aria-controls="admin-tool-navigation" onClick={()=>setMenu(!menu)}>{menu?'Close tools':'Browse tools'}</button></div></header>
 {connectionError&&<div role="status" className="admin-connection">Connection interrupted. Your sign-in has not been cleared. Some tools may be temporarily unavailable. <button onClick={()=>window.dispatchEvent(new Event('brl:retry-access'))}>Retry connection</button></div>}
 <div className="admin-workspace-layout"><aside id="admin-tool-navigation" className={menu?'admin-sidebar is-open':'admin-sidebar'}>{navigation}</aside><div className="admin-content" id="admin-workspace-content"><div className="admin-breadcrumb"><a href="/admin">Admin Portal</a><span aria-hidden="true"> / </span><span>{tasks.find(t=>t.id===active)?.label||'Workspace'}</span></div>{home?<main><div className="admin-page-intro"><p className="admin-eyebrow">League operations</p><h1>Choose your workspace</h1><p>Your assigned roles determine which tools are available.</p></div><div className="admin-task-directory">{tasks.filter(t=>t.id!=='home').map(t=><a key={t.id} href={t.path}><strong>{t.label} →</strong><span>{t.description}</span></a>)}</div></main>:children}</div></div></div>;
}
