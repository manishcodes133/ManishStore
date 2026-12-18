import { discountPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/cn";

interface PriceProps {
  price: number;
  compareAtPrice: number | null;
  size?: "md" | "lg";
  /** Also state the saving in rupees, e.g. "You save ₹5,000". */
  showSavings?: boolean;
  className?: string;
}

/** Selling price, plus original price and discount only when a real markdown exists. */
export function Price({ price, compareAtPrice, size = "md", showSavings = false, className }: PriceProps) {
  const discount = discountPercent(price, compareAtPrice);
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-2 gap-y-1", className)}>
      <span className={cn("font-display font-semibold tracking-tight", size === "lg" ? "text-3xl" : "text-lg")}>
        {formatPrice(price)}
      </span>
      {discount && compareAtPrice && (
        <>
          <span className="text-sm text-subtle line-through">
            <span className="sr-only">Original price </span>
            {formatPrice(compareAtPrice)}
          </span>
          <span className="text-sm font-medium text-success">{discount}% off</span>
          {showSavings && (
            <span className="basis-full text-sm text-success">
              You save <span className="font-semibold">{formatPrice(compareAtPrice - price)}</span>
            </span>
          )}
        </>
      )}
    </div>
  );
}
