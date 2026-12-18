import type { Metadata } from "next";
import { CustomersView } from "@/features/admin/customers-view";

// Admin pages only render once the browser has confirmed an administrator session, so they have no instant static UI to validate.
export const instant = false;

export const metadata: Metadata = { title: "Customers" };

export default function AdminCustomersPage() {
  return <CustomersView />;
}
