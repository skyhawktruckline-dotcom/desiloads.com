import { useState } from "react";
import { ArrowRight, BellRing, Check, ChevronDown } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Layout } from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";

const features = {
  carrier: ["Full US and Canadian load search", "Rate per mile and deadhead on every load", "Broker payment and credit snapshot", "Saved lanes with in-site, email, and SMS match alerts", "Mobile and desktop access"],
  broker: ["Unlimited load posting", "Carrier booking management", "Cross-border requirement fields", "Quick Pay designation", "Company trust profile"],
};

export default function Pricing() {
  const [currency, setCurrency] = useState<"USD" | "CAD">("USD");
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuth();
  const config = trpc.billing.config.useQuery();
  const access = trpc.billing.access.useQuery(void 0, { enabled: isAuthenticated, retry: false });
  const checkout = trpc.billing.createCheckout.useMutation({
    onSuccess: ({ url }) => { if (url) window.location.assign(url); },
    onError: (error) => toast.error("Could not start checkout", { description: error.message }),
  });
  const checkoutState = params.get("checkout");
  const prices = config.data?.prices ?? { carrier: { USD: 3900, CAD: 5500 }, broker: { USD: 9900, CAD: 13900 } };
  const choose = (plan: "carrier" | "broker") => {
    if (isLoading || access.isLoading) return;
    if (!isAuthenticated) return navigate(`/login?mode=register&role=${plan}`);
    if (access.data?.active) return navigate(plan === "carrier" ? "/board" : "/post");
    if (!config.data?.configured) return toast.info("Stripe checkout is not configured yet. No payment can be taken.");
    checkout.mutate({ plan, currency });
  };
  const buttonLabel = (plan: "carrier" | "broker") => {
    if (checkout.isPending && checkout.variables?.plan === plan) return "Opening secure checkout…";
    if (!isAuthenticated) return "Start 30 days free";
    if (access.data?.state === "launch_free") return plan === "carrier" ? "Find loads with free access" : "Post loads with free access";
    if (access.data?.state === "subscription") return "Membership active — open workspace";
    return `Subscribe to ${plan === "carrier" ? "Carrier" : "Broker"}`;
  };
  return <Layout><main className="pricing-page">
    <section className="pricing-heading"><span className="eyebrow">30 DAYS FREE · NO CARD REQUIRED</span><h1>Use the whole board.<br />Decide after 30 days.</h1><p>Carriers and brokers get full launch access. There is no automatic charge when the free period ends.</p><div className="currency-toggle" aria-label="Currency"><button className={currency === "USD" ? "active" : ""} onClick={() => setCurrency("USD")}>USD <span>United States</span></button><button className={currency === "CAD" ? "active" : ""} onClick={() => setCurrency("CAD")}>CAD <span>Canada</span></button></div></section>
    {access.data?.state === "launch_free" && <div className="checkout-banner" role="status"><strong>Your free access is active.</strong> {access.data.daysRemaining} days remain, through {access.data.endsAt?.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}. No payment method is attached to the launch offer.</div>}
    {access.data?.state === "expired" && <div className="checkout-banner" role="status"><strong>Your 30-day launch window has ended.</strong> Browsing stays free. Choose a membership below to post, book, or create new alert lanes.</div>}
    {checkoutState === "success" && <div className="checkout-banner" role="status"><strong>Checkout complete.</strong> Your membership will appear in My activity after Stripe confirms the subscription.</div>}
    {checkoutState === "cancelled" && <div className="checkout-banner" role="status"><strong>Checkout cancelled.</strong> No payment was taken. You can choose a plan whenever you’re ready.</div>}
    <section className="pricing-plans">
      {(["carrier", "broker"] as const).map((plan) => <article className={`price-plan ${plan}-plan`} key={plan}>
        <div className="plan-top"><span>{plan === "carrier" ? "FOR CARRIERS & OWNER-OPERATORS" : "FOR BROKERS & SHIPPERS"}</span><span>{plan === "carrier" ? "01" : "02"}</span></div>
        <h2>{plan === "carrier" ? "Carrier" : "Broker"}</h2><p>{plan === "carrier" ? "Find, compare, save, and book freight from any device." : "Put complete freight details in front of the right capacity."}</p>
        <div className="launch-price"><strong>30 days free</strong><span>Then choose whether to subscribe</span></div>
        <div className="plan-price"><strong>{currency === "USD" ? "$" : "C$"}{prices[plan][currency] / 100}</strong><span>/ month after launch<br />{plan === "carrier" ? "per user" : "per company"}</span></div>
        <ul>{features[plan].map((feature) => <li key={feature}><Check size={17} />{feature}</li>)}</ul>
        <button className={`button ${plan === "carrier" ? "button-primary" : "button-dark"}`} disabled={checkout.isPending || config.isLoading || access.isLoading} onClick={() => choose(plan)}>{buttonLabel(plan)}<ArrowRight size={17} /></button>
      </article>)}
    </section>
    <div className="pricing-note">No card is collected for the launch offer. If you later subscribe, secure monthly billing is handled by Stripe{config.data?.mode === "test" ? " · TEST MODE — no real charges" : ""}. Manage or cancel from My activity.</div>
    <section className="launch-section" id="launch"><div><span className="eyebrow">ALERTS THAT COME TO YOU</span><h2>Save a lane once.<br />Hear about the next match.</h2><p>Real newly posted loads are checked against your saved origin, destination, equipment, market, Quick Pay, and deadhead preferences. Sample freight never triggers an alert.</p></div><div className="signup-success"><BellRing size={30} /><h3>In-site alerts are always included.</h3><p>Choose email and verified-phone SMS alerts in Settings. External delivery availability depends on the deployment’s provider setup.</p><Link to="/login?mode=register" className="button button-primary">Create a free account <ArrowRight size={17} /></Link></div></section>
    <section className="faq-section"><div><span className="eyebrow">STRAIGHT ANSWERS</span><h2>Before you decide.</h2></div><div className="faq-list">
      <details open><summary>What happens when my 30 days end?<ChevronDown size={18} /></summary><p>Nothing is charged automatically. Posting, booking, and new saved alert lanes pause until you choose a membership. You can still browse loads and review your account.</p></details>
      <details><summary>Can I browse without paying?<ChevronDown size={18} /></summary><p>Yes. The board is open to browse, search, and compare without an account. Sample listings are marked clearly.</p></details>
      <details><summary>How do phone alerts work?<ChevronDown size={18} /></summary><p>Verify your mobile number and explicitly turn on SMS in Settings. You can turn it off anytime or reply STOP. Text messaging may use an external provider; in-site alerts do not depend on SMS.</p></details>
      <details><summary>How does optional Stripe billing work?<ChevronDown size={18} /></summary><p>Only a subscription you deliberately start uses Stripe. Stripe hosts checkout and stores payment details. Your membership is recorded after verified subscription events arrive from Stripe.</p></details>
      <details><summary>Does DesiLoads replace customs compliance?<ChevronDown size={18} /></summary><p>No. Cross-border fields organize information supplied by posters. Carriers remain responsible for operating authority, driver eligibility, customs documents, and compliance.</p></details>
    </div></section>
  </main></Layout>;
}
