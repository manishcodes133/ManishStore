import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface SectionHeadingProps {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  align?: "left" | "center";
  tone?: "light" | "dark";
  id?: string;
}

export function SectionHeading({ eyebrow, title, description, action, align = "left", tone = "light", id }: SectionHeadingProps) {
  const centered = align === "center";
  return (
    <div className={cn("mb-10 flex flex-col gap-6 lg:mb-14", centered ? "items-center text-center" : "md:flex-row md:items-end md:justify-between")}>
      <div className={cn("max-w-2xl", centered && "mx-auto")}>
        {eyebrow && <p className={cn("eyebrow mb-4", tone === "dark" ? "text-signal" : "text-signal-hover")}>{eyebrow}</p>}
        <h2 id={id} className={cn("font-display text-display-lg font-semibold text-balance", tone === "dark" ? "text-white" : "text-ink")}>
          {title}
        </h2>
        {description && (
          <p className={cn("mt-4 text-base leading-relaxed text-pretty md:text-lg", tone === "dark" ? "text-white/65" : "text-muted")}>
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
