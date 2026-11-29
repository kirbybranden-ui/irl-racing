import React, {useCallback, useEffect, useRef, useState} from "react";
import {supabase} from "../../lib/supabase";
import {money} from "../../lib/career";
import TeamCostBreakdown, {CostTable} from "./TeamCostBreakdown";
import {LoanApproval} from "./TeamFunding";
import LeagueBudgetAdmin from "../admin/LeagueBudgetAdmin";
import "../../styles/fundingConsole.css";

const fundingViews = [
 ["teams", "Teams"],
 ["treasury", "Treasury"],
 ["activity", "Activity"],
 ["policies", "Policies"],
];

function FundingMetric({ label, value }) {
 return <div><span>{label}</span><strong>{value}</strong></div>;
}

export default function PayrollFunding({data,busy,run,children}) {
 const [view, setView] = useState("teams");
 const [consoleData,setConsoleData]=useState(null),[teamId,setTeamId]=useState(""),[quote,setQuote]=useState(null),[error,setError]=useState(""),[working,setWorking]=useState(false),[notice,setNotice]=useState(""),[setup,setSetup]=useState(null),[historyFilter,setHistoryFilter]=useState("team");
 const generation=useRef(0),locked=busy||working;
 const load=useCallback(async()=>{const {data:value,error:problem}=await supabase.rpc("brl_funding_console_read");if(problem)throw problem;return value;},[]);
 useEffect(()=>{let live=true;const refresh=()=>load().then(value=>{if(live){setConsoleData(value);setError("");}}).catch(e=>{if(live)setError(e.message);});refresh();window.addEventListener("focus",refresh);return()=>{live=false;window.removeEventListener("focus",refresh);};},[load,data]);
 const teams=consoleData?.teams||[],team=teams.find(t=>t.id===teamId)||teams[0],selectedId=team?.id||"";
 useEffect(()=>{setSetup(null);setQuote(null);setHistoryFilter("team");},[selectedId]);
 useEffect(()=>{
  const request=++generation.current;if(!team)return;setQuote(null);
  if(!setup)return;
  supabase.rpc("brl_team_finance_quote",{payload:{teamId:team.id,...setup,priorAllocation:0}}).then(({data:q,error:e})=>{if(request!==generation.current)return;if(e)setError(e.message);else{setQuote({ team, setup, value:q });setError("");}}).catch(e=>{if(request===generation.current)setError(e.message);});
 },[team,setup]);
 async function save(action,payload,label){if(locked)return;setWorking(true);setError("");setNotice("");try{const result=await run(action,payload);if(!result)return;const next=await load();setConsoleData(next);setSetup(null);setNotice(label);}catch(e){setError(e.message);}finally{setWorking(false);}}
 const treasury=Number(consoleData?.treasury||0),q=setup?(quote?.team===team&&quote?.setup===setup?quote.value:null):team?.quote,recorded=Number(team?.recordedAllocation||0),receipts=Number(team?.openingReceipts||0),mismatch=recorded>receipts,emptyLedger=Number(team?.ledgerEntries)===0;
 const shortfall=q&&Number(q.cashAfter)<Number(q.protectedRemaining),transfer=Number(q?.newCredit||0),needTreasury=transfer>treasury;
 const pending=(data.leases||[]).filter(l=>l.team_id===selectedId&&l.status==="requested"&&l.terms?.workflow==="owner-request-v1");
 const history=(consoleData?.history||[]).filter(x=>historyFilter==="all"||(historyFilter==="treasury"?x.kind==="treasury":x.kind==="team"&&x.subject===team?.code));
 const controls=setup||{ownerDrives:q?.ownerDrives??true,franchiseSeats:q?.franchiseSeats??(team?.capacity===4?1:0),classification:q?.classification||"new"};
 const pendingTotal=teams.reduce((sum,t)=>sum+Number(t.quote.newCredit||0),0);
 return <section className="funding-console" aria-label="League funding center">
  <header className="funding-heading">
   <h2>Funding Center</h2>
   <button type="button" disabled={locked} onClick={async()=>{
    setWorking(true);
    try {setConsoleData(await load());setError("");}
    catch(e){setError(e.message);}
    finally{setWorking(false);}
   }}>Refresh</button>
  </header>
  {error&&<p role="alert" className="career-error">{error}</p>}{notice&&<p role="status" className="career-status">{notice}</p>}
  {!consoleData?<p role="status">{error?"Funding records unavailable. Use Refresh to try again.":"Loading funding records…"}</p>:<>
   <div className="funding-totals funding-overview">
    <FundingMetric label="Treasury cash" value={money(treasury)}/>
    <FundingMetric label="Opening funds to transfer" value={money(pendingTotal)}/>
    <FundingMetric label="Pending number requests" value={(data.leases||[]).filter(l=>l.status==="requested").length}/>
   </div>
   <nav className="funding-views" aria-label="Funding Center sections">
    {fundingViews.map(([value,label])=><button type="button" key={value} aria-pressed={view===value} onClick={()=>setView(value)}>{label}</button>)}
   </nav>
   <section className="funding-treasury funding-panel" hidden={view!=="treasury"}>
    <h3>Season treasury</h3>
    <p>The approved season capital target is $45M. Checking this target credits only the unfunded remainder of recorded season capital.</p>
    <button disabled={locked} onClick={()=>save("fund_treasury",{},"Season capital checked. Only the unfunded remainder was added.")}>Check &amp; fund the $45M season target</button>
    <details className="funding-details"><summary>League spending allowances and commitments</summary><LeagueBudgetAdmin activeSeasonId={consoleData.season}/></details>
   </section>
   <div hidden={view!=="teams"}>
   {!team?<p>No approved current-season teams yet.</p>:<section className="funding-team-detail funding-panel">
    <div className="funding-team-header">
     <label>Current-season team
      <select disabled={locked} value={selectedId} onChange={event=>{
       generation.current += 1;
       setSetup(null);
       setQuote(null);
       setTeamId(event.target.value);
      }}>
       {teams.map(t=>{
        const status=Number(t.recordedAllocation)>Number(t.openingReceipts)?"Review allocation":t.quote.released?"Funding released":"Funding needed";
        return <option key={t.id} value={t.id}>{t.name} · {status}</option>;
       })}
      </select>
     </label>
     <span className="funding-team-status" data-attention={mismatch||!team.quote.released}>
      {mismatch?"Allocation needs review":team.quote.released?"Funding released":"Funding needed"}
     </span>
    </div>
    {!q?<p role="status">Updating cost preview…</p>:<>
     <div className="funding-totals"><div><span>Required opening allocation</span><strong>{money(q.allocation)}</strong></div><div><span>Opening money received in ledger</span><strong>{money(receipts)}</strong></div><div><span>Current team cash</span><strong>{money(q.cash)}</strong></div></div>
     {mismatch&&<div className="funding-warning" role="alert"><h4>Recorded allocation does not match the receipts</h4><p>The budget records {money(recorded)} as previously allocated; this season’s opening receipts total {money(receipts)}. A saved budget is not proof of payment.</p>{emptyLedger?<><p>This account has no ledger entries. Correcting its unposted allocation removes the paid marker and earlier-allocation credit, preserves the budget and audit history, and moves no money. The server checks for funded preloads and paid compensation before allowing it.</p><button disabled={locked} onClick={()=>save("reconcile_funding",{teamId:team.id,expectedRecorded:recorded},"Unposted allocation corrected. Review the updated transfer below.")}>Correct unposted allocation · {money(recorded)}</button></>:<p>This account has financial activity. Review the history below; a manual reconciliation is required before adding funding.</p>}</div>}
     <div className="funding-next"><h4>{q.released&&transfer===0?"Funding released":"Next: fund this team"}</h4><p>Owner cost review: <strong>{q.reviewed?"Acknowledged":"Owner must acknowledge in Owner HQ before spending"}</strong>.</p><div className="funding-totals funding-transfer-metrics">
      <FundingMetric label="Transfer from treasury" value={money(transfer)}/>
      <FundingMetric label="Team cash after transfer" value={money(q.cashAfter)}/>
      <FundingMetric label="Protected salaries remaining" value={money(q.protectedRemaining)}/>
     </div>{Number(q.operatingFinancingNeeded)>0&&<p>New-team operating financing still needed: {money(q.operatingFinancingNeeded)}. This grant does not include it.</p>}
     {shortfall&&<p role="alert">Cash after this transfer would not cover protected salaries. Resolve the allocation mismatch or reconcile prior spending first.</p>}{needTreasury&&<p role="alert">Treasury needs {money(transfer-treasury)} more for this transfer. Check the season target above; it does not replenish money already spent.</p>}
     <button disabled={locked||mismatch||shortfall||needTreasury||(q.released&&transfer===0)} onClick={()=>save("fund_payroll",{teamId:team.id,ownerDrives:q.ownerDrives,franchiseSeats:q.franchiseSeats,classification:q.classification,leaseFee:q.leasePerCar,priorAllocation:0,planHash:q.planHash,expectedCredit:q.newCredit,expectedAllocation:q.allocation,reason:"Approve required salaries and opening operations through the unified funding center."},"Team funding released. Owner review is still required before spending.")}>{q.released&&transfer===0?"Funding complete":`Fund ${team.name} · ${money(transfer)}`}</button></div>
     <details className="funding-details"><summary>Team setup · {q.classification==="returning"?"Returning":"New"} · {q.cars} cars</summary><div className="career-form"><label>Team history<select disabled={locked} value={controls.classification} onChange={e=>setSetup({...controls,classification:e.target.value})}><option value="returning">Returning · salaries and opening operations funded</option><option value="new">New · salaries funded, operations need financing</option></select></label><label className="career-check"><input disabled={locked} type="checkbox" checked={controls.ownerDrives} onChange={e=>setSetup({...controls,ownerDrives:e.target.checked})}/>Owner uses a driving seat</label><label>Franchise drivers<select disabled={locked||team.capacity===4} value={controls.franchiseSeats} onChange={e=>setSetup({...controls,franchiseSeats:Number(e.target.value)})}>{team.capacity!==4&&<option value={0}>None</option>}<option value={1}>One</option></select></label><p>Four-car teams require one franchise driver. Champion pay and the owner’s required salary remain protected. Recognized returning teams retain their returning-team policy.</p></div></details>
     <details className="funding-details"><summary>Salary and operating-cost breakdown · {money(q.payroll)} payroll + {money(q.operations)} operations</summary><CostTable plan={q}/></details>
     {!setup&&data.teams.find(t=>t.id===team.id)?.owner_user===data.me.user_id&&!q.reviewed&&<details className="funding-details"><summary>Your owner acknowledgment · complete it here</summary><TeamCostBreakdown data={{...data,financePlans:[team.quote]}} team={data.teams.find(t=>t.id===team.id)} busy={locked} run={(action,payload)=>save(action,payload,"Your owner cost acknowledgment was recorded.")}/></details>}
     <section className="funding-leases"><h4>Number requests · {pending.length}</h4>{!pending.length?<p>No pending requests through the simplified number workflow.</p>:pending.map(l=><div className="funding-lease" key={l.id}><strong>#{l.number} · {money(l.fee)}</strong><span>Charged only when approved</span><button disabled={locked||!q.released||!q.reviewed||mismatch||Number(q.cash)-Number(q.protectedRemaining)<Number(l.fee)} onClick={()=>save("review_number_lease",{id:l.id,decision:"approve"},`Number ${l.number} approved and charged.`)}>Approve & charge</button><button disabled={locked} onClick={()=>save("review_number_lease",{id:l.id,decision:"reject"},`Number ${l.number} request rejected.`)}>Reject</button></div>)}{pending.length>0&&(!q.released||!q.reviewed)&&<p>Approval unlocks after funding is released and the owner acknowledges the current costs. Availability and spendable cash are checked again when approved.</p>}</section>
    </>}
   </section>}
   {team&&<details className="funding-details"><summary>{team.name} · Loans and operating financing ({(data.loans||[]).filter(l=>l.team_id===team.id&&l.status==="pending").length} pending)</summary>{!(data.loans||[]).some(l=>l.team_id===team.id)&&<p>No loan requests for this team.</p>}{(data.loans||[]).filter(l=>l.team_id===team.id).map(l=><section key={l.id}><h4>{money(l.amount)} · {l.status}</h4><p>{l.reason}</p><p>Due {l.due_at?new Date(l.due_at).toLocaleString():"Deadline not published"}</p>{l.status==="pending"&&<LoanApproval data={data} loan={l} busy={locked} run={(action,payload)=>save(action,payload,"Loan decision recorded.")}/>}</section>)}</details>}
   </div>
   <section className="funding-history funding-panel" hidden={view!=="activity"}><h3>Recent financial activity</h3><label>Show<select value={historyFilter} onChange={e=>setHistoryFilter(e.target.value)}><option value="team">{team?.name||"Selected team"}</option><option value="treasury">League treasury</option><option value="all">All current-season team and treasury activity</option></select></label><p>Latest 200 team and treasury ledger entries for this season. Matching debits and credits may appear as separate rows.</p>{!history.length?<p>No matching entries in the recent activity window.</p>:<ul>{history.map(x=><li key={`${x.id}-${x.kind}-${x.subject}`}><div><strong>{x.category} · {x.subject}</strong><span>{x.description}</span><small>{new Date(x.created_at).toLocaleString()}</small></div><strong>{money(x.amount)}</strong></li>)}</ul>}</section>
   <section className="funding-panel" hidden={view!=="policies"}>
   <h3>Funding policies</h3>
   {children}
   <details className="funding-details"><summary>Champion policy · {data.fundingPolicy?.champion_gamertag||"abajack91"}</summary><form className="career-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);save("set_funding_champion",{gamertag:f.get("gamertag"),teamCode:f.get("teamCode"),salary:Number(f.get("salary"))},"Champion policy saved. Team funding previews updated.");}}><label>Champion gamertag<input required name="gamertag" defaultValue={data.fundingPolicy?.champion_gamertag||"abajack91"}/></label><label>Championship team code<input required name="teamCode" defaultValue={data.fundingPolicy?.champion_team_code||"NLM"}/></label><label>Required champion salary<input required name="salary" type="number" min="750000.01" step="0.01" defaultValue={data.fundingPolicy?.champion_salary||1000000}/></label><p>Changing policy may require new funding and owner acknowledgment. Signed contracts remain unchanged.</p><button disabled={locked}>Save champion policy</button></form></details>
   </section>
  </>}
 </section>;
}
