import React,{useEffect,useRef,useState} from 'react';
import useIsMobile from '../../mobile/useIsMobile';
import {visibleAdminTasks,adminTaskForLocation} from '../../lib/adminNavigation';
import {useLeagueAccess} from '../../lib/roleAccess';
import logo from '../../assets/logo1.png';
import '../../styles/adminWorkspaces.css';
import AdminHome,{Directory,Icon,Navigation} from './AdminHome';
import './Portal.css';
import Workspace from './Workspace';

export default function AdminWorkspaceNav({access,children,home=false,embedded=false,currentTask,onNavigate}){
 const mobile=useIsMobile(900);
 const sheet=useRef(null);
 const [open,setOpen]=useState(false);
 const {error}=useLeagueAccess();
 const id=currentTask||adminTaskForLocation(window.location.pathname,window.location.search)?.id||'home';
 const active=visibleAdminTasks(access).find(t=>t.id===id);
 const extra=window.location.pathname==='/admin/arca-car-gallery'?{...visibleAdminTasks(access).find(t=>t.id==='gallery'),label:'ARCA car gallery',id:'arca-gallery'}:null;
 const inner=!home&&((id!=='home'&&active)||extra);
 function close(){sheet.current?.close();setOpen(false)}
 function show(){sheet.current?.showModal();setOpen(true)}
 useEffect(()=>{
  function shortcut(e){
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&sheet.current){
    if(document.querySelector('dialog[open]')&&!sheet.current.open)return;
    e.preventDefault();if(sheet.current.open)close();else show();
   }
  }
  document.addEventListener('keydown',shortcut);
  return ()=>document.removeEventListener('keydown',shortcut);
 },[]);
 useEffect(()=>{if(open)sheet.current?.querySelector('input')?.focus()},[open]);
 function takeRecent(task){try{const k="brl:recent:"+access?.userId;const old=JSON.parse(localStorage.getItem(k)||"[]");localStorage.setItem(k,JSON.stringify([task.id,...old.filter(v=>v!==task.id)].slice(0,4)));return true}catch{return false}}
 function navigate(e,task){
  if(task.id===id&&e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();close();return}
  if(e.metaKey||e.altKey||e.ctrlKey||e.shiftKey||e.button!==0)return;
  if(takeRecent(task))window.dispatchEvent(new Event('brl:recent-tool'));
  close();
  if(onNavigate&&task.path.startsWith('/admin?task=')){e.preventDefault();onNavigate(task.id)}
 }
 if(embedded)return <Navigation.Provider value={navigate}><Directory access={access} active={id}/></Navigation.Provider>;
 return <Navigation.Provider value={navigate}>
  <div className={'admin-workspaces brla-shell'+(mobile?' admin-phone':'')}>
   <header className="brla-bar">
    <div>
     <a className="brla-brand" href="/admin"><img src={logo} alt="BRL"/><span>Admin Portal</span></a>
     <a className="brla-away" href="/standings">Standings</a>
     <a className="brla-away" href="/career">My Career</a>
     <button className="brla-launch" type="button" aria-expanded={open} aria-haspopup="dialog" onClick={show}><Icon name="grid"/>Tools <kbd>Ctrl K</kbd></button>
    </div>
   </header>
   {error&&<div role="status" className="admin-connection">Connection interrupted. <button type="button" onClick={()=>window.dispatchEvent(new Event('brl:retry-access'))}>Retry connection</button></div>}
   <div className="admin-content" id="admin-workspace-content">
    {home?<AdminHome access={access} key={access?.userId}/>:inner?<Workspace access={access} task={inner} show={show}>{children}</Workspace>:children}
   </div>
   <dialog ref={sheet} aria-label="Switch admin tool" className="brla-sheet" onClose={e=>{if(!e.currentTarget.open)setOpen(false)}} onClick={e=>{if(e.target===sheet.current)close()}}>
    <div>
     <div className="brla-row"><strong>Switch tools</strong><button type="button" onClick={close}>Close</button></div>
     <div className="brla-out"><a href="/admin">Overview</a><a href="/standings">Standings</a><a href="/career">My Career</a></div>
     {open&&<Directory compact access={access} active={id}/>}
    </div>
   </dialog>
  </div>
 </Navigation.Provider>
}
