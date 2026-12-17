"use client";

import { useEffect } from "react";
import { startSession } from "@/features/auth/session";
import { cartActions } from "@/features/cart/store";

/** Loads the session, then the cart, once per page load. Renders nothing. */
export function CommerceBootstrap() {
  useEffect(() => {
    void startSession().then(() => cartActions.load());
  }, []);
  return null;
}
