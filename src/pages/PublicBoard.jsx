import React,{useEffect,useState} from "react";
import {supabase} from "../lib/supabase";
import {championship,SEASON2,rankCompare} from "../utils/season2Championship.mjs";
import {StreamDirectoryCards} from "./StreamPage";
import {safeStreamLink,streamPlatforms} from "../lib/memberStreams";
import logo from "../assets/logo1.png";
import "./publicBoard.css";

function standings(data) {
  if(data.id!==SEASON2) return {drivers:[...data.drivers].sort(rankCompare)};
  const board=championship(data.drivers,data.history,data.tracks);
  for(const [group,key] of [["teams","team"],["manufacturers","manufacturer"]]){
    const names=new Set(board[group].map(row=>row[key]));
    for(const d of data.drivers){
      if(!d[key] || names.has(d[key]) || (key==="team" && /^(independent|ind)$/i.test(d.team))) continue;
      board[group].push({[key]:d[key],points:0,wins:0});
      names.add(d[key]);
    }
  }
  return board;
}

export default function PublicBoard({streams}){
  const [data,setData]=useState(null),[error,setError]=useState(false);
  const [group,setGroup]=useState("drivers"),[filter,setFilter]=useState(""),[platform,setPlatform]=useState("");
  useEffect(()=>{
    let live=true,seq=0;
    async function load(){
      const ticket=++seq;
      try{
        const response=await supabase.rpc("brl_public_board",{view_name:streams?"streams":"standings"});
        if(!live||seq!==ticket)return;
        if(response.error||!response.data)throw Error();
        const rows=response.data;
        setData(streams ? rows.filter(s=>safeStreamLink(s.stream_url,s.platform))
          .map((s,id)=>({...s,id})).sort((a,b)=>+!!b.is_live-+!!a.is_live || +!!b.featured-+!!a.featured)
          : {...standings(rows),name:rows.name});
        setError(false);
      }catch{if(live&&seq===ticket)setError(true);}
    }
    load();
    function refresh(){if(!document.hidden)load();}
    const timer=setInterval(refresh,60000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{live=false;clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
  },[streams]);
  const page=streams?"/streams":"/standings";
  const match=(...items)=>items.join(" ").toLowerCase().includes(filter.trim().toLowerCase());
  const channels=streams&&data?data.filter(s=>(!platform||s.platform===platform)&&match(s.driver_name,s.driver_number,s.team,s.title)):[];
  const rows=!streams&&data?(data[group]||[]).map((d,i)=>({...d,rank:i+1})).filter(d=>match(d.name,d.team,d.manufacturer,d.number)):[];
  return <div className="brl-public">
    <nav><a href="/standings"><img src={logo} alt="BRL"/></a>
      <a href="/standings" aria-current={!streams?"page":undefined}>Standings</a>
      <a href="/streams" aria-current={streams?"page":undefined}>Streams</a>
      <a href={"/login?next="+encodeURIComponent(page)}>Log in</a>
    </nav>
    <main>
      <strong>BRL · {streams?"RACE COVERAGE":data?.name||"CUP SERIES"}</strong>
      <h1>{streams?"League streams":"Cup standings"}</h1>
      {error&&<p role="alert">Couldn’t refresh this page. <a href={page}>Try again</a></p>}
      {!error&&!data&&<p role="status">Loading {streams?"channels":"standings"}…</p>}
      {data&&<>
        <div className="brl-options">
          {streams?<select aria-label="Platform" value={platform} onChange={e=>setPlatform(e.target.value)}>
            <option value="">All platforms</option>{Object.entries(streamPlatforms).map(([v,label])=><option key={v} value={v}>{label}</option>)}
          </select>:["drivers","teams","manufacturers"].filter(k=>data[k]).map(k=>
            <button key={k} aria-pressed={group===k} onClick={()=>{setGroup(k);setFilter("");}}>{k}</button>)}
          <input type="search" placeholder="Search" aria-label="Search" value={filter} onChange={e=>setFilter(e.target.value)}/>
        </div>
        {streams?(channels.length?<StreamDirectoryCards streams={channels}/>:<p>No channels to show.</p>):
          rows.length?<table><thead><tr><th>Pos</th><th>{group==="drivers"?"Driver":group==="teams"?"Team":"Manufacturer"}</th><th>Wins</th><th>Pts</th></tr></thead>
          <tbody>{rows.map(d=><tr key={d.rank}><td>{d.rank}</td>
            <td>{group==="drivers"?<><b>#{d.number} {d.name}</b><small>{[d.team,d.manufacturer,d.chaseQualified?"Chase":""].filter(Boolean).join(" · ")}</small></>:d.team||d.manufacturer}</td>
            <td>{d.wins??0}</td><td><b>{d.points??0}</b></td></tr>)}</tbody></table>:<p>No matching entries.</p>}
      </>}
    </main>
  </div>;
}
