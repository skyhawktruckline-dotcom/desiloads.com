import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Flag, LockKeyhole, Paperclip } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { Layout } from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { formatDateTime } from "@/lib/format";
import { ACCEPTED_FILES, DISPUTE_REASONS, openBase64File, readFileAsBase64 } from "@/lib/files";
import { trpc } from "@/providers/trpc";

function Gate() {
  const navigate = useNavigate();
  return <Layout><main className="auth-gate"><LockKeyhole size={32} /><span className="eyebrow">DISPUTES</span><h1>Sign in to see your disputes.</h1><button className="button button-primary" onClick={() => navigate("/login")}>Sign in <ArrowRight size={18} /></button></main></Layout>;
}

export function DisputeList() {
  const { isAuthenticated, isLoading } = useAuth();
  const list = trpc.trust.myDisputes.useQuery(void 0, { enabled: isAuthenticated, retry: false });
  if (!isLoading && !isAuthenticated) return <Gate />;
  return <Layout><main className="settings-page trust-page">
    <div className="notifications-heading"><div><span className="eyebrow">DISPUTES & REPORTS</span><h1>Problems, handled in writing.</h1><p>Open a dispute from a load's tracking page. Every message and file is kept on the record for our review team.</p></div></div>
    <section className="settings-section">
      {list.data?.length ? list.data.map(({ dispute, reference }) => <Link key={dispute.id} to={`/disputes/${dispute.id}`} className="activity-row"><div><span className="mono">{dispute.kind === "report" ? "REPORT" : "DISPUTE"} #{dispute.id}{reference ? ` · ${reference}` : ""}</span><strong>{DISPUTE_REASONS[dispute.reason]}</strong><small>Opened {formatDateTime(dispute.createdAt)}</small></div><span className={`trust-status trust-status-${dispute.status}`}>{dispute.status.replace("_", " ")}</span></Link>)
        : <div className="activity-empty"><p>{list.isLoading ? "Loading…" : "No disputes or reports."}</p><Link to="/activity">Go to My activity <ArrowRight size={15} /></Link></div>}
    </section>
  </main></Layout>;
}

export function DisputeDetail() {
  const { id } = useParams();
  const disputeId = Number(id);
  const { isAuthenticated, isLoading } = useAuth();
  const utils = trpc.useUtils();
  const data = trpc.trust.dispute.useQuery({ id: disputeId }, { enabled: isAuthenticated && disputeId > 0, retry: false });
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [resolution, setResolution] = useState("");
  const post = trpc.trust.postDisputeMessage.useMutation({ onSuccess: async () => { setBody(""); setFile(null); await utils.trust.dispute.invalidate({ id: disputeId }); toast.success("Added to the dispute"); }, onError: (e) => toast.error(e.message) });
  const setStatus = trpc.trust.adminSetDispute.useMutation({ onSuccess: async () => { setResolution(""); await utils.trust.dispute.invalidate({ id: disputeId }); toast.success("Dispute updated"); }, onError: (e) => toast.error(e.message) });
  if (!isLoading && !isAuthenticated) return <Gate />;
  if (data.isError) return <Layout><main className="settings-page"><div className="activity-empty"><p>{data.error.message}</p><Link to="/disputes">Back</Link></div></main></Layout>;
  if (!data.data) return <Layout><main className="settings-page"><div className="activity-empty"><p>Loading dispute…</p></div></main></Layout>;
  const d = data.data;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    let encoded;
    if (file) { try { encoded = await readFileAsBase64(file); } catch (e) { return toast.error(e instanceof Error ? e.message : "Could not read file"); } }
    post.mutate({ id: disputeId, body, file: encoded });
  };
  return <Layout><main className="settings-page trust-page">
    <Link to={d.admin ? "/admin/trust" : "/disputes"} className="trust-back"><ArrowLeft size={15} />{d.admin ? "Review queue" : "All disputes"}</Link>
    <div className="notifications-heading"><div><span className="eyebrow">{d.dispute.kind === "report" ? "REPORT" : "DISPUTE"} #{d.dispute.id}{d.load ? ` · LOAD ${d.load.reference}` : ""}</span><h1>{DISPUTE_REASONS[d.dispute.reason]}</h1><p>Opened by {d.openedBy} {d.against ? `· about ${d.against}` : ""} · {formatDateTime(d.dispute.createdAt)}</p></div><span className={`trust-status trust-status-${d.dispute.status}`}>{d.dispute.status.replace("_", " ")}</span></div>
    <div className="settings-layout">
      <div className="settings-main">
        <section className="settings-section">
          <div className="relay-thread">{d.messages.map((m) => <div key={m.id} className={`relay-msg ${m.mine ? "mine" : ""} ${m.fromAdmin ? "admin" : ""}`}><small>{m.mine ? "You" : m.author} · {formatDateTime(m.createdAt)}</small><p>{m.body}</p>{m.hasFile && <button className="text-button" onClick={async () => openBase64File(await utils.trust.disputeFile.fetch({ messageId: m.id }))}><Paperclip size={13} />{m.fileName}</button>}</div>)}</div>
          {d.dispute.status !== "resolved" ? <form className="trust-form" onSubmit={submit}>
            <label>Add a message or evidence<textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} required maxLength={5000} /></label>
            <label>Attachment<input type="file" accept={ACCEPTED_FILES} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
            <button className="button button-primary" disabled={post.isPending}>Add to dispute<ArrowRight size={16} /></button>
          </form> : <p className="verified-line">Resolved {d.dispute.resolvedAt ? formatDateTime(d.dispute.resolvedAt) : ""}: {d.dispute.resolution}</p>}
        </section>
        {d.admin && <section className="settings-section">
          <div className="settings-section-title"><Flag size={21} /><div><h2>Admin decision</h2><p>Both parties see status changes in the thread.</p></div></div>
          <label className="trust-form">Resolution / note<textarea value={resolution} onChange={(e) => setResolution(e.target.value)} rows={3} maxLength={5000} /></label>
          <div className="trust-actions">
            <button className="button button-secondary" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: disputeId, status: "under_review", resolution: resolution || undefined })}>Mark under review</button>
            <button className="button button-primary" disabled={setStatus.isPending || !resolution} onClick={() => setStatus.mutate({ id: disputeId, status: "resolved", resolution })}>Resolve</button>
          </div>
        </section>}
      </div>
      <aside className="settings-aside"><Flag size={26} /><h2>How disputes work</h2><ul><li>Open: waiting for the other side and our team.</li><li>Under review: our team is checking the rate confirmation, BOL, POD and messages.</li><li>Resolved: the outcome is written here and stays on both companies' record.</li><li>DesiLoads doesn't hold funds, so outcomes are recorded, not paid out.</li></ul>{d.load && <Link to={`/loads/${d.load.id}/trust`}>Open load tracking <ArrowRight size={15} /></Link>}</aside>
    </div>
  </main></Layout>;
}
