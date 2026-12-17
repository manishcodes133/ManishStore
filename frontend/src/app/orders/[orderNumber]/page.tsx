import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderDetail } from "@/features/checkout/orders-view";

export const metadata: Metadata = { title: "Order details", robots: { index: false } };

// Orders are private, so this page is a static shell; the order loads in the browser with the shopper's cookies.
export default function OrderPage() {
  return (
    <div className="container-page max-w-5xl py-12 lg:py-16">
      <Suspense>
        <OrderDetail />
      </Suspense>
    </div>
  );
}
