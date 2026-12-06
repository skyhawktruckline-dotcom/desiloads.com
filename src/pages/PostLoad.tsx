import { useMemo, useState, type FormEvent } from "react";
import { ArrowRight, Check, ChevronDown, Clock3, LockKeyhole, MapPin, Package, ShieldCheck } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import type { Load } from "@contracts/types";
import { Layout } from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { EQUIPMENT } from "@/lib/format";
import { trpc } from "@/providers/trpc";

function futureLocal(hours: number) {
  const date = new Date(Date.now() + hours * 3600000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function blankForm() {
  return {
    originCity: "", originRegion: "", originCountry: "US" as "US" | "CA",
    destinationCity: "", destinationRegion: "", destinationCountry: "US" as "US" | "CA",
    equipment: "Dry Van" as typeof EQUIPMENT[number], loadType: "Full" as "Full" | "Partial",
    weightLbs: "", rate: "", currency: "USD" as "USD" | "CAD", distanceMiles: "", deadheadMiles: "0",
    pickupAt: futureLocal(8), deliveryAt: futureLocal(32), commodity: "", brokerCompany: "", quickPay: false, requirements: "",
  };
}
type PostForm = ReturnType<typeof blankForm>;

export default function PostLoad() {
  const [form, setForm] = useState<PostForm>(blankForm);
  const [published, setPublished] = useState<Load | null>(null);
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const access = trpc.billing.access.useQuery(void 0, { enabled: isAuthenticated, retry: false });
  const create = trpc.loads.create.useMutation({
    onSuccess: (load) => {
      if (!load) return;
      setPublished(load);
      utils.loads.list.invalidate();
      utils.loads.myActivity.invalidate();
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    onError: (error) => toast.error("Check the load details", { description: error.message }),
  });
  const rpm = useMemo(() => Number(form.rate) > 0 && Number(form.distanceMiles) > 0 ? Number(form.rate) / Number(form.distanceMiles) : 0, [form.rate, form.distanceMiles]);
  const update = <K extends keyof PostForm>(key: K, value: PostForm[K]) => setForm((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isAuthenticated) return navigate("/login");
    if (access.data && !access.data.active) {
      toast.error("Your launch access has ended", { description: "Choose a membership to publish. Browsing remains free." });
      return navigate("/pricing");
    }
    if (new Date(form.deliveryAt) <= new Date(form.pickupAt)) return toast.error("Delivery must be after pickup");
    const crossBorder = form.originCountry !== form.destinationCountry;
    create.mutate({
      ...form,
      weightLbs: Number(form.weightLbs),
      rateCents: Math.round(Number(form.rate) * 100),
      distanceMiles: Number(form.distanceMiles),
      deadheadMiles: Number(form.deadheadMiles),
      pickupAt: new Date(form.pickupAt),
      deliveryAt: new Date(form.deliveryAt),
      requirements: form.requirements || undefined,
      borderRequirement: crossBorder ? "ACE / ACI — clearance documents required" : undefined,
    });
  };
  if (published) return <Layout><main className="post-success"><div className="success-mark"><Check size={34} /></div><span className="eyebrow">LOAD PUBLISHED</span><h1>Your freight is on the board.</h1><p><b>{published.reference}</b> is now searchable by carriers. Matching saved-lane alerts are generated automatically; manage the load anytime from your activity.</p><div><Link to={`/board?load=${published.id}`} className="button button-primary">View public listing <ArrowRight size={18} /></Link><Link to="/activity" className="button button-secondary">Go to my activity</Link></div><button className="text-button" onClick={() => { setPublished(null); setForm(blankForm()); }}>Post another load</button></main></Layout>;
  const countrySelect = (key: "originCountry" | "destinationCountry") => <div className="select-wrap"><select value={form[key]} onChange={(event) => update(key, event.target.value as "US" | "CA")}><option value="US">United States</option><option value="CA">Canada</option></select><ChevronDown size={15} /></div>;
  return <Layout><main className="post-page">
    <div className="post-heading"><div><span className="eyebrow">FOR BROKERS & SHIPPERS</span><h1>Post the load.<br />Skip the phone tag.</h1><p>Give carriers the details they need to make a confident decision the first time.</p></div><div className="post-account">{isAuthenticated ? <><ShieldCheck size={19} /><span>Publishing as<b>{user?.name}</b></span></> : <><LockKeyhole size={18} /><span>Account required to publish<b>Browsing and drafting are free</b></span></>}</div></div>
    {access.data?.state === "launch_free" && <div className="inline-access-note"><b>Launch access active:</b> {access.data.daysRemaining} free days remain. No card is attached.</div>}
    {access.data?.state === "expired" && <div className="inline-access-note expired"><b>Your 30-day launch access has ended.</b> <Link to="/pricing">Choose a membership to publish <ArrowRight size={14} /></Link></div>}
    <form className="post-layout" onSubmit={submit}>
      <div className="post-form">
        <section className="form-section"><div className="form-section-title"><span>01</span><div><h2>Route & schedule</h2><p>Where and when does this freight move?</p></div></div>
          <div className="form-grid route-form-grid">
            <div className="route-fields"><label>Pickup city<input required value={form.originCity} onChange={(event) => update("originCity", event.target.value)} placeholder="Chicago" /></label><label>State / province<input required maxLength={2} value={form.originRegion} onChange={(event) => update("originRegion", event.target.value.toUpperCase())} placeholder="IL" /></label><label>Country{countrySelect("originCountry")}</label></div>
            <div className="route-arrow"><ArrowRight size={22} /></div>
            <div className="route-fields"><label>Delivery city<input required value={form.destinationCity} onChange={(event) => update("destinationCity", event.target.value)} placeholder="Toronto" /></label><label>State / province<input required maxLength={2} value={form.destinationRegion} onChange={(event) => update("destinationRegion", event.target.value.toUpperCase())} placeholder="ON" /></label><label>Country{countrySelect("destinationCountry")}</label></div>
            <label className="pickup-date">Pickup date & time<input required type="datetime-local" value={form.pickupAt} onChange={(event) => update("pickupAt", event.target.value)} /></label>
            <label className="delivery-date">Delivery date & time<input required type="datetime-local" value={form.deliveryAt} onChange={(event) => update("deliveryAt", event.target.value)} /></label>
          </div>
          {form.originCountry !== form.destinationCountry && <div className="border-notice"><span>Cross-border posting</span>DesiLoads will add an ACE / ACI document requirement to the carrier checklist.</div>}
        </section>
        <section className="form-section"><div className="form-section-title"><span>02</span><div><h2>Freight & equipment</h2><p>Only matching carriers should need to call.</p></div></div>
          <div className="form-grid three-col">
            <label>Equipment<div className="select-wrap"><select value={form.equipment} onChange={(event) => update("equipment", event.target.value as PostForm["equipment"])}>{EQUIPMENT.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={15} /></div></label>
            <label>Load type<div className="select-wrap"><select value={form.loadType} onChange={(event) => update("loadType", event.target.value as "Full" | "Partial")}><option>Full</option><option>Partial</option></select><ChevronDown size={15} /></div></label>
            <label>Weight (lb)<input required type="number" min="1" max="100000" value={form.weightLbs} onChange={(event) => update("weightLbs", event.target.value)} placeholder="28000" /></label>
            <label className="span-two">Commodity<input required value={form.commodity} onChange={(event) => update("commodity", event.target.value)} placeholder="Packaged food, auto parts…" /></label>
            <label>Loaded miles<input required type="number" min="1" value={form.distanceMiles} onChange={(event) => update("distanceMiles", event.target.value)} placeholder="520" /></label>
            <label>Typical deadhead (mi)<input required type="number" min="0" value={form.deadheadMiles} onChange={(event) => update("deadheadMiles", event.target.value)} /></label>
            <label className="span-two">Special requirements<textarea value={form.requirements} onChange={(event) => update("requirements", event.target.value)} placeholder="Tarps, temperature, appointments, driver documents…" rows={4} /></label>
          </div>
        </section>
        <section className="form-section"><div className="form-section-title"><span>03</span><div><h2>Rate & company</h2><p>Clear compensation gets better responses.</p></div></div>
          <div className="form-grid three-col"><label>Total rate<input required type="number" min="1" step="0.01" value={form.rate} onChange={(event) => update("rate", event.target.value)} placeholder="1680" /></label><label>Currency<div className="select-wrap"><select value={form.currency} onChange={(event) => update("currency", event.target.value as "USD" | "CAD")}><option value="USD">USD</option><option value="CAD">CAD</option></select><ChevronDown size={15} /></div></label><label>Broker / shipper name<input required value={form.brokerCompany} onChange={(event) => update("brokerCompany", event.target.value)} placeholder="Your company" /></label></div>
          <label className="quickpay-check"><input type="checkbox" checked={form.quickPay} onChange={(event) => update("quickPay", event.target.checked)} /><span><b>Quick Pay available</b><small>Show carriers that a faster-payment option is offered.</small></span></label>
        </section>
      </div>
      <aside className="post-summary"><span className="eyebrow">CARRIER PREVIEW</span><div className="preview-route"><span><MapPin size={17} />ORIGIN</span><strong>{form.originCity || "Pickup city"}{form.originRegion && `, ${form.originRegion}`}</strong><i /><span><MapPin size={17} />DESTINATION</span><strong>{form.destinationCity || "Delivery city"}{form.destinationRegion && `, ${form.destinationRegion}`}</strong></div><div className="preview-facts"><div><Package size={17} /><span>{form.equipment}<small>{form.loadType} load</small></span></div><div><Clock3 size={17} /><span>{form.distanceMiles || "—"} loaded mi<small>{form.deadheadMiles || 0} mi deadhead</small></span></div></div><div className="preview-rate"><span>OFFERED RATE</span><strong>{form.rate ? `${form.currency === "USD" ? "$" : "C$"}${Number(form.rate).toLocaleString()}` : "$—"}</strong><small>{rpm ? `$${rpm.toFixed(2)} per loaded mile` : "Add rate and miles to calculate"}</small></div><button className="button button-primary w-full" type="submit" disabled={create.isPending}>{create.isPending ? "Publishing…" : !isAuthenticated ? "Sign in to publish" : access.data?.state === "expired" ? "Choose membership to publish" : "Publish load"}<ArrowRight size={18} /></button><p>By publishing, you confirm the load details are accurate and available.</p></aside>
    </form>
  </main></Layout>;
}
