import { supabase } from "./supabase";

const ROW_KEY = "irl-league";

import {createSharedRead} from "./sharedRead";
const leagueReader=createSharedRead({label:"League data",retries:1,cacheMaxAgeMs:30000,request:async signal=>{
  if (["/standings","/streams","/stream"].includes(window.location.pathname.toLowerCase())) {
    const {data:auth,error:authError}=await supabase.auth.getSession();
    if(authError)throw authError;
    if(!auth.session){
      const {data,error}=await supabase.rpc("brl_public_board",{view_name:"standings"}).abortSignal(signal);
      if(error)throw error;
      return {publicStandings:data};
    }
  }
  const {data,error}=await supabase.rpc("brl_read_league").abortSignal(signal);
  if(error)throw new Error(error.message);
  return data||null;
}});
let lastReadUser;
supabase.auth.onAuthStateChange((event,session)=>{const user=session?.user?.id||null;if(event==="SIGNED_OUT"||(lastReadUser!==undefined&&lastReadUser!==user))leagueReader.invalidate();lastReadUser=user;});
if(typeof window!=="undefined")window.addEventListener("brl:bank-state-changed",()=>leagueReader.invalidate());
export async function loadLeagueState({throwOnError=false}={}){
  if(!supabase)return null;
  try{return await leagueReader.read();}catch(error){console.error("Load error:",error);if(throwOnError)throw error;return null;}
}
export async function saveLeagueState(state, expectedRevision=null) {
  if (!supabase) throw new Error("Supabase is unavailable.");

  let query=supabase.from("league_state").update({data:state,updated_at:new Date().toISOString()}).eq("season_name",ROW_KEY);
  if(expectedRevision)query=query.eq("updated_at",expectedRevision);
  const {data,error}=await query.select("updated_at").maybeSingle();

  if (error) {
    console.error("Save error:", error);
    throw error;
  }
  if(!data)throw new Error("League data changed on the server. Reload before saving to protect bank and roster updates.");
  leagueReader.invalidate();
  setTimeout(()=>window.dispatchEvent(new Event("brl:bank-state-changed")),50);
  return data.updated_at;
}
