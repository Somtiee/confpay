import { DatabaseZap } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

/** Shown until the owner of the site has run a migration that a page cannot do without. */
export const UpgradeNotice = ({ migration }: { migration: string }) => (
  <Card>
    <EmptyState icon={DatabaseZap} title="CONFPAY is being updated">
      <p>
        The site is newer than its database. Nothing is lost. This part opens once the database is
        updated.
      </p>
      <p className="mt-3">
        If you run this site: open Supabase, go to SQL Editor and run{" "}
        <span className="font-mono text-xs break-all">supabase/migrations/{migration}.sql</span>.
        Then reload this page.
      </p>
    </EmptyState>
  </Card>
);
