"use client";

import { Moon, Sun } from "lucide-react";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { IconButton } from "@/components/ui/button";
import { applyTheme, readAppliedTheme, resolveTheme, saveTheme, subscribeToTheme } from "@/lib/theme";

export function ThemeToggle({ className }: { className?: string }) {
  // null on the server and during hydration: the theme is only known in the browser.
  const theme = useSyncExternalStore(subscribeToTheme, readAppliedTheme, () => null);

  // The head script sets data-theme before paint, but React's dev-mode remount resets
  // <html> attributes. Re-apply before paint; in production this is a no-op.
  useLayoutEffect(() => {
    applyTheme(resolveTheme());
  }, []);

  const dark = theme === "dark";
  return (
    <IconButton
      label={dark ? "Switch to light theme" : "Switch to dark theme"}
      className={className}
      onClick={() => saveTheme(readAppliedTheme() === "dark" ? "light" : "dark")}
    >
      {/* Icons swap by CSS so the first paint is right before React knows the theme. */}
      <Moon className="size-5 dark:hidden" aria-hidden />
      <Sun className="hidden size-5 dark:block" aria-hidden />
    </IconButton>
  );
}
