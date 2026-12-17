import { cn } from "@/lib/cn";
import { stockStatus } from "../types";

const copy = {
  in_stock: { label: "In stock", dot: "bg-success", text: "text-success" },
  low_stock: { label: "Only a few left", dot: "bg-warning", text: "text-warning" },
  out_of_stock: { label: "Out of stock", dot: "bg-danger", text: "text-danger" },
} as const;

export function StockIndicator({ stock, showCount = false, className }: { stock: number; showCount?: boolean; className?: string }) {
  const status = stockStatus(stock);
  const { label, dot, text } = copy[status];
  return (
    <p className={cn("inline-flex items-center gap-1.5 text-xs font-medium", text, className)}>
      <span className={cn("size-1.5 rounded-pill", dot)} aria-hidden />
      {status === "low_stock" && showCount ? `Only ${stock} left` : label}
    </p>
  );
}
