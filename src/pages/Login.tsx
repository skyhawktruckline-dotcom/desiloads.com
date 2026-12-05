import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import { trpc } from "@/providers/trpc";

export default function Login() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState("");

  const onSuccess = async () => {
    await utils.invalidate();
    navigate("/board");
  };
  const login = trpc.auth.login.useMutation({ onSuccess });
  const register = trpc.auth.register.useMutation({ onSuccess });
  const pending = login.isPending || register.isPending;

  function switchMode(nextMode: "login" | "register") {
    setMode(nextMode);
    setPassword("");
    setFormError("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    const onError = (error: { message: string }) => setFormError(error.message);

    if (mode === "register") {
      register.mutate({ name, email, password }, { onError });
    } else {
      login.mutate({ email, password }, { onError });
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="flex flex-col items-center gap-5 text-center">
          <Logo />
          <div>
            <CardTitle className="text-2xl">Welcome to desiloads.com</CardTitle>
            <p className="mt-2 text-sm text-muted-foreground">
              Secure account access for carriers and brokers.
            </p>
          </div>
          <div className="grid w-full grid-cols-2 rounded-lg bg-slate-100 p-1" aria-label="Account access">
            <Button
              type="button"
              variant={mode === "login" ? "default" : "ghost"}
              onClick={() => switchMode("login")}
              aria-pressed={mode === "login"}
            >
              Sign in
            </Button>
            <Button
              type="button"
              variant={mode === "register" ? "default" : "ghost"}
              onClick={() => switchMode("register")}
              aria-pressed={mode === "register"}
            >
              Create account
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <form className="space-y-5" onSubmit={submit}>
            {mode === "register" && (
              <div className="space-y-2">
                <Label htmlFor="account-name">Full name</Label>
                <Input
                  id="account-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  minLength={2}
                  maxLength={120}
                  required
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="account-email">Email address</Label>
              <Input
                id="account-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                maxLength={320}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="account-password">Password</Label>
              <Input
                id="account-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                minLength={mode === "register" ? 12 : 1}
                maxLength={128}
                required
              />
              {mode === "register" && (
                <p className="text-xs text-muted-foreground">Use at least 12 characters.</p>
              )}
            </div>
            {formError && (
              <p className="rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">
                {formError}
              </p>
            )}
            <Button type="submit" className="w-full" size="lg" disabled={pending}>
              {pending
                ? "Please wait…"
                : mode === "register"
                  ? "Create secure account"
                  : "Sign in to DesiLoads"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
