import { ArrowRight, BellRing, Bookmark, CalendarClock, CircleX, CreditCard, LockKeyhole, PackageCheck, Truck } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { Layout } from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { formatDateTime, formatRate } from "@/lib/format";
import { trpc } from "@/providers/trpc";

export default function Activity() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const { data: activity, isLoading: activityLoading } = trpc.loads.myActivity.useQuery(void 0, { enabled: isAuthenticated, retry: false });
  const { data: subscription } = trpc.billing.mySubscription.useQuery(void 0, { enabled: isAuthenticated, retry: false });
  const { data: access } = trpc.billing.access.useQuery(void 0, { enabled: isAuthenticated, retry: false });
  const portal = trpc.billing.createPortal.useMutation({
    onSuccess: ({ url }) => { if (url) window.location.assign(url); },
    onError: (error) => toast.error("Could not open billing management", { description: error.message }),
  });
  const setAlerts = trpc.loads.setSearchAlerts.useMutation({
    onSuccess: async (saved) => {
      await utils.loads.myActivity.invalidate();
      toast.success(saved.alertsEnabled ? "Lane alerts turned on" : "Lane alerts paused");
    },
    onError: (error) => toast.error(error.message),
  });
  const cancelBooking = trpc.loads.cancelBooking.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.loads.myActivity.invalidate(), utils.loads.list.invalidate(), utils.loads.get.invalidate()]);
      toast.success("Booking cancelled", { description: "The load is open again for other carriers." });
    },
    onError: () => toast.error("Could not cancel this booking", { description: "Please refresh and try again. Contact support if the problem continues." }),
  });
  if (!isLoading && !isAuthenticated) return <Layout><main className="auth-gate"><LockKeyhole size={32} /><span className="eyebrow">YOUR WORKSPACE</span><h1>Keep every load in one place.</h1><p>Sign in to manage freight you post and see the loads you book.</p><button className="button button-primary" onClick={() => navigate("/login")}>Sign in to continue <ArrowRight size={18} /></button></main></Layout>;
  return <Layout><main className="activity-page">
    <div className="activity-heading"><div><span className="eyebrow">MY ACTIVITY</span><h1>Good to see you{user?.name ? `, ${user.name.split(" ")[0]}` : ""}.</h1><p>Your posted freight, confirmed bookings, and saved lanes, side by side.</p></div><Link to="/post" className="button button-primary">Post a new load <ArrowRight size={17} /></Link></div>
    {access && <section className={`access-panel access-${access.state}`}><CalendarClock size={24} /><div><span className="eyebrow">{access.state === "launch_free" ? "30-DAY LAUNCH ACCESS" : access.state === "subscription" ? "PAID MEMBERSHIP" : "LAUNCH ACCESS ENDED"}</span><h2>{access.state === "launch_free" ? `${access.daysRemaining} free days remaining` : access.state === "subscription" ? "Your membership is active" : "Browsing remains free"}</h2><p>{access.state === "launch_free" ? `Full carrier and broker actions are available through ${access.endsAt?.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}. No card is attached and nothing is charged automatically.` : access.state === "subscription" ? "Your active subscription keeps posting, booking, and alert-lane creation available." : "Choose a membership to resume posting, booking, and new saved alert lanes. Existing account records remain available."}</p></div><Link to={access.state === "expired" ? "/pricing" : "/notifications"} className="button button-secondary">{access.state === "expired" ? "View memberships" : "View load alerts"}<ArrowRight size={16} /></Link></section>}
    <div className="activity-stats"><div><PackageCheck size={22} /><strong>{activity?.posted.length ?? 0}</strong><span>Loads posted</span></div><div><Truck size={22} /><strong>{activity?.booked.length ?? 0}</strong><span>Loads booked</span></div><div><Bookmark size={22} /><strong>{activity?.saved.length ?? 0}</strong><span>Saved searches</span></div></div>
    {subscription && <section className="billing-panel"><div><CreditCard size={22} /><div><span className="eyebrow">MEMBERSHIP</span><h2>{subscription.plan === "carrier" ? "Carrier" : "Broker"} · {subscription.currency}</h2><p>Monthly billing is managed securely through Stripe.</p></div></div><div><span className={`billing-status billing-${subscription.status}`}>{subscription.status.replaceAll("_", " ")}</span><button className="button button-secondary" disabled={portal.isPending} onClick={() => portal.mutate()}>{portal.isPending ? "Opening…" : "Manage billing"}<ArrowRight size={16} /></button></div></section>}
    {activityLoading && <div className="activity-empty"><p>Loading your workspace…</p></div>}
    <div className="activity-grid">
      <section><div className="activity-section-head"><h2>My postings</h2><Link to="/post">New posting</Link></div>{activity?.posted.length ? activity.posted.map((load) => <Link className="activity-row" to={`/board?load=${load.id}`} key={load.id}><div><span className="mono">{load.reference}</span><strong>{load.originCity}, {load.originRegion} → {load.destinationCity}, {load.destinationRegion}</strong><small>{formatDateTime(load.pickupAt)}</small></div><div><strong>{formatRate(load.rateCents, load.currency)}</strong><span className={`status-${load.status}`}>{load.status}</span>{load.status !== "open" && <span className="trust-row-link" onClick={(event) => { event.preventDefault(); navigate(`/loads/${load.id}/trust`); }}>Tracking & trust →</span>}</div></Link>) : <div className="activity-empty"><p>No freight posted yet.</p><Link to="/post">Post your first load <ArrowRight size={15} /></Link></div>}</section>
      <section><div className="activity-section-head"><h2>My bookings</h2><Link to="/board">Find freight</Link></div>{activity?.booked.length ? activity.booked.map(({ booking, load }) => <div className="activity-row" key={booking.id}><div><span className="mono">{load.reference}</span><strong>{load.originCity}, {load.originRegion} → {load.destinationCity}, {load.destinationRegion}</strong><small>Booked {formatDateTime(booking.createdAt)}</small></div><div className="booking-actions"><strong>{formatRate(load.rateCents, load.currency)}</strong><span className={`status-${booking.status}`}>{booking.status}</span>{booking.status === "confirmed" && <Link className="trust-row-link" to={`/loads/${load.id}/trust`}>Tracking & trust →</Link>}{booking.status === "confirmed" && <button type="button" className="booking-cancel" disabled={cancelBooking.isPending} onClick={() => {
        if (window.confirm(`Cancel booking ${load.reference}? The load will return to the open board for other carriers.`)) cancelBooking.mutate({ loadId: load.id });
      }}><CircleX size={15} />{cancelBooking.isPending && cancelBooking.variables?.loadId === load.id ? "Cancelling…" : "Cancel booking"}</button>}</div></div>) : <div className="activity-empty"><p>No loads booked yet.</p><Link to="/board">Search available loads <ArrowRight size={15} /></Link></div>}</section>
    </div>
    <section className="saved-searches-panel"><div className="activity-section-head"><h2>Saved searches & alerts</h2><Link to="/board">Search another lane</Link></div>{activity?.saved.length ? activity.saved.map((saved) => {
      const params = new URLSearchParams();
      if (saved.origin) params.set("origin", saved.origin);
      if (saved.destination) params.set("destination", saved.destination);
      if (saved.equipment) params.set("equipment", saved.equipment);
      if (saved.market !== "all") params.set("market", saved.market);
      if (saved.quickPayOnly) params.set("quickPay", "1");
      if (saved.maxDeadhead !== 250) params.set("maxDeadhead", String(saved.maxDeadhead));
      if (saved.sort !== "newest") params.set("sort", saved.sort);
      return <div className="activity-row saved-search-row" key={saved.id}><Link className="saved-search-open" to={`/board?${params.toString()}`}><span className="mono">SAVED LANE</span><strong>{saved.name}</strong><small>{[saved.origin, saved.destination, saved.equipment].filter(Boolean).join(" · ") || "All open lanes"}</small></Link><button className={`saved-alert-toggle ${saved.alertsEnabled ? "enabled" : ""}`} disabled={setAlerts.isPending} onClick={() => setAlerts.mutate({ id: saved.id, enabled: !saved.alertsEnabled })} aria-pressed={saved.alertsEnabled}><BellRing size={16} /><span>{saved.alertsEnabled ? "Alerts on" : "Alerts paused"}</span></button></div>;
    }) : <div className="activity-empty"><p>No searches saved yet.</p><Link to="/board">Find a lane to save <ArrowRight size={15} /></Link></div>}</section>
  </main></Layout>;
}
