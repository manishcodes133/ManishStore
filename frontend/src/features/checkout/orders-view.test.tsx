import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "./api";
import { OrderDetail } from "./orders-view";

const mocks = vi.hoisted(() => ({
  query: "",
  order: vi.fn(),
  start: vi.fn(),
  sync: vi.fn(),
  open: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ orderNumber: "MS1" }),
  useSearchParams: () => new URLSearchParams(mocks.query),
}));
vi.mock("./use-require-user", () => {
  const session = { user: { id: 1 } };
  return { useRequireUser: () => session };
});
vi.mock("@/components/providers/toast-provider", () => ({ useToast: () => mocks.toast }));
vi.mock("@/features/cart/store", () => ({ cartActions: { load: vi.fn() } }));
vi.mock("./cashfree", () => ({ openCashfreeCheckout: mocks.open }));
vi.mock("./api", async (original) => ({
  ...(await original<typeof import("./api")>()),
  checkoutApi: { order: mocks.order, cancel: vi.fn() },
  paymentApi: { start: mocks.start, sync: mocks.sync },
}));

const order = (status: Order["status"]): Order => ({
  orderNumber: "MS1",
  status,
  currency: "INR",
  subtotal: 500,
  discountTotal: 0,
  shippingTotal: 99,
  grandTotal: 599,
  couponCode: null,
  contactEmail: "asha@example.com",
  contactPhone: "9876543210",
  shippingAddress: { fullName: "Asha", phone: "9876543210", line1: "12 MG Road", line2: null, city: "Bengaluru", state: "Karnataka", postalCode: "560001", country: "IN" },
  items: [{ productId: 1, productName: "Speakers", sku: "SPK-1", unitPrice: 500, quantity: 1, lineTotal: 500 }],
  createdAt: "2026-12-18T10:00:00Z",
  paidAt: null,
  cancelledAt: null,
});

describe("OrderDetail payments", () => {
  beforeEach(() => {
    mocks.query = "";
    for (const mock of [mocks.order, mocks.start, mocks.sync, mocks.open, mocks.toast]) mock.mockReset();
  });

  it("starts a payment and opens Cashfree", async () => {
    mocks.order.mockResolvedValue(order("pending_payment"));
    mocks.start.mockResolvedValue({ paymentSessionId: "s1", environment: "sandbox" });
    render(<OrderDetail />);
    await userEvent.click(await screen.findByRole("button", { name: "Pay now" }));

    expect(mocks.start).toHaveBeenCalledWith("MS1");
    await waitFor(() => expect(mocks.open).toHaveBeenCalledWith({ paymentSessionId: "s1", environment: "sandbox" }));
  });

  it("says why a payment could not start and lets the customer try again", async () => {
    mocks.order.mockResolvedValue(order("pending_payment"));
    mocks.start.mockRejectedValue(new Error("Online payments aren't available right now."));
    render(<OrderDetail />);
    await userEvent.click(await screen.findByRole("button", { name: "Pay now" }));

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ tone: "error", description: "Online payments aren't available right now." })));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Pay now" }).disabled).toBe(false);
  });

  it("offers a retry and cancel after a failed payment", async () => {
    mocks.order.mockResolvedValue(order("payment_failed"));
    render(<OrderDetail />);

    expect((await screen.findByRole("alert")).textContent).toContain("didn't go through");
    expect(screen.getByRole("button", { name: "Pay now" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel order" })).toBeTruthy();
  });

  it("checks with the server when the customer returns from Cashfree", async () => {
    mocks.query = "payment=return";
    mocks.order.mockResolvedValue(order("pending_payment"));
    mocks.sync.mockResolvedValue(order("paid"));
    render(<OrderDetail />);

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Payment received" })));
    expect(mocks.sync).toHaveBeenCalledWith("MS1");
  });

  it("has nothing to pay on a paid order", async () => {
    mocks.order.mockResolvedValue(order("paid"));
    render(<OrderDetail />);
    await screen.findByRole("heading", { name: "MS1" });

    expect(screen.queryByRole("button", { name: "Pay now" })).toBeNull();
  });
});
