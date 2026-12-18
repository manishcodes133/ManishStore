"use client";

import { useParams } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { PackageX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { ProductForm } from "./product-form";

export function EditProduct() {
  const { id } = useParams<{ id: string }>();
  const productId = /^\d{1,9}$/.test(id) ? Number(id) : null;
  if (productId === null) {
    return (
      <EmptyState
        icon={PackageX}
        title="That isn't a product"
        description="The address doesn't contain a valid product number."
        action={<ButtonLink href="/admin/products">Back to products</ButtonLink>}
      />
    );
  }
  return <ProductForm productId={productId} />;
}
