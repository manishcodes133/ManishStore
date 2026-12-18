"use client";

import { storeApi } from "@/lib/api/store-api";
import type { Cart } from "@/features/cart/store";

export interface AddressInput {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
}

export interface SavedAddress extends Required<Omit<AddressInput, "line2">> {
  id: number;
  line2: string | null;
  country: string;
  isDefault: boolean;
}

export interface Quote {
  cart: Cart;
  subtotal: number;
  discountTotal: number;
  shippingTotal: number;
  grandTotal: number;
  coupon: { code: string; description: string | null } | null;
  freeShippingThreshold: number;
  currency: string;
}

export type OrderStatus =
  | "pending_payment"
  | "paid"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded"
  | "payment_failed";

export interface OrderItem {
  productId: number | null;
  productName: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Order {
  orderNumber: string;
  status: OrderStatus;
  currency: string;
  subtotal: number;
  discountTotal: number;
  shippingTotal: number;
  grandTotal: number;
  couponCode: string | null;
  contactEmail: string;
  contactPhone: string;
  shippingAddress: { fullName: string; phone: string; line1: string; line2: string | null; city: string; state: string; postalCode: string; country: string };
  items: OrderItem[];
  createdAt: string;
  paidAt: string | null;
  cancelledAt: string | null;
}

export interface OrderSummary {
  orderNumber: string;
  status: OrderStatus;
  itemCount: number;
  grandTotal: number;
  currency: string;
  createdAt: string;
}

export const checkoutApi = {
  quote: (couponCode?: string) => storeApi<Quote>("/checkout/quote", { method: "POST", body: couponCode ? { couponCode } : {} }),
  addresses: () => storeApi<SavedAddress[]>("/account/addresses"),
  /** `idempotencyKey` must stay the same across retries of one attempt, so a retry can't create a second order. */
  placeOrder: (body: { shippingAddress: AddressInput; couponCode?: string; saveAddress: boolean }, idempotencyKey: string) =>
    storeApi<Order>("/checkout", { method: "POST", body, headers: { "Idempotency-Key": idempotencyKey }, timeoutMs: 15000 }),
  orders: () => storeApi<OrderSummary[]>("/orders"),
  order: (orderNumber: string) => storeApi<Order>(`/orders/${encodeURIComponent(orderNumber)}`),
  cancel: (orderNumber: string) => storeApi<Order>(`/orders/${encodeURIComponent(orderNumber)}/cancel`, { method: "POST" }),
};

export const statusLabel: Record<OrderStatus, { label: string; tone: "neutral" | "signal" | "success" | "warning" | "danger" }> = {
  pending_payment: { label: "Awaiting payment", tone: "warning" },
  paid: { label: "Paid", tone: "success" },
  processing: { label: "Processing", tone: "signal" },
  shipped: { label: "Shipped", tone: "signal" },
  delivered: { label: "Delivered", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  refunded: { label: "Refunded", tone: "neutral" },
  payment_failed: { label: "Payment failed", tone: "danger" },
};

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
export const formatDate = (iso: string) => dateFormat.format(new Date(iso));

export interface PaymentStart {
  orderNumber: string;
  amount: number;
  paymentSessionId: string;
  /** Open Cashfree's checkout in the same mode the session was created in. */
  environment: "sandbox" | "production";
}

export const paymentApi = {
  /** Each call starts a new attempt, so a failed one can be retried. */
  start: (orderNumber: string) => storeApi<PaymentStart>(`/orders/${encodeURIComponent(orderNumber)}/payment`, { method: "POST" }),
  /** Asks Cashfree directly about open payments; used when the customer comes back from the payment page. */
  sync: (orderNumber: string) => storeApi<Order>(`/orders/${encodeURIComponent(orderNumber)}/payment/sync`, { method: "POST" }),
};
