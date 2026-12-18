"use client";

import type { AddressInput, SavedAddress } from "@/features/checkout/api";
import { setCsrfToken, storeApi, type SessionPayload, type SessionUser } from "@/lib/api/store-api";

export interface ProfileInput {
  fullName: string;
  /** Indian mobile number, with or without +91. Null removes it. */
  phone: string | null;
}

export interface AddressWriteInput extends AddressInput {
  isDefault: boolean;
}

export const accountApi = {
  updateProfile: (body: ProfileInput) => storeApi<SessionUser>("/account/profile", { method: "PATCH", body }),

  /** Other browsers are signed out by the server; this one receives a fresh session and CSRF token. */
  async changePassword(currentPassword: string, newPassword: string) {
    const session = await storeApi<SessionPayload>("/account/password", { method: "POST", body: { currentPassword, newPassword } });
    setCsrfToken(session.csrfToken);
    return session;
  },

  addresses: () => storeApi<SavedAddress[]>("/account/addresses"),
  addAddress: (body: AddressWriteInput) => storeApi<SavedAddress>("/account/addresses", { method: "POST", body }),
  updateAddress: (id: number, body: AddressWriteInput) => storeApi<SavedAddress>(`/account/addresses/${id}`, { method: "PATCH", body }),
  setDefaultAddress: (id: number) => storeApi<SavedAddress>(`/account/addresses/${id}/default`, { method: "POST" }),
  removeAddress: (id: number) => storeApi<void>(`/account/addresses/${id}`, { method: "DELETE" }),
};
