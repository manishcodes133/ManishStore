"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Lock, ShoppingBag, Tag, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { FormAlert, TextField, inputClasses } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { cartActions, openCart } from "@/features/cart/store";
import { isApiError } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { checkoutApi, type AddressInput, type Quote, type SavedAddress } from "./api";
import { useRequireUser } from "./use-require-user";

const PHONE = /^(\+91)?[6-9][0-9]{9}$/;
const PIN = /^[1-9][0-9]{5}$/;
const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand",
  "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan",
  "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

type FieldErrors = Partial<Record<keyof AddressInput, string>>;

function readAddress(data: FormData): AddressInput {
  const get = (name: string) => String(data.get(name) ?? "").trim();
  return {
    fullName: get("fullName"),
    phone: get("phone").replace(/[\s-]/g, ""),
    line1: get("line1"),
    line2: get("line2") || undefined,
    city: get("city"),
    state: get("state"),
    postalCode: get("postalCode"),
  };
}

function validateAddress(a: AddressInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!a.fullName) errors.fullName = "Enter the recipient's name.";
  if (!PHONE.test(a.phone)) errors.phone = "Enter a 10-digit Indian mobile number.";
  if (!a.line1) errors.line1 = "Enter the house number and street.";
  if (!a.city) errors.city = "Enter the city.";
  if (!a.state) errors.state = "Enter the state.";
  if (!PIN.test(a.postalCode)) errors.postalCode = "Enter a 6-digit PIN code.";
  return errors;
}

export function CheckoutView() {
  const session = useRequireUser();
  const router = useRouter();
  const user = session.user;

  const [quote, setQuote] = useState<Quote | null>(null);
  const [address, setAddress] = useState<SavedAddress | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [coupon, setCoupon] = useState<string | undefined>();
  const [couponInput, setCouponInput] = useState("");
  const [couponError, setCouponError] = useState<string>();
  const [applying, setApplying] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string>();
  const [placing, setPlacing] = useState(false);
  // One key per checkout attempt: resending it after a timeout returns the same order instead of a second one.
  const idempotencyKey = useRef<string | null>(null);

  const refreshQuote = useCallback(async (code?: string) => {
    const next = await checkoutApi.quote(code);
    setQuote(next);
    return next;
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    Promise.all([checkoutApi.quote(), checkoutApi.addresses()])
      .then(([q, saved]) => {
        if (cancelled) return;
        setQuote(q);
        setAddress(saved.find((a) => a.isDefault) ?? saved[0] ?? null);
        setLoadError(false);
      })
      .catch(() => !cancelled && setLoadError(true));
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function applyCoupon(event?: { preventDefault(): void }) {
    event?.preventDefault(); // the coupon box sits inside the order form: Enter must not place the order
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setApplying(true);
    setCouponError(undefined);
    try {
      await refreshQuote(code);
      setCoupon(code);
      setCouponInput("");
    } catch (error) {
      setCouponError(isApiError(error) && error.status === 422 ? (error.fields.couponCode ? "Enter a valid coupon code." : error.message) : "Couldn't check that code. Try again.");
    } finally {
      setApplying(false);
    }
  }

  async function removeCoupon() {
    setCoupon(undefined);
    setCouponError(undefined);
    await refreshQuote().catch(() => undefined);
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (placing) return;
    const data = new FormData(event.currentTarget);
    const shippingAddress = readAddress(data);
    const found = validateAddress(shippingAddress);
    setErrors(found);
    setFormError(undefined);
    if (Object.keys(found).length) {
      document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
      return;
    }

    setPlacing(true);
    idempotencyKey.current ??= crypto.randomUUID();
    try {
      const order = await checkoutApi.placeOrder({ shippingAddress, couponCode: coupon, saveAddress: data.get("saveAddress") === "on" }, idempotencyKey.current);
      cartActions.reset();
      router.push(`/orders/${order.orderNumber}?placed=1`);
    } catch (error) {
      setPlacing(false);
      if (!isApiError(error) || error.status === 0) {
        // The order may or may not exist: retrying reuses the same key, so it can never be placed twice.
        setFormError("We couldn't confirm your order. Check your connection and press Place order again. You won't be charged twice.");
        return;
      }
      idempotencyKey.current = null; // the server refused this attempt, so no order was created
      if (error.status === 422 && Object.keys(error.fields).length) {
        setErrors(error.fields);
        setFormError("Please check the highlighted fields.");
      } else if (error.code.startsWith("coupon_")) {
        setCoupon(undefined);
        setCouponError(error.message);
        await refreshQuote().catch(() => undefined);
        setFormError("Your coupon can no longer be applied, so it was removed. Review the new total and place your order again.");
      } else if (error.code === "cart_changed" || error.code === "cart_empty") {
        await Promise.all([refreshQuote(coupon).catch(() => undefined), cartActions.load()]);
        setFormError(error.message);
      } else {
        setFormError(error.message);
      }
    }
  }

  if (loadError) {
    return <ErrorState title="Checkout isn't available" message="We couldn't load your cart. Please try again." onRetry={() => window.location.reload()} />;
  }
  if (!user || !quote) return <CheckoutSkeleton />;

  if (quote.cart.items.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Your cart is empty"
        description="Add something to your cart, then come back here to check out."
        action={<ButtonLink href="/products">Browse products</ButtonLink>}
      />
    );
  }

  const blocked = quote.cart.items.some((l) => l.hasIssue);

  return (
    <form noValidate onSubmit={placeOrder} className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-12">
      <div className="space-y-8">
        <section aria-labelledby="contact-title" className="rounded-card border border-line bg-surface p-6 sm:p-8">
          <h2 id="contact-title" className="font-display text-lg font-semibold">Contact</h2>
          <p className="mt-2 text-sm text-muted">
            Order updates go to <span className="font-medium text-ink">{user.email}</span>.
          </p>
        </section>

        <section aria-labelledby="address-title" className="rounded-card border border-line bg-surface p-6 sm:p-8">
          <h2 id="address-title" className="font-display text-lg font-semibold">Delivery address</h2>
          <p className="mt-1 text-sm text-muted">We deliver across India.</p>
          <div key={address?.id ?? "new"} className="mt-6 grid gap-5 sm:grid-cols-2">
            <TextField label="Full name" name="fullName" autoComplete="name" maxLength={120} defaultValue={address?.fullName ?? user.fullName} error={errors.fullName} />
            <TextField label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={14} placeholder="98765 43210" defaultValue={address?.phone ?? user.phone ?? ""} error={errors.phone} />
            <TextField className="sm:col-span-2" label="House, building, street" name="line1" autoComplete="address-line1" maxLength={200} defaultValue={address?.line1} error={errors.line1} />
            <TextField className="sm:col-span-2" label="Area, landmark" aside="Optional" name="line2" autoComplete="address-line2" maxLength={200} defaultValue={address?.line2 ?? ""} error={errors.line2} />
            <TextField label="City" name="city" autoComplete="address-level2" maxLength={100} defaultValue={address?.city} error={errors.city} />
            <TextField label="State" name="state" autoComplete="address-level1" maxLength={100} list="indian-states" defaultValue={address?.state} error={errors.state} />
            <TextField label="PIN code" name="postalCode" inputMode="numeric" autoComplete="postal-code" maxLength={6} defaultValue={address?.postalCode} error={errors.postalCode} />
            <datalist id="indian-states">
              {STATES.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <label className="flex items-center gap-2.5 self-end pb-3 text-sm sm:col-span-1">
              <input type="checkbox" name="saveAddress" defaultChecked className="size-4 accent-[var(--color-contrast)]" />
              Save for next time
            </label>
          </div>
        </section>

        <section aria-labelledby="payment-title" className="rounded-card border border-line bg-surface p-6 sm:p-8">
          <h2 id="payment-title" className="font-display text-lg font-semibold">Payment</h2>
          <p className="mt-2 text-sm text-muted">
            Your order is created and its items are reserved for you. Secure online payment is added in the next update; until then your order stays
            <span className="font-medium text-ink"> awaiting payment</span>.
          </p>
        </section>
      </div>

      <aside aria-labelledby="summary-title" className="space-y-5 rounded-card border border-line bg-surface p-6 sm:p-8 lg:sticky lg:top-24">
        <div className="flex items-center justify-between">
          <h2 id="summary-title" className="font-display text-lg font-semibold">Order summary</h2>
          <button type="button" onClick={openCart} className="text-sm font-medium text-muted underline underline-offset-4 hover:text-ink">
            Edit cart
          </button>
        </div>

        <ul className="divide-y divide-line">
          {quote.cart.items.map((line) => (
            <li key={line.productId} className="flex gap-3 py-3">
              <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-canvas">
                {line.image && <Image src={line.image} alt="" fill sizes="56px" className="object-contain p-1.5" />}
                <span className="absolute -top-1 -right-1 inline-flex min-w-5 items-center justify-center rounded-pill bg-contrast px-1 text-[10px] leading-5 font-semibold text-on-contrast">
                  {line.quantity}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <Link href={`/products/${line.slug}`} className="line-clamp-2 text-sm font-medium hover:underline">
                  {line.name}
                </Link>
                {line.hasIssue && (
                  <p className="mt-1 flex items-center gap-1 text-xs font-medium text-danger">
                    <AlertCircle className="size-3.5" aria-hidden /> {line.maxQuantity === 0 ? "No longer available" : `Only ${line.maxQuantity} available`}
                  </p>
                )}
              </div>
              <p className="text-sm font-medium tabular-nums">{formatPrice(line.lineTotal)}</p>
            </li>
          ))}
        </ul>

        <div className="border-t border-line pt-5">
          {coupon && quote.coupon ? (
            <div className="flex items-start justify-between gap-3 rounded-xl bg-success-soft px-3.5 py-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-success">
                  <Tag className="size-3.5" aria-hidden /> {quote.coupon.code}
                </p>
                {quote.coupon.description && <p className="mt-0.5 text-xs text-muted">{quote.coupon.description}</p>}
              </div>
              <button type="button" onClick={removeCoupon} aria-label={`Remove coupon ${quote.coupon.code}`} className="rounded-pill p-1 text-muted hover:bg-surface hover:text-ink">
                <X className="size-4" aria-hidden />
              </button>
            </div>
          ) : (
            <div>
              <label htmlFor="coupon" className="mb-1.5 block text-sm font-medium">
                Coupon code
              </label>
              <div className="flex gap-2">
                <input
                  id="coupon"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void applyCoupon(e);
                  }}
                  maxLength={32}
                  autoComplete="off"
                  aria-invalid={couponError ? true : undefined}
                  aria-describedby={couponError ? "coupon-error" : undefined}
                  className={cn(inputClasses, "uppercase placeholder:normal-case")}
                  placeholder="e.g. WELCOME10"
                />
                <Button type="button" variant="secondary" onClick={() => applyCoupon()} disabled={applying || !couponInput.trim()}>
                  Apply
                </Button>
              </div>
              {couponError && (
                <p id="coupon-error" role="alert" className="mt-1.5 text-xs font-medium text-danger">
                  {couponError}
                </p>
              )}
            </div>
          )}
        </div>

        <dl className="space-y-2.5 border-t border-line pt-5 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">Subtotal</dt>
            <dd className="tabular-nums">{formatPrice(quote.subtotal)}</dd>
          </div>
          {quote.discountTotal > 0 && (
            <div className="flex justify-between text-success">
              <dt>Discount</dt>
              <dd className="tabular-nums">−{formatPrice(quote.discountTotal)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt className="text-muted">Delivery</dt>
            <dd className="tabular-nums">{quote.shippingTotal === 0 ? "Free" : formatPrice(quote.shippingTotal)}</dd>
          </div>
          {quote.shippingTotal > 0 && (
            <p className="text-xs text-muted">Free delivery on orders of {formatPrice(quote.freeShippingThreshold)} or more after discounts.</p>
          )}
          <div className="flex items-baseline justify-between border-t border-line pt-4">
            <dt className="font-medium">Total</dt>
            <dd className="font-display text-2xl font-semibold tabular-nums">{formatPrice(quote.grandTotal)}</dd>
          </div>
        </dl>

        {formError && <FormAlert>{formError}</FormAlert>}
        {blocked && <FormAlert>Some items aren&apos;t available in the quantity you chose. Edit your cart to continue.</FormAlert>}

        <Button type="submit" size="lg" className="w-full" disabled={placing || blocked} aria-busy={placing}>
          <Lock className="size-4" aria-hidden />
          {placing ? "Placing your order…" : `Place order · ${formatPrice(quote.grandTotal)}`}
        </Button>
      </aside>
    </form>
  );
}

function CheckoutSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading checkout" className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-12">
      <div className="space-y-8">
        <Skeleton className="h-28 rounded-card" />
        <Skeleton className="h-96 rounded-card" />
      </div>
      <Skeleton className="h-[28rem] rounded-card" />
    </div>
  );
}
