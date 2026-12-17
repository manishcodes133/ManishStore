"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="container-page section-y">
      <ErrorState
        title="This page couldn't load"
        message="Something went wrong on our side. Please try again in a moment."
        onRetry={retry}
      />
    </div>
  );
}
