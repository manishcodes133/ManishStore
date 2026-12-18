import { StorefrontShell } from "@/components/layout/storefront-shell";

export default function ShopLayout({ children }: LayoutProps<"/">) {
  return <StorefrontShell>{children}</StorefrontShell>;
}
