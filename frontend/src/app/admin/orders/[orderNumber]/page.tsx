import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderDetailView } from "@/features/admin/orders-view";

// Admin pages only render once the browser has confirmed an administrator session, so they have no instant static UI to validate.
export const instant = false;

export const metadata: Metadata = { title: "Order" };

// A static shell: the order loads in the browser, with the administrator's cookies.
export default function AdminOrderPage() {
  return (
    <Suspense>
      <OrderDetailView />
    </Suspense>
  );
}
