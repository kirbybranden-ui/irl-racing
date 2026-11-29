import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

const labels = {
  draft: "Pending approval",
  active: "Active",
  cancelled: "Denied or cancelled",
  closed: "Closed",
  contract_assigned: "Moved to a team",
};

export default function IndependentSeatRequests({ admin = false }) {
  const [data, setData] = useState(null);
  const [number, setNumber] = useState("");
  const [manufacturer, setManufacturer] = useState("Toyota");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const call = useCallback(async (action, payload = {}) => {
    const { data: result, error: problem } = await supabase.rpc("brl_independent_seat", {
      p_action: action, p_payload: payload,
    });
    if (problem) throw problem;
    return result;
  }, []);

  useEffect(() => {
    let live = true;
    call("read").then(result => { if (live) setData(result); })
      .catch(problem => { if (live) setError(problem.message); });
    return () => { live = false; };
  }, [call]);

  async function run(action, payload, success) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (action !== "read") {
        await call(action, payload);
        setMessage(success);
        setNumber("");
      }
      setData(await call("read"));
    } catch (problem) {
      setError(problem.message);
      if (action === "request") {
        try { setData(await call("read")); } catch { /* Preserve the original error. */ }
      }
    } finally {
      setBusy(false);
    }
  }

  if (!admin && data && !data.eligible && !data.assignments.length) return null;
  const canRequest = data?.eligible && !data.assignments.some(row => row.status === "active");
  const hasNumber = data?.numbers.includes(Number(number));

  return (
    <section className="career career-card">
      <h2>{admin ? "Review independent seats" : "Independent seat"}</h2>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {!data && !error && <p role="status">Loading independent seats…</p>}
      {(admin || error) && <button type="button" disabled={busy} onClick={() => run("read")}>Refresh</button>}
      {!admin && canRequest && (
        <form className="career-form" onSubmit={event => {
          event.preventDefault();
          if (hasNumber && !busy) run("request", { number: Number(number), manufacturer }, "Request sent to the Super Admin.");
        }}>
          <p>Choose a number for your temporary independent seat. There’s no number lease or fee.</p>
          <label>Manufacturer<select value={manufacturer} onChange={event => setManufacturer(event.target.value)}>
            {["Toyota", "Ford", "Chevrolet"].map(brand => <option key={brand}>{brand}</option>)}
          </select></label>
          <label>Car number<select required disabled={busy || !data.numbers.length}
            value={hasNumber ? number : ""} onChange={event => setNumber(event.target.value)}>
            <option value="">{data.numbers.length ? "Choose an available number" : "No available numbers"}</option>
            {data.numbers.map(choice => <option key={choice} value={choice}>#{choice}</option>)}
          </select></label>
          <button disabled={busy || !hasNumber}>{data.assignments.some(row => row.status === "draft") ? "Update request" : "Request temporary seat"}</button>
        </form>
      )}
      {data?.assignments.map(row => (
        <div className="career-card" key={row.id}>
          <strong>{admin && `${row.gamertag} · `}#{row.car_number} · {row.manufacturer}</strong>
          <p>{row.mode === "temporary" ? "Temporary" : "Permanent"} · {labels[row.status] ?? row.status}</p>
          {admin && row.status === "draft" && (
            <div className="career-actions">
              <button type="button" disabled={busy} onClick={() => run("approve", { id: row.id }, "Seat approved.")}>Approve</button>
              <button type="button" disabled={busy} onClick={() => run("deny", { id: row.id }, "Request denied.")}>Deny</button>
            </div>
          )}
          {admin && row.status === "active" && row.mode === "temporary" && (
            <button type="button" disabled={busy} onClick={() => run("convert", { id: row.id }, "Seat converted to permanent.")}>Convert to permanent</button>
          )}
        </div>
      ))}
      {admin && data && !data.assignments.length && <p>No independent seat requests this season.</p>}
    </section>
  );
}
