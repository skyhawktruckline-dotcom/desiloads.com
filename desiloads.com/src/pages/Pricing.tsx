import { useState } from "react";
import { ArrowRight, Check, ChevronDown, ShieldCheck } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { billingPlans, type BillingPlan } from "@contracts/billing";
import { PageShell } from "@/components/PageShell";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";

export default function Pricing() {
  const [currency, setCurrency] = useState<"USD" | "CAD">("USD");
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const config = trpc.billing.config.useQuery();
  const checkout = trpc.billing.createCheckout.useMutation({
    onSuccess: ({ url }) => window.location.assign(url),
    onError: (error) => toast.error("Could not start checkout", { description: error.message }),
  });
  const checkoutState = searchParams.get("checkout");
  const prices = {
    carrier: billingPlans.carrier.amounts[currency] / 100,
    broker: billingPlans.broker.amounts[currency] / 100,
    symbol: currency === "USD" ? "$" : "C$",
  };

  const subscribe = (plan: BillingPlan) => {
    if (authLoading) return;
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    if (!config.data?.configured) {
      toast.info("Stripe checkout is not configured yet. No payment can be taken.");
      return;
    }
    checkout.mutate({ plan, currency });
  };

  const buttonText = (plan: BillingPlan) => {
    if (checkout.isPending && checkout.variables?.plan === plan) return "Opening secure checkout…";
    return `Subscribe to ${plan === "carrier" ? "Carrier" : "Broker"}`;
  };

  return (
    <PageShell>
      <main className="pricing-page">
        <section className="pricing-heading">
          <span className="eyebrow">SIMPLE MONTHLY PRICING</span>
          <h1>The board should earn<br />its keep. Every month.</h1>
          <p>No search credits. No feature maze. Start with the plan that matches the work you do.</p>
          <div className="currency-toggle" aria-label="Currency">
            <button className={currency === "USD" ? "active" : ""} onClick={() => setCurrency("USD")}>USD <span>United States</span></button>
            <button className={currency === "CAD" ? "active" : ""} onClick={() => setCurrency("CAD")}>CAD <span>Canada</span></button>
          </div>
        </section>

        {checkoutState === "success" && <div className="checkout-banner" role="status"><strong>Checkout complete.</strong> Your membership will appear in My activity after Stripe confirms the subscription.</div>}
        {checkoutState === "cancelled" && <div className="checkout-banner" role="status"><strong>Checkout cancelled.</strong> No payment was taken. You can choose a plan whenever you’re ready.</div>}

        <section className="pricing-plans">
          <article className="price-plan carrier-plan">
            <div className="plan-top"><span>FOR CARRIERS & OWNER-OPERATORS</span><span>01</span></div>
            <h2>Carrier</h2>
            <p>Find, compare, save, and book freight from any device.</p>
            <div className="plan-price"><strong>{prices.symbol}{prices.carrier}</strong><span>/ month<br />per user</span></div>
            <ul>{["Full US and Canadian load search", "Rate per mile and deadhead on every load", "Broker payment and credit snapshot", "Saved lane searches", "Mobile and desktop access"].map((item) => <li key={item}><Check size={17} />{item}</li>)}</ul>
            <button className="button button-primary" disabled={checkout.isPending || config.isLoading} onClick={() => subscribe("carrier")}>{buttonText("carrier")}<ArrowRight size={17} /></button>
          </article>
          <article className="price-plan broker-plan">
            <div className="plan-top"><span>FOR BROKERS & SHIPPERS</span><span>02</span></div>
            <h2>Broker</h2>
            <p>Put complete freight details in front of the right capacity.</p>
            <div className="plan-price"><strong>{prices.symbol}{prices.broker}</strong><span>/ month<br />per company</span></div>
            <ul>{["Unlimited load posting", "Carrier booking management", "Cross-border requirement fields", "Quick Pay designation", "Company trust profile"].map((item) => <li key={item}><Check size={17} />{item}</li>)}</ul>
            <button className="button button-dark" disabled={checkout.isPending || config.isLoading} onClick={() => subscribe("broker")}>{buttonText("broker")}<ArrowRight size={17} /></button>
          </article>
        </section>

        <div className="pricing-note">
          {config.data?.configured
            ? `Secure monthly billing by Stripe${config.data.mode === "test" ? " · TEST MODE — no real charges" : ""}. Manage or cancel from My activity.`
            : "Stripe setup is not complete. Checkout is unavailable and no payment can be taken yet."}
        </div>

        <section className="launch-section" id="launch">
          <div><span className="eyebrow">TRY THE BOARD FIRST</span><h2>See the workspace<br />before you subscribe.</h2><p>Explore the demonstration board, compare sample freight, and check the route and broker details. No account is needed to browse.</p></div>
          <div className="signup-success"><ShieldCheck size={30} /><h3>Your card stays with Stripe.</h3><p>DesiLoads never collects or stores your card number. Stripe hosts checkout and manages your payment details.</p><Link to="/board" className="button button-primary">Explore sample loads <ArrowRight size={17} /></Link></div>
        </section>

        <section className="faq-section"><div><span className="eyebrow">STRAIGHT ANSWERS</span><h2>Before you decide.</h2></div><div className="faq-list">
          <details><summary>Can I browse without paying?<ChevronDown size={18} /></summary><p>Yes. The demonstration board is open to browse, search, and compare. An account is needed to publish, book, or subscribe.</p></details>
          <details><summary>Are the current listings real freight?<ChevronDown size={18} /></summary><p>No. Listings marked SAMPLE are seeded demonstration data for evaluating the product. New listings published by signed-in users are stored separately.</p></details>
          <details><summary>How does Stripe billing work?<ChevronDown size={18} /></summary><p>Stripe hosts the secure checkout and stores your payment details. Your DesiLoads membership is recorded after verified subscription events arrive from Stripe. You can manage or cancel it from My activity.</p></details>
          <details><summary>Does DesiLoads replace customs compliance?<ChevronDown size={18} /></summary><p>No. Cross-border fields organize information supplied by posters. Carriers remain responsible for operating authority, driver eligibility, customs documents, and compliance.</p></details>
        </div></section>
      </main>
    </PageShell>
  );
}
