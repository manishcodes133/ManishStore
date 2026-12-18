"use client";

import type { PaymentStart } from "./api";

/** Cashfree's hosted checkout script. The page is handed over to Cashfree, then returns to the order page. */
const SDK_URL = "https://sdk.cashfree.com/js/v3/cashfree.js";

type CashfreeInstance = {
  checkout: (options: { paymentSessionId: string; redirectTarget?: "_self" | "_blank" | "_top" }) => Promise<unknown> | unknown;
};

declare global {
  interface Window {
    Cashfree?: (options: { mode: "sandbox" | "production" }) => CashfreeInstance | Promise<CashfreeInstance>;
  }
}

let loading: Promise<void> | null = null;

function loadSdk(): Promise<void> {
  if (window.Cashfree) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      reject(new Error("The payment page couldn't be loaded. Check your connection and try again."));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** Opens Cashfree's payment page in this tab. Resolves once the browser has been handed over. */
export async function openCashfreeCheckout(start: PaymentStart): Promise<void> {
  await loadSdk();
  if (!window.Cashfree) throw new Error("The payment page isn't available right now.");
  const cashfree = await window.Cashfree({ mode: start.environment });
  await cashfree.checkout({ paymentSessionId: start.paymentSessionId, redirectTarget: "_self" });
}
