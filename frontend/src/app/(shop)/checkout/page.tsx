import type { Metadata } from "next";
import { CheckoutView } from "@/features/checkout/checkout-view";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div className="container-page py-12 lg:py-16">
      <header className="mb-10">
        <p className="eyebrow mb-3 text-signal-hover">Checkout</p>
        <h1 className="font-display text-display-lg font-semibold">Review and place your order</h1>
      </header>
      <CheckoutView />
    </div>
  );
}
