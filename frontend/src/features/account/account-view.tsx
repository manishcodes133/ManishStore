"use client";

import Link from "next/link";
import { Heart, MapPin, Package } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { FormAlert, TextField } from "@/components/ui/field";
import { updateSessionUser } from "@/features/auth/session";
import { useRequireUser } from "@/features/checkout/use-require-user";
import { isApiError } from "@/lib/api/errors";
import { accountApi } from "./api";

const PHONE = /^(\+91)?[6-9][0-9]{9}$/;
const MIN_PASSWORD = 8;

type Errors = Record<string, string>;

export function AccountView() {
  const { user } = useRequireUser();
  if (!user) return <div className="h-80 animate-pulse rounded-card bg-sunken" aria-hidden />;

  return (
    <div className="space-y-10">
      <QuickLinks />
      <ProfileForm key={user.id} name={user.fullName} phone={user.phone ?? ""} email={user.email} />
      <PasswordForm />
    </div>
  );
}

function QuickLinks() {
  const links = [
    { href: "/orders", label: "Your orders", icon: Package },
    { href: "/account/addresses", label: "Addresses", icon: MapPin },
    { href: "/wishlist", label: "Wishlist", icon: Heart },
  ];
  return (
    <nav aria-label="Account sections" className="grid gap-3 sm:grid-cols-3">
      {links.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          className="flex items-center gap-3 rounded-card border border-line bg-surface p-4 text-sm font-medium transition-colors hover:border-ink/40"
        >
          <Icon className="size-5 text-muted" aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}

function ProfileForm({ name, phone, email }: { name: string; phone: string; email: string }) {
  const toast = useToast();
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fullName = String(data.get("fullName") ?? "").trim().replace(/\s+/g, " ");
    const phoneDigits = String(data.get("phone") ?? "").replace(/[\s-]/g, "");

    const found: Errors = {};
    if (!fullName) found.fullName = "Enter your name.";
    if (phoneDigits && !PHONE.test(phoneDigits)) found.phone = "Enter a 10-digit Indian mobile number, or leave it empty.";
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      updateSessionUser(await accountApi.updateProfile({ fullName, phone: phoneDigits || null }));
      toast({ tone: "success", title: "Profile saved" });
    } catch (error) {
      if (isApiError(error)) {
        setErrors(error.fields);
        setFormError(error.message);
      } else {
        setFormError("We couldn't save your profile. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="profile-title" className="rounded-card border border-line bg-surface p-6 sm:p-8">
      <h2 id="profile-title" className="font-display text-lg font-semibold">
        Profile
      </h2>
      <p className="mt-1 text-sm text-muted">Signed in as {email}. Your email address is used to sign in and can&apos;t be changed here.</p>
      <form onSubmit={onSubmit} noValidate className="mt-6 grid gap-5 sm:grid-cols-2">
        <TextField label="Full name" name="fullName" autoComplete="name" maxLength={120} defaultValue={name} error={errors.fullName} />
        <TextField
          label="Mobile number"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          maxLength={14}
          placeholder="98765 43210"
          defaultValue={phone}
          error={errors.phone}
          aside="Optional"
        />
        {formError && (
          <div className="sm:col-span-2">
            <FormAlert>{formError}</FormAlert>
          </div>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving…" : "Save profile"}
          </Button>
        </div>
      </form>
    </section>
  );
}

function PasswordForm() {
  const toast = useToast();
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    const confirm = String(data.get("confirmPassword") ?? "");

    const found: Errors = {};
    if (!currentPassword) found.currentPassword = "Enter your current password.";
    if (newPassword.length < MIN_PASSWORD) found.newPassword = `Use at least ${MIN_PASSWORD} characters.`;
    else if (!newPassword.trim()) found.newPassword = "A password can't be only spaces.";
    if (newPassword !== confirm) found.confirmPassword = "The new passwords don't match.";
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      await accountApi.changePassword(currentPassword, newPassword);
      form.reset();
      toast({ tone: "success", title: "Password changed", description: "Other devices have been signed out." });
    } catch (error) {
      if (isApiError(error) && error.code === "current_password_wrong") {
        setErrors({ currentPassword: error.message });
      } else {
        setFormError(isApiError(error) ? error.message : "We couldn't change your password. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="password-title" className="rounded-card border border-line bg-surface p-6 sm:p-8">
      <h2 id="password-title" className="font-display text-lg font-semibold">
        Password
      </h2>
      <p className="mt-1 text-sm text-muted">Changing your password signs out every other device. This browser stays signed in.</p>
      <form onSubmit={onSubmit} noValidate className="mt-6 grid gap-5 sm:grid-cols-2">
        <TextField
          className="sm:col-span-2"
          label="Current password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          maxLength={128}
          error={errors.currentPassword}
        />
        <TextField
          label="New password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          maxLength={128}
          hint={`At least ${MIN_PASSWORD} characters.`}
          error={errors.newPassword}
        />
        <TextField label="Confirm new password" name="confirmPassword" type="password" autoComplete="new-password" maxLength={128} error={errors.confirmPassword} />
        {formError && (
          <div className="sm:col-span-2">
            <FormAlert>{formError}</FormAlert>
          </div>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Updating…" : "Change password"}
          </Button>
        </div>
      </form>
    </section>
  );
}
