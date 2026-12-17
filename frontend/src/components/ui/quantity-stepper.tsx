"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconButton } from "./button";

interface QuantityStepperProps {
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  size?: "sm" | "md";
  label?: string;
  className?: string;
}

/** Accessible −/+ control. Arrow keys work when the value is focused (role="spinbutton"). */
export function QuantityStepper({ value, min = 1, max, onChange, size = "sm", label = "Quantity", className }: QuantityStepperProps) {
  const set = (next: number) => onChange(Math.max(min, Math.min(max, next)));
  const lowerLabel = label.charAt(0).toLowerCase() + label.slice(1);
  const button = size === "sm" ? "size-8" : "size-11";

  return (
    <div className={cn("inline-flex items-center rounded-pill border border-line bg-surface", className)}>
      <IconButton label={`Decrease ${lowerLabel}`} className={button} disabled={value <= min} onClick={() => set(value - 1)}>
        <Minus className="size-3.5" aria-hidden />
      </IconButton>
      <span
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); set(value + 1); }
          if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); set(value - 1); }
          if (e.key === "Home") { e.preventDefault(); set(min); }
          if (e.key === "End") { e.preventDefault(); set(max); }
        }}
        className={cn("text-center font-medium tabular-nums outline-none focus-visible:rounded focus-visible:ring-2 focus-visible:ring-signal", size === "sm" ? "w-8 text-sm" : "w-10")}
      >
        {value}
      </span>
      <IconButton label={`Increase ${lowerLabel}`} className={button} disabled={value >= max} onClick={() => set(value + 1)}>
        <Plus className="size-3.5" aria-hidden />
      </IconButton>
    </div>
  );
}
