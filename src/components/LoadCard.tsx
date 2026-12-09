import { ArrowRight, Clock3, MapPin, ShieldCheck, Zap } from "lucide-react";
import type { Load } from "@contracts/types";
import { formatRate, formatShortDate, ratePerMile, timeAgo } from "@/lib/format";

export function LoadCard({ load, selected = false, onSelect }: { load: Load; selected?: boolean; onSelect: () => void }) {
  const crossBorder = load.originCountry !== load.destinationCountry;
  return <button className={`load-card ${selected ? "selected" : ""}`} onClick={onSelect} aria-pressed={selected}>
    <div className="load-card-top">
      <div className="load-meta"><span className="mono">{load.reference}</span><span>·</span><span>{timeAgo(load.createdAt)}</span>{load.isSample && <span className="sample-tag">EXAMPLE LOAD</span>}</div>
      <div className="load-rate"><strong>{formatRate(load.rateCents, load.currency)}</strong><span>{ratePerMile(load)}</span></div>
    </div>
    <div className="load-lane">
      <div><span className="lane-dot origin" /><p>{load.originCity}, <b>{load.originRegion}</b><small>{formatShortDate(load.pickupAt)} pickup</small></p></div>
      <ArrowRight size={20} />
      <div><span className="lane-dot destination" /><p>{load.destinationCity}, <b>{load.destinationRegion}</b><small>{formatShortDate(load.deliveryAt)} delivery</small></p></div>
    </div>
    <div className="load-facts"><span>{load.equipment}</span><span>{load.loadType}</span><span>{load.weightLbs.toLocaleString()} lb</span><span>{load.distanceMiles} mi</span></div>
    <div className="load-card-foot">
      <div className="broker-mini"><ShieldCheck size={15} /><span>{load.brokerCompany}</span>{load.brokerDaysToPay && <span className="days-pay">{load.brokerDaysToPay} days to pay</span>}</div>
      <div className="load-flags">{load.quickPay && <span className="quick-pay"><Zap size={13} />Quick Pay</span>}{crossBorder && <span>Cross-border</span>}<span className="deadhead"><MapPin size={13} />{load.deadheadMiles} mi DH</span></div>
    </div>
    <div className="load-hover-action">View load <Clock3 size={14} /></div>
  </button>;
}
