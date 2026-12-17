"use server";

import { serverApi } from "@/lib/api/server";
import { isApiError } from "@/lib/api/errors";
import { serverConfig } from "@/lib/config";

export type NewsletterState =
  | { status: "idle" }
  | { status: "success" | "error" | "unavailable"; message: string; email?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function subscribeToNewsletter(_prev: NewsletterState, formData: FormData): Promise<NewsletterState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();

  if (!EMAIL.test(email) || email.length > 254) {
    return { status: "error", message: "Please enter a valid email address.", email };
  }

  if (serverConfig.dataSource !== "api") {
    return {
      status: "unavailable",
      message: "Newsletter sign-ups open once the store backend is connected.",
      email,
    };
  }

  try {
    // The API answers 202 with the same message for new and existing subscribers (no address enumeration).
    const { message } = await serverApi<{ message: string }>("/newsletter/subscriptions", { method: "POST", body: { email } });
    return { status: "success", message };
  } catch (error) {
    if (isApiError(error) && error.status === 422) {
      return { status: "error", message: "Please enter a valid email address.", email };
    }
    return { status: "error", message: "We couldn't subscribe you right now. Please try again.", email };
  }
}
