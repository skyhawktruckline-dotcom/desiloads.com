import { useState, type FormEvent } from "react";
import { ArrowRight, Flag, Star } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { Layout } from "@/components/Layout";
import { TrustBadge, TrustCard, type TrustSummary } from "@/components/trust/TrustBadge";
import { useAuth } from "@/hooks/useAuth";
import { formatShortDate } from "@/lib/format";
import { DISPUTE_REASONS } from "@/lib/files";
import { trpc } from "@/providers/trpc";

export default function Company() {
  const { id } = useParams();
  const userId = Number(id);
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const data = trpc.trust.company.useQuery({ userId }, { enabled: userId > 0, retry: false });
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("double_brokering");
  const [text, setText] = useState("");
  const report = trpc.trust.openDispute.useMutation({ onSuccess: (r) => { toast.success("Report sent to the DesiLoads review team"); navigate(`/disputes/${r.id}`); }, onError: (e) => toast.error(e.message) });
  if (data.isError) return <Layout><main className="settings-page"><div className="activity-empty"><p>{data.error.message}</p></div></main></Layout>;
  if (!data.data) return <Layout><main className="settings-page"><div className="activity-empty"><p>Loading company…</p></div></main></Layout>;
  const c = data.data;
  const submit = (event: FormEvent) => { event.preventDefault(); report.mutate({ kind: "report", againstUserId: userId, reason: reason as never, description: text }); };
  return <Layout><main className="settings-page trust-page">
    <div className="notifications-heading"><div><span className="eyebrow">{c.role === "broker" ? "BROKER / SHIPPER" : "CARRIER"} PROFILE</span><h1>{c.name}</h1><p>On DesiLoads since {formatShortDate(c.memberSince)} {new Date(c.memberSince).getFullYear()}</p></div><TrustBadge badge={c.summary.badge as TrustSummary["badge"]} /></div>
    <div className="settings-layout">
      <div className="settings-main">
        <section className="settings-section">
          <div className="settings-section-title"><Star size={21} /><div><h2>Reviews from completed loads</h2><p>Only the other party on a delivered load can leave a review.</p></div></div>
          {c.reviews.length ? c.reviews.map((r) => <div className="activity-row" key={r.id}><div><span className="mono">{r.reference} · from {r.reviewerRole}</span><strong>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</strong><small>{r.comment || "No comment"}</small></div><small>{formatShortDate(r.createdAt)}</small></div>) : <p className="settings-help">No reviews yet.</p>}
        </section>
        {isAuthenticated && user?.id !== userId && <section className="settings-section">
          <div className="settings-section-title"><Flag size={21} /><div><h2>Report this company</h2><p>Suspect double brokering, impersonation or fraud? Tell our team. Reports are reviewed before any action.</p></div></div>
          {reporting ? <form className="trust-form" onSubmit={submit}>
            <label>Reason<select value={reason} onChange={(e) => setReason(e.target.value)}>{Object.entries(DISPUTE_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Details<textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} minLength={10} required /></label>
            <button className="button button-primary" disabled={report.isPending}>Send report<ArrowRight size={16} /></button>
          </form> : <button className="button button-secondary" onClick={() => setReporting(true)}><Flag size={16} />Report a problem</button>}
        </section>}
      </div>
      <aside className="settings-aside"><TrustCard userId={c.userId} name={c.name} summary={c.summary as TrustSummary} label="TRUST SNAPSHOT" /><Link to="/board">Back to loads <ArrowRight size={15} /></Link></aside>
    </div>
  </main></Layout>;
}
