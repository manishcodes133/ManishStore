import type { Metadata } from "next";
import { ProductForm } from "@/features/admin/product-form";

// Admin pages only render once the browser has confirmed an administrator session, so they have no instant static UI to validate.
export const instant = false;

export const metadata: Metadata = { title: "New product" };

export default function NewProductPage() {
  return <ProductForm />;
}
