import { MonitorSmartphone } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { SettingsSection } from "@/components/settings-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PagedList } from "@/components/ui/paged-list";
import { endDevice } from "@/features/preferences/actions";
import type { Device } from "@/features/preferences/queries";
import { SessionLength } from "@/features/preferences/session-length";
import { shortAddress } from "@/lib/address";
import { formatDateTime } from "@/lib/format-date";
import type { UserSettings } from "@/server/supabase/database.types";
import { signOutEverywhere } from "./actions";
import { SignOutForm } from "./sign-out-form";

export function SessionSettings({
  devices,
  current,
  hours,
}: {
  devices: readonly Device[];
  /** The session of this browser. */
  current: string;
  hours: UserSettings["session_hours"];
}) {
  return (
    <SettingsSection
      title="Signed-in devices"
      description="Everywhere your account is open now. End one you do not know, then check your sign-in wallets."
    >
      <PagedList size={5} className="-mt-2 mb-5 divide-y border-b text-sm">
        {devices.map(({ sessionId, wallet, since, until }) => (
          <li key={sessionId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
            <MonitorSmartphone aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1 basis-48">
              <p className="font-mono text-xs">{shortAddress(wallet)}</p>
              <p className="text-xs text-muted-foreground">
                Since {formatDateTime(since)}, until {formatDateTime(until)}
              </p>
            </div>
            {sessionId === current ? (
              <Badge>This browser</Badge>
            ) : (
              <ActionButton
                variant="outline"
                size="sm"
                action={endDevice.bind(null, sessionId)}
                pendingLabel="Ending…"
              >
                End
              </ActionButton>
            )}
          </li>
        ))}
      </PagedList>
      <SessionLength hours={hours} />
      <SignOutForm action={signOutEverywhere}>
        <Button type="submit" variant="danger" className="mt-5">
          Sign out everywhere
        </Button>
      </SignOutForm>
    </SettingsSection>
  );
}
