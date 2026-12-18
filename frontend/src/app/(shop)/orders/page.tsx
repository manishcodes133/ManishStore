import type { Metadata } from "next";
import { OrdersList } from "@/features/checkout/orders-view";

export const metadata: Metadata = { title: "Your orders", robots: { index: false } };

export default function OrdersPage() {
  return (
    <div className="container-page max-w-4xl py-12 lg:py-16">
      <header className="mb-10">
        <p className="eyebrow mb-3 text-signal-hover">Account</p>
        <h1 className="font-display text-display-lg font-semibold">Your orders</h1>
      </header>
      <OrdersList />
    </div>
  );
}
