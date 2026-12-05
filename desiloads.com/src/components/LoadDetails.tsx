import { useState } from "react";
import { useNavigate } from "react-router";
import { ArrowUpRight, Check, Clipboard, ShieldCheck, Zap } from "lucide-react";
import { toast } from "sonner";
import type { Load } from "@contracts/types";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { formatDate, money, ratePerMile } from "@/lib/load-utils";
import { RouteMap } from "./RouteMap";

export function LoadDetails({ load, onBooked, onClose }: { load: Load; onBooked?: () => void; onClose?: () => void }) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [copied, setCopied] = useState(false);
  const book = trpc.loads.book.useMutation({
    onSuccess: (result) => {
      toast.success(`Load ${result.reference} booked`, { description: "It is now available under My activity." });
      utils.loads.list.invalidate();
      utils.loads.myActivity.invalidate();
      onBooked?.();
    },
    onError: (error) => toast.error("Could not book this load", { description: error.message }),
  });

  const handleBook = () => {
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    book.mutate({ loadId: load.id });
  };

  const copyLoad = async () => {
    const text = `${load.reference}: ${load.originCity}, ${load.originRegion} → ${load.destinationCity}, ${load.destinationRegion} — ${money(load.rateCents, load.currency)}`;
    try { await navigator.clipboard.writeText(text); } catch { /* clipboard may be unavailable in preview */ }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="load-details">
      <RouteMap load={load} compact />
      <div className="details-body">
        <div className="details-heading">
          <div><span className="mono detail-ref">{load.reference}{load.isSample ? " · SAMPLE" : ""}</span><h2>{load.originCity} to {load.destinationCity}</h2></div>
          <button onClick={copyLoad} className="icon-button" aria-label="Copy load details" title="Copy load details">{copied ? <Check size={18} /> : <Clipboard size={18} />}</button>
        </div>
        <div className="details-rate"><strong>{money(load.rateCents, load.currency)}</strong><span>{ratePerMile(load)} · {load.distanceMiles} loaded miles</span></div>
        <div className="detail-grid">
          <div><span>Pickup</span><strong>{formatDate(load.pickupAt)}</strong><small>{load.originCity}, {load.originRegion} {load.originCountry}</small></div>
          <div><span>Delivery</span><strong>{formatDate(load.deliveryAt)}</strong><small>{load.destinationCity}, {load.destinationRegion} {load.destinationCountry}</small></div>
          <div><span>Equipment</span><strong>{load.equipment}</strong><small>{load.loadType} · {load.weightLbs.toLocaleString()} lb</small></div>
          <div><span>Commodity</span><strong>{load.commodity}</strong><small>{load.deadheadMiles} miles deadhead</small></div>
        </div>
        <div className="broker-panel">
          <div className="broker-title"><span><ShieldCheck size={18} />Verified broker</span>{load.quickPay && <b><Zap size={13} />Quick Pay</b>}</div>
          <h3>{load.brokerCompany}</h3>
          <div className="broker-stats"><div><strong>{load.brokerCreditScore ?? "—"}</strong><span>Credit score</span></div><div><strong>{load.brokerDaysToPay ?? "—"} days</strong><span>Average to pay</span></div></div>
        </div>
        {(load.borderRequirement || load.requirements) && <div className="requirements"><span>BEFORE YOU BOOK</span>{load.borderRequirement && <p><b>Border:</b> {load.borderRequirement}</p>}{load.requirements && <p>{load.requirements}</p>}</div>}
        <button className="button button-primary book-button" onClick={handleBook} disabled={book.isPending || load.status !== "open"}>
          {book.isPending ? "Booking…" : load.status === "open" ? <>Book this load<ArrowUpRight size={18} /></> : "Load booked"}
        </button>
        <p className="book-note">{isAuthenticated ? "Booking confirms your interest and adds the load to your activity." : "Sign in to book. Browsing is always free."}</p>
        {onClose && <button className="text-button details-close" onClick={onClose}>Back to results</button>}
      </div>
    </div>
  );
}
