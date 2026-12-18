import type { Metadata } from "next";
import { OrdersView } from "@/features/admin/orders-view";

// Admin pages only render once the browser has confirmed an administrator session, so they have no instant static UI to validate.
export const instant = false;

export const metadata: Metadata = { title: "Orders" };

export default function AdminOrdersPage() {
  return <OrdersView />;
}
