import type { ReactNode } from "react";

/** Centred card layout shared by the sign-in and register pages. */
export function AuthShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="container-page flex justify-center py-14 lg:py-20">
      <div className="w-full max-w-md">
        <header className="mb-8 text-center">
          <p className="eyebrow mb-3 text-signal-hover">Account</p>
          <h1 className="font-display text-display-md font-semibold">{title}</h1>
          <p className="mt-3 text-sm text-muted">{description}</p>
        </header>
        <div className="rounded-card border border-line bg-surface p-6 shadow-card sm:p-8">{children}</div>
      </div>
    </div>
  );
}
