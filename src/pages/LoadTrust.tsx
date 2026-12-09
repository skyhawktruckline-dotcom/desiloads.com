import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, CircleCheck, Flag, LockKeyhole, MapPin, MessageSquare, Navigation, Star, TriangleAlert } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { Layout } from "@/components/Layout";
import { TrustCard, type TrustSummary } from "@/components/trust/TrustBadge";
import { useAuth } from "@/hooks/useAuth";
import { formatDateTime, formatRate } from "@/lib/format";
import { ACCEPTED_FILES, DISPUTE_REASONS, MILESTONE_LABELS, openBase64File, readFileAsBase64 } from "@/lib/files";
import { trpc } from "@/providers/trpc";

const ORDER = ["booked", "picked_up", "in_transit", "delivered", "pod_uploaded", "payment_received"] as const;

function ScoreInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return <div className="score-input"><span>{label}</span><div>{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} aria-label={`${label} ${n}`} className={n <= value ? "on" : ""} onClick={() => onChange(n)}><Star size={18} fill={n <= value ? "currentColor" : "none"} /></button>)}</div></div>;
}

export default function LoadTrust() {
  const { id } = useParams();
  const loadId = Number(id);
  const { isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const data = trpc.trust.load.useQuery({ loadId }, { enabled: isAuthenticated && loadId > 0, retry: false });
  const refresh = () => utils.trust.load.invalidate({ loadId });
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [note, setNote] = useState("");
  const [pod, setPod] = useState<File | null>(null);
  const [rating, setRating] = useState(5);
  const [onTime, setOnTime] = useState(5);
  const [communication, setCommunication] = useState(5);
  const [paymentOrCare, setPaymentOrCare] = useState(5);
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState("non_payment");
  const [disputeText, setDisputeText] = useState("");
  const [evidence, setEvidence] = useState<File | null>(null);
  const [showDispute, setShowDispute] = useState(false);

  const addMilestone = trpc.trust.addMilestone.useMutation({ onSuccess: async () => { setNote(""); setCity(""); setRegion(""); setPod(null); await refresh(); toast.success("Tracking updated"); }, onError: (e) => toast.error("Could not update tracking", { description: e.message }) });
  const review = trpc.trust.submitReview.useMutation({ onSuccess: async () => { await refresh(); toast.success("Review posted"); }, onError: (e) => toast.error("Could not post review", { description: e.message }) });
  const send = trpc.trust.sendMessage.useMutation({ onSuccess: async (r) => { setMessage(""); await refresh(); if (r.flagged) toast.warning("Message sent and flagged for review", { description: "Never share bank changes, phone numbers or pickup numbers outside the load thread." }); }, onError: (e) => toast.error(e.message) });
  const openDispute = trpc.trust.openDispute.useMutation({ onSuccess: (r) => { toast.success("Dispute opened"); navigate(`/disputes/${r.id}`); }, onError: (e) => toast.error("Could not open dispute", { description: e.message }) });
  const fileQuery = trpc.useUtils().trust.milestoneFile;

  if (!isLoading && !isAuthenticated) return <Layout><main className="auth-gate"><LockKeyhole size={32} /><span className="eyebrow">LOAD TRACKING</span><h1>Sign in to see this load.</h1><button className="button button-primary" onClick={() => navigate("/login")}>Sign in <ArrowRight size={18} /></button></main></Layout>;
  if (data.isError) return <Layout><main className="settings-page"><div className="activity-empty"><p>{data.error.message}</p><Link to="/activity">Back to My activity</Link></div></main></Layout>;
  if (!data.data) return <Layout><main className="settings-page"><div className="activity-empty"><p>Loading load…</p></div></main></Layout>;
  const d = data.data;
  const reachedIdx = Math.max(-1, ...d.reached.map((s) => ORDER.indexOf(s as typeof ORDER[number])));
  const next = ORDER.slice(reachedIdx + 1).filter((s) => s !== "payment_received" || d.side === "carrier")[0];
  const canTrack = Boolean(d.side) && Boolean(d.carrier);

  const submitMilestone = async (event: FormEvent) => {
    event.preventDefault();
    if (!next) return;
    let file;
    if (next === "pod_uploaded") {
      if (!pod) return toast.error("Attach the signed POD / BOL.");
      try { file = await readFileAsBase64(pod); } catch (e) { return toast.error(e instanceof Error ? e.message : "Could not read file"); }
    }
    addMilestone.mutate({ loadId, kind: "milestone", status: next, city: city || undefined, region: region || undefined, note: note || undefined, file });
  };
  const submitCheckCall = (event: FormEvent) => { event.preventDefault(); addMilestone.mutate({ loadId, kind: "check_call", city, region: region || undefined, note: note || undefined }); };
  const submitDispute = async (event: FormEvent) => {
    event.preventDefault();
    let file;
    if (evidence) { try { file = await readFileAsBase64(evidence); } catch (e) { return toast.error(e instanceof Error ? e.message : "Could not read file"); } }
    openDispute.mutate({ kind: "dispute", loadId, reason: reason as never, description: disputeText, file });
  };

  return <Layout><main className="settings-page trust-page">
    <Link to="/activity" className="trust-back"><ArrowLeft size={15} />My activity</Link>
    <div className="notifications-heading"><div><span className="eyebrow">LOAD {d.load.reference}{d.load.isSample ? " · EXAMPLE LOAD" : ""}</span><h1>{d.load.originCity}, {d.load.originRegion} → {d.load.destinationCity}, {d.load.destinationRegion}</h1><p>{formatRate(d.load.rateCents, d.load.currency)} · {d.load.equipment} · pickup {formatDateTime(d.load.pickupAt)}</p></div><span className="trust-side">{d.side === "poster" ? "You posted this load" : d.side === "carrier" ? "You're the carrier" : "Admin view"}</span></div>
    <div className="settings-layout">
      <div className="settings-main">
        <section className="settings-section">
          <div className="settings-section-title"><Navigation size={21} /><div><h2>Status milestones</h2><p>Both sides update the load as it moves. Live GPS/ELD tracking is coming later; for now use milestones and check calls.</p></div></div>
          <ol className="milestone-track">{ORDER.map((s, i) => <li key={s} className={i <= reachedIdx ? "done" : i === reachedIdx + 1 ? "next" : ""}><span>{i <= reachedIdx ? <CircleCheck size={16} /> : i + 1}</span>{MILESTONE_LABELS[s]}</li>)}</ol>
          {!d.carrier && <p className="settings-help">Tracking starts when a carrier books this load.</p>}
          {canTrack && next && <form className="trust-form" onSubmit={submitMilestone}>
            <div className="trust-grid-3"><label>City<input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Optional" /></label><label>State / prov.<input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="ON" maxLength={40} /></label><label>Note<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></label></div>
            {next === "pod_uploaded" && <label>Signed POD / BOL<input type="file" accept={ACCEPTED_FILES} onChange={(e) => setPod(e.target.files?.[0] ?? null)} required /></label>}
            <div className="trust-actions">
              <button className="button button-primary" disabled={addMilestone.isPending}>Mark “{MILESTONE_LABELS[next]}”<ArrowRight size={16} /></button>
              <button type="button" className="button button-secondary" disabled={addMilestone.isPending || !city} onClick={submitCheckCall}><MapPin size={16} />Log check call</button>
            </div>
          </form>}
          <div className="trust-list">{d.milestones.length ? [...d.milestones].reverse().map((m) => <div className="activity-row" key={m.id}><div><span className="mono">{m.kind === "check_call" ? "CHECK CALL" : MILESTONE_LABELS[m.status ?? ""]}</span><strong>{[m.city, m.region].filter(Boolean).join(", ") || "—"}</strong><small>{formatDateTime(m.createdAt)}{m.note ? ` · ${m.note}` : ""}</small></div>{m.hasFile && <button className="text-button" onClick={async () => openBase64File(await fileQuery.fetch({ id: m.id }))}>View POD</button>}</div>) : <p className="settings-help">No updates yet.</p>}</div>
        </section>

        <section className="settings-section">
          <div className="settings-section-title"><MessageSquare size={21} /><div><h2>Load messages</h2><p>Talk here instead of sharing personal emails or phone numbers. Messages mentioning bank changes, wires or contact details are flagged for our team.</p></div></div>
          <div className="relay-thread">{d.messages.length ? d.messages.map((m) => <div key={m.id} className={`relay-msg ${m.mine ? "mine" : ""}`}><small>{m.mine ? "You" : m.author}{" · "}{formatDateTime(m.createdAt)}{m.flagged && <b className="relay-flag"><TriangleAlert size={12} />flagged</b>}</small><p>{m.body}</p></div>) : <p className="settings-help">No messages yet.</p>}</div>
          {d.side && <form className="relay-form" onSubmit={(e) => { e.preventDefault(); send.mutate({ loadId, body: message }); }}><input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message the other party" required maxLength={2000} /><button className="button button-primary" disabled={send.isPending}>Send</button></form>}
        </section>

        <section className="settings-section">
          <div className="settings-section-title"><Star size={21} /><div><h2>Review</h2><p>Each side can leave one review per load once it's delivered.</p></div></div>
          {d.myReview ? <p className="verified-line"><CircleCheck size={16} />You rated this load {d.myReview.rating}/5.</p>
            : d.canReview ? <form className="trust-form" onSubmit={(e) => { e.preventDefault(); review.mutate({ loadId, rating, onTime, communication, paymentOrCare, comment: comment || undefined }); }}>
              <ScoreInput label="Overall" value={rating} onChange={setRating} />
              <ScoreInput label={d.side === "poster" ? "On-time pickup & delivery" : "Accurate load details"} value={onTime} onChange={setOnTime} />
              <ScoreInput label="Communication" value={communication} onChange={setCommunication} />
              <ScoreInput label={d.side === "poster" ? "Care of freight" : "Paid as agreed"} value={paymentOrCare} onChange={setPaymentOrCare} />
              <label>Comment<textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={3} placeholder="What should others know?" /></label>
              <button className="button button-primary" disabled={review.isPending}>Post review<ArrowRight size={16} /></button>
            </form> : <p className="settings-help">{d.completed ? "Reviews are closed for this load." : "Reviews open once the load is marked delivered."}</p>}
          {d.reviews.filter((r) => r.reviewerUserId !== d.myReview?.reviewerUserId).map((r) => <p key={r.id} className="settings-help">The {r.reviewerRole} rated this load {r.rating}/5{r.comment ? `: “${r.comment}”` : "."}</p>)}
        </section>

        <section className="settings-section">
          <div className="settings-section-title"><Flag size={21} /><div><h2>Disputes</h2><p>Payment, rate, damage or double-brokering problems. Attach the rate confirmation, BOL or POD as evidence.</p></div></div>
          {d.disputes.map((x) => <Link key={x.id} to={`/disputes/${x.id}`} className="activity-row"><div><span className="mono">DISPUTE #{x.id}</span><strong>{DISPUTE_REASONS[x.reason]}</strong><small>Opened {formatDateTime(x.createdAt)}</small></div><span className={`trust-status trust-status-${x.status}`}>{x.status.replace("_", " ")}</span></Link>)}
          {d.side && (showDispute ? <form className="trust-form" onSubmit={submitDispute}>
            <label>Reason<select value={reason} onChange={(e) => setReason(e.target.value)}>{Object.entries(DISPUTE_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>What happened?<textarea value={disputeText} onChange={(e) => setDisputeText(e.target.value)} minLength={10} maxLength={5000} rows={4} required /></label>
            <label>Evidence (rate con, BOL, POD, photos)<input type="file" accept={ACCEPTED_FILES} onChange={(e) => setEvidence(e.target.files?.[0] ?? null)} /></label>
            <button className="button button-primary" disabled={openDispute.isPending}>Open dispute<ArrowRight size={16} /></button>
          </form> : <button className="button button-secondary" onClick={() => setShowDispute(true)}><Flag size={16} />Open a dispute</button>)}
        </section>
      </div>
      <aside className="settings-aside trust-aside">
        {d.poster?.summary && <TrustCard userId={d.poster.userId} name={d.poster.name} summary={d.poster.summary as TrustSummary} label="BROKER / SHIPPER" />}
        {d.carrier?.summary && <TrustCard userId={d.carrier.userId} name={d.carrier.name} summary={d.carrier.summary as TrustSummary} label="CARRIER" />}
        <h2>Payment protection</h2>
        <ul><li>DesiLoads never holds or moves money.</li><li>Carriers confirm “Payment received”; that builds the broker's real days-to-pay.</li><li>Escrow and guaranteed payment are planned with a licensed payments partner.</li></ul>
      </aside>
    </div>
  </main></Layout>;
}
