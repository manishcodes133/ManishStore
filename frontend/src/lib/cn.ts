type ClassValue = string | false | null | undefined;

/** Joins truthy class names. Tiny on purpose: avoids a dependency for one join. */
export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(" ");
}
