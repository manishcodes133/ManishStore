import type { Metadata } from "next";
import { AccountView } from "@/features/account/account-view";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

export default function AccountPage() {
  return (
    <div className="container-page max-w-4xl py-12 lg:py-16">
      <header className="mb-10">
        <p className="eyebrow mb-3 text-signal-hover">Account</p>
        <h1 className="font-display text-display-lg font-semibold">Your account</h1>
      </header>
      <AccountView />
    </div>
  );
}
