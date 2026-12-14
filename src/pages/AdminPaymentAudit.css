import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { careerAction, money } from "../lib/career";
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

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]));

function openOwnerPamphlet(budget, payments) {
  const preview = window.open("", "_blank");
  if (!preview) return false;

  const teamName = escapeHtml(budget.team);
  const outstanding = payments.filter(payment => payment.outstanding > 0 && payment.audit_status !== "cancelled");
  const rows = outstanding.map(payment => (
    `<tr><td>${escapeHtml(payment.driver || "Team obligation")}<small>${escapeHtml(payment.kind)}</small></td>
    <td>${escapeHtml(dateTime.format(new Date(payment.due_at)))}</td>
    <td>${escapeHtml(money(payment.outstanding))}</td>
    <td>${payment.audit_status === "overdue" ? "Overdue" : "Upcoming"}</td></tr>`
  )).join("");

  preview.opener = null;
  preview.document.open();
  preview.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>BRL Season 2 Payment Summary - ${teamName}</title>
    <style>
      @page{size:letter;margin:.55in}
      *{box-sizing:border-box}body{font:15px/1.45 system-ui,sans-serif;color:#17191c;max-width:780px;margin:24px auto;padding:0 16px}
      header{border-top:5px solid #a5262c;padding-top:12px}h1{font-size:30px;margin:6px 0}h2{font-size:19px;margin:20px 0 8px}
      p{margin:6px 0}small{display:block;color:#525860}.status{border:1px solid #c9cdd0;border-left:5px solid #426855;padding:10px 14px;margin-top:14px}
      .overdue{border-left-color:#a5262c;color:#8a2126}dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0}
      dl div{border:1px solid #d9dddf;padding:8px 10px}dt{font-size:13px}dd{font-size:18px;font-weight:750;margin:0}
      table{width:100%;border-collapse:collapse;text-align:left;font-size:13px}th,td{padding:7px 4px;border-bottom:1px solid #d9dddf;overflow-wrap:anywhere}
      button{padding:10px 14px;margin-bottom:14px;font:inherit;cursor:pointer}
      @media print{button{display:none}body{margin:0;padding:0}tr,dl div,.status{break-inside:avoid}thead{display:table-header-group}}
    </style></head><body>
    <button type="button" id="print-pamphlet">Print / Save as PDF</button>
    <header><small>BUDWEISER RACING LEAGUE · SEASON 2</small>
      <h1>${teamName} Payment Summary</h1>
      <p>Prepared ${escapeHtml(dateTime.format(new Date()))} CT</p>
    </header>
    <div class="status${budget.overdue_count > 0 ? " overdue" : ""}">
      <strong>${budget.overdue_count > 0 ? `${budget.overdue_count} overdue · ${escapeHtml(money(budget.overdue_now))} owed` : "No overdue payments"}</strong>
    </div>
    <h2>Team cash projection</h2>
    <dl>${[
      ["Current cash", budget.current_cash],
      ["Cash after overdue bills", budget.cash_after_overdue],
      ["Projected cash in 7 days", budget.projected_cash_7_days],
      ["Projected cash in 30 days", budget.projected_cash_30_days],
    ].map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(formatMoney(value))}</dd></div>`).join("")}</dl>
    <p><small>Projections subtract recorded obligations from current cash. Future receipts, operating costs, and fund restrictions are outside the projection.</small></p>
    <h2>Outstanding payments</h2>
    ${rows ? `<table><thead><tr><th>Payee / Type</th><th>Due (CT)</th><th>Balance</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>` : "<p>No outstanding recorded payments.</p>"}
    </body></html>`);
  preview.document.close();
  preview.document.getElementById("print-pamphlet").addEventListener("click", () => preview.print());
  return true;
}

function OverdueTeams({ budgets, payments, onExport, onPay, paying }) {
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
              <button type="button" className="payment-audit-export" onClick={() => onExport(row)}>Export {row.team} owner pamphlet</button>
              <AuditTable caption={`Overdue payments for ${row.team}`} columns={[...paymentColumns, ["Action", payment => (
                <button type="button" disabled={paying} onClick={() => onPay(payment)}>Pay from team funds</button>
              )]]} rows={bills} rowKey="payment_id" empty="No payment details available." />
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
  const [auditStatus, setAuditStatus] = useState("");
  const [term,setTerm] = useState("");
  const [team, setTeam] = useState("");
  const [exportError, setExportError] = useState("");
  const [paying, setPaying] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState(null);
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

  const selectedPayments=payments.filter(row=>(!team||row.team===team)&&(!auditStatus||auditStatus===row.audit_status)&&[row.team,row.driver,row.kind,row.description].join(' ').toLowerCase().includes(term.trim().toLowerCase()));
  const selectedBudget = budgets.find(row => row.team === team);

  async function payOverdue(payment) {
    if (paying || payment.audit_status !== "overdue") return;
    const payee = payment.driver || "this team obligation";
    if (!window.confirm(`Pay the outstanding balance (shown as ${money(payment.outstanding)}) for ${payee} from ${payment.team}’s BRL balance? The server applies the current outstanding balance and team funding checks.`)) return;

    setPaying(true);
    setPaymentNotice(null);
    try {
      await careerAction("pay_obligation", { id: payment.payment_id });
      setPaymentNotice({ text: `${payment.team} payment posted. Refreshing the audit.` });
      setResult(null);
      setError("");
      setRequest(value => value + 1);
    } catch (failure) {
      setPaymentNotice({ error: true, text: failure.message || "Payment could not be confirmed. Refresh the audit before retrying." });
    } finally {
      setPaying(false);
    }
  }

  function exportPamphlet(budget) {
    const opened = openOwnerPamphlet(budget, payments.filter(payment => payment.team === budget.team));
    setExportError(opened ? "" : "Allow pop-ups for BRL and try exporting again.");
  }

  return (
    <main>
      <div className="admin-page-intro"><h1>Payment Audit</h1><p>Review Season 2 payments, overdue obligations, and team cash projections.</p></div>
      <button type="button" disabled={paying || (result === null && !error)} onClick={() => { setResult(null); setError(""); setRequest(value => value + 1); }}>Refresh audit</button>
      {paymentNotice && <p role={paymentNotice.error ? "alert" : "status"}>{paymentNotice.text}</p>}
      {error ? <p role="alert">{error}</p> : result === null ? <p role="status">Loading payment audit…</p> : <>
        <OverdueTeams budgets={budgets} payments={payments} onExport={exportPamphlet} onPay={payOverdue} paying={paying} />
        {exportError && <p role="alert">{exportError}</p>}
        <section className="payment-audit-report" aria-labelledby="payment-audit-report-heading">
        <h2 id="payment-audit-report-heading">Budget and payment records</h2>
        <label>Filter records by team <select value={team} onChange={event => setTeam(event.target.value)}>
        <option value="">All teams</option>
        {budgets.map(row => <option key={row.team}>{row.team}</option>)}
        </select></label>{" "}
        <button type="button" disabled={!selectedBudget} onClick={() => exportPamphlet(selectedBudget)}>Export owner pamphlet</button>
        <p>Projections start with current cash and subtract recorded obligations. Future receipts, operating costs, and fund restrictions are outside these projections.</p>
        <AuditTable caption="Team cash projections" columns={budgetColumns} rows={budgets.filter(row => !team || row.team === team)} rowKey="team" empty="No team budgets found." />
        <div className="brlw-fields">
          <label>Find a payment<input type="search" value={term} placeholder="Driver, team or payment type" onChange={e=>setTerm(e.target.value)}/></label>
          <label>Payment status<select value={auditStatus} onChange={e=>setAuditStatus(e.target.value)}><option value="">All statuses</option>{[...new Set(payments.map(p=>p.audit_status).filter(Boolean))].sort().map(v=><option key={v} value={v}>{v.replaceAll('_',' ')}</option>)}</select></label>
        </div>
        <p>{selectedPayments.length} matching records · Filters apply to the table only. Exports include the selected team's full report.</p>
        <AuditTable caption="Payment history and schedule" columns={paymentColumns} rows={selectedPayments} rowKey="payment_id" empty="No recorded payments." />
        </section>
      </>}
    </main>
  );
}
