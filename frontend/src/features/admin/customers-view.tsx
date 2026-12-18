"use client";

import { Users } from "lucide-react";
import { Suspense, useState } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { useSession } from "@/features/auth/session";
import { isApiError } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { adminApi, type AdminCustomer } from "./api";
import { ConfirmDialog, PageHeader, Pager, Panel, SearchBox, SelectField, SkeletonRows, Switch, TableScroll, rowClasses, tableClasses, tdClasses, thClasses, useListParams } from "./ui";
import { useAdminQuery } from "./use-admin-query";

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const when = (iso: string | null) => (iso ? dateFormat.format(new Date(iso)) : "Never");

export function CustomersView() {
  return (
    <>
      <PageHeader title="Customers" description="Accounts and what each has bought. Revenue counts paid, processing, shipped and delivered orders." />
      <Suspense fallback={<SkeletonRows />}>
        <CustomersTable />
      </Suspense>
    </>
  );
}

function CustomersTable() {
  const toast = useToast();
  const me = useSession().user;
  const { values, page, set, key } = useListParams(["q", "role"] as const);
  const role = values.role === "customer" || values.role === "admin" ? values.role : "";
  const { data, loading, refreshing, error, reload, setData } = useAdminQuery(() => adminApi.customers({ q: values.q || undefined, role: role || undefined, page }), key);
  const [target, setTarget] = useState<AdminCustomer | null>(null);
  const [busy, setBusy] = useState(false);
  const filtered = Boolean(values.q || role);

  async function setActive(customer: AdminCustomer, isActive: boolean) {
    setBusy(true);
    try {
      const updated = await adminApi.setCustomerActive(customer.id, isActive);
      setData((cur) => cur && { ...cur, items: cur.items.map((c) => (c.id === updated.id ? updated : c)) });
      toast({ tone: "success", title: isActive ? "Account reactivated" : "Account deactivated", description: customer.email });
    } catch (e) {
      toast({ tone: "error", title: "Couldn't change the account", description: isApiError(e) ? e.message : "Please try again." });
    } finally {
      setBusy(false);
      setTarget(null);
    }
  }

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3 p-4">
        <SearchBox value={values.q} onChange={(q) => set({ q })} placeholder="Search name, email or phone" label="Search customers" />
        <SelectField label="Role" value={role} onChange={(e) => set({ role: e.target.value })} className="w-44">
          <option value="">Everyone</option>
          <option value="customer">Customers</option>
          <option value="admin">Administrators</option>
        </SelectField>
      </div>

      {loading && <SkeletonRows />}
      {error && !data && <ErrorState className="m-5" title="Customers couldn't load" message={error} onRetry={reload} />}
      {data && data.items.length === 0 && (
        <EmptyState
          icon={Users}
          title={filtered ? "No accounts match" : "No accounts yet"}
          description={filtered ? "Try a different search." : "Accounts appear here when people register."}
          className="m-5"
          action={filtered ? <ButtonLink href="/admin/customers" variant="secondary" size="sm">Clear filters</ButtonLink> : undefined}
        />
      )}
      {data && data.items.length > 0 && (
        <>
          <TableScroll busy={refreshing || busy}>
            <table className={tableClasses}>
              <caption className="sr-only">Customers</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClasses}>Customer</th>
                  <th scope="col" className={cn(thClasses, "text-right")}>Orders</th>
                  <th scope="col" className={cn(thClasses, "text-right")}>Spent</th>
                  <th scope="col" className={thClasses}>Joined</th>
                  <th scope="col" className={thClasses}>Last sign-in</th>
                  <th scope="col" className={thClasses}>Active</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id} className={cn(rowClasses, !c.isActive && "bg-sunken/40")}>
                    <td className={tdClasses}>
                      <span className="flex items-center gap-2 font-medium">
                        <span className="max-w-56 truncate">{c.fullName}</span>
                        {c.role === "admin" && <Badge tone="inverse">Admin</Badge>}
                        {c.id === me?.id && <Badge>You</Badge>}
                      </span>
                      <span className="block max-w-64 truncate text-xs text-muted">{c.email}</span>
                      {c.phone && <span className="block text-xs text-muted">{c.phone}</span>}
                    </td>
                    <td className={cn(tdClasses, "text-right tabular-nums")}>{c.orderCount}</td>
                    <td className={cn(tdClasses, "text-right tabular-nums")}>{c.totalSpent > 0 ? formatPrice(c.totalSpent) : "–"}</td>
                    <td className={cn(tdClasses, "whitespace-nowrap text-muted")}>{when(c.createdAt)}</td>
                    <td className={cn(tdClasses, "whitespace-nowrap text-muted")}>{when(c.lastLoginAt)}</td>
                    <td className={tdClasses}>
                      <Switch
                        checked={c.isActive}
                        disabled={c.id === me?.id || busy}
                        label={c.id === me?.id ? "You can't deactivate your own account" : c.isActive ? `Deactivate ${c.email}` : `Reactivate ${c.email}`}
                        onChange={(on) => (on ? void setActive(c, true) : setTarget(c))}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          <Pager page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPage={(p) => set({ page: p })} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(target)}
        title="Deactivate this account?"
        description={
          <>
            <strong className="text-ink">{target?.email}</strong> will be signed out everywhere and won&apos;t be able to sign in until you reactivate the account. Their orders are kept.
          </>
        }
        confirmLabel="Deactivate"
        busy={busy}
        onCancel={() => setTarget(null)}
        onConfirm={() => target && void setActive(target, false)}
      />
    </Panel>
  );
}
