import { DesignTerms } from "./TeamFunding";
import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { money, signatureConsent } from "../../lib/career";
import "../../styles/career.css";
export function Signature({ value, label }) {
  return <div className="agreement-signature"><span className="agreement-signature__label">{label}</span>{value ? <><div className="agreement-cursive">{value.gamertag}</div><strong>{value.gamertag}</strong><small>Signed {new Date(value.signedAt).toLocaleString()} · Account verified{value.capacity === "team_delegate" ? " · Super Admin acting for team" : ""}</small></> : <><div className="agreement-line" /><small>Awaiting signature</small></>}</div>;
}
export function SignForm({ label = "Sign agreement", gamertag, onSign, busy }) {
  const [signature, setSignature] = useState(""), [consent, setConsent] = useState(false);
  return <form className="career-form career-sign-form" onSubmit={e => { e.preventDefault();onSign(signature, consent); }}>
    <label>Your signature — type your registered gamertag<input required autoComplete="off" value={signature} onChange={e => setSignature(e.target.value)} placeholder={gamertag} /></label>
    <label className="career-check"><input required type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>{signatureConsent}</span></label>
    <button type="submit" disabled={busy || !consent || signature.trim().toLowerCase() !== gamertag?.toLowerCase()}>{label}</button>
  </form>;
}
export default function ContractDocument({ contract: c, onBack, me, isOwner, isSuperAdmin, onAction, onNegotiate, busy, numberChanges = [] }) {
  const t = c.terms, closed = !["offered", "partially_signed"].includes(c.status) || new Date(c.expires_at) <= new Date();
  const [delegationReason, setDelegationReason] = useState("");
  const [financialOverride,setFinancialOverride]=useState(false);
  const hasCompensationAmendment = c.id === "dc66d875-4648-4197-a1df-9fe55d03385e";
  const [amendmentResult, setAmendmentResult] = useState(null);
  useEffect(() => {
    if (!hasCompensationAmendment) return;
    let cancelled = false;
    async function loadAmendment() {
      try {
        const { data, error } = await supabase.rpc("brl_get_compensation_amendment", { contract_value: c.id });
        if (error) throw error;
        if (!cancelled) setAmendmentResult({ id: c.id, data });
      } catch {
        if (!cancelled) setAmendmentResult({ id: c.id, error: true });
      }
    }
    loadAmendment();
    return () => { cancelled = true; };
  }, [c.id, hasCompensationAmendment]);
  const currentAmendment = amendmentResult?.id === c.id ? amendmentResult : null;
  const amendment = currentAmendment?.data;
  const canOwner = c.kind === "independent" ? isSuperAdmin : isOwner;
  const canDriver = me?.user_id === c.driver_user;
  const fixedOwnerAgreement = t.mandatoryOwnerDriver === true || t.mandatoryOwnerDriver === "true" || t.existingOwnerPayroll === true || t.existingOwnerPayroll === "true";
  const jointOwnerDriver = fixedOwnerAgreement && canOwner && canDriver;
  const canDelegateTeamAuthorization = isSuperAdmin && !isOwner && c.kind !== "independent" && !fixedOwnerAgreement && !c.owner_signature;
  const acceptBothRoles = async (signature, consent) => {
    const base = { id: c.id, signature, consent, version: c.version, termsHash: c.terms_hash };
    if (!c.owner_signature) {
      const result = await onAction("sign_contract", { ...base, party: "owner" });
      if (!result) return;
    }
    if (!c.driver_signature) await onAction("sign_contract", { ...base, party: "driver" });
  };
  return <div className="career-document-view">
    <div className="career-document-tools"><button onClick={onBack}>← Back to offers</button><button onClick={() => window.print()}>Print / Save PDF</button><span>{c.status.replaceAll("_", " ")} · Version {c.version}</span></div>
    <article className="agreement-paper" aria-label="Contract document">
      <header className="agreement-heading"><div>BUDWEISER RACING LEAGUE</div><h1>{c.kind === "independent" ? "Independent Ride Agreement" : "Driver Services Agreement"}</h1><p>Agreement {c.id} · Version {c.version}</p></header>
      <dl className="agreement-parties"><div><dt>Driving role</dt><dd>{t.driverRole || (c.kind === "independent" ? "Independent" : "Driver / existing agreement")}</dd></div><div><dt>Driver / Registered gamertag</dt><dd>{t.driverGamertag}</dd></div><div><dt>{c.kind === "independent" ? "League approval / Team" : "Owner / Team"}</dt><dd>{t.ownerGamertag} · {t.teamName}</dd></div><div><dt>Manufacturer / Assigned number</dt><dd>{t.manufacturer} · {t.ownerManagement ? "Owner salary · no driver seat" : `#${t.number}`}</dd></div><div><dt>Effective dates / Term</dt><dd>{t.startsOn} through {t.endsOn} · {t.seasons} season(s)</dd></div></dl>
      <section><h2>1. Appointment and eligibility</h2><p>{t.ownerManagement ? "The named owner accepts the required management salary without creating a driver seat." : "The named driver accepts the seat and team-leased car number shown above."} The agreement becomes effective only after both parties sign this exact version and the league validates team approval, seat availability, number ownership, and funding. Registration or approval of a seat request alone does not activate a driver.</p></section>
      <section><h2>2. Compensation and payment responsibility</h2><p>Base compensation for the full stated term: <strong>{money(t.salary)}</strong>. Signing bonus: <strong>{money(t.bonus)}</strong>, payable at activation. Early-exit buyout: <strong>{money(t.buyout)}</strong>, capped at 1.5 times the base compensation stated here.</p><p>{t.paymentResponsibility}</p>{c.kind === "independent" ? <p>This is a super-admin-approved independent ride. It does not create an employee salary payable to the same owner/driver.</p> : <table><thead><tr><th>Installment</th><th>Due</th><th>Gross amount</th></tr></thead><tbody>{(t.schedule || []).map((p, i) => <tr key={i}><td>{i + 1}</td><td>{new Date(p.due_at).toLocaleDateString()}</td><td>{money(p.amount)}</td></tr>)}</tbody></table>}<p>League taxes and deductions remain governed by the applicable league banking rules. Unpaid funding claims do not excuse an owner’s payment obligations.</p></section>
      {hasCompensationAmendment && <section aria-label="Compensation amendment">
        <h2>Compensation amendment</h2>
        {!currentAmendment && <p role="status">Loading amendment…</p>}
        {currentAmendment && !amendment && <p role="alert">The compensation amendment is unavailable. Reopen this agreement to retry.</p>}
        {amendment && <>
          <p>This amendment governs the base compensation and signing bonus in Section 2.</p>
          <dl className="agreement-parties">
            <div><dt>Amended base compensation</dt><dd>{money(amendment.base_salary)}</dd></div>
            <div><dt>Signing bonus</dt><dd>{money(amendment.signing_bonus)}</dd></div>
            <div><dt>Total compensation</dt><dd>{money(Number(amendment.base_salary) + Number(amendment.signing_bonus))}</dd></div>
          </dl>
          <p>AMS owes the remaining base salary and signing bonus immediately. The original {money(amendment.original_salary_credit)} base payment is credited toward the amended total.</p>
          <p>Additional base paid {money(amendment.salary_correction_paid)} · Bonus paid {money(amendment.bonus_correction_paid)} · Outstanding {money(Number(amendment.base_salary) + Number(amendment.signing_bonus) - Number(amendment.original_salary_credit) - Number(amendment.salary_correction_paid) - Number(amendment.bonus_correction_paid))}</p>
          <p>Source offer {amendment.source_offer_id}</p>
        </>}
      </section>}
      <section><h2>3. Media obligations</h2><p>{t.mandatoryMedia}</p><p className="agreement-preserve">{t.mediaRequirements}</p></section>
      <section><h2>4. Manufacturer obligations</h2><p>The approved manufacturer is <strong>{t.manufacturer}</strong>. The driver must use that manufacturer’s eligible vehicle and observe league branding rules.</p><p className="agreement-preserve">{t.manufacturerRequirements}</p></section>
      <section><h2>5. Sponsor obligations</h2><p className="agreement-preserve">{t.sponsorRequirements}</p><p>Sponsor placement, appearance dates, promotion requirements, conflicting-sponsor restrictions, required evidence, and deadlines must be stated in the agreed requirements. No unsigned additional obligation becomes part of this agreement.</p></section>
      <section><h2>6. Verification, review, and league funding</h2><p>The driver submits evidence for tracked requirements. The owner reviews completion or requests corrections. Missed requirements require review; they do not automatically authorize a fine or wage deduction. Manufacturer, sponsor, and media payments to the team require a separately signed league funding agreement and a verified owner claim.</p></section>
      <section><h2>7. Changes, release, and competing offers</h2><p>Negotiation is not a binding signing. A new proposal supersedes the prior offered version and requires fresh signatures from both parties. Signed versions are preserved. An active driver may not accept a second seat; release, transfer, and buyout must follow league approval and transfer-window rules.</p></section>
      {t.note && <section><h2>8. Additional agreed notes</h2><p className="agreement-preserve">{t.note}</p></section>}
      {numberChanges.filter(x=>x.contract_id===c.id && x.status==="approved").length>0 && <section><h2>League number amendments</h2><p>The original signed terms below remain preserved. These league-approved number changes govern the current assignment; they do not alter compensation.</p>{numberChanges.filter(x=>x.contract_id===c.id && x.status==="approved").map(x=><p key={x.id}>#{x.old_number} → #{x.new_number} · {new Date(x.applied_at).toLocaleString()} · {x.reason} · League review: {x.review_note}</p>)}</section>}
      {c.admin_override && <section><h2>Activated by Super Admin — signatures waived where missing</h2><p>{c.admin_override.reason}</p><p>Authorized {new Date(c.admin_override.authorized_at).toLocaleString()}. Financial override: {c.admin_override.financial_override ? "Yes" : "No"}.</p></section>}
      <section><h2>Acceptance and signatures</h2><p>By typing their registered gamertag and confirming acceptance, each party accepts the document version identified here.</p><div className="agreement-signatures"><Signature value={c.owner_signature} label={c.kind === "independent" ? "League / Super admin" : c.owner_signature?.capacity === "team_delegate" ? "Team authorization — Super Admin delegate" : "Team owner"} /><Signature value={c.driver_signature} label="Driver" /></div></section>
      <footer>Document fingerprint: {c.terms_hash}<br />Issued {new Date(c.created_at).toLocaleString()} · Offer expires {new Date(c.expires_at).toLocaleString()}</footer>
    </article>
    {!closed && isSuperAdmin && !fixedOwnerAgreement && c.kind==="driver" && <section className="career-card"><h2>Administrative override</h2><label>Reason<textarea value={delegationReason} onChange={e=>setDelegationReason(e.target.value)}/></label><label><input type="checkbox" checked={financialOverride} onChange={e=>setFinancialOverride(e.target.checked)}/> Bypass financial restrictions</label><button disabled={busy || delegationReason.trim().length<10} onClick={()=>{if(window.confirm("Activate this contract and payroll without missing signatures?"))onAction("admin_override_contract",{id:c.id,version:c.version,termsHash:c.terms_hash,reason:delegationReason,financialOverride});}}>Override & activate</button></section>}
    {!closed && <section className="career-document-tools career-signing"><h2>Review and sign this version</h2>{jointOwnerDriver && (!c.owner_signature || !c.driver_signature) && <><p>This is your required owner-driver agreement. You are both the team owner and the driver. One acceptance signs your two designated blocks; the league verifies activation after both signatures are recorded.</p><SignForm label="Accept as owner and driver" gamertag={me.gamertag} busy={busy} onSign={acceptBothRoles} /></>}{!jointOwnerDriver && canOwner && !c.owner_signature && <SignForm label={c.kind === "independent" ? "Sign as super admin" : "Sign as owner"} gamertag={me.gamertag} busy={busy} onSign={(signature, consent) => onAction("sign_contract", { id: c.id, party: "owner", signature, consent, version: c.version, termsHash: c.terms_hash })} />}{canDelegateTeamAuthorization && <div className="career-card"><h3>Super Admin — authorize on behalf of team</h3><p>This is your own administrative authorization, not the owner’s personal signature. The driver must still sign. A dedicated server-side <code>admin_sign_contract</code> action must validate your authority and preserve an audit trail; if it is not installed, the action will fail safely.</p><label className="career-form">Reason for delegation<textarea required minLength={10} maxLength={2000} value={delegationReason} onChange={event => setDelegationReason(event.target.value)} placeholder="Owner unavailable; reason and authorization context" /></label>{delegationReason.trim().length >= 10 && <SignForm label="Authorize for team as Super Admin" gamertag={me.gamertag} busy={busy} onSign={(signature, consent) => onAction("admin_sign_contract", { id: c.id, party: "owner", capacity: "team_delegate", signature, consent, version: c.version, termsHash: c.terms_hash, reason: delegationReason.trim() })} />}</div>}{!jointOwnerDriver && canDriver && !c.driver_signature && <SignForm label="Sign as driver" gamertag={me.gamertag} busy={busy} onSign={(signature, consent) => onAction("sign_contract", { id: c.id, party: "driver", signature, consent, version: c.version, termsHash: c.terms_hash })} />}{(canOwner || canDriver || canDelegateTeamAuthorization) && !fixedOwnerAgreement && <div className="career-actions"><button onClick={() => onNegotiate(c)}>Propose changes / Negotiate</button><button disabled={busy} onClick={() => onAction(canDelegateTeamAuthorization && !canOwner ? "admin_decline_contract" : "decline_contract", { id: c.id, version: c.version, termsHash: c.terms_hash })}>Decline this offer</button></div>}</section>}
  </div>;
}
export function FundingDocument({ agreement: a, team, me, owner, onSign, busy, onClose }) {
  return <div className="career-document-view"><div className="career-document-tools"><button onClick={onClose}>← Back</button><button onClick={() => window.print()}>Print / Save PDF</button></div><p className="career-notice">Staff handles the administrative proof and payment requests. Drivers upload through their profiles; owners review the offer and track its status. Previously signed terms and payment conditions still apply.</p><article className="agreement-paper"><header className="agreement-heading"><div>BUDWEISER RACING LEAGUE</div><h1>{a.category.charAt(0).toUpperCase() + a.category.slice(1)} Funding Agreement</h1><p>Agreement {a.id}</p></header><h2>1. Parties and term</h2><p>{a.league_signature?.manufacturer || "The league"} and {team?.name} enter into this agreement for {a.starts_on} through {a.ends_on}.</p><h2>2. Payment and eligible periods</h2><p>{money(a.amount)} per verified claim for the following agreed period(s): {(a.periods || []).join(", ")}. {a.period_description}</p><h2>3. Requirements and verification</h2><p className="agreement-preserve">{a.requirements}</p><DesignTerms terms={a.design_terms} /><h2>4. Claims and owner responsibility</h2><p>{a.design_terms?.supportWorkflow==="staff-managed-v1"?"League staff assembles payment requests from the drivers’ existing uploads after the applicable terms have been met. The owner reviews and signs the offer and remains responsible for the team fulfilling its requirements.":"The owner must submit dated evidence and request league payment after the applicable terms have been met."} The league must verify and approve each claim before disbursement. A period may be paid only once. Amounts are gross; the existing league manufacturer funding tax applies to manufacturer payments when configured. The owner remains responsible for driver compensation when due, regardless of the status of a league claim. Required interviews do not create a separate interview bonus for drivers.</p><div className="agreement-signatures"><Signature value={a.league_signature} label={a.league_signature?.capacity || "League / Super admin"} /><Signature value={a.owner_signature} label="Team owner" /></div><footer>Document fingerprint: {a.league_signature?.termsHash}<br />Issued {new Date(a.created_at).toLocaleString()}</footer></article>{owner && a.status === "offered" && <div className="career-document-tools"><SignForm gamertag={me.gamertag} busy={busy} onSign={(signature) => onSign(signature)} /></div>}</div>;
}
