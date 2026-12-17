"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { useActionState } from "react";
import { cn } from "@/lib/cn";
import { subscribeToNewsletter, type NewsletterState } from "./actions";

const initial: NewsletterState = { status: "idle" };

export function NewsletterForm() {
  const [state, action, pending] = useActionState(subscribeToNewsletter, initial);
  const message = state.status === "idle" ? null : state;

  return (
    <form action={action} className="w-full max-w-md" noValidate>
      <div className="flex items-center gap-2 rounded-pill border border-white/15 bg-white/5 p-1.5 pl-5 transition-colors focus-within:border-white/40">
        <label htmlFor="newsletter-email" className="sr-only">Email address</label>
        <input
          id="newsletter-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={message?.status === "success" ? "" : (message?.email ?? "")}
          placeholder="you@example.com"
          aria-invalid={message?.status === "error"}
          aria-describedby="newsletter-message"
          className="h-10 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/40"
        />
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-10 items-center gap-2 rounded-pill bg-signal px-5 text-sm font-medium text-white transition-colors hover:bg-signal-hover disabled:opacity-70"
        >
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowRight className="size-4" aria-hidden />}
          Subscribe
        </button>
      </div>
      <p
        id="newsletter-message"
        aria-live="polite"
        className={cn(
          "mt-3 min-h-5 pl-5 text-sm",
          message?.status === "error" && "text-red-300",
          message?.status === "success" && "text-emerald-300",
          message?.status === "unavailable" && "text-white/60",
        )}
      >
        {message?.message}
      </p>
    </form>
  );
}
