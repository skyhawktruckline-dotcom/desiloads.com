import { useState, type FormEvent } from "react";
import { ArrowRight, Building2, Check, MapPin, Search, ShieldCheck, Zap } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { Layout, Footer } from "@/components/Layout";
import { LoadCard } from "@/components/LoadCard";
import { RouteMap } from "@/components/RouteMap";
import { formatRate, ratePerMile } from "@/lib/format";
import { trpc } from "@/providers/trpc";

export default function Home() {
  const navigate = useNavigate();
  const [search, setSearch] = useState({ origin: "", destination: "" });
  const { data: loads } = trpc.loads.list.useQuery({ market: "all", quickPayOnly: false, maxDeadhead: 250, sort: "newest" });
  const featured = loads?.[0];
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (search.origin) params.set("origin", search.origin);
    if (search.destination) params.set("destination", search.destination);
    navigate(`/board?${params.toString()}`);
  };
  return <Layout>
    <main>
      <section className="home-hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <div className="hero-kicker"><span className="live-dot" />US + CANADA <i /> ONE FREIGHT WORKSPACE</div>
            <h1>One board.<br />Two markets.<br /><span>No blind spots.</span></h1>
            <p>Search truckload freight across the United States and Canada. See the rate, route, deadhead, equipment, and broker payment signals in one decisive view.</p>
            <form className="hero-search" onSubmit={submit}>
              <div><MapPin size={18} /><input aria-label="Origin city or region" value={search.origin} onChange={(event) => setSearch({ ...search, origin: event.target.value })} placeholder="Leaving from…" /></div>
              <div><MapPin size={18} /><input aria-label="Destination city or region" value={search.destination} onChange={(event) => setSearch({ ...search, destination: event.target.value })} placeholder="Going to… (optional)" /></div>
              <button className="button button-primary" type="submit"><Search size={18} /><span>Find loads</span></button>
            </form>
            <div className="hero-subline"><span><Check size={15} />30 days free · no card</span><span><Check size={15} />No automatic charge</span><Link to="/login?mode=register">Start free launch access <ArrowRight size={14} /></Link></div>
          </div>
          <div className="hero-product">
            {featured ? <>
              <div className="hero-product-head"><span>NEXT AVAILABLE LOAD</span><span className="demo-badge">SAMPLE</span></div>
              <RouteMap load={featured} />
              <div className="hero-load-summary"><div><span>{featured.originCity}, {featured.originRegion} <ArrowRight size={15} /> {featured.destinationCity}, {featured.destinationRegion}</span><small>{featured.equipment} · {featured.distanceMiles} mi · {featured.deadheadMiles} mi deadhead</small></div><strong>{formatRate(featured.rateCents, featured.currency)}<small>{ratePerMile(featured)}</small></strong></div>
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
          <ul className="plain-checks"><li><Check size={17} />Lane and equipment filters that stay simple</li><li><Check size={17} />Saved-lane alerts by notification, email, or verified-phone SMS</li><li><Check size={17} />Quick Pay and cross-border views</li></ul>
        </div>
        <div className="workflow-demo">{loads?.[1] && loads[2] ? <><LoadCard load={loads[1]} onSelect={() => navigate(`/board?load=${loads[1].id}`)} /><LoadCard load={loads[2]} onSelect={() => navigate(`/board?load=${loads[2].id}`)} /></> : <div className="load-skeleton"><span /><span /><span /></div>}</div>
      </section>

      <section className="trust-section">
        <div className="trust-visual">{featured && <div className="trust-ui">
          <div className="trust-ui-head"><span><ShieldCheck size={19} />BROKER SNAPSHOT</span><span>SAMPLE DATA</span></div>
          <h3>{featured.brokerCompany}</h3>
          <div className="trust-ui-stats"><div><strong>{featured.brokerCreditScore}</strong><span>Credit score</span></div><div><strong>{featured.brokerDaysToPay} days</strong><span>Average to pay</span></div><div><strong><Zap size={24} />{featured.quickPay ? "Yes" : "No"}</strong><span>Quick Pay</span></div></div>
          <div className="trust-ui-line"><span>Requirements</span><p>{featured.requirements}</p></div>
        </div>}</div>
        <div className="trust-copy"><span className="eyebrow">02 / VERIFY</span><h3>The company behind the load matters.</h3><p>A dedicated broker snapshot keeps payment timing, credit details, verification status, and special requirements beside the booking decision—not buried in another subscription tier.</p><Link to="/board" className="button button-secondary">See a broker snapshot <Building2 size={17} /></Link></div>
      </section>

      <section className="border-section">
        <div><span className="eyebrow">BUILT ON BOTH SIDES OF THE BORDER</span><h2>Every border lane.<br /><span>One clear view.</span></h2></div>
        <div className="border-content"><p>Domestic US, domestic Canadian, and cross-border freight each have their own view. Cross-border listings surface document and authority requirements before you commit.</p><div className="border-lanes"><span>US <ArrowRight size={18} /> US</span><span>CA <ArrowRight size={18} /> CA</span><span>US <ArrowRight size={18} /> CA</span><span>CA <ArrowRight size={18} /> US</span></div><small>Border compliance remains the carrier’s responsibility. DesiLoads organizes supplied requirements; it does not provide customs clearance.</small></div>
      </section>

      <section className="home-cta"><span className="eyebrow">30 DAYS FREE · CARRIERS + BROKERS</span><h2>Make the next mile count.</h2><p>Use the full workspace for 30 days with no credit card and no automatic charge. Browse freely afterward, or choose a membership when you’re ready.</p><div><Link to="/login?mode=register" className="button button-light">Start 30 days free <ArrowRight size={18} /></Link><Link to="/pricing" className="button button-outline-light">See launch pricing</Link></div></section>
    </main>
    <Footer />
  </Layout>;
}
