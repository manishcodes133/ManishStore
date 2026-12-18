import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AuthForm, safeNext } from "./auth-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const register = vi.hoisted(() => vi.fn());
vi.mock("./session", () => ({
  authActions: { register, login: vi.fn() },
  useSession: () => ({ status: "ready", user: null }),
}));

describe("safeNext", () => {
  it("only allows paths on this site", () => {
    expect(safeNext("/checkout")).toBe("/checkout");
    for (const unsafe of ["https://evil.example", "//evil.example", "/\\evil.example", null]) expect(safeNext(unsafe)).toBe("/");
  });
});

describe("AuthForm", () => {
  it("explains what is wrong and sends nothing", async () => {
    render(<AuthForm mode="register" />);
    await userEvent.type(screen.getByLabelText("Password"), "short");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByText("Enter your name.")).toBeTruthy();
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    expect(screen.getByText("Use at least 8 characters.")).toBeTruthy();
    expect(register).not.toHaveBeenCalled();
  });
});
