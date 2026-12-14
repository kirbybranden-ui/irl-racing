import React,{useState,useMemo} from "react";
import {driverCareerStats} from "../../lib/driverCareerStats";
import {money} from "../../lib/career";
import "./driverPhone.css";

const icons={
 overview:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
 stats:"M4 20v-7m8 7V4m8 16V9",
 money:"M20 8H4a2 2 0 0 1 0-4h13v4M2 6v12a2 2 0 0 0 2 2h16V8m0 4h-5v4h5",
 offers:"M5 2h10l4 4v16H5zM9 9h6M9 13h6M9 17h3",
 streams:"M2 6h13v12H2zM15 10l7-4v12l-7-4",
 more:"M3 6h18M3 12h18M3 18h18",
 requirements:"M4 5l2 2 3-4m3 3h8M4 12l2 2 3-4m3 3h8M4 19l2 2 3-4m3 3h8",
 requests:"M3 4h18v16H3zM3 5l9 8 9-8",
 teams:"M3 21V9l9-6 9 6v12H3zm4 0V11h10v10M7 15h10",
 arrow:"M9 5l7 7-7 7"
};
function Icon({name}){return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>}
const shortcuts=[["overview","Overview"],["stats","Stats"],["money","Money"],["streams","Streams"]];
export default function DriverPhone({data,seasons,activeSeasonId,leagueReady,theme,themeTeam,themed,tabs,currentTab,workspaceLinks,openContract,changeTab,logout}){
 const [expanded,setExpanded]=useState(false);
 const {me,contracts,balances,requests,obligations,payments}=data;
 const stats=useMemo(()=>driverCareerStats(seasons,activeSeasonId,me).current,[seasons,activeSeasonId,me]);
 const active=contracts.filter(c=>c.status==="active");
 const pending=contracts.filter(c=>["offered","partially_signed"].includes(c.status)&&new Date(c.expires_at)>new Date());
 const tasks=obligations.filter(o=>["upcoming","submitted","missed"].includes(o.status));
 const due=payments.filter(p=>p.status==="scheduled"&&Number(p.amount)>Number(p.paid||0));
 const late=due.filter(p=>new Date(p.due_at)<new Date());
 const cash=balances.find(b=>b.kind==="driver"&&String(b.subject)===String(me.driver_id));
 const num=me.driverNumber??stats?.driver?.number??active[0]?.terms?.number;
 const overview=currentTab==="overview";
 const go=k=>{setExpanded(false);changeTab(k)};
 const extra=tabs.filter(([k])=>!shortcuts.some(([v])=>v===k));
 const title=tabs.find(([k])=>k===currentTab)?.[1];
 const team=themeTeam?.name || stats?.driver?.team || active[0]?.terms?.teamName;
 const brand=themeTeam?.manufacturer || stats?.driver?.manufacturer || active[0]?.terms?.manufacturer;
 function row(k,label,info,click=()=>go(k),id=label){
   return <button type="button" className="dp-row" key={id} onClick={click}><Icon name={k}/><span><b>{label}</b><small>{info}</small></span><Icon name="arrow"/></button>
 }
 return <div className="dp">
  <header className="dp-top"><h1>My Career</h1><span>{stats?.season?.name}</span></header>
  {overview&&<section className="dp-pass" aria-label="Driver details">
    <div className="dp-driver"><div><small>{me.status} · Driver</small><h2>{me.gamertag}</h2></div>{num!=null&&num!==""&&<strong>#{num}</strong>}</div>
    <div className="dp-team">{themed&&theme.logoUrl&&<img src={theme.logoUrl} alt=""/>}{[team,brand].filter(Boolean).join(" · ")|| (leagueReady?"No active race seat yet":"Loading team…")}</div>
    <div className="dp-metrics">{[["Position",stats?.rank?"P"+stats.rank:"—"],["Points",stats?.points??"—"],["Wins",stats?.wins??"—"],["Top 5",stats?.top5??"—"]].map(([k,v])=><div key={k}><b>{leagueReady?v:"…"}</b><small>{k}</small></div>)}</div>
  </section>}
  <nav aria-label="Career sections">
    <div className="dp-tabs">{shortcuts.map(([k,label])=><button key={k} aria-label={tabs.find(([key])=>key===k)?.[1]} aria-current={currentTab===k?"page":undefined} onClick={()=>go(k)}><Icon name={k}/>{label}</button>)}
    <button aria-expanded={expanded} aria-controls="dp-extra" onClick={()=>setExpanded(!expanded)}><Icon name="more"/>Menu</button></div>
    <div id="dp-extra" hidden={!expanded}>{extra.map(([k,label])=><button key={k} aria-current={currentTab===k?"page":undefined} onClick={()=>go(k)}>{label}</button>)}
    {workspaceLinks}<a href="/standings">League home</a><button onClick={logout}>Log out</button></div>
  </nav>
  {!overview&&extra.some(([k])=>k===currentTab)&&<h2 className="dp-title">{title}</h2>}
  {overview&&<>
   {!expanded&&workspaceLinks}
   {late.length>0&&<p role="status">{late.length} overdue payment(s). Contact your owner.</p>}
   {pending.map(c=>row("offers",c.driver_signature?"Waiting for owner signature":"Review offer",c.terms.teamName+" · "+money(c.terms.salary),()=>openContract(c.id),c.id))}
   <div className="dp-top"><h2>My money</h2><button onClick={()=>go("money")}>Payment schedule ›</button></div>
   <button className="dp-amount" onClick={()=>go("money")}><small>Personal cash</small><b>{cash?money(cash.balance):"Not opened yet"}</b>
   <span>Gross paid <b>{money(payments.reduce((s,p)=>s+Number(p.paid||0),0))}</b></span><span>Scheduled <b>{money(due.reduce((s,p)=>s+Number(p.amount)-Number(p.paid||0),0))}</b></span></button>
   <div className="dp-top"><h2>Driver tools</h2></div>
   <div className="dp-list">
    {row("offers","My contracts",active.length+" active · "+pending.length+" pending")}
    {active.map(c=>row("offers","Read signed contract",c.terms.teamName+" · "+money(c.terms.salary)+" base",()=>openContract(c.id),c.id))}
    {row("requirements","My requirements",tasks.length+" to track · "+tasks.filter(o=>o.status==="missed").length+" missed")}
    {row("requests","My seat requests",requests.filter(r=>r.status==="pending").length+" pending · "+requests.filter(r=>r.status==="approved").length+" approved")}
    {row("teams","Shop teams","Browse teams and request a seat")}
    {row("streams","My streams","Manage public channel links")}
   </div>
   {num!=null&&num!==""&&<a className="dp-profile" href={"/driver/"+encodeURIComponent(num)}>Public driver profile ›</a>}
  </>}
 </div>
}
