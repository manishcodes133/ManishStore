"use client";

import { MotionConfig } from "framer-motion";
import type { ReactNode } from "react";
import { CommerceBootstrap } from "./commerce-bootstrap";
import { ToastProvider } from "./toast-provider";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <CommerceBootstrap />
        {children}
      </ToastProvider>
    </MotionConfig>
  );
}
