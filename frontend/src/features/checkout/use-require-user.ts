"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "@/features/auth/session";

/** Sends signed-out visitors to /login, returning them here afterwards. */
export function useRequireUser() {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const signedOut = session.status === "ready" && !session.user;

  useEffect(() => {
    if (signedOut) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [signedOut, router, pathname]);

  return session;
}
