import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { money } from "../lib/career";

const dateTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "short",
});
const formatMoney = value => value == null ? "Unavailable" : money(value);

function AuditTable({ caption, columns, rows, rowKey, empty }) {
  return (
    <div style={{ overflowX: "auto", marginBlock: 16 }}>
      <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
        <caption style={{ textAlign: "left", fontSize: 20, fontWeight: 750, paddingBottom: 8 }}>{caption}</caption>
        <thead><tr>{columns.map(([label]) => <th key={label} scope="col" style={{ padding: 8 }}>{label}</th>)}</tr></thead>
        <tbody>
          {rows.map(row => <tr key={row[rowKey]} style={{ borderTop: "1px solid #d5d5ce" }}>
            {columns.map(([label, display]) => <td key={label} style={{ padding: 8 }}>{display(row)}</td>)}
          </tr>)}
          {rows.length === 0 && <tr><td colSpan={columns.length} style={{ padding: 8 }}>{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

const paymentColumns = [
  ["Team", p => p.team],
  ["Driver", p => p.driver || "Team obligation"],
  ["Payment", p => <>{p.kind}<br /><small>{p.description}</small></>],
  ["Due (Central)", p => dateTime.format(new Date(p.due_at))],
  ["Gross due", p => money(p.amount_due)],
  ["Gross paid", p => money(p.gross_paid)],
  ["Outstanding", p => money(p.outstanding)],
  ["Status", p => p.audit_status],
  ["Ledger", p => p.ledger_flag || p.ledger_transaction_id || "—"],
];
const budgetColumns = [
  ["Team", b => b.team],
  ["Current cash", b => formatMoney(b.current_cash)],
  ["Overdue bills", b => `${b.overdue_count} · ${money(b.overdue_now)}`],
  ["Cash after overdue", b => formatMoney(b.cash_after_overdue)],
  ["7-day cash", b => formatMoney(b.projected_cash_7_days)],
  ["30-day cash", b => formatMoney(b.projected_cash_30_days)],
  ["Cash after all recorded bills", b => formatMoney(b.cash_after_all_recorded_obligations)],
];

export default function AdminPaymentAudit() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [team, setTeam] = useState("");
  const [request, setRequest] = useState(0);

  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const { data, error: failure } = await supabase.rpc("brl_admin_payment_audit");
        if (failure) throw failure;
        if (live) setResult(data);
      } catch (failure) {
        if (live) setError(failure.message || "Could not load the payment audit.");
      }
    }
    load();
    return () => { live = false; };
  }, [request]);

  const report = result ?? [];
  const budgets = report.filter(item => item.section === "budget").map(item => item.record);
  const payments = report.filter(item => item.section === "payment" && (!team || item.record.team === team)).map(item => item.record);
  const overdue = payments.filter(payment => payment.audit_status === "overdue");

  return (
    <main>
      <div className="admin-page-intro"><h1>Payment Audit</h1><p>Review Season 2 payments, overdue obligations, and team cash projections.</p></div>
      <label>Team <select value={team} onChange={event => setTeam(event.target.value)}>
        <option value="">All teams</option>
        {budgets.map(row => <option key={row.team}>{row.team}</option>)}
      </select></label>{" "}
      <button type="button" disabled={result === null && !error} onClick={() => { setResult(null); setError(""); setRequest(value => value + 1); }}>Refresh audit</button>
      {error ? <p role="alert">{error}</p> : result === null ? <p role="status">Loading payment audit…</p> : <>
        <AuditTable caption="Overdue payments" columns={paymentColumns} rows={overdue} rowKey="payment_id" empty="No overdue payments." />
        <p>Projections start with current cash and subtract recorded obligations. Future receipts, operating costs, and fund restrictions are outside these projections.</p>
        <AuditTable caption="Team cash projections" columns={budgetColumns} rows={budgets.filter(row => !team || row.team === team)} rowKey="team" empty="No team budgets found." />
        <AuditTable caption="Payment history and schedule" columns={paymentColumns} rows={payments} rowKey="payment_id" empty="No recorded payments." />
      </>}
    </main>
  );
}
