"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, LogOut, Menu, Package, ReceiptText, ShieldAlert, Store, Ticket, Users, X, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button, ButtonLink } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { authActions, useSession } from "@/features/auth/session";
import { cn } from "@/lib/cn";

const NAV: { href: string; label: string; icon: LucideIcon; exact?: boolean }[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/orders", label: "Orders", icon: ReceiptText },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/coupons", label: "Coupons", icon: Ticket },
];

/**
 * The dashboard frame. It only decides what to show: every admin API call is checked again on the server,
 * so a customer who gets past this screen still can't read or change anything.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const signedOut = session.status === "ready" && !session.user;

  useEffect(() => {
    if (signedOut) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [signedOut, router, pathname]);

  if (session.status === "offline") {
    return (
      <Centered>
        <ErrorState title="Can't reach the store service" message="The dashboard needs the API. Check that it is running, then try again." onRetry={() => window.location.reload()} />
      </Centered>
    );
  }
  if (session.status === "loading" || signedOut) {
    return (
      <Centered>
        <div aria-busy="true" aria-label="Loading dashboard" className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-24 w-full" />
        </div>
      </Centered>
    );
  }
  if (session.user?.role !== "admin") {
    return (
      <Centered>
        <div className="max-w-md rounded-card border border-line bg-surface p-8 text-center">
          <span className="mx-auto mb-4 inline-flex size-12 items-center justify-center rounded-pill bg-warning-soft text-warning">
            <ShieldAlert className="size-5" aria-hidden />
          </span>
          <h1 className="font-display text-xl font-semibold">Administrators only</h1>
          <p className="mt-2 text-sm text-muted">Your account ({session.user?.email}) doesn&apos;t have access to the dashboard.</p>
          <ButtonLink href="/" className="mt-6">
            Back to the store
          </ButtonLink>
        </div>
      </Centered>
    );
  }

  return <Frame name={session.user.fullName} email={session.user.email}>{children}</Frame>;
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-canvas p-6">
      {children}
    </main>
  );
}

function Frame({ name, email, children }: { name: string; email: string; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const menuOpen = menuFor === pathname; // navigating closes the mobile menu

  async function signOut() {
    await authActions.logout().catch(() => undefined);
    router.push("/");
  }

  const nav = (
    <nav aria-label="Admin" className="flex flex-col gap-1">
      {NAV.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              active ? "bg-contrast text-on-contrast" : "text-muted hover:bg-sunken hover:text-ink",
            )}
          >
            <Icon className="size-4.5" aria-hidden /> {label}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="px-3">
        <p className="truncate text-sm font-medium">{name}</p>
        <p className="truncate text-xs text-muted">{email}</p>
      </div>
      <div className="flex items-center justify-between gap-2">
        <Link href="/" className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-muted hover:bg-sunken hover:text-ink">
          <Store className="size-4" aria-hidden /> View store
        </Link>
        <ThemeToggle />
      </div>
      <button type="button" onClick={signOut} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-muted hover:bg-sunken hover:text-ink">
        <LogOut className="size-4" aria-hidden /> Sign out
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh bg-canvas lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a href="#admin-main" className="sr-only z-[70] rounded-pill bg-contrast px-4 py-2 text-sm text-on-contrast focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col justify-between gap-6 border-r border-line bg-surface p-4 lg:flex">
        <div className="space-y-6">
          <div className="flex items-center gap-2 px-3 pt-2">
            <Logo />
            <span className="rounded-pill bg-sunken px-2 py-0.5 text-[0.6875rem] font-semibold tracking-wide uppercase">Admin</span>
          </div>
          {nav}
        </div>
        {footer}
      </aside>

      {/* Mobile bar and drawer */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-line bg-surface/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2">
          <Logo />
          <span className="rounded-pill bg-sunken px-2 py-0.5 text-[0.6875rem] font-semibold tracking-wide uppercase">Admin</span>
        </div>
        <Button variant="ghost" size="sm" aria-expanded={menuOpen} aria-controls="admin-drawer" onClick={() => setMenuFor(menuOpen ? null : pathname)}>
          {menuOpen ? <X className="size-4" aria-hidden /> : <Menu className="size-4" aria-hidden />}
          Menu
        </Button>
      </div>
      {menuOpen && (
        <div id="admin-drawer" className="fixed inset-x-0 top-[3.4rem] bottom-0 z-30 flex flex-col justify-between gap-6 overflow-y-auto bg-surface p-4 lg:hidden">
          {nav}
          {footer}
        </div>
      )}

      <main id="admin-main" className="min-w-0 px-4 py-8 sm:px-8 lg:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
