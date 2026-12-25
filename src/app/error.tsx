"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // Server errors reach the browser as a digest only; the details stay in the server log.
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-start gap-4 px-4 py-16">
      <h1 className="text-title">This page did not load</h1>
      <p className="text-muted-foreground">
        Nothing was changed or paid. Try again, and if it keeps happening, quote the reference
        below.
      </p>
      {digest ? <p className="font-mono text-sm text-muted-foreground">{digest}</p> : null}
      <Button onClick={retry}>Try again</Button>
    </div>
  );
}
