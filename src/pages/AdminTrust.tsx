import { useState } from "react";
import { ArrowRight, FileText, Flag, LockKeyhole, ShieldCheck, TriangleAlert } from "lucide-react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Layout } from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { formatDateTime } from "@/lib/format";
import { DISPUTE_REASONS, INSURANCE_KINDS, openBase64File } from "@/lib/files";
import { trpc } from "@/providers/trpc";

type Tab = "verifications" | "insurance" | "disputes" | "messages";

export default function AdminTrust() {
  const { isAuthenticated } = useAuth();
  const utils = trpc.useUtils();
  const admin = trpc.trust.isAdmin.useQuery(void 0, { enabled: isAuthenticated, retry: false });
  const queue = trpc.trust.adminQueue.useQuery(void 0, { enabled: Boolean(admin.data?.admin), retry: false });
  const [tab, setTab] = useState<Tab>("verifications");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const refresh = () => utils.trust.adminQueue.invalidate();
  const reviewProfile = trpc.trust.adminReviewProfile.useMutation({ onSuccess: async () => { await refresh(); toast.success("Verification updated"); }, onError: (e) => toast.error(e.message) });
  const reviewInsurance = trpc.trust.adminReviewInsurance.useMutation({ onSuccess: async () => { await refresh(); toast.success("Certificate updated"); }, onError: (e) => toast.error(e.message) });
  if (!admin.data?.admin) return <Layout><main className="auth-gate"><LockKeyhole size={32} /><span className="eyebrow">ADMIN</span><h1>Admins only.</h1><p>{admin.isLoading ? "Checking access…" : "This review queue is limited to DesiLoads administrators."}</p></main></Layout>;
  const q = queue.data;
  const pendingProfiles = q?.profiles.filter((p) => p.profile.status === "pending") ?? [];
  const pendingDocs = q?.insurance.filter((d) => d.status === "pending") ?? [];
  const counts: Record<Tab, number> = { verifications: pendingProfiles.length, insurance: pendingDocs.length, disputes: q?.disputes.length ?? 0, messages: q?.flaggedMessages.length ?? 0 };
  const labels: Record<Tab, string> = { verifications: "Verifications", insurance: "Insurance", disputes: "Disputes & reports", messages: "Flagged messages" };
  return <Layout><main className="settings-page trust-page admin-page">
    <div className="notifications-heading"><div><span className="eyebrow">ADMIN · TRUST & SAFETY</span><h1>Review queue</h1><p>Approve companies, certificates and disputes. Everything here is staging data.</p></div></div>
    <div className="trust-segment admin-tabs" role="tablist">{(Object.keys(labels) as Tab[]).map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>{labels[t]} <b>{counts[t]}</b></button>)}</div>
    {tab === "verifications" && <section className="settings-section">
      {q?.profiles.length ? q.profiles.map(({ profile, email, name, company, role, flags, aliases }) => <div className="admin-card" key={profile.id}>
        <div className="admin-card-head"><div><span className="mono">{role.toUpperCase()} · {profile.country}</span><h3>{profile.legalName || company || name}</h3><small>{email}</small></div><span className={`trust-status trust-status-${profile.status}`}>{profile.status}</span></div>
        <dl className="admin-facts">
          <div><dt>USDOT</dt><dd>{profile.dotNumber ?? "—"}</dd></div><div><dt>MC</dt><dd>{profile.mcNumber ?? "—"}</dd></div>
          {profile.country === "CA" && <><div><dt>NSC</dt><dd>{profile.nscNumber ?? "—"} {profile.nscJurisdiction ?? ""}</dd></div><div><dt>CVOR</dt><dd>{profile.cvorNumber ?? "—"}</dd></div></>}
          <div><dt>FMCSA name</dt><dd>{profile.fmcsaLegalName ?? (profile.fmcsaCheckedAt ? "—" : "Not checked")}</dd></div>
          <div><dt>Authority</dt><dd>{profile.fmcsaAuthorityStatus ?? "—"}</dd></div>
          <div><dt>USDOT status</dt><dd>{profile.fmcsaUsdotStatus ?? "—"}</dd></div>
          <div><dt>Safety rating</dt><dd>{profile.fmcsaSafetyRating ?? "—"}</dd></div>
          <div><dt>Operating since</dt><dd>{profile.operatingSince ?? "—"}</dd></div>
        </dl>
        {[...flags, ...aliases].length > 0 && <ul className="fmcsa-flags">{[...flags, ...aliases].map((f) => <li key={f}><TriangleAlert size={14} />{f}</li>)}</ul>}
        {profile.country === "CA" && <p className="settings-help">Check NSC with the issuing province; for Ontario use the MTO Carrier Safety Rating enquiry with the CVOR number.</p>}
        <div className="admin-actions"><input placeholder="Note to the company (optional)" value={notes[`p${profile.id}`] ?? ""} onChange={(e) => setNotes({ ...notes, [`p${profile.id}`]: e.target.value })} />
          <button className="button button-primary" disabled={reviewProfile.isPending} onClick={() => reviewProfile.mutate({ id: profile.id, decision: "verified", note: notes[`p${profile.id}`] })}><ShieldCheck size={15} />Verify</button>
          <button className="button button-secondary" disabled={reviewProfile.isPending} onClick={() => reviewProfile.mutate({ id: profile.id, decision: "rejected", note: notes[`p${profile.id}`] })}>Reject</button></div>
      </div>) : <p className="settings-help">{queue.isLoading ? "Loading…" : "No verification profiles yet."}</p>}
    </section>}
    {tab === "insurance" && <section className="settings-section">
      {q?.insurance.length ? q.insurance.map((doc) => <div className="admin-card" key={doc.id}>
        <div className="admin-card-head"><div><span className="mono">{INSURANCE_KINDS[doc.kind]}</span><h3>{doc.company || doc.name}</h3><small>{doc.insurer}{doc.policyNumber ? ` · policy ${doc.policyNumber}` : ""}{doc.coverageCents ? ` · $${(doc.coverageCents / 100).toLocaleString()}` : ""} · expires {new Date(doc.expiresAt).toLocaleDateString("en-CA")}</small></div><span className={`trust-status trust-status-${doc.status}`}>{doc.status}</span></div>
        <div className="admin-actions"><button className="text-button" onClick={async () => openBase64File(await utils.trust.adminInsuranceFile.fetch({ id: doc.id }))}><FileText size={14} />{doc.fileName}</button>
          <input placeholder="Note (optional)" value={notes[`i${doc.id}`] ?? ""} onChange={(e) => setNotes({ ...notes, [`i${doc.id}`]: e.target.value })} />
          <button className="button button-primary" disabled={reviewInsurance.isPending} onClick={() => reviewInsurance.mutate({ id: doc.id, decision: "approved", note: notes[`i${doc.id}`] })}>Approve</button>
          <button className="button button-secondary" disabled={reviewInsurance.isPending} onClick={() => reviewInsurance.mutate({ id: doc.id, decision: "rejected", note: notes[`i${doc.id}`] })}>Reject</button></div>
      </div>) : <p className="settings-help">No certificates uploaded.</p>}
    </section>}
    {tab === "disputes" && <section className="settings-section">
      {q?.disputes.length ? q.disputes.map(({ dispute, reference }) => <Link key={dispute.id} to={`/disputes/${dispute.id}`} className="activity-row"><div><span className="mono">{dispute.kind.toUpperCase()} #{dispute.id}{reference ? ` · ${reference}` : ""}</span><strong>{DISPUTE_REASONS[dispute.reason]}</strong><small>{formatDateTime(dispute.createdAt)} · {dispute.description.slice(0, 90)}</small></div><span className={`trust-status trust-status-${dispute.status}`}>{dispute.status.replace("_", " ")}</span></Link>) : <p className="settings-help">No open disputes or reports.</p>}
    </section>}
    {tab === "messages" && <section className="settings-section">
      {q?.flaggedMessages.length ? q.flaggedMessages.map((m) => <Link key={m.id} to={`/loads/${m.loadId}/trust`} className="activity-row"><div><span className="mono">{m.reference}</span><strong>{m.body.slice(0, 140)}</strong><small>{formatDateTime(m.createdAt)}</small></div><Flag size={16} /></Link>) : <p className="settings-help">No flagged messages.</p>}
    </section>}
    <p className="settings-help"><Link to="/trust">Your own verification <ArrowRight size={13} /></Link></p>
  </main></Layout>;
}
