import { ArrowRight, Bell, BellRing, CheckCheck, LockKeyhole, Settings2 } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { Layout } from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { formatDateTime, formatRate } from "@/lib/format";
import { trpc } from "@/providers/trpc";

const deliveryLabel = {
  queued: "Queued",
  sent: "Accepted by provider",
  failed: "Delivery failed",
  skipped: "Not sent",
} as const;

export default function Notifications() {
  const { isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const alerts = trpc.notifications.list.useQuery(void 0, { enabled: isAuthenticated, retry: false });
  const unread = trpc.notifications.unreadCount.useQuery(void 0, { enabled: isAuthenticated, retry: false });
  const markRead = trpc.notifications.markRead.useMutation({
    onSuccess: async () => { await utils.notifications.unreadCount.invalidate(); await utils.notifications.list.invalidate(); },
  });
  const markAll = trpc.notifications.markAllRead.useMutation({
    onSuccess: async () => { await utils.notifications.unreadCount.invalidate(); await utils.notifications.list.invalidate(); },
  });
  if (!isLoading && !isAuthenticated) return <Layout><main className="auth-gate"><LockKeyhole size={32} /><span className="eyebrow">LOAD ALERTS</span><h1>Your matches, all in one place.</h1><p>Sign in to see real loads that match your saved lanes.</p><button className="button button-primary" onClick={() => navigate("/login")}>Sign in to continue <ArrowRight size={18} /></button></main></Layout>;
  const rows = alerts.data ?? [];
  return <Layout><main className="notifications-page">
    <div className="notifications-heading"><div><span className="eyebrow">MATCH NOTIFICATIONS</span><h1>Loads worth a look.</h1><p>New real postings that match your saved lanes. Sample loads never create alerts.</p></div><Link to="/settings" className="button button-secondary"><Settings2 size={17} />Alert settings</Link></div>
    <div className="notification-toolbar"><span><BellRing size={17} /><strong>{unread.data?.count ?? 0}</strong> unread matches</span><button className="text-button" disabled={markAll.isPending || !unread.data?.count} onClick={() => markAll.mutate()}><CheckCheck size={16} />{markAll.isPending ? "Updating…" : "Mark all as read"}</button></div>
    <section className="notification-list" aria-label="Load match notifications">
      {alerts.isLoading && <div className="activity-empty"><p>Checking your load matches…</p></div>}
      {alerts.isError && <div className="activity-empty"><h2>Alerts could not be loaded.</h2><button className="button button-secondary" onClick={() => alerts.refetch()}>Try again</button></div>}
      {!alerts.isLoading && !alerts.isError && rows.length === 0 && <div className="notification-empty"><Bell size={32} /><h2>No matches yet.</h2><p>Save a lane on the load board. When a broker posts a matching real load, it will appear here.</p><Link to="/board" className="button button-primary">Save a search <ArrowRight size={17} /></Link></div>}
      {rows.map(({ notification, load, savedSearch, deliveries }) => <article className={`notification-item ${notification.readAt ? "read" : "unread"}`} key={notification.id}>
        <div className="notification-item-main">
          <div className="notification-meta"><span className="match-label">{notification.readAt ? "MATCH" : "NEW MATCH"}</span><span>{formatDateTime(notification.createdAt)}</span><span>Saved lane: {savedSearch.name}</span></div>
          <h2>{load.originCity}, {load.originRegion} <ArrowRight size={18} /> {load.destinationCity}, {load.destinationRegion}</h2>
          <p>{notification.body}</p>
          <div className="notification-facts"><strong>{formatRate(load.rateCents, load.currency)}</strong><span>{load.equipment}</span><span className={load.status === "open" ? "status-open" : "status-booked"}>{load.status}</span></div>
          {deliveries.length > 0 && <div className="delivery-states" aria-label="External delivery status">{deliveries.map((delivery) => <span className={`delivery-${delivery.status}`} key={delivery.id} title={delivery.errorMessage || undefined}>{delivery.channel === "email" ? "Email" : "SMS"}: {deliveryLabel[delivery.status]}</span>)}</div>}
          {deliveries.length === 0 && <small className="delivery-note">In-site alert only. Email and SMS are off for this account.</small>}
        </div>
        <Link to={`/board?load=${load.id}`} onClick={() => { if (!notification.readAt) markRead.mutate({ id: notification.id }); }} className="button button-secondary">View load <ArrowRight size={16} /></Link>
      </article>)}
    </section>
    <p className="notification-footnote">“Accepted by provider” confirms provider acceptance, not final handset or inbox delivery. Failed and unsent states are shown separately.</p>
  </main></Layout>;
}
