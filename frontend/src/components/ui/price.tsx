import { discountPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/cn";

interface PriceProps {
  price: number;
  compareAtPrice: number | null;
  size?: "md" | "lg";
  className?: string;
}

/** Selling price, plus original price and discount only when a real markdown exists. */
export function Price({ price, compareAtPrice, size = "md", className }: PriceProps) {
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
        </>
      )}
    </div>
  );
}
