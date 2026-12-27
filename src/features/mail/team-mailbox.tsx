import { MailCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { mailConfigured } from "@/server/mail/connection";
import { ConnectDialog } from "./connect-dialog";
import { getMailStatus } from "./queries";
import { OUTCOMES } from "./words";

/** The offer to connect Gmail while an organisation is set up. Settings has the rest. */
export async function TeamMailbox({
  organisationId,
  organisationName,
  outcome,
}: {
  organisationId: string;
  organisationName: string;
  /** What the address of the page says after coming back from Google. */
  outcome: string | undefined;
}) {
  const status = mailConfigured ? await getMailStatus(organisationId) : null;
  if (!status) return null;
  const connected = status.state === "connected";
  const problem = outcome ? OUTCOMES[outcome] : undefined;
  return (
    <Card className="mb-6 space-y-4 p-5 text-sm">
      {problem && !problem.ok && !connected ? (
        <Alert role="alert" variant="danger">
          {problem.text}
        </Alert>
      ) : null}
      <div>
        <h2 className="text-base font-semibold">Send invitations by email (optional)</h2>
        <p className="mt-1 text-muted-foreground">
          {connected
            ? "Add an email address to an invitation below, and CONFPAY sends it."
            : "Connect a Gmail account of your organisation. Without one, you copy each link and pass it on. You can also do this later, in settings."}
        </p>
      </div>
      {connected ? (
        <p className="flex items-center gap-2 font-medium break-all">
          <MailCheck aria-hidden className="size-4 shrink-0 text-success" />
          {status.address} is connected
        </p>
      ) : (
        <ConnectDialog
          organisationId={organisationId}
          organisationName={organisationName}
          label={status.state === "broken" ? "Connect again" : "Connect Gmail"}
          from="team"
          outline
        />
      )}
    </Card>
  );
}
