import { useState, type FormEvent } from "react";
import { ArrowRight, BellRing, CheckCircle2, LockKeyhole, Mail, MessageSquareText, Phone, ShieldCheck } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { Layout } from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";

type SettingsData = {
  phone: string | null;
  phoneVerifiedAt: Date | null;
  preferences: {
    emailEnabled: boolean;
    smsEnabled: boolean;
    smsConsentAt: Date | null;
    smsOptedOutAt: Date | null;
  };
  providers: { emailConfigured: boolean; smsConfigured: boolean };
};

function SettingsWorkspace({ data, email }: { data: SettingsData; email: string }) {
  const utils = trpc.useUtils();
  const [phone, setPhone] = useState(data.phone || "");
  const [code, setCode] = useState("");
  const [developmentCode, setDevelopmentCode] = useState("");
  const [emailEnabled, setEmailEnabled] = useState(data.preferences.emailEnabled);
  const [smsEnabled, setSmsEnabled] = useState(data.preferences.smsEnabled);
  const [smsConsent, setSmsConsent] = useState(Boolean(data.preferences.smsConsentAt && !data.preferences.smsOptedOutAt));
  const refresh = async () => {
    await utils.notifications.settings.invalidate();
    await utils.auth.me.invalidate();
  };
  const requestCode = trpc.notifications.requestPhoneCode.useMutation({
    onSuccess: (result) => {
      setDevelopmentCode(result.developmentCode || "");
      setCode("");
      setSmsEnabled(false);
      setSmsConsent(false);
      toast[result.sent ? "success" : "info"](result.sent ? "Verification text sent" : "Development verification — no SMS was sent");
      void refresh();
    },
    onError: (error) => toast.error("Could not start phone verification", { description: error.message }),
  });
  const confirmCode = trpc.notifications.confirmPhoneCode.useMutation({
    onSuccess: async () => {
      setCode(""); setDevelopmentCode("");
      await refresh();
      toast.success("Mobile number verified", { description: "You can now turn on SMS load alerts." });
    },
    onError: (error) => toast.error("Could not verify this code", { description: error.message }),
  });
  const savePreferences = trpc.notifications.updatePreferences.useMutation({
    onSuccess: async () => { await refresh(); toast.success("Alert preferences saved"); },
    onError: (error) => toast.error("Could not save alert preferences", { description: error.message }),
  });
  const verified = Boolean(data.phoneVerifiedAt);
  const submitPhone = (event: FormEvent) => { event.preventDefault(); requestCode.mutate({ phone }); };
  return <main className="settings-page">
    <div className="notifications-heading"><div><span className="eyebrow">ALERT SETTINGS</span><h1>Your lanes. Your channels.</h1><p>In-site notifications are created for every match. Email and SMS are optional.</p></div><Link to="/notifications" className="button button-secondary"><BellRing size={17} />View notifications</Link></div>
    <div className="settings-layout">
      <div className="settings-main">
        <section className="settings-section">
          <div className="settings-section-title"><Mail size={21} /><div><h2>Email alerts</h2><p>Send match details to <strong>{email}</strong>.</p></div></div>
          <label className="settings-toggle"><span><b>Email load matches</b><small>Uses the email address on your account.</small></span><input type="checkbox" checked={emailEnabled} onChange={(event) => setEmailEnabled(event.target.checked)} /><i /></label>
          <div className={`provider-state ${data.providers.emailConfigured ? "ready" : "unavailable"}`}><span>{data.providers.emailConfigured ? "Provider configured" : "External email not configured"}</span><p>{data.providers.emailConfigured ? "The deployment can submit messages to its email provider." : "In-site alerts still work. Email records will be marked not sent until an administrator configures SMTP."}</p></div>
        </section>
        <section className="settings-section">
          <div className="settings-section-title"><Phone size={21} /><div><h2>Verified mobile number</h2><p>Use a number that can receive SMS, including its country code.</p></div></div>
          <form className="phone-form" onSubmit={submitPhone}><label htmlFor="alert-phone">Mobile number</label><div><input id="alert-phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+1 416 555 0123" autoComplete="tel" required /><button className="button button-secondary" disabled={requestCode.isPending}>{requestCode.isPending ? "Sending…" : verified ? "Reverify number" : "Send code"}</button></div></form>
          {verified && <p className="verified-line"><CheckCircle2 size={16} />Verified for {data.phone}</p>}
          {developmentCode && <div className="development-code" role="status"><strong>Development-only code: {developmentCode}</strong><span>No text message was sent. This code is shown only outside production.</span></div>}
          <form className="code-form" onSubmit={(event) => { event.preventDefault(); confirmCode.mutate({ code }); }}><label htmlFor="phone-code">Six-digit code</label><div><input id="phone-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} placeholder="123456" required /><button className="button button-primary" disabled={confirmCode.isPending}>{confirmCode.isPending ? "Checking…" : "Verify phone"}</button></div></form>
          <p className="settings-help">Codes expire after 10 minutes and are stored only as hashes. Five incorrect attempts require a new code.</p>
        </section>
        <section className="settings-section">
          <div className="settings-section-title"><MessageSquareText size={21} /><div><h2>Text message alerts</h2><p>Receive a concise match alert on your verified phone.</p></div></div>
          <label className={`settings-toggle ${!verified ? "disabled" : ""}`}><span><b>SMS load matches</b><small>{verified ? "Available for your verified number." : "Verify your mobile number first."}</small></span><input type="checkbox" checked={smsEnabled} disabled={!verified} onChange={(event) => setSmsEnabled(event.target.checked)} /><i /></label>
          {smsEnabled && <label className="consent-check"><input type="checkbox" checked={smsConsent} onChange={(event) => setSmsConsent(event.target.checked)} /><span>I agree to receive load-match text messages from DesiLoads at this number. Message and data rates may apply. I can turn SMS off here or reply STOP at any time.</span></label>}
          <div className={`provider-state ${data.providers.smsConfigured ? "ready" : "unavailable"}`}><span>{data.providers.smsConfigured ? "SMS provider configured" : "External SMS not configured"}</span><p>{data.providers.smsConfigured ? "The deployment can submit texts to its SMS provider." : "In-site alerts still work. SMS records will be marked not sent until an administrator configures Twilio."}</p></div>
        </section>
        <button className="button button-primary settings-save" disabled={savePreferences.isPending} onClick={() => savePreferences.mutate({ emailEnabled, smsEnabled, smsConsent })}>{savePreferences.isPending ? "Saving…" : "Save alert preferences"}<ArrowRight size={17} /></button>
      </div>
      <aside className="settings-aside"><ShieldCheck size={26} /><h2>Your alert controls</h2><ul><li>Sample loads never send alerts.</li><li>Only open, real postings are matched.</li><li>Duplicate saved-search/load matches are prevented.</li><li>Turn off any saved lane from My activity.</li><li>External provider usage may have a business cost even while accounts are free.</li></ul><Link to="/pricing">Review launch access <ArrowRight size={15} /></Link></aside>
    </div>
  </main>;
}

export default function Settings() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const navigate = useNavigate();
  const settings = trpc.notifications.settings.useQuery(void 0, { enabled: isAuthenticated, retry: false });
  if (!isLoading && !isAuthenticated) return <Layout><main className="auth-gate"><LockKeyhole size={32} /><span className="eyebrow">ACCOUNT SETTINGS</span><h1>Choose how matches reach you.</h1><p>Sign in to verify a phone number and manage alert preferences.</p><button className="button button-primary" onClick={() => navigate("/login")}>Sign in to continue <ArrowRight size={18} /></button></main></Layout>;
  return <Layout>{settings.data ? <SettingsWorkspace data={settings.data} email={user?.email || ""} /> : <main className="settings-page"><div className="activity-empty"><p>{settings.isError ? "Settings could not be loaded." : "Loading your alert settings…"}</p>{settings.isError && <button className="button button-secondary" onClick={() => settings.refetch()}>Try again</button>}</div></main>}</Layout>;
}
