import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { ChevronDown, LogOut, Menu, Plus, X } from "lucide-react";
import { Logo } from "./Logo";
import { useAuth } from "@/hooks/useAuth";

const links = [
  { to: "/board", label: "Find loads" },
  { to: "/post", label: "Post a load" },
  { to: "/pricing", label: "Pricing" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const location = useLocation();

  return (
    <header className="site-header">
      <div className="header-inner">
        <Logo />
        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} className={({ isActive }) => isActive ? "nav-link active" : "nav-link"}>
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="header-actions">
          {isAuthenticated ? (
            <div className="hidden items-center gap-2 md:flex">
              <Link to="/activity" className="account-link"><span className="account-dot" />{user?.name || "My activity"}<ChevronDown size={14} /></Link>
              <button className="icon-button" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button>
            </div>
          ) : (
            <Link to="/login" className="login-link">Sign in</Link>
          )}
          <Link to="/post" className="button button-primary header-post"><Plus size={17} />Post a load</Link>
          <button className="menu-button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      {open && (
        <div className="mobile-menu">
          <nav aria-label="Mobile navigation">
            {links.map((link) => <Link key={link.to} to={link.to} onClick={() => setOpen(false)}>{link.label}<span>↗</span></Link>)}
            {isAuthenticated && <Link to="/activity" onClick={() => setOpen(false)}>My activity<span>↗</span></Link>}
            {!isAuthenticated && <Link to="/login" onClick={() => setOpen(false)}>Sign in<span>↗</span></Link>}
          </nav>
          <div className="mobile-menu-foot">United States · Canada<br /><span>Freight matching, without the clutter.</span></div>
        </div>
      )}
      {location.pathname === "/board" && <div className="board-status"><span className="live-dot" />Demo workspace <span>·</span> Sample loads clearly marked</div>}
    </header>
  );
}
