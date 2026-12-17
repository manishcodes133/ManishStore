import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export const inputClasses =
  "h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink outline-none transition-colors placeholder:text-subtle hover:border-ink/40 focus:border-ink aria-invalid:border-danger disabled:opacity-60";

type TextFieldProps = Omit<ComponentProps<"input">, "id"> & {
  label: string;
  error?: string;
  hint?: ReactNode;
  /** Shown after the label, e.g. "Optional". */
  aside?: ReactNode;
};

/** Labelled text input. The error is announced and linked with aria-describedby. */
export function TextField({ label, error, hint, aside, className, ...props }: TextFieldProps) {
  const id = useId();
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-medium">
        {label}
        {aside && <span className="text-xs font-normal text-subtle">{aside}</span>}
      </label>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={inputClasses} {...props} />
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** A form-level message (e.g. "Incorrect email or password"). */
export function FormAlert({ children, tone = "danger" }: { children: ReactNode; tone?: "danger" | "info" }) {
  return (
    <p
      role="alert"
      className={cn("rounded-xl px-4 py-3 text-sm", tone === "danger" ? "bg-danger-soft text-danger" : "bg-sunken text-ink")}
    >
      {children}
    </p>
  );
}
