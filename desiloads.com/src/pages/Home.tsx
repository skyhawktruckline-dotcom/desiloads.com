import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowRight, Check, ChevronRight, MapPin, Search, ShieldCheck, Zap } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { RouteMap } from "@/components/RouteMap";
import { LoadCard } from "@/components/LoadCard";
import { money, ratePerMile } from "@/lib/load-utils";
import { trpc } from "@/providers/trpc";

const defaultSearch = { market: "all" as const, quickPayOnly: false, maxDeadhead: 250, sort: "newest" as const };

export default function Home() {
  const navigate = useNavigate();
  const [route, setRoute] = useState({ origin: "", destination: "" });
  const { data } = trpc.loads.list.useQuery(defaultSearch);
  const featured = data?.[0];

  const search = (event: React.FormEvent) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (route.origin) params.set("origin", route.origin);
    if (route.destination) params.set("destination", route.destination);
    navigate(`/board?${params.toString()}`);
  };

  return (
    <PageShell>
      <main>
        <section className="home-hero">
          <div className="hero-grid">
            <div className="hero-copy">
              <div className="hero-kicker"><span className="live-dot" />US + CANADA <i /> ONE FREIGHT WORKSPACE</div>
              <h1>One board.<br />Two markets.<br /><span>No blind spots.</span></h1>
              <p>Search truckload freight across the United States and Canada. See the rate, route, deadhead, equipment, and broker payment signals in one decisive view.</p>
              <form className="hero-search" onSubmit={search}>
                <div><MapPin size={18} /><input aria-label="Origin city or region" value={route.origin} onChange={(e) => setRoute({ ...route, origin: e.target.value })} placeholder="Leaving from…" /></div>
                <div><MapPin size={18} /><input aria-label="Destination city or region" value={route.destination} onChange={(e) => setRoute({ ...route, destination: e.target.value })} placeholder="Going to… (optional)" /></div>
                <button className="button button-primary" type="submit"><Search size={18} /><span>Find loads</span></button>
              </form>
              <div className="hero-subline"><span><Check size={15} />Free to browse</span><span><Check size={15} />No account needed</span><Link to="/post">Have freight? Post a load <ArrowRight size={14} /></Link></div>
            </div>
            <div className="hero-product">
              {featured ? <>
                <div className="hero-product-head"><span>NEXT AVAILABLE LOAD</span><span className="demo-badge">SAMPLE</span></div>
                <RouteMap load={featured} />
                <div className="hero-load-summary"><div><span>{featured.originCity}, {featured.originRegion} <ArrowRight size={15} /> {featured.destinationCity}, {featured.destinationRegion}</span><small>{featured.equipment} · {featured.distanceMiles} mi · {featured.deadheadMiles} mi deadhead</small></div><strong>{money(featured.rateCents, featured.currency)}<small>{ratePerMile(featured)}</small></strong></div>
                <Link to={`/board?load=${featured.id}`} className="hero-load-link">Inspect this load <ArrowRight size={17} /></Link>
              </> : <div className="hero-map-loading"><span className="live-dot" />Connecting to the demonstration board…</div>}
            </div>
          </div>
          <div className="hero-route-strip"><span>BUILT FOR THE WAY FREIGHT ACTUALLY MOVES</span><div>Owner-operators <i /> Small fleets <i /> Freight brokers <i /> Cross-border carriers</div></div>
        </section>

        <section className="decision-section">
          <div className="section-intro"><span className="eyebrow">A CLEARER DECISION</span><h2>Less hunting.<br />Better hauling.</h2></div>
          <div className="section-copy"><p>Most load boards make you work for the answer. DesiLoads puts the whole opportunity on one line—so you can eliminate the wrong freight quickly and spend your time on the loads worth calling about.</p><Link to="/board" className="text-link">Open the load board <ArrowRight size={17} /></Link></div>
        </section>

        <section className="workflow-section">
          <div className="workflow-main">
            <div className="workflow-label"><span>01 / COMPARE</span><span>RATE + ROUTE + REAL COST</span></div>
            <h3>Know the whole trip,<br />not just the headline rate.</h3>
            <p>Total pay and loaded miles are only the start. Compare rate per mile, deadhead, pickup windows, weight, and equipment without opening five different screens.</p>
            <ul className="plain-checks"><li><Check size={17} />Lane and equipment filters that stay simple</li><li><Check size={17} />Quick Pay and cross-border views</li><li><Check size={17} />A useful route summary on every listing</li></ul>
          </div>
          <div className="workflow-demo">{data?.[1] ? <><LoadCard load={data[1]} selected={false} onSelect={() => navigate(`/board?load=${data[1].id}`)} /><LoadCard load={data[2]} selected={false} onSelect={() => navigate(`/board?load=${data[2].id}`)} /></> : <div className="load-skeleton"><span /><span /><span /></div>}</div>
        </section>

        <section className="trust-section">
          <div className="trust-visual">
            {featured && <div className="trust-ui"><div className="trust-ui-head"><span><ShieldCheck size={19} />BROKER SNAPSHOT</span><span>SAMPLE DATA</span></div><h3>{featured.brokerCompany}</h3><div className="trust-ui-stats"><div><strong>{featured.brokerCreditScore}</strong><span>Credit score</span></div><div><strong>{featured.brokerDaysToPay} days</strong><span>Average to pay</span></div><div><strong><Zap size={24} />{featured.quickPay ? "Yes" : "No"}</strong><span>Quick Pay</span></div></div><div className="trust-ui-line"><span>Requirements</span><p>{featured.requirements}</p></div></div>}
          </div>
          <div className="trust-copy"><span className="eyebrow">02 / VERIFY</span><h3>The company behind the load matters.</h3><p>A dedicated broker snapshot keeps payment timing, credit details, verification status, and special requirements beside the booking decision—not buried in another subscription tier.</p><Link to="/board" className="button button-secondary">See a broker snapshot <ChevronRight size={17} /></Link></div>
        </section>

        <section className="border-section">
          <div><span className="eyebrow">BUILT ON BOTH SIDES OF THE BORDER</span><h2>Every border lane.<br /><span>One clear view.</span></h2></div>
          <div className="border-content"><p>Domestic US, domestic Canadian, and cross-border freight each have their own view. Cross-border listings surface document and authority requirements before you commit.</p><div className="border-lanes"><span>US <ArrowRight size={18} /> US</span><span>CA <ArrowRight size={18} /> CA</span><span>US <ArrowRight size={18} /> CA</span><span>CA <ArrowRight size={18} /> US</span></div><small>Border compliance remains the carrier’s responsibility. DesiLoads organizes supplied requirements; it does not provide customs clearance.</small></div>
        </section>

        <section className="home-cta"><span className="eyebrow">YOUR NEXT LOAD IS OUT THERE</span><h2>Make the next mile count.</h2><p>Start with the demonstration board, then join the launch list for simple monthly pricing.</p><div><Link to="/board" className="button button-light">Find a load <ArrowRight size={18} /></Link><Link to="/pricing" className="button button-outline-light">See launch pricing</Link></div></section>
      </main>
      <footer className="site-footer"><div><span className="footer-brand">desiloads.com</span><span className="footer-slogan">NO BLIND SPOTS.</span><span>Freight matching for the US and Canada.</span></div><nav><Link to="/board">Find loads</Link><Link to="/post">Post a load</Link><Link to="/pricing">Pricing</Link><Link to="/activity">My activity</Link></nav><span>© 2026 desiloads.com · Product preview</span></footer>
    </PageShell>
  );
}

