import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, MailCheck } from "lucide-react";
import { Link } from "react-router";
import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/providers/trpc";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const requestReset = trpc.auth.requestPasswordReset.useMutation({
    onSuccess: () => setSubmitted(true),
    onError: () => setError("We couldn’t process your request right now. Please try again shortly."),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    requestReset.mutate({ email });
  };

  return <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10">
    <Card className="w-full max-w-md shadow-xl">
      <CardHeader className="flex flex-col items-center gap-5 text-center">
        <Brand />
        {submitted ? <>
          <MailCheck className="text-cyan-700" size={34} aria-hidden="true" />
          <div>
            <CardTitle className="text-2xl">Check your email</CardTitle>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">If an account matches that email address, a password-reset link is on its way.</p>
          </div>
        </> : <div>
          <CardTitle className="text-2xl">Forgot your password?</CardTitle>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Enter your account email and we’ll send you a secure reset link.</p>
        </div>}
      </CardHeader>
      <CardContent>
        {submitted ? <div className="space-y-5" aria-live="polite">
          <p className="rounded-lg border border-cyan-200 bg-cyan-50 p-4 text-sm leading-6 text-slate-700">The link expires in 30 minutes. Check your spam or junk folder if it does not arrive.</p>
          <Button asChild className="w-full auth-touch-target" size="lg"><Link to="/login"><ArrowLeft size={17} />Back to sign in</Link></Button>
        </div> : <form className="space-y-5" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="reset-email">Email address</Label>
            <Input id="reset-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" maxLength={320} required autoFocus />
          </div>
          {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
          <Button type="submit" className="w-full auth-touch-target" size="lg" disabled={requestReset.isPending}>
            {requestReset.isPending ? "Please wait…" : <>Send reset link <ArrowRight size={17} /></>}
          </Button>
          <div className="text-center">
            <Link to="/login" className="inline-flex auth-touch-target items-center gap-2 text-sm font-semibold text-cyan-800 underline-offset-4 hover:underline"><ArrowLeft size={15} />Back to sign in</Link>
          </div>
        </form>}
      </CardContent>
    </Card>
  </div>;
}
