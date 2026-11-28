import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { money } from "../lib/career";
import "./AdminPaymentAudit.css";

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

function OverdueTeams({ budgets, payments }) {
  const overdue = payments.filter(payment => payment.audit_status === "overdue");
  const overdueByTeam = new Map();
  for (const payment of overdue) {
    if (!overdueByTeam.has(payment.team)) overdueByTeam.set(payment.team, []);
    overdueByTeam.get(payment.team).push(payment);
  }
  const teams = budgets.filter(row => row.overdue_count > 0)
    .sort((a, b) => b.overdue_now - a.overdue_now || a.team.localeCompare(b.team));

  return (
    <section aria-labelledby="overdue-teams-heading">
      <div className="payment-audit-overview" data-overdue={teams.length > 0}>
        <h2 id="overdue-teams-heading">{teams.length ? `${teams.length} ${teams.length === 1 ? "team" : "teams"} overdue` : "No teams overdue"}</h2>
        {teams.length > 0 && <p>{money(teams.reduce((sum, row) => sum + Number(row.overdue_now), 0))} outstanding across all teams</p>}
      </div>
      <div className="payment-audit-team-grid">
        {teams.map(row => {
          const bills = overdueByTeam.get(row.team) ?? [];
          const oldest = bills.reduce((date, bill) => !date || new Date(bill.due_at) < new Date(date) ? bill.due_at : date, null);
          return (
            <details className="payment-audit-team-card" key={row.team}>
              <summary>
                <span className="payment-audit-team-heading"><strong>{row.team}</strong><span className="payment-audit-flag">Overdue</span></span>
                <span className="payment-audit-amount">{money(row.overdue_now)}</span>
                <span>{row.overdue_count} unpaid {row.overdue_count === 1 ? "bill" : "bills"}</span>
                {oldest && <span>Oldest due {dateTime.format(new Date(oldest))} CT</span>}
                <span className="payment-audit-details-label">Payment details</span>
              </summary>
              <AuditTable caption={`Overdue payments for ${row.team}`} columns={paymentColumns} rows={bills} rowKey="payment_id" empty="No payment details available." />
            </details>
          );
        })}
      </div>
    </section>
  );
}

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
  const payments = report.filter(item => item.section === "payment").map(item => item.record);

  return (
    <main>
      <div className="admin-page-intro"><h1>Payment Audit</h1><p>Review Season 2 payments, overdue obligations, and team cash projections.</p></div>
      <button type="button" disabled={result === null && !error} onClick={() => { setResult(null); setError(""); setRequest(value => value + 1); }}>Refresh audit</button>
      {error ? <p role="alert">{error}</p> : result === null ? <p role="status">Loading payment audit…</p> : <>
        <OverdueTeams budgets={budgets} payments={payments} />
        <section className="payment-audit-report" aria-labelledby="payment-audit-report-heading">
        <h2 id="payment-audit-report-heading">Budget and payment records</h2>
        <label>Filter records by team <select value={team} onChange={event => setTeam(event.target.value)}>
        <option value="">All teams</option>
        {budgets.map(row => <option key={row.team}>{row.team}</option>)}
        </select></label>
        <p>Projections start with current cash and subtract recorded obligations. Future receipts, operating costs, and fund restrictions are outside these projections.</p>
        <AuditTable caption="Team cash projections" columns={budgetColumns} rows={budgets.filter(row => !team || row.team === team)} rowKey="team" empty="No team budgets found." />
        <AuditTable caption="Payment history and schedule" columns={paymentColumns} rows={payments.filter(row => !team || row.team === team)} rowKey="payment_id" empty="No recorded payments." />
        </section>
      </>}
    </main>
  );
}
