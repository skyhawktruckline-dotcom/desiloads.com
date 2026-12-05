import { Link, useNavigate } from "react-router";
import { ArrowRight, BookmarkCheck, CreditCard, LockKeyhole, PackageCheck, Truck } from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/PageShell";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { formatDate, money } from "@/lib/load-utils";

export default function Activity() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const navigate = useNavigate();
  const { data } = trpc.loads.myActivity.useQuery(undefined, { enabled: isAuthenticated, retry: false });
  const { data: subscription } = trpc.billing.mySubscription.useQuery(undefined, { enabled: isAuthenticated, retry: false });
  const portal = trpc.billing.createPortal.useMutation({
    onSuccess: ({ url }) => window.location.assign(url),
    onError: (error) => toast.error("Could not open billing management", { description: error.message }),
  });

  if (!isLoading && !isAuthenticated) return <PageShell><main className="auth-gate"><LockKeyhole size={32} /><span className="eyebrow">YOUR WORKSPACE</span><h1>Keep every load in one place.</h1><p>Sign in to manage freight you post and see the loads you book.</p><button className="button button-primary" onClick={() => navigate("/login")}>Sign in to continue <ArrowRight size={18} /></button></main></PageShell>;

  return (
    <PageShell><main className="activity-page"><div className="activity-heading"><div><span className="eyebrow">MY ACTIVITY</span><h1>Good to see you{user?.name ? `, ${user.name.split(" ")[0]}` : ""}.</h1><p>Your posted freight, confirmed bookings, and saved lanes, side by side.</p></div><Link to="/post" className="button button-primary">Post a new load <ArrowRight size={17} /></Link></div><div className="activity-stats"><div><PackageCheck size={22} /><strong>{data?.posted.length ?? 0}</strong><span>Loads posted</span></div><div><Truck size={22} /><strong>{data?.booked.length ?? 0}</strong><span>Loads booked</span></div><div><BookmarkCheck size={22} /><strong>{data?.saved.length ?? 0}</strong><span>Saved searches</span></div></div>{subscription && <section className="billing-panel"><div><CreditCard size={22} /><div><span className="eyebrow">MEMBERSHIP</span><h2>{subscription.plan === "carrier" ? "Carrier" : "Broker"} · {subscription.currency}</h2><p>Monthly billing is managed securely through Stripe.</p></div></div><div><span className={`billing-status billing-${subscription.status}`}>{subscription.status.replaceAll("_", " ")}</span><button className="button button-secondary" disabled={portal.isPending} onClick={() => portal.mutate()}>{portal.isPending ? "Opening…" : "Manage billing"}<ArrowRight size={16} /></button></div></section>}<div className="activity-grid">
      <section><div className="activity-section-head"><h2>My postings</h2><Link to="/post">New posting</Link></div>{data?.posted.length ? data.posted.map((load) => <Link className="activity-row" to={`/board?load=${load.id}`} key={load.id}><div><span className="mono">{load.reference}</span><strong>{load.originCity}, {load.originRegion} → {load.destinationCity}, {load.destinationRegion}</strong><small>{formatDate(load.pickupAt)}</small></div><div><strong>{money(load.rateCents, load.currency)}</strong><span className={`status-${load.status}`}>{load.status}</span></div></Link>) : <div className="activity-empty"><p>No freight posted yet.</p><Link to="/post">Post your first load <ArrowRight size={15} /></Link></div>}</section>
      <section><div className="activity-section-head"><h2>My bookings</h2><Link to="/board">Find freight</Link></div>{data?.booked.length ? data.booked.map(({ booking, load }) => <div className="activity-row" key={booking.id}><div><span className="mono">{load.reference}</span><strong>{load.originCity}, {load.originRegion} → {load.destinationCity}, {load.destinationRegion}</strong><small>Booked {formatDate(booking.createdAt)}</small></div><div><strong>{money(load.rateCents, load.currency)}</strong><span className="status-confirmed">{booking.status}</span></div></div>) : <div className="activity-empty"><p>No loads booked yet.</p><Link to="/board">Search available loads <ArrowRight size={15} /></Link></div>}</section>
    </div><section className="saved-searches-panel"><div className="activity-section-head"><h2>Saved searches</h2><Link to="/board">Search another lane</Link></div>{data?.saved.length ? data.saved.map((search) => {
      const query = new URLSearchParams();
      if (search.origin) query.set("origin", search.origin);
      if (search.destination) query.set("destination", search.destination);
      if (search.equipment) query.set("equipment", search.equipment);
      return <Link className="activity-row" to={`/board?${query.toString()}`} key={search.id}><div><span className="mono">SAVED LANE</span><strong>{search.name}</strong><small>{[search.origin, search.destination, search.equipment].filter(Boolean).join(" · ") || "All open lanes"}</small></div><div><strong>Open search</strong><span>View loads</span></div></Link>;
    }) : <div className="activity-empty"><p>No searches saved yet.</p><Link to="/board">Find a lane to save <ArrowRight size={15} /></Link></div>}</section></main></PageShell>
  );
}
