import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminShell } from "@/features/admin/admin-shell";
import { Skeleton } from "@/components/ui/skeleton";

// The dashboard is private: keep it out of search results.
export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false, follow: false } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    // The shell reads the current URL in the browser, so it sits behind a Suspense boundary (a static shell is prerendered).
    <Suspense
      fallback={
        <main id="main" className="grid min-h-dvh place-items-center bg-canvas p-6">
          <div aria-busy="true" aria-label="Loading dashboard" className="w-full max-w-md space-y-3">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-24 w-full" />
          </div>
        </main>
      }
    >
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
