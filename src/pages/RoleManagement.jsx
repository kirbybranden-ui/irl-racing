import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { ROLE_LABELS, refreshLeagueAccess } from "../lib/roleAccess";

export default function RoleManagement({access}) {
  const [search,query]=useState("");
  const [users, setUsers] = useState([]); const [status, setStatus] = useState(""); const [selectedDriverId, setSelectedDriverId] = useState(""); const [busy, setBusy] = useState(false);
  const load = async () => { const { data, error } = await supabase.rpc("brl_list_accounts"); if (error) throw error; setUsers(data || []); };
  useEffect(() => { load().catch((error) => setStatus(error.message)); }, []);
  const save = async (user) => {
    setBusy(true); setStatus("");
    try { const { error } = await supabase.rpc("brl_set_roles", { target_driver_id: user.driver_id, new_roles: user.roles }); if (error) throw error; await load(); await refreshLeagueAccess(); setStatus(`${user.driver_name}: roles saved.`); }
    catch (error) { setStatus(error.message); } finally { setBusy(false); }
  };
  return <main className="brlw-roles"><h2>Account access</h2><p>Full Admin opens league administration. Race Recorder allows race entry and submission. Owners get team tools. Super Admin access is managed separately.</p>{access?.isSuperAdmin&&<p><a href="/admin/appointments">Assign manufacturer staff</a> — representatives receive manufacturer workspaces only; approval and payment stay with the super admin.</p>}<label className="brlw-search">Find a member<input type="search" value={search} onChange={e=>{query(e.target.value);setSelectedDriverId("")}} disabled={busy} placeholder="Gamertag or car number"/></label><label style={{ display: "block" }}>
    Registered driver
    <select value={selectedDriverId} onChange={(event) => setSelectedDriverId(event.target.value)} disabled={busy} style={{ display: "block", padding: 12, width: "100%" }}>
      <option value="">Select a registered driver</option>
      {users.filter(u=>(u.driver_name+" #"+u.driver_number).toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => String(a.driver_name || "").localeCompare(String(b.driver_name || ""))).map((user) => (
        <option key={user.driver_id} value={String(user.driver_id)}>
          {user.driver_name}{user.driver_number != null && user.driver_number !== "" ? ` (#${user.driver_number})` : ""}
        </option>
      ))}
    </select>
  </label>{status && <p role="status">{status}</p>}{users.filter((user) => String(user.driver_id) === selectedDriverId).map((user) => <section key={user.driver_id} style={{ borderBottom: "1px solid #bbb", padding: "20px 0", display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center" }}><strong style={{ minWidth: 0 }}>#{user.driver_number} {user.driver_name}</strong>{Object.entries(ROLE_LABELS).map(([role, label]) => <label key={role}><input type="checkbox" checked={role === "driver" || (user.roles||[]).includes(role)} disabled={busy || role === "driver"} onChange={(event) => setUsers((current) => current.map((item) => item.driver_id === user.driver_id ? { ...item, roles: event.target.checked ? [...new Set([...(item.roles||[]), role])] : (item.roles||[]).filter((value) => value !== role) } : item))} /> {label}</label>)}<button disabled={busy} onClick={() => save(user)}>Save roles</button></section>)}</main>;
}
