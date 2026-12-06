import { useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, KeyRound } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/providers/trpc";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const resetPassword = trpc.auth.resetPassword.useMutation({
    onSuccess: () => {
      window.history.replaceState(null, "", "/reset-password");
      setPassword("");
      setConfirmation("");
      setComplete(true);
    },
    onError: (reason) => setError(reason.data?.code === "BAD_REQUEST"
      ? "This reset link is invalid or has expired. Please request a new one."
      : "We couldn’t process your request right now. Please try again shortly."),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }
    resetPassword.mutate({ token, password });
  };

  return <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10">
    <Card className="w-full max-w-md shadow-xl">
      <CardHeader className="flex flex-col items-center gap-5 text-center">
        <Brand />
        {complete ? <>
          <CheckCircle2 className="text-emerald-700" size={34} aria-hidden="true" />
          <div>
            <CardTitle className="text-2xl">Password updated</CardTitle>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">Your new password is ready to use. Existing sessions have been signed out.</p>
          </div>
        </> : <>
          <KeyRound className="text-cyan-700" size={32} aria-hidden="true" />
          <div>
            <CardTitle className="text-2xl">Choose a new password</CardTitle>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Use at least 12 characters. This reset link can be used only once.</p>
          </div>
        </>}
      </CardHeader>
      <CardContent>
        {complete ? <Button asChild className="w-full auth-touch-target" size="lg"><Link to="/login">Sign in with new password <ArrowRight size={17} /></Link></Button> : token ? <form className="space-y-5" onSubmit={submit}>
          <input type="email" name="username" autoComplete="username" className="hidden" tabIndex={-1} aria-hidden="true" />
          <div className="space-y-2">
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required autoFocus />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input id="confirm-password" type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required />
          </div>
          {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
          <Button type="submit" className="w-full auth-touch-target" size="lg" disabled={resetPassword.isPending}>
            {resetPassword.isPending ? "Updating password…" : "Update password"}
          </Button>
        </form> : <div className="space-y-5" role="alert">
          <p className="rounded-md bg-red-50 p-3 text-sm leading-6 text-red-700">This reset link is missing its security token. Request a new link to continue.</p>
          <Button asChild className="w-full auth-touch-target" size="lg"><Link to="/forgot-password">Request a new link <ArrowRight size={17} /></Link></Button>
        </div>}
      </CardContent>
    </Card>
  </div>;
}
