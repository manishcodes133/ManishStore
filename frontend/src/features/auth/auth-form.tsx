"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormAlert, TextField } from "@/components/ui/field";
import { isApiError } from "@/lib/api/errors";
import { authActions, useSession } from "./session";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_PASSWORD = 8;

/** Only same-site paths are allowed as the post-sign-in destination (no open redirects). */
export function safeNext(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/";
}

type Mode = "login" | "register";
type Errors = Partial<Record<"fullName" | "email" | "password" | "form", string>>;

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const session = useSession();
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const isRegister = mode === "register";

  function validate(data: FormData): Errors {
    const found: Errors = {};
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    if (isRegister && !String(data.get("fullName") ?? "").trim()) found.fullName = "Enter your name.";
    if (!EMAIL.test(email)) found.email = "Enter a valid email address.";
    if (!password) found.password = "Enter your password.";
    else if (isRegister && password.length < MIN_PASSWORD) found.password = `Use at least ${MIN_PASSWORD} characters.`;
    else if (isRegister && !password.trim()) found.password = "A password can't be only spaces.";
    return found;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const found = validate(data);
    setErrors(found);
    if (Object.keys(found).length) return;

    setPending(true);
    try {
      const email = String(data.get("email")).trim();
      const password = String(data.get("password"));
      if (isRegister) await authActions.register(String(data.get("fullName")).trim(), email, password);
      else await authActions.login(email, password);
      router.replace(next);
    } catch (error) {
      if (isApiError(error) && error.status === 422 && Object.keys(error.fields).length) {
        setErrors({ ...error.fields, form: undefined });
      } else if (isApiError(error) && error.status !== 0 && error.status < 500) {
        setErrors({ form: error.message });
      } else {
        setErrors({ form: "We couldn't reach the store right now. Please try again in a moment." });
      }
      setPending(false);
    }
  }

  if (session.status === "ready" && session.user) {
    return (
      <div className="space-y-4">
        <FormAlert tone="info">You&apos;re signed in as {session.user.email}.</FormAlert>
        <Button className="w-full" size="lg" onClick={() => router.replace(next)}>
          Continue
        </Button>
      </div>
    );
  }

  const switchHref = `${isRegister ? "/login" : "/register"}${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`;

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-5">
      {errors.form && <FormAlert>{errors.form}</FormAlert>}
      {isRegister && <TextField label="Full name" name="fullName" autoComplete="name" maxLength={120} error={errors.fullName} required />}
      <TextField label="Email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} error={errors.email} required />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete={isRegister ? "new-password" : "current-password"}
        maxLength={128}
        hint={isRegister ? `At least ${MIN_PASSWORD} characters.` : undefined}
        error={errors.password}
        required
      />
      <Button type="submit" size="lg" className="w-full" disabled={pending || session.status === "offline"} aria-busy={pending}>
        {pending ? (isRegister ? "Creating your account…" : "Signing in…") : isRegister ? "Create account" : "Sign in"}
      </Button>
      {session.status === "offline" && <FormAlert>The store service isn&apos;t reachable right now, so signing in is unavailable.</FormAlert>}
      <p className="text-center text-sm text-muted">
        {isRegister ? "Already have an account? " : "New to ManishStore? "}
        <Link href={switchHref} className="font-medium text-ink underline underline-offset-4">
          {isRegister ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
