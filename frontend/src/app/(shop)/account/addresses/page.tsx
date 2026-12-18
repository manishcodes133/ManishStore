import type { Metadata } from "next";
import { AddressBook } from "@/features/account/addresses-view";

export const metadata: Metadata = { title: "Your addresses", robots: { index: false } };

export default function AddressesPage() {
  return (
    <div className="container-page max-w-4xl py-12 lg:py-16">
      <header className="mb-10">
        <p className="eyebrow mb-3 text-signal-hover">Account</p>
        <h1 className="font-display text-display-lg font-semibold">Your addresses</h1>
      </header>
      <AddressBook />
    </div>
  );
}
