"use client";

import { catchError, type ErrorInfo } from "next/error";
import { ErrorState } from "./error-state";

/**
 * Error boundary for one page section, so a failed section doesn't blank the whole page.
 * Usage: <SectionBoundary title="Featured products">…</SectionBoundary>
 */
function SectionFallback(props: { title?: string }, { retry }: ErrorInfo) {
  return (
    <ErrorState
      title={props.title ? `${props.title} couldn't load` : undefined}
      message="This section is temporarily unavailable. The rest of the page still works."
      onRetry={() => retry()}
    />
  );
}

export const SectionBoundary = catchError(SectionFallback);
