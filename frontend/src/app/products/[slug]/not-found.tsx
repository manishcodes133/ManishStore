import { PackageX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function ProductNotFound() {
  return (
    <div className="container-page section-y">
      <EmptyState
        icon={PackageX}
        title="This product isn't available"
        description="It may have been removed, or the link might be incomplete. Try searching or browse the catalogue."
        action={<ButtonLink href="/products">Browse all products</ButtonLink>}
      />
    </div>
  );
}
