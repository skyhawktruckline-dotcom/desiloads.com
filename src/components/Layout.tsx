import { useEffect, useState, type ReactNode } from "react";
import { Bell, ChevronDown, ExternalLink, LogOut, Menu, Plus, Settings2, ShieldCheck, X } from "lucide-react";
import { Link, NavLink, useLocation } from "react-router";
import { Brand } from "./Brand";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";

const links = [
  { to: "/board", label: "Find loads" },
  { to: "/post", label: "Post a load" },
  { to: "/pricing", label: "Pricing" },
];

function Header() {
  const [open, setOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const location = useLocation();
  const admin = trpc.trust.isAdmin.useQuery(void 0, { enabled: isAuthenticated, retry: false });
  const unread = trpc.notifications.unreadCount.useQuery(void 0, {
    enabled: isAuthenticated,
    retry: false,
    refetchInterval: 30_000,
  });
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);
  return (
    <header className="site-header">
      <div className="header-inner">
        <Brand />
        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map((link) => <NavLink key={link.to} to={link.to} className={({ isActive }) => isActive ? "nav-link active" : "nav-link"}>{link.label}</NavLink>)}
        </nav>
        <div className="header-actions">
          {isAuthenticated ? (
            <div className="hidden items-center gap-2 md:flex">
              <Link to="/notifications" className="notification-link" aria-label={`Load alerts${unread.data?.count ? `, ${unread.data.count} unread` : ""}`} title="Load alerts"><Bell size={18} />{Boolean(unread.data?.count) && <span>{Math.min(99, unread.data!.count)}</span>}</Link>
              <Link to={admin.data?.admin ? "/admin/trust" : "/trust"} className="icon-button" aria-label={admin.data?.admin ? "Trust review queue" : "Trust & verification"} title={admin.data?.admin ? "Trust review queue" : "Trust & verification"}><ShieldCheck size={18} /></Link>
              <Link to="/settings" className="icon-button" aria-label="Alert settings" title="Alert settings"><Settings2 size={18} /></Link>
              <Link to="/activity" className="account-link"><span className="account-dot" />{user?.name || "My activity"}<ChevronDown size={14} /></Link>
              <button className="icon-button" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button>
            </div>
          ) : <Link to="/login" className="login-link">Sign in</Link>}
          <Link to="/post" className="button button-primary header-post"><Plus size={17} />Post a load</Link>
          <button className="menu-button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>{open ? <X size={22} /> : <Menu size={22} />}</button>
        </div>
      </div>
      {open && <div className="mobile-menu">
        <nav aria-label="Mobile navigation">
          {links.map((link) => <Link key={link.to} to={link.to}>{link.label}<span>↗</span></Link>)}
          {isAuthenticated ? <><Link to="/notifications">Load alerts{unread.data?.count ? ` (${unread.data.count})` : ""}<span>↗</span></Link><Link to="/trust">Trust & verification<span>↗</span></Link><Link to="/disputes">Disputes<span>↗</span></Link>{admin.data?.admin && <Link to="/admin/trust">Review queue<span>↗</span></Link>}<Link to="/settings">Alert settings<span>↗</span></Link><Link to="/activity">My activity<span>↗</span></Link></> : <Link to="/login">Sign in<span>↗</span></Link>}
          {isAuthenticated && <button className="mobile-signout" onClick={logout}>Sign out<span>↗</span></button>}
        </nav>
        <div className="mobile-menu-foot">United States · Canada<br /><span>Freight matching, without the clutter.</span></div>
      </div>}
      {location.pathname === "/board" && <div className="board-status"><span className="live-dot" />Demo workspace <span>·</span> Sample loads clearly marked</div>}
    </header>
  );
}

export function Layout({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`min-h-dvh bg-canvas ${className}`}><Header />{children}</div>;
}

const NETWORK = [
  { name: "Desi Truck Trader", blurb: "Buy & sell trucks and heavy equipment", href: "https://www.desitrucktrader.com" },
  { name: "AutoTrace", blurb: "Free VIN check", href: "https://autotrace.ca" },
];

export function NetworkPromo() {
  return <section className="network-promo" aria-label="From our network">
    <div className="network-promo-inner">
      <div><span className="eyebrow">FROM OUR NETWORK</span><h2>More tools for the road.</h2></div>
      <div className="network-cards">{NETWORK.map((site) => <a key={site.href} className="network-card" href={site.href} target="_blank" rel="noopener noreferrer"><strong>{site.name}</strong><span>{site.blurb}</span><ExternalLink size={16} /></a>)}</div>
    </div>
  </section>;
}

export function Footer() {
  return <><NetworkPromo /><footer className="site-footer">
    <div><span className="footer-brand">desiloads.com</span><span className="footer-slogan">NO BLIND SPOTS.</span><span>Freight matching for the US and Canada.</span></div>
    <nav><Link to="/board">Find loads</Link><Link to="/post">Post a load</Link><Link to="/pricing">Pricing</Link><Link to="/activity">My activity</Link><Link to="/trust">Trust & safety</Link></nav>
    <div className="footer-network"><span>Our network</span>{NETWORK.map((site) => <a key={site.href} href={site.href} target="_blank" rel="noopener noreferrer">{site.name} <small>· {site.blurb}</small></a>)}<span className="footer-copy">© 2026 desiloads.com · Product preview</span></div>
  </footer></>;
}
