import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { StorefrontShell } from "@/components/layout/storefront-shell";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <StorefrontShell>
      <div className="container-page section-y">
        <EmptyState
          icon={SearchX}
          title="We couldn't find that page"
          description="The link may be broken or the product may no longer be available."
          action={<ButtonLink href="/products">Browse products</ButtonLink>}
        />
      </div>
    </StorefrontShell>
  );
}
