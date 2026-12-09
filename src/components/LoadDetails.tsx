import { useState } from "react";
import { ArrowRight, Check, Clipboard, PackageCheck, ShieldCheck, Zap } from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import type { Load } from "@contracts/types";
import { useAuth } from "@/hooks/useAuth";
import { formatDateTime, formatRate, ratePerMile } from "@/lib/format";
import { trpc } from "@/providers/trpc";
import { RouteMap } from "./RouteMap";
import { TrustCard, type TrustSummary } from "./trust/TrustBadge";

export function LoadDetails({ load, onBooked, onClose }: { load: Load; onBooked?: () => void; onClose?: () => void }) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [copied, setCopied] = useState(false);
  const posterTrust = trpc.trust.company.useQuery({ userId: load.postedByUserId ?? 0 }, { enabled: Boolean(load.postedByUserId), retry: false });
  const booking = trpc.loads.book.useMutation({
    onSuccess: (updated) => {
      toast.success(`Load ${updated.reference} booked`, { description: "It is now available under My activity." });
      utils.loads.list.invalidate();
      utils.loads.myActivity.invalidate();
      onBooked?.();
    },
    onError: (error) => toast.error("Could not book this load", { description: error.message }),
  });
  const book = () => {
    if (!isAuthenticated) return navigate("/login");
    booking.mutate({ loadId: load.id });
  };
  const copy = async () => {
    const text = `${load.reference}: ${load.originCity}, ${load.originRegion} → ${load.destinationCity}, ${load.destinationRegion} — ${formatRate(load.rateCents, load.currency)}`;
    try { await navigator.clipboard.writeText(text); } catch { /* clipboard may be unavailable in a preview */ }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };
  return <div className="load-details">
    <RouteMap load={load} compact />
    <div className="details-body">
      <div className="details-heading"><div><span className="mono detail-ref">{load.reference}{load.isSample ? " · EXAMPLE LOAD" : ""}</span><h2>{load.isSample ? "Example load: " : ""}{load.originCity} to {load.destinationCity}</h2></div><button onClick={copy} className="icon-button" aria-label="Copy load details" title="Copy load details">{copied ? <Check size={18} /> : <Clipboard size={18} />}</button></div>
      <div className="details-rate"><strong>{formatRate(load.rateCents, load.currency)}</strong><span>{ratePerMile(load)} · {load.distanceMiles} loaded miles</span></div>
      <div className="detail-grid">
        <div><span>Pickup</span><strong>{formatDateTime(load.pickupAt)}</strong><small>{load.originCity}, {load.originRegion} {load.originCountry}</small></div>
        <div><span>Delivery</span><strong>{formatDateTime(load.deliveryAt)}</strong><small>{load.destinationCity}, {load.destinationRegion} {load.destinationCountry}</small></div>
        <div><span>Equipment</span><strong>{load.equipment}</strong><small>{load.loadType} · {load.weightLbs.toLocaleString()} lb</small></div>
        <div><span>Commodity</span><strong>{load.commodity}</strong><small>{load.deadheadMiles} miles deadhead</small></div>
      </div>
      <div className="broker-panel">
        <div className="broker-title"><span><ShieldCheck size={18} />{load.brokerVerified ? "Verified broker" : "Broker snapshot"}</span>{load.quickPay && <b><Zap size={13} />Quick Pay</b>}</div>
        <h3>{load.brokerCompany}</h3>
        <div className="broker-stats"><div><strong>{load.brokerCreditScore ?? "—"}</strong><span>Credit score</span></div><div><strong>{load.brokerDaysToPay ?? "—"} days</strong><span>Average to pay</span></div></div>
      </div>
      {posterTrust.data && <TrustCard userId={posterTrust.data.userId} name={posterTrust.data.name} summary={posterTrust.data.summary as TrustSummary} label="POSTED BY · TRUST PROFILE" />}
      {(load.borderRequirement || load.requirements) && <div className="requirements"><span>BEFORE YOU BOOK</span>{load.borderRequirement && <p><b>Border:</b> {load.borderRequirement}</p>}{load.requirements && <p>{load.requirements}</p>}</div>}
      <button className="button button-primary book-button" onClick={book} disabled={booking.isPending || load.status !== "open" || load.isSample}>{load.isSample ? "Example load — not bookable" : booking.isPending ? "Booking…" : load.status === "open" ? <>Book this load <PackageCheck size={18} /></> : "Load booked"}</button>
      <p className="book-note">{load.isSample ? "Example loads show how the board works. They can't be booked or paid for." : isAuthenticated ? "Booking confirms your interest and adds the load to your activity." : "Sign in to book. Browsing is always free."}</p>
      {onClose && <button className="text-button details-close" onClick={onClose}>Back to results <ArrowRight size={14} /></button>}
    </div>
  </div>;
}
