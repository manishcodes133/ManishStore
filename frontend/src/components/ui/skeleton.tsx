import { cn } from "@/lib/cn";

/** Shimmering placeholder block. Decorative: screen readers get the surrounding aria-busy region. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "animate-shimmer rounded-xl bg-[linear-gradient(90deg,var(--color-sunken)_0%,#f6f5f1_50%,var(--color-sunken)_100%)] bg-[length:200%_100%]",
        className,
      )}
    />
  );
}
