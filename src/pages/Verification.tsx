import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, BadgeCheck, FileUp, LockKeyhole, Search, ShieldCheck, TriangleAlert } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { Layout } from "@/components/Layout";
import { TrustBadge, TrustCard, type TrustSummary } from "@/components/trust/TrustBadge";
import { useAuth } from "@/hooks/useAuth";
import { ACCEPTED_FILES, INSURANCE_KINDS, readFileAsBase64 } from "@/lib/files";
import { trpc } from "@/providers/trpc";

const PROVINCES = ["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"];

export default function Verification() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const data = trpc.trust.myProfile.useQuery(void 0, { enabled: isAuthenticated, retry: false });
  const [country, setCountry] = useState<"US" | "CA">("US");
  const [legalName, setLegalName] = useState("");
  const [dot, setDot] = useState("");
  const [mc, setMc] = useState("");
  const [nsc, setNsc] = useState("");
  const [nscJurisdiction, setNscJurisdiction] = useState("ON");
  const [cvor, setCvor] = useState("");
  const [bn, setBn] = useState("");
  const [since, setSince] = useState("");
  const [lookupFlags, setLookupFlags] = useState<string[] | null>(null);
  const [kind, setKind] = useState("auto_liability");
  const [insurer, setInsurer] = useState("");
  const [policy, setPolicy] = useState("");
  const [coverage, setCoverage] = useState("");
  const [expires, setExpires] = useState("");
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    const p = data.data?.profile;
    if (!p) return;
    setCountry(p.country); setLegalName(p.legalName ?? ""); setDot(p.dotNumber ?? ""); setMc(p.mcNumber ?? "");
    setNsc(p.nscNumber ?? ""); setNscJurisdiction(p.nscJurisdiction ?? "ON"); setCvor(p.cvorNumber ?? ""); setBn(p.businessNumber ?? "");
    setSince(p.operatingSince ? String(p.operatingSince) : "");
  }, [data.data?.profile]);

  const save = trpc.trust.saveProfile.useMutation({
    onSuccess: async () => { await utils.trust.myProfile.invalidate(); toast.success("Verification details saved", { description: "Our team reviews new and changed details before the Verified badge shows." }); },
    onError: (error) => toast.error("Could not save", { description: error.message }),
  });
  const lookup = trpc.trust.lookupFmcsa.useMutation({
    onSuccess: async (result) => { setLookupFlags(result.flags); await utils.trust.myProfile.invalidate(); toast.success(`FMCSA record found: ${result.snapshot.legalName ?? "company"}`); },
    onError: (error) => toast.error("FMCSA lookup", { description: error.message }),
  });
  const upload = trpc.trust.uploadInsurance.useMutation({
    onSuccess: async () => { setFile(null); setInsurer(""); setPolicy(""); setCoverage(""); setExpires(""); await utils.trust.myProfile.invalidate(); toast.success("Certificate uploaded", { description: "It shows as on file once an admin approves it." }); },
    onError: (error) => toast.error("Upload failed", { description: error.message }),
  });

  if (!isLoading && !isAuthenticated) return <Layout><main className="auth-gate"><LockKeyhole size={32} /><span className="eyebrow">TRUST & VERIFICATION</span><h1>Get the Verified badge.</h1><p>Sign in to add your authority, safety and insurance details.</p><button className="button button-primary" onClick={() => navigate("/login")}>Sign in to continue <ArrowRight size={18} /></button></main></Layout>;

  const profile = data.data?.profile;
  const summary = data.data?.summary as TrustSummary | undefined;
  const flags = lookupFlags ?? data.data?.flags ?? [];
  const submitProfile = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({
      country, legalName,
      dotNumber: dot || undefined, mcNumber: mc || undefined,
      nscNumber: country === "CA" ? nsc || undefined : undefined,
      nscJurisdiction: country === "CA" ? nscJurisdiction : undefined,
      cvorNumber: country === "CA" ? cvor || undefined : undefined,
      businessNumber: bn || undefined,
      operatingSince: since ? Number(since) : undefined,
    });
  };
  const submitInsurance = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) return toast.error("Choose your certificate of insurance (PDF or image).");
    try {
      const encoded = await readFileAsBase64(file);
      upload.mutate({ kind: kind as never, insurer, policyNumber: policy || undefined, coverageDollars: coverage ? Number(coverage) : undefined, expiresAt: new Date(`${expires}T23:59:00`), file: encoded });
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not read file"); }
  };

  return <Layout><main className="settings-page trust-page">
    <div className="notifications-heading"><div><span className="eyebrow">TRUST & VERIFICATION</span><h1>Prove you're the real company.</h1><p>Brokers and carriers see your badge, authority, insurance and reviews before they book with you.</p></div>{profile && <TrustBadge badge={summary?.badge ?? "unverified"} />}</div>
    <div className="settings-layout">
      <div className="settings-main">
        <section className="settings-section">
          <div className="settings-section-title"><ShieldCheck size={21} /><div><h2>Company & authority</h2><p>You're registered as a <strong>{user?.role === "broker" ? "broker / shipper" : "carrier"}</strong>. Status: <strong>{profile ? profile.status : "not started"}</strong>{profile?.adminNote ? ` — ${profile.adminNote}` : ""}</p></div></div>
          <form className="trust-form" onSubmit={submitProfile}>
            <div className="trust-segment" role="group" aria-label="Country">
              <button type="button" className={country === "US" ? "active" : ""} onClick={() => setCountry("US")}>United States</button>
              <button type="button" className={country === "CA" ? "active" : ""} onClick={() => setCountry("CA")}>Canada</button>
            </div>
            <label>Legal business name<input value={legalName} onChange={(e) => setLegalName(e.target.value)} required minLength={2} placeholder="As registered" /></label>
            <div className="trust-grid-2">
              <label>USDOT number{country === "CA" && <small> (cross-border)</small>}<input value={dot} onChange={(e) => setDot(e.target.value)} inputMode="numeric" placeholder="e.g. 2245298" /></label>
              <label>MC number<input value={mc} onChange={(e) => setMc(e.target.value)} placeholder="e.g. 691846" /></label>
            </div>
            {country === "CA" && <div className="trust-grid-2">
              <label>NSC number<input value={nsc} onChange={(e) => setNsc(e.target.value)} placeholder="National Safety Code #" /></label>
              <label>NSC province<select value={nscJurisdiction} onChange={(e) => setNscJurisdiction(e.target.value)}>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select></label>
              <label>CVOR (Ontario)<input value={cvor} onChange={(e) => setCvor(e.target.value)} placeholder="XX-XXX-XXX" /></label>
              <label>Business number (CRA)<input value={bn} onChange={(e) => setBn(e.target.value)} placeholder="Optional" /></label>
            </div>}
            <label>Operating since (year)<input value={since} onChange={(e) => setSince(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" placeholder="e.g. 2015" /></label>
            <div className="trust-actions">
              <button className="button button-primary" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save & submit for review"}<ArrowRight size={16} /></button>
              <button type="button" className="button button-secondary" disabled={lookup.isPending || (!dot && !mc)} onClick={() => lookup.mutate({ dot: dot || undefined, mc: mc || undefined })}><Search size={16} />{lookup.isPending ? "Checking FMCSA…" : "Check FMCSA"}</button>
            </div>
            {country === "CA" && <p className="settings-help">Canadian NSC and CVOR numbers are checked by our team against the provincial carrier profile (for Ontario, the MTO carrier safety rating enquiry). There's no free public API for NSC lookups yet.</p>}
          </form>
          {profile?.fmcsaCheckedAt && <div className="fmcsa-result">
            <div className="fmcsa-head"><span className="eyebrow">FMCSA SAFER SNAPSHOT</span><small>Checked {new Date(profile.fmcsaCheckedAt).toLocaleString("en-CA")}</small></div>
            <dl>
              <div><dt>Legal name</dt><dd>{profile.fmcsaLegalName ?? "—"}</dd></div>
              {profile.fmcsaDbaName && <div><dt>DBA</dt><dd>{profile.fmcsaDbaName}</dd></div>}
              <div><dt>Entity</dt><dd>{profile.fmcsaEntityType ?? "—"}</dd></div>
              <div><dt>USDOT status</dt><dd>{profile.fmcsaUsdotStatus ?? "—"}</dd></div>
              <div><dt>Operating authority</dt><dd>{profile.fmcsaAuthorityStatus ?? "—"}</dd></div>
              <div><dt>Safety rating</dt><dd>{profile.fmcsaSafetyRating ?? "—"}</dd></div>
              <div><dt>Power units / drivers</dt><dd>{profile.fmcsaPowerUnits ?? "—"} / {profile.fmcsaDrivers ?? "—"}</dd></div>
              <div><dt>Address on file</dt><dd>{profile.fmcsaAddress ?? "—"}</dd></div>
            </dl>
            {flags.length > 0 ? <ul className="fmcsa-flags">{flags.map((f) => <li key={f}><TriangleAlert size={14} />{f}</li>)}</ul> : <p className="verified-line"><BadgeCheck size={16} />No red flags in the FMCSA record.</p>}
          </div>}
        </section>

        <section className="settings-section">
          <div className="settings-section-title"><FileUp size={21} /><div><h2>Insurance on file</h2><p>Upload your certificate of insurance (COI). We check the insurer, policy and expiry date, and remind you before it lapses.</p></div></div>
          <form className="trust-form" onSubmit={submitInsurance}>
            <div className="trust-grid-2">
              <label>Coverage type<select value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(INSURANCE_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label>Insurer<input value={insurer} onChange={(e) => setInsurer(e.target.value)} required minLength={2} placeholder="Insurance company" /></label>
              <label>Policy number<input value={policy} onChange={(e) => setPolicy(e.target.value)} placeholder="Optional" /></label>
              <label>Coverage amount ($)<input value={coverage} onChange={(e) => setCoverage(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="e.g. 1000000" /></label>
              <label>Expiry date<input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} required /></label>
              <label>Certificate file<input type="file" accept={ACCEPTED_FILES} onChange={(e) => setFile(e.target.files?.[0] ?? null)} required /></label>
            </div>
            <button className="button button-primary" disabled={upload.isPending}>{upload.isPending ? "Uploading…" : "Upload certificate"}<ArrowRight size={16} /></button>
          </form>
          {data.data?.insurance.length ? <div className="trust-list">{data.data.insurance.map((doc) => <div className="activity-row" key={doc.id}><div><span className="mono">{INSURANCE_KINDS[doc.kind]}</span><strong>{doc.insurer}{doc.policyNumber ? ` · ${doc.policyNumber}` : ""}</strong><small>Expires {new Date(doc.expiresAt).toLocaleDateString("en-CA")} · {doc.fileName}</small></div><div><span className={`trust-status trust-status-${doc.status}`}>{doc.status}</span>{doc.adminNote && <small>{doc.adminNote}</small>}</div></div>)}</div> : <p className="settings-help">No certificates uploaded yet.</p>}
        </section>
      </div>
      <aside className="settings-aside">
        {summary && user ? <TrustCard userId={user.id} name={user.company || user.name} summary={summary} label="HOW OTHERS SEE YOU" /> : <ShieldCheck size={26} />}
        <h2>How the badge works</h2>
        <ul>
          <li>US companies: we pull your USDOT/MC record from FMCSA SAFER (authority, out-of-service, safety rating).</li>
          <li>Canadian companies: an admin checks your NSC number with your province, and CVOR for Ontario.</li>
          <li>Insurance shows as on file only after an admin approves the certificate, and drops off when it expires.</li>
          <li>Changing your legal name or numbers re-opens review, so a badge can't be moved to another company.</li>
        </ul>
        <Link to="/disputes">Disputes & reports <ArrowRight size={15} /></Link>
      </aside>
    </div>
  </main></Layout>;
}
