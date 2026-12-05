import type { ReactNode } from "react";
import { SiteHeader } from "./SiteHeader";

export function PageShell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`min-h-dvh bg-canvas ${className}`}><SiteHeader />{children}</div>;
}
