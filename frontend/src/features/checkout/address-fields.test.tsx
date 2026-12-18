import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AddressFields, readAddress, validateAddress } from "./address-fields";

const valid = { fullName: "Asha Verma", phone: "9876543210", line1: "12 MG Road", city: "Bengaluru", state: "Karnataka", postalCode: "560001" };

describe("address rules", () => {
  it("accepts a complete Indian address", () => {
    expect(validateAddress(valid)).toEqual({});
  });

  it("rejects a bad mobile number and PIN code", () => {
    expect(Object.keys(validateAddress({ ...valid, phone: "12345", postalCode: "012345" }))).toEqual(["phone", "postalCode"]);
  });

  it("tidies what was typed", () => {
    const form = new FormData();
    for (const [name, value] of Object.entries({ ...valid, fullName: "  Asha Verma ", phone: "98765 432-10", line2: "  " })) form.set(name, value);
    expect(readAddress(form)).toEqual({ ...valid, line2: undefined });
  });
});

describe("AddressFields", () => {
  it("fills the inputs and ties each error to its field", () => {
    render(<AddressFields values={valid} errors={{ postalCode: "Enter a 6-digit PIN code." }} />);

    expect(screen.getByLabelText<HTMLInputElement>("City").value).toBe("Bengaluru");
    const pin = screen.getByLabelText("PIN code");
    expect(pin.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(pin.getAttribute("aria-describedby")!)?.textContent).toBe("Enter a 6-digit PIN code.");
  });
});
