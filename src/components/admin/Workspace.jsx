import React,{useState,useRef,useEffect,useContext} from 'react';
import {Icon,Navigation} from './AdminHome';
import {visibleAdminTasks,ADMIN_GROUPS} from '../../lib/adminNavigation';
import './Workspace.css';

const icons=['grid','people','flag','cash','mail','shield','settings'];
const related={
 record:['race-reviews','tracks','race-history'], 'race-reviews':['record','race-history','appeals'],
 funding:['payment-audit','numbers','banking'],contracts:['market','funding','roster'],
 join:['roster','roles','passwords'],roster:['join','owners','add-driver'],
 media:['stories','winner','ticker'],interviews:['stories','media','messages'],
 votes:['messages','appeals','ticker'],settings:['season-start','tracks','challenge'],
 live:['broadcasts','record','tracks'],broadcasts:['live','media','messages']
};
function SectionPicker({area,task}){
 const [items,update]=useState([]);
 useEffect(()=>{
  const parent=area.current;
  let timer;
  function scan(){
   const found=[...parent.querySelectorAll('h2,h3,summary,legend,caption')].filter(el=>!el.closest('article h3,.brlw-roster')&&!el.closest('[hidden],dialog, [aria-hidden=true]')&&el.getClientRects().length);
   update(found.map(node=>({node,title:node.textContent.trim().replace(/\s+/g,' ').slice(0,80)})).filter(v=>v.title));
  }
  const observer=new MutationObserver(()=>{clearTimeout(timer);timer=setTimeout(scan,120)});
  observer.observe(parent,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['open','hidden']});
  scan();return()=>{observer.disconnect();clearTimeout(timer)};
 },[area,task]);
 if(items.length<2)return null;
 return <select aria-label="Jump to section" value="" onChange={e=>{
  const el=items[e.target.value]?.node;
  if(!el?.isConnected)return;
  if(el.tagName==='SUMMARY')el.parentElement.open=true;
  el.scrollIntoView({block:'start'});
  if(!el.hasAttribute('tabindex'))el.tabIndex=-1;
  el.focus({preventScroll:true});
 }}><option value="" disabled>Jump to section</option>{items.map((x,i)=><option key={i} value={i}>{x.title}</option>)}</select>
}
export default function Workspace({access,task,children,show}){
 const nav=useContext(Navigation);
 const area=useRef(null);
 const tasks=visibleAdminTasks(access).filter(t=>t.id!=='home');
 const group=task.group;
 const grouped=tasks.filter(t=>t.group===group);
 const others=[...new Set([...(related[task.id]||[]),...grouped.map(t=>t.id),'record','messages','roster'])].filter(id=>id!==task.id).map(id=>tasks.find(t=>t.id===id)).filter(Boolean).slice(0,3);
 const [wide,setWide]=useState(false);
 const link=t=><a key={t.id} href={t.path} aria-current={t.id===task.id?'page':undefined} onClick={e=>nav(e,t)}>{t.label}</a>;
 return <div className={'brlw'+(wide?' full':'')} data-tool={task.id} data-group={ADMIN_GROUPS.indexOf(group)}>
  <aside className="brlw-rail">
   <a href="/admin"><Icon name="grid"/>Overview</a>
   <small>Departments</small>
   {ADMIN_GROUPS.slice(1).map(g=>{
    const list=tasks.filter(t=>t.group===g);
    return list.length>0&&<details key={g+group} open={g===group}>
     <summary><Icon name={icons[ADMIN_GROUPS.indexOf(g)]}/>{g}</summary>
     {list.map(link)}
    </details>
   })}
  </aside>
  <div className="brlw-main">
   <div className="brlw-title">
    <div><a href="/admin">League operations</a><span> / {group}</span></div>
    <h1>{task.label}</h1><p>{task.description}</p>
   </div>
   <div className="brlw-actions">
    <button type="button" onClick={show}><Icon name="search"/>Switch tool</button>
    <SectionPicker area={area} task={task.id}/>
    <button className="brlw-width" type="button" aria-pressed={wide} onClick={()=>setWide(v=>!v)}>{wide?'Show sidebar':'Full width'}</button>
   </div>
   {others.length>0&&<div className="brlw-links">{others.map(link)}</div>}
   <div className="brlw-area" ref={area}>{children}</div>
   <div className="brlw-bottom"><a href="/admin">← Overview</a><button type="button" onClick={()=>window.scrollTo({top:0})}>Back to top ↑</button></div>
  </div>
 </div>
}
