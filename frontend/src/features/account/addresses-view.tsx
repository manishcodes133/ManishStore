"use client";

import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { FormAlert } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { AddressFields, readAddress, validateAddress, type FieldErrors } from "@/features/checkout/address-fields";
import type { SavedAddress } from "@/features/checkout/api";
import { useRequireUser } from "@/features/checkout/use-require-user";
import { isApiError } from "@/lib/api/errors";
import { accountApi, type AddressWriteInput } from "./api";

/** The address being edited, a new one, or nothing. */
type Editing = SavedAddress | "new" | null;

export function AddressBook() {
  const { user } = useRequireUser();
  const toast = useToast();
  const [addresses, setAddresses] = useState<SavedAddress[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [confirming, setConfirming] = useState<number | null>(null);

  const refresh = useCallback(async () => setAddresses(await accountApi.addresses()), []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    accountApi.addresses().then(
      (list) => !cancelled && setAddresses(list),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (failed) {
    return (
      <ErrorState
        message="We couldn't load your addresses. Please try again."
        onRetry={() => {
          setFailed(false);
          refresh().catch(() => setFailed(true));
        }}
      />
    );
  }
  if (!addresses) return <ListSkeleton />;

  async function remove(address: SavedAddress) {
    try {
      await accountApi.removeAddress(address.id);
      setConfirming(null);
      toast({ tone: "info", title: "Address removed" });
      await refresh();
    } catch (error) {
      toast({ tone: "error", title: "Couldn't remove that address", description: isApiError(error) ? error.message : undefined });
    }
  }

  async function makeDefault(address: SavedAddress) {
    try {
      await accountApi.setDefaultAddress(address.id);
      toast({ tone: "success", title: "Default address updated" });
      await refresh();
    } catch (error) {
      toast({ tone: "error", title: "Couldn't change the default", description: isApiError(error) ? error.message : undefined });
    }
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <p className="text-sm text-muted">
          {addresses.length === 0 ? "No saved addresses yet." : `${addresses.length} saved ${addresses.length === 1 ? "address" : "addresses"}`}
        </p>
        {editing === null && (
          <Button variant="primary" size="sm" onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden /> Add address
          </Button>
        )}
      </div>

      {editing !== null && (
        <AddressForm
          key={editing === "new" ? "new" : editing.id}
          address={editing === "new" ? null : editing}
          defaultName={user?.fullName ?? ""}
          defaultPhone={user?.phone ?? ""}
          onCancel={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            toast({ tone: "success", title: "Address saved" });
            await refresh();
          }}
        />
      )}

      {addresses.length === 0 && editing === null ? (
        <EmptyState
          icon={MapPin}
          title="No saved addresses"
          description="Save an address here, or tick “Save for next time” at checkout."
          action={
            <Button variant="primary" onClick={() => setEditing("new")}>
              Add an address
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {addresses.map((address) => (
            <li key={address.id} className="flex flex-col rounded-card border border-line bg-surface p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium">{address.fullName}</p>
                {address.isDefault && <Badge tone="signal">Default</Badge>}
              </div>
              <address className="mt-2 text-sm not-italic leading-relaxed text-muted">
                {address.line1}
                {address.line2 ? `, ${address.line2}` : ""}
                <br />
                {address.city}, {address.state} {address.postalCode}
                <br />
                {address.phone}
              </address>
              <div className="mt-auto flex flex-wrap gap-2 pt-5">
                <Button variant="secondary" size="sm" onClick={() => setEditing(address)} disabled={editing !== null}>
                  <Pencil className="size-3.5" aria-hidden /> Edit
                </Button>
                {!address.isDefault && (
                  <Button variant="ghost" size="sm" onClick={() => makeDefault(address)}>
                    <Star className="size-3.5" aria-hidden /> Make default
                  </Button>
                )}
                {confirming === address.id ? (
                  <>
                    <Button variant="ghost" size="sm" onClick={() => remove(address)} className="text-danger">
                      Yes, remove
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>
                      Keep
                    </Button>
                  </>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => setConfirming(address.id)} disabled={editing !== null}>
                    <Trash2 className="size-3.5" aria-hidden /> Remove
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AddressForm({
  address,
  defaultName,
  defaultPhone,
  onSaved,
  onCancel,
}: {
  address: SavedAddress | null;
  defaultName: string;
  defaultPhone: string;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isCurrentDefault = address?.isDefault ?? false;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body: AddressWriteInput = { ...readAddress(data), isDefault: data.get("isDefault") === "on" };
    const found = validateAddress(body);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      if (address) await accountApi.updateAddress(address.id, body);
      else await accountApi.addAddress(body);
      await onSaved();
    } catch (error) {
      if (isApiError(error)) {
        setErrors(error.fields as FieldErrors);
        setFormError(error.message);
      } else {
        setFormError("We couldn't save this address. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby="address-form-title" className="mb-8 rounded-card border border-line bg-surface p-6 sm:p-8">
      <h2 id="address-form-title" className="font-display text-lg font-semibold">
        {address ? "Edit address" : "New address"}
      </h2>
      <p className="mt-1 text-sm text-muted">We deliver across India.</p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <AddressFields
          values={{
            fullName: address?.fullName ?? defaultName,
            phone: address?.phone ?? defaultPhone,
            line1: address?.line1,
            line2: address?.line2 ?? "",
            city: address?.city,
            state: address?.state,
            postalCode: address?.postalCode,
          }}
          errors={errors}
        />
        <label className="flex items-start gap-2.5 text-sm sm:col-span-2">
          <input
            type="checkbox"
            name="isDefault"
            defaultChecked={isCurrentDefault}
            disabled={isCurrentDefault}
            className="mt-0.5 size-4 accent-[var(--color-contrast)]"
          />
          <span>
            Use as my default address
            {isCurrentDefault && <span className="block text-xs text-muted">This is your default. Make another address the default to change it.</span>}
          </span>
        </label>
        {formError && (
          <div className="sm:col-span-2">
            <FormAlert>{formError}</FormAlert>
          </div>
        )}
      </div>
      <div className="mt-6 flex gap-3">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving…" : "Save address"}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function ListSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2" aria-hidden>
      {Array.from({ length: 2 }, (_, i) => (
        <Skeleton key={i} className="h-44 rounded-card" />
      ))}
    </div>
  );
}
