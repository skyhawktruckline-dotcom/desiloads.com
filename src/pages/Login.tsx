import { useState, type FormEvent } from "react";
import { ArrowRight, Building2, Check, Truck } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/providers/trpc";

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const utils = trpc.useUtils();
  const [mode, setMode] = useState<"login" | "register">(params.get("mode") === "register" ? "register" : "login");
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState<"carrier" | "broker">(params.get("role") === "broker" ? "broker" : "carrier");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const success = async () => { await utils.invalidate(); navigate("/board"); };
  const login = trpc.auth.login.useMutation({ onSuccess: success });
  const register = trpc.auth.register.useMutation({ onSuccess: success });
  const pending = login.isPending || register.isPending;
  const changeMode = (next: "login" | "register") => { setMode(next); setPassword(""); setError(""); };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const onError = (reason: { data?: { code?: string } | null }) => {
      const messages: Record<string, string> = {
        UNAUTHORIZED: "Email or password is incorrect.",
        CONFLICT: "An account already uses this email.",
        TOO_MANY_REQUESTS: "Too many attempts. Please wait a few minutes and try again.",
      };
      setError((reason.data?.code && messages[reason.data.code])
        || "We couldn’t process your request right now. Please try again shortly.");
    };
    if (mode === "register") register.mutate({ name, company: company || undefined, email, password, role }, { onError });
    else login.mutate({ email, password }, { onError });
  };
  return <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
    <Card className="w-full max-w-md shadow-xl">
      <CardHeader className="flex flex-col items-center gap-5 text-center">
        <Brand />
        <div><CardTitle className="text-2xl">Welcome to desiloads.com</CardTitle><p className="mt-2 text-sm text-muted-foreground">Secure account access for carriers and brokers.</p></div>
        <div className="grid w-full grid-cols-2 rounded-lg bg-slate-100 p-1" aria-label="Account access">
          <Button type="button" variant={mode === "login" ? "default" : "ghost"} onClick={() => changeMode("login")} aria-pressed={mode === "login"}>Sign in</Button>
          <Button type="button" variant={mode === "register" ? "default" : "ghost"} onClick={() => changeMode("register")} aria-pressed={mode === "register"}>Create account</Button>
        </div>
      </CardHeader>
      <CardContent><form className="space-y-5" onSubmit={submit}>
        {mode === "register" && <>
          <div className="rounded-lg border border-cyan-200 bg-cyan-50 p-3 text-sm text-slate-700"><strong className="block text-slate-950">30 days free for carriers and brokers</strong>No card required. No automatic charge when it ends.</div>
          <div className="space-y-2"><Label>I’m joining as</Label><div className="grid grid-cols-2 gap-2">
            <button type="button" className={`role-choice ${role === "carrier" ? "selected" : ""}`} onClick={() => setRole("carrier")} aria-pressed={role === "carrier"}><Truck size={19} /><span>Carrier</span><small>Find & book freight</small></button>
            <button type="button" className={`role-choice ${role === "broker" ? "selected" : ""}`} onClick={() => setRole("broker")} aria-pressed={role === "broker"}><Building2 size={19} /><span>Broker</span><small>Post available freight</small></button>
          </div></div>
          <div className="space-y-2"><Label htmlFor="account-name">Full name</Label><Input id="account-name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" minLength={2} maxLength={160} required /></div>
          <div className="space-y-2"><Label htmlFor="account-company">Company <span className="font-normal text-muted-foreground">(optional)</span></Label><Input id="account-company" value={company} onChange={(event) => setCompany(event.target.value)} autoComplete="organization" maxLength={180} /></div>
        </>}
        <div className="space-y-2"><Label htmlFor="account-email">Email address</Label><Input id="account-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" maxLength={320} required /></div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="account-password">Password</Label>
            {mode === "login" && <Link to="/forgot-password" className="inline-flex auth-touch-target items-center text-sm font-semibold text-cyan-800 underline-offset-4 hover:underline">Forgot password?</Link>}
          </div>
          <Input id="account-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === "register" ? "new-password" : "current-password"} minLength={mode === "register" ? 12 : 1} maxLength={128} required />
          {mode === "register" && <p className="text-xs text-muted-foreground">Use at least 12 characters.</p>}
        </div>
        {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
        <Button type="submit" className="w-full" size="lg" disabled={pending}>{pending ? "Please wait…" : mode === "register" ? <>Start 30 days free <ArrowRight size={17} /></> : "Sign in to DesiLoads"}</Button>
        {mode === "register" && <p className="text-center text-xs leading-5 text-muted-foreground"><Check className="mr-1 inline" size={13} />Your free-access end date will appear in My activity. You choose whether to subscribe afterward.</p>}
      </form></CardContent>
    </Card>
  </div>;
}
