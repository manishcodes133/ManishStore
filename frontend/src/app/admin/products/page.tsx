import type { Metadata } from "next";
import { ProductsView } from "@/features/admin/products-view";

// Admin pages only render once the browser has confirmed an administrator session, so they have no instant static UI to validate.
export const instant = false;

export const metadata: Metadata = { title: "Products" };

export default function AdminProductsPage() {
  return <ProductsView />;
}
