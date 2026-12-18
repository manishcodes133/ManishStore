"use client";

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { statusLabel, type OrderStatus } from "@/features/checkout/api";
import { cn } from "@/lib/cn";

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-card border border-line bg-surface", className)}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          {title && <h2 className="font-display text-base font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  const { label, tone } = statusLabel[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={tone}>{label}</Badge>;
}

// ---------- table styling ----------

export const tableClasses = "w-full text-left text-sm";
export const thClasses = "whitespace-nowrap px-5 py-3 text-xs font-medium tracking-wide text-muted uppercase";
export const tdClasses = "px-5 py-3.5 align-middle";
export const rowClasses = "border-t border-line transition-colors hover:bg-canvas/60";

/** Wide tables scroll sideways inside their panel instead of breaking the page layout. */
export function TableScroll({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return (
    <div className={cn("overflow-x-auto transition-opacity", busy && "opacity-60")} aria-busy={busy}>
      {children}
    </div>
  );
}

// ---------- list controls ----------

/** Filters kept in the URL (shareable, and the back button works). Changing any filter returns to page 1. */
export function useListParams<K extends string>(keys: readonly K[]) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const values = Object.fromEntries(keys.map((k) => [k, search.get(k) ?? ""])) as Record<K, string>;
  const page = Math.max(1, Number(search.get("page")) || 1);

  const set = useCallback(
    (changes: Partial<Record<K | "page", string | number | undefined>>) => {
      const next = new URLSearchParams(search.toString());
      for (const [key, value] of Object.entries(changes)) {
        if (value === undefined || value === "" || (key === "page" && Number(value) <= 1)) next.delete(key);
        else next.set(key, String(value));
      }
      if (!("page" in changes)) next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, search],
  );
  return { values, page, set, key: search.toString() };
}

export function SearchBox({ value, onChange, placeholder, label }: { value: string; onChange: (value: string) => void; placeholder: string; label: string }) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value); // the URL value this box last looked at
  const [pushed, setPushed] = useState(value); // the last value this box sent to the URL
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // When the URL changes for another reason (back button, "Clear filters"), follow it. A change this box
  // caused is ignored, so characters typed while the URL catches up are never overwritten.
  if (value !== seen) {
    setSeen(value);
    if (value !== pushed) {
      setText(value);
      setPushed(value);
    }
  }

  function type(next: string) {
    setText(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const trimmed = next.trim();
      if (trimmed === pushed) return;
      setPushed(trimmed);
      onChange(trimmed);
    }, 300);
  }

  return (
    <label className="relative block min-w-56 flex-1 sm:max-w-sm">
      <span className="sr-only">{label}</span>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle" aria-hidden />
      <input type="search" value={text} onChange={(e) => type(e.target.value)} placeholder={placeholder} className={cn(inputClasses, "pl-10")} />
    </label>
  );
}

export function SelectField({ label, className, children, ...props }: ComponentProps<"select"> & { label: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="sr-only">{label}</span>
      <select {...props} className={cn(inputClasses, "pr-9")}>
        {children}
      </select>
    </label>
  );
}

export function Pager({ page, totalPages, total, pageSize, onPage }: { page: number; totalPages: number; total: number; pageSize: number; onPage: (page: number) => void }) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm">
      <p className="text-muted">
        {from}–{to} of {total}
      </p>
      <div className="flex items-center gap-1">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="size-4" aria-hidden />
        </Button>
        <span className="px-2 text-muted tabular-nums">
          {page} / {totalPages}
        </span>
        <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight className="size-4" aria-hidden />
        </Button>
      </div>
    </nav>
  );
}

// ---------- form pieces ----------

/** An on/off switch with a visible label. */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-pill transition-colors disabled:opacity-50",
        checked ? "bg-success" : "bg-line-strong",
      )}
    >
      <span className={cn("inline-block size-4.5 rounded-pill bg-white shadow transition-transform", checked ? "translate-x-5.5" : "translate-x-0.5")} />
    </button>
  );
}

export function TextAreaField({ label, error, hint, className, ...props }: Omit<ComponentProps<"textarea">, "id"> & { label: string; error?: string; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(inputClasses, "h-auto min-h-28 py-3 leading-relaxed")}
        {...props}
      />
      {hint && !error && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function SelectLabelled({ label, error, className, children, ...props }: Omit<ComponentProps<"select">, "id"> & { label: string; error?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <select id={id} aria-invalid={error ? true : undefined} className={inputClasses} {...props}>
        {children}
      </select>
      {error && <p className="mt-1.5 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

// ---------- confirmation ----------

/** A modal confirmation built on the native <dialog>, which traps focus and closes on Escape. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-card border border-line bg-surface p-0 text-ink shadow-lift backdrop:bg-scrim"
    >
      <div className="p-6">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        <div className="mt-2 text-sm leading-relaxed text-muted">{description}</div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel} disabled={busy}>
            Keep as is
          </Button>
          <Button size="sm" onClick={onConfirm} disabled={busy} aria-busy={busy}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}

export function SkeletonRows({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-px p-5">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-11 animate-shimmer rounded-xl bg-[linear-gradient(90deg,var(--color-sunken)_0%,var(--color-canvas)_50%,var(--color-sunken)_100%)] bg-[length:200%_100%]" />
      ))}
    </div>
  );
}
