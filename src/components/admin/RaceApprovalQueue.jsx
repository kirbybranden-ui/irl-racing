import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import RaceEntryEditor from "./RaceEntryEditor";
export default function RaceApprovalQueue({ drivers, tracks, onApprove }) {
  const [audit,setAudit]=useState(null);const [auditError,setAuditError]=useState("");
  const loadAudit=async()=>{const {data:root,error:roleError}=await supabase.rpc("brl_is_super_admin");if(roleError||root!==true){setAudit(null);return;}const {data,error}=await supabase.rpc("brl_race_submission_audit_list");if(error){setAuditError(error.message);return;}setAuditError("");setAudit(data);};
  const [rows,setRows]=useState([]);const [status,setStatus]=useState("");const [busy,setBusy]=useState(false);
  const load=async()=>{const {data,error}=await supabase.from("brl_race_submissions").select("*").eq("status","pending").order("created_at");if(error)throw error;setRows(data||[]);};
  useEffect(()=>{load().catch((error)=>setStatus(error.message)).finally(()=>wait(false));loadAudit();},[]);
  const review=async(row,approve)=>{setBusy(true);setStatus("");try{if(approve)await onApprove(row);else{const note=window.prompt("Reason for rejection:");if(!note?.trim())return;const {data:{user}}=await supabase.auth.getUser();const {error}=await supabase.from("brl_race_submissions").update({status:"rejected",review_note:note,reviewed_by:user.id,reviewed_at:new Date().toISOString()}).eq("id",row.id).eq("status","pending");if(error)throw error;}await load();await loadAudit();setStatus(approve?"Race approved and published.":"Submission rejected.");}catch(error){setStatus(error.message);}finally{setBusy(false);}};
  const submitter=(id)=>audit?.find(e=>e.submission_id===id&&e.event_type==="submitted");
  const [filter,search]=useState('');
  const [loading,wait]=useState(true);
  const shown=rows.filter(row=>[row.race_name,submitter(row.id)?.actor_name].join(" ").toLowerCase().includes(filter.trim().toLowerCase()));
  return <section className="brlw-review">
    <div className="brlw-flex"><h2>Awaiting review · {loading?'…':rows.length}</h2>
     <button disabled={loading||busy} onClick={()=>{wait(true);setStatus('');load().catch(e=>setStatus(e.message)).finally(()=>wait(false));loadAudit()}}>Refresh queue</button>
    </div>
    <label className="brlw-search">Find a submission<input type="search" value={filter} placeholder="Race or recorder" onChange={e=>search(e.target.value)}/></label>
    {status&&<p role="status">{status}</p>}
    {!loading&&!shown.length&&!status&&<p>{filter?'No matching submissions.':'No races awaiting review.'}</p>}
    {shown.map(row=>{
      const field=row.entries||[];
      const stat=k=>field.filter(e=>e.status===k).length;
      return <details key={row.id} className="brlw-meet">
       <summary><strong>{row.race_name}</strong><time>{new Date(row.created_at).toLocaleDateString()}</time></summary>
       <div className="brlw-pad"><p>{submitter(row.id)?.actor_name||'Race submission'} · {new Date(row.created_at).toLocaleString()}</p>
       {field[0]?.recorderVersion===2?<><div className="brlw-counts">{[['Finishers','finished'],['DNF','dnf'],['DNS','did_not_start'],['Absent','absent']].map(([label,key])=><div key={key}><b>{stat(key)}</b>{label}</div>)}</div>
       <div className="brlw-scroll" tabIndex={0} role="region" aria-label="Race results">
       <table><thead><tr>{['Driver','Finish','Team','Status','Points','Pole','S1','S2','S3','Fast lap','Penalty'].map(h=><th key={h}>{h}</th>)}</tr></thead>
       <tbody>{[...field].sort((a,b)=>(Number(a.finishPos)||100)-(Number(b.finishPos)||100)).map(r=><tr key={r.driverId}>{[r.driverName,r.finishPos||'—',r.team,({finished:'Finished',dnf:'DNF',absent:'Absent',did_not_start:'DNS'})[r.status]||r.status,r.totalRacePoints,r.pole?'Yes':'—',r.stage1Pos,r.stage2Pos,r.stage3Pos,r.fastestLap?'Yes':'—',r.penaltyPoints].map((value,i)=><td key={i}>{value??'—'}</td>)}</tr>)}</tbody></table></div>
       <p>{field[0].stageCount} stages · Reject and resubmit to correct entries.</p></>:<RaceEntryEditor drivers={drivers} entries={row.entries} stageCount={Number(tracks.find((track)=>track.name===row.race_name)?.stageCount||2)} onChange={(entries)=>setRows((current)=>current.map((item)=>item.id===row.id?{...item,entries}:item))}/>}<div className="brlw-flex"><button disabled={busy} onClick={()=>review(row,true)}>Approve & Publish</button><button data-variant="danger" disabled={busy} onClick={()=>review(row,false)}>Reject</button></div></div></details>})}{auditError&&<p role="alert">Audit trail unavailable: {auditError}</p>}{audit!==null&&<section style={{marginTop:24,borderTop:"1px solid #555",paddingTop:16}}><h2>Race Results Audit Trail</h2><p>Super-admin only · Submission and review history</p><button onClick={loadAudit}>Refresh audit trail</button>{audit.length===0?<p>No submissions recorded yet.</p>:<div style={{overflowX:"auto"}}><table style={{width:"100%",textAlign:"left"}}><thead><tr>{["Race results","Season","Action","Administrator","Date / time","Notes"].map(h=><th key={h} style={{padding:8}}>{h}</th>)}</tr></thead><tbody>{audit.map(e=><tr key={e.event_id}>{[`${e.race_name} — Race Results`,e.season_id,e.event_type.replaceAll("_"," "),e.actor_name||"Unknown account",new Date(e.event_at).toLocaleString(),[e.note,e.historical_backfill?"Historical record; name resolved at migration":null].filter(Boolean).join(" · ")].map((v,i)=><td key={i} style={{padding:8,verticalAlign:"top"}}>{v}</td>)}</tr>)}</tbody></table></div>}</section>}</section>;
}
