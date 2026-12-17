"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

/** Entrance animation for above-the-fold hero content (runs on load, not on scroll). */
export function HeroIntro({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}
