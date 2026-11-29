import { useEffect, useState } from "react";
import { bankCall, bankMoney } from "../../lib/banking";
import { supabase } from "../../lib/supabase";
import "../../styles/ownerTeamFunds.css";

const transactionDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

export default function OwnerTeamFunds({ team, available, showTeamName = true }) {
  const [open, setOpen] = useState(false);
  const [activity, setActivity] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    async function load() {
      try {
        const { data: account, error: accountError } = await supabase
          .from("brl_bank_accounts")
          .select("id")
          .eq("kind", "team")
          .eq("subject", team.code)
          .single();
        if (accountError) throw accountError;

        const result = await bankCall("read", { account: account.id });
        if (!cancelled) setActivity(result);
      } catch {
        if (!cancelled) setError(true);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [open, team.code, attempt]);

  const balance = activity?.available ?? available;
  const transactions = activity?.transactions ?? [];

  return (
    <details className="owner-funds" onToggle={event => {
      const expanded = event.currentTarget.open;
      if (expanded) {
        setActivity(null);
        setError(false);
      }
      setOpen(expanded);
    }}>
      <summary>
        {showTeamName && <span className="owner-funds-team">{team.name}</span>}
        <span className="owner-funds-label">Available balance</span>
        <strong className="owner-funds-balance">{balance == null ? "Unavailable" : bankMoney(balance)}</strong>
        <span className="owner-funds-action">{open ? "Hide transactions" : "View transactions"} <span aria-hidden="true">{open ? "−" : "+"}</span></span>
      </summary>
      <div className="owner-funds-history">
        <h2>Recent transactions</h2>
        {error ? (
          <div role="status">
            <p>Transaction history is unavailable.</p>
            <button type="button" onClick={() => {
              setError(false);
              setAttempt(value => value + 1);
            }}>Try again</button>
          </div>
        ) : !activity ? <p role="status">Loading transactions…</p>
          : !transactions.length ? <p>No transactions yet.</p> : (
            <ul>
              {transactions.map(transaction => {
                const credit = Number(transaction.amount) > 0;
                return (
                  <li key={transaction.id}>
                    <div>
                      <strong>{transaction.description || transaction.category || "Transaction"}</strong>
                      <time dateTime={transaction.created_at}>{transactionDate.format(new Date(transaction.created_at))}</time>
                    </div>
                    <strong className={credit ? "owner-funds-credit" : undefined}>
                      {credit ? "+" : ""}{bankMoney(transaction.amount)}
                    </strong>
                  </li>
                );
              })}
            </ul>
          )}
      </div>
    </details>
  );
}
