"use client";

import { Plus, Ticket } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { FormAlert, TextField } from "@/components/ui/field";
import { isApiError } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { adminApi, type Coupon, type CouponInput } from "./api";
import { PageHeader, Panel, SelectLabelled, SkeletonRows, Switch, TableScroll, rowClasses, tableClasses, tdClasses, thClasses } from "./ui";
import { useAdminQuery } from "./use-admin-query";

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

function windowText(c: Coupon) {
  if (!c.startsAt && !c.endsAt) return "Always";
  if (c.startsAt && c.endsAt) return `${dateFormat.format(new Date(c.startsAt))} – ${dateFormat.format(new Date(c.endsAt))}`;
  return c.endsAt ? `Until ${dateFormat.format(new Date(c.endsAt))}` : `From ${dateFormat.format(new Date(c.startsAt!))}`;
}

function state(c: Coupon): { label: string; tone: "success" | "neutral" | "warning" | "danger" } {
  const now = Date.now();
  if (!c.isActive) return { label: "Paused", tone: "neutral" };
  if (c.endsAt && new Date(c.endsAt).getTime() <= now) return { label: "Expired", tone: "danger" };
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return { label: "Scheduled", tone: "warning" };
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return { label: "Used up", tone: "danger" };
  return { label: "Live", tone: "success" };
}

export function CouponsView() {
  const toast = useToast();
  const { data, loading, error, reload, setData } = useAdminQuery(() => adminApi.coupons(), "coupons");
  const [creating, setCreating] = useState(false);

  async function toggle(coupon: Coupon, isActive: boolean) {
    try {
      const updated = await adminApi.patchCoupon(coupon.id, { isActive });
      setData((cur) => cur?.map((c) => (c.id === updated.id ? updated : c)));
      toast({ tone: "success", title: isActive ? "Coupon resumed" : "Coupon paused", description: coupon.code });
    } catch (e) {
      toast({ tone: "error", title: "Couldn't change the coupon", description: isApiError(e) ? e.message : "Please try again." });
    }
  }

  return (
    <>
      <PageHeader
        title="Coupons"
        description="Discount codes customers enter at checkout. Pause a coupon to stop it working without losing its history."
        actions={
          !creating && (
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden /> New coupon
            </Button>
          )
        }
      />

      {creating && (
        <CouponForm
          onCancel={() => setCreating(false)}
          onCreated={(coupon) => {
            setData((cur) => [coupon, ...(cur ?? [])]);
            setCreating(false);
          }}
        />
      )}

      <Panel className="mt-6">
        {loading && <SkeletonRows rows={4} />}
        {error && !data && <ErrorState className="m-5" title="Coupons couldn't load" message={error} onRetry={reload} />}
        {data && data.length === 0 && <EmptyState icon={Ticket} title="No coupons yet" description="Create one to offer a discount at checkout." className="m-5" />}
        {data && data.length > 0 && (
          <TableScroll>
            <table className={tableClasses}>
              <caption className="sr-only">Coupons</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClasses}>Code</th>
                  <th scope="col" className={thClasses}>Discount</th>
                  <th scope="col" className={thClasses}>Conditions</th>
                  <th scope="col" className={thClasses}>Used</th>
                  <th scope="col" className={thClasses}>Valid</th>
                  <th scope="col" className={thClasses}>Status</th>
                  <th scope="col" className={thClasses}>Active</th>
                </tr>
              </thead>
              <tbody>
                {data.map((c) => {
                  const s = state(c);
                  return (
                    <tr key={c.id} className={rowClasses}>
                      <td className={tdClasses}>
                        <span className="font-mono text-sm font-semibold">{c.code}</span>
                        {c.description && <span className="block max-w-56 truncate text-xs text-muted">{c.description}</span>}
                      </td>
                      <td className={cn(tdClasses, "font-medium tabular-nums")}>{c.discountType === "percent" ? `${c.value}% off` : `${formatPrice(c.value)} off`}</td>
                      <td className={cn(tdClasses, "text-xs text-muted")}>
                        {c.minOrderAmount > 0 ? <p>Min. order {formatPrice(c.minOrderAmount)}</p> : <p>No minimum</p>}
                        {c.maxDiscountAmount && <p>Up to {formatPrice(c.maxDiscountAmount)} off</p>}
                        {c.perUserLimit && <p>{c.perUserLimit} per customer</p>}
                      </td>
                      <td className={cn(tdClasses, "tabular-nums")}>
                        {c.usedCount}
                        {c.usageLimit !== null && <span className="text-muted"> / {c.usageLimit}</span>}
                      </td>
                      <td className={cn(tdClasses, "whitespace-nowrap text-muted")}>{windowText(c)}</td>
                      <td className={tdClasses}>
                        <Badge tone={s.tone}>{s.label}</Badge>
                      </td>
                      <td className={tdClasses}>
                        <Switch checked={c.isActive} label={c.isActive ? `Pause ${c.code}` : `Resume ${c.code}`} onChange={(on) => void toggle(c, on)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        )}
      </Panel>
    </>
  );
}

interface Draft {
  code: string;
  description: string;
  discountType: "percent" | "fixed";
  value: string;
  minOrderAmount: string;
  maxDiscountAmount: string;
  usageLimit: string;
  perUserLimit: string;
  startsAt: string;
  endsAt: string;
}

const EMPTY: Draft = { code: "", description: "", discountType: "percent", value: "", minOrderAmount: "", maxDiscountAmount: "", usageLimit: "", perUserLimit: "", startsAt: "", endsAt: "" };
type Errors = Partial<Record<keyof Draft | "form", string>>;

const money = (v: string) => /^\d{1,8}(\.\d{1,2})?$/.test(v.trim());
const whole = (v: string) => /^[1-9]\d{0,8}$/.test(v.trim());

function CouponForm({ onCancel, onCreated }: { onCancel: () => void; onCreated: (coupon: Coupon) => void }) {
  const toast = useToast();
  const [d, setD] = useState(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setD((s) => ({ ...s, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found: Errors = {};
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(d.code.trim())) found.code = "Use 1–32 letters, digits, hyphens or underscores.";
    if (!money(d.value) || Number(d.value) <= 0) found.value = "Enter an amount above zero.";
    else if (d.discountType === "percent" && Number(d.value) > 100) found.value = "A percentage can't be more than 100.";
    if (d.minOrderAmount.trim() && !money(d.minOrderAmount)) found.minOrderAmount = "Enter an amount in rupees, or leave it empty.";
    if (d.maxDiscountAmount.trim() && (!money(d.maxDiscountAmount) || Number(d.maxDiscountAmount) <= 0)) found.maxDiscountAmount = "Enter an amount above zero, or leave it empty.";
    if (d.usageLimit.trim() && !whole(d.usageLimit)) found.usageLimit = "Enter a whole number, or leave it empty.";
    if (d.perUserLimit.trim() && !whole(d.perUserLimit)) found.perUserLimit = "Enter a whole number, or leave it empty.";
    if (d.startsAt && d.endsAt && new Date(d.endsAt) <= new Date(d.startsAt)) found.endsAt = "The end must be after the start.";
    if (Object.keys(found).length) return setErrors({ ...found, form: "Some fields need attention." });

    const body: CouponInput = {
      code: d.code.trim().toUpperCase(),
      description: d.description.trim() || undefined,
      discountType: d.discountType,
      value: Number(d.value),
      minOrderAmount: d.minOrderAmount.trim() ? Number(d.minOrderAmount) : undefined,
      maxDiscountAmount: d.discountType === "percent" && d.maxDiscountAmount.trim() ? Number(d.maxDiscountAmount) : undefined,
      usageLimit: d.usageLimit.trim() ? Number(d.usageLimit) : undefined,
      perUserLimit: d.perUserLimit.trim() ? Number(d.perUserLimit) : undefined,
      // datetime-local has no zone: it means the administrator's local time, which toISOString() converts to UTC.
      startsAt: d.startsAt ? new Date(d.startsAt).toISOString() : undefined,
      endsAt: d.endsAt ? new Date(d.endsAt).toISOString() : undefined,
      isActive: true,
    };
    setSaving(true);
    try {
      const coupon = await adminApi.createCoupon(body);
      toast({ tone: "success", title: "Coupon created", description: coupon.code });
      onCreated(coupon);
    } catch (error) {
      if (!isApiError(error)) setErrors({ form: "Something went wrong. Please try again." });
      else if (error.code === "coupon_code_taken") setErrors({ code: error.message });
      else setErrors({ ...(error.fields as Errors), form: Object.keys(error.fields).length ? "Please fix the marked fields." : error.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel title="New coupon">
      <form onSubmit={submit} noValidate className="space-y-5 p-5">
        {errors.form && <FormAlert>{errors.form}</FormAlert>}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <TextField label="Code" value={d.code} error={errors.code} maxLength={32} autoCapitalize="characters" hint="Customers type this. Capitals are applied." onChange={(e) => set("code", e.target.value)} />
          <SelectLabelled label="Discount type" value={d.discountType} onChange={(e) => set("discountType", e.target.value as Draft["discountType"])}>
            <option value="percent">Percentage off</option>
            <option value="fixed">Fixed amount off</option>
          </SelectLabelled>
          <TextField label={d.discountType === "percent" ? "Percent off" : "Amount off (₹)"} inputMode="decimal" value={d.value} error={errors.value} onChange={(e) => set("value", e.target.value)} />
          <TextField label="Minimum order (₹)" aside="Optional" inputMode="decimal" value={d.minOrderAmount} error={errors.minOrderAmount} onChange={(e) => set("minOrderAmount", e.target.value)} />
          {d.discountType === "percent" && (
            <TextField label="Largest discount (₹)" aside="Optional" inputMode="decimal" value={d.maxDiscountAmount} error={errors.maxDiscountAmount} hint="Caps a percentage coupon." onChange={(e) => set("maxDiscountAmount", e.target.value)} />
          )}
          <TextField label="Total uses" aside="Optional" inputMode="numeric" value={d.usageLimit} error={errors.usageLimit} hint="Empty means unlimited." onChange={(e) => set("usageLimit", e.target.value)} />
          <TextField label="Uses per customer" aside="Optional" inputMode="numeric" value={d.perUserLimit} error={errors.perUserLimit} onChange={(e) => set("perUserLimit", e.target.value)} />
          <TextField label="Starts" aside="Optional" type="datetime-local" value={d.startsAt} error={errors.startsAt} onChange={(e) => set("startsAt", e.target.value)} />
          <TextField label="Ends" aside="Optional" type="datetime-local" value={d.endsAt} error={errors.endsAt} onChange={(e) => set("endsAt", e.target.value)} />
          <TextField className="sm:col-span-2" label="Note" aside="Optional" value={d.description} maxLength={255} hint="Shown to customers when the coupon is applied." onChange={(e) => set("description", e.target.value)} />
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={saving} aria-busy={saving}>
            {saving ? "Creating…" : "Create coupon"}
          </Button>
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        </div>
      </form>
    </Panel>
  );
}
