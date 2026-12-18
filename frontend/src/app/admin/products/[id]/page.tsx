import type { Metadata } from "next";
import { Suspense } from "react";
import { EditProduct } from "@/features/admin/edit-product";

// Admin pages only render once the browser has confirmed an administrator session, so they have no instant static UI to validate.
export const instant = false;

export const metadata: Metadata = { title: "Edit product" };

// A static shell: the product loads in the browser, with the administrator's cookies (like the customer order page).
export default function EditProductPage() {
  return (
    <Suspense>
      <EditProduct />
    </Suspense>
  );
}
