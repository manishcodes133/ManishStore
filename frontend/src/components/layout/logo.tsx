import Link from "next/link";
import { cn } from "@/lib/cn";

/** Wordmark carried over from the original logo: an inverted "MANISH" block followed by "STORE". */
export function Logo({ tone = "dark", className }: { tone?: "dark" | "light"; className?: string }) {
  const dark = tone === "dark";
  return (
    <Link href="/" aria-label="ManishStore home" className={cn("inline-flex items-center font-display text-[15px] tracking-[0.18em]", className)}>
      <span className={cn("px-2 py-1 font-medium", dark ? "bg-contrast text-on-contrast" : "bg-white text-inverse")}>MANISH</span>
      <span className={cn("px-2 py-1 font-bold", dark ? "text-ink" : "text-white")}>STORE</span>
    </Link>
  );
}
