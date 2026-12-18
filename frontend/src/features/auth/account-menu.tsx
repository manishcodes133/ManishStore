"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { LayoutDashboard, LogOut, Package, User, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { IconButton } from "@/components/ui/button";
import { authActions, useSession } from "./session";

const iconLink = "relative inline-flex size-10 items-center justify-center rounded-pill transition-colors hover:bg-sunken";

export function AccountMenu() {
  const { status, user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => !root.current?.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  if (!user) {
    // While the session loads, the link still works: /login shows "already signed in" if needed.
    return (
      <Link href="/login" aria-label="Sign in" title="Sign in" className={iconLink} aria-busy={status === "loading"}>
        <User className="size-5" aria-hidden />
      </Link>
    );
  }

  async function signOut() {
    close();
    await authActions.logout().catch(() => undefined);
    toast({ tone: "info", title: "Signed out", description: "See you soon." });
    router.push("/");
  }

  const firstName = user.fullName.split(" ")[0];

  return (
    <div ref={root} className="relative">
      <IconButton label={`Account menu for ${user.fullName}`} aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)}>
        <span className="inline-flex size-7 items-center justify-center rounded-pill bg-contrast text-xs font-semibold text-on-contrast" aria-hidden>
          {firstName.charAt(0).toUpperCase()}
        </span>
      </IconButton>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-lift"
          >
            <div className="px-3 py-2.5">
              <p className="truncate text-sm font-semibold">{user.fullName}</p>
              <p className="truncate text-xs text-muted">{user.email}</p>
            </div>
            <div className="my-1 h-px bg-line" />
            {user.role === "admin" && (
              <Link role="menuitem" href="/admin" onClick={close} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm hover:bg-sunken">
                <LayoutDashboard className="size-4 text-muted" aria-hidden /> Admin dashboard
              </Link>
            )}
            <Link role="menuitem" href="/account" onClick={close} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm hover:bg-sunken">
              <UserRound className="size-4 text-muted" aria-hidden /> Your account
            </Link>
            <Link role="menuitem" href="/orders" onClick={close} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm hover:bg-sunken">
              <Package className="size-4 text-muted" aria-hidden /> Your orders
            </Link>
            <button type="button" role="menuitem" onClick={signOut} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-sunken">
              <LogOut className="size-4 text-muted" aria-hidden /> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
