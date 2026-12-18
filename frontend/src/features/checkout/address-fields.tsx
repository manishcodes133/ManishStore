"use client";

import { TextField } from "@/components/ui/field";
import type { AddressInput } from "./api";

/** The address fields shared by checkout and the account address book, with the same rules as the API. */

const PHONE = /^(\+91)?[6-9][0-9]{9}$/;
const PIN = /^[1-9][0-9]{5}$/;
export const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand",
  "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan",
  "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

export type FieldErrors = Partial<Record<keyof AddressInput, string>>;

export function readAddress(data: FormData): AddressInput {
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

export function validateAddress(a: AddressInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!a.fullName) errors.fullName = "Enter the recipient's name.";
  if (!PHONE.test(a.phone)) errors.phone = "Enter a 10-digit Indian mobile number.";
  if (!a.line1) errors.line1 = "Enter the house number and street.";
  if (!a.city) errors.city = "Enter the city.";
  if (!a.state) errors.state = "Enter the state.";
  if (!PIN.test(a.postalCode)) errors.postalCode = "Enter a 6-digit PIN code.";
  return errors;
}

/** The seven address inputs, with the same labels, autocomplete hints and error messages everywhere. */
export function AddressFields({ values, errors }: { values: Partial<AddressInput>; errors: FieldErrors }) {
  return (
    <>
      <TextField label="Full name" name="fullName" autoComplete="name" maxLength={120} defaultValue={values.fullName} error={errors.fullName} />
      <TextField label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={14} placeholder="98765 43210" defaultValue={values.phone} error={errors.phone} />
      <TextField className="sm:col-span-2" label="House, building, street" name="line1" autoComplete="address-line1" maxLength={200} defaultValue={values.line1} error={errors.line1} />
      <TextField className="sm:col-span-2" label="Area, landmark" aside="Optional" name="line2" autoComplete="address-line2" maxLength={200} defaultValue={values.line2 ?? ""} error={errors.line2} />
      <TextField label="City" name="city" autoComplete="address-level2" maxLength={100} defaultValue={values.city} error={errors.city} />
      <TextField label="State" name="state" autoComplete="address-level1" maxLength={100} list="indian-states" defaultValue={values.state} error={errors.state} />
      <TextField label="PIN code" name="postalCode" inputMode="numeric" autoComplete="postal-code" maxLength={6} defaultValue={values.postalCode} error={errors.postalCode} />
      <datalist id="indian-states">
        {INDIAN_STATES.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </>
  );
}
