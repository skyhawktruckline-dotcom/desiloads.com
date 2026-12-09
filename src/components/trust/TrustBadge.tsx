import { BadgeCheck, Clock3, ShieldAlert, ShieldQuestion, Star } from "lucide-react";
import { Link } from "react-router";

export type TrustSummary = {
  badge: "verified" | "verified_no_insurance" | "pending" | "unverified";
  ratingAverage: number | null;
  ratingCount: number;
  completedLoads: number;
  insuranceCurrent: boolean;
  insuranceExpiresAt: Date | null;
  yearsInBusiness: number | null;
  daysToPay: number | null;
  authorityStatus: string | null;
  safetyRating: string | null;
  dotNumber: string | null;
  mcNumber: string | null;
  nscNumber: string | null;
  country: "US" | "CA" | null;
};

export function TrustBadge({ badge, compact = false }: { badge: TrustSummary["badge"]; compact?: boolean }) {
  if (badge === "verified") return <span className="trust-badge trust-verified"><BadgeCheck size={compact ? 13 : 15} />Verified</span>;
  if (badge === "verified_no_insurance") return <span className="trust-badge trust-partial"><BadgeCheck size={compact ? 13 : 15} />Verified · insurance due</span>;
  if (badge === "pending") return <span className="trust-badge trust-pending"><Clock3 size={compact ? 13 : 15} />Verification pending</span>;
  return <span className="trust-badge trust-unverified"><ShieldQuestion size={compact ? 13 : 15} />Not verified</span>;
}

export function Stars({ value }: { value: number | null }) {
  if (value == null) return <span className="trust-muted">No reviews yet</span>;
  return <span className="trust-stars" aria-label={`${value} out of 5`}><Star size={14} fill="currentColor" />{value.toFixed(1)}</span>;
}

export function TrustCard({ userId, name, summary, label }: { userId: number; name: string | null; summary: TrustSummary; label: string }) {
  const expiresSoon = summary.insuranceExpiresAt && new Date(summary.insuranceExpiresAt).getTime() - Date.now() < 30 * 24 * 3600 * 1000;
  return <div className="trust-card">
    <div className="trust-card-top"><span className="eyebrow">{label}</span><TrustBadge badge={summary.badge} compact /></div>
    <Link to={`/company/${userId}`} className="trust-card-name">{name || "Company"}</Link>
    <div className="trust-facts">
      <div><strong><Stars value={summary.ratingAverage} /></strong><span>{summary.ratingCount} review{summary.ratingCount === 1 ? "" : "s"}</span></div>
      <div><strong>{summary.completedLoads}</strong><span>Completed loads</span></div>
      <div><strong>{summary.yearsInBusiness != null ? `${summary.yearsInBusiness} yr` : "—"}</strong><span>In business</span></div>
      <div><strong>{summary.daysToPay != null ? `${summary.daysToPay} d` : "—"}</strong><span>Days to pay (on DesiLoads)</span></div>
    </div>
    <ul className="trust-lines">
      {summary.dotNumber && <li>USDOT {summary.dotNumber}{summary.mcNumber ? ` · MC ${summary.mcNumber}` : ""}</li>}
      {summary.nscNumber && <li>NSC {summary.nscNumber}</li>}
      {summary.authorityStatus && <li>Authority: {summary.authorityStatus}</li>}
      {summary.safetyRating && <li>Safety rating: {summary.safetyRating}</li>}
      <li className={summary.insuranceCurrent ? (expiresSoon ? "trust-warn" : "") : "trust-warn"}>
        {summary.insuranceCurrent ? <>Insurance on file · expires {new Date(summary.insuranceExpiresAt!).toLocaleDateString("en-CA")}</> : <><ShieldAlert size={13} /> No approved insurance on file</>}
      </li>
    </ul>
  </div>;
}
