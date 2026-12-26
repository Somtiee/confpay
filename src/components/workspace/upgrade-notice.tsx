import { DatabaseZap } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

/** Shown to everyone signed in until the owner of the site has run the newest migration. */
export const UpgradeNotice = () => (
  <Card>
    <EmptyState icon={DatabaseZap} title="CONFPAY is being updated">
      <p>
        The site is newer than its database. Nothing is lost, and nothing can be paid until this is
        done.
      </p>
      <p className="mt-3">
        If you run this site: open Supabase, go to SQL Editor and run{" "}
        <span className="font-mono text-xs break-all">
          supabase/migrations/20261229000000_workforce.sql
        </span>
        . Then reload this page.
      </p>
    </EmptyState>
  </Card>
);
