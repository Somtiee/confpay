"use client";

import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { type MemberRole, ROLE_DETAILS, type Workspace } from "@/features/access/roles";
import { changeRole, removeMember } from "./actions";
import type { Member } from "./queries";

export function MemberActions({
  member,
  organisationId,
  workspace,
  choices,
}: {
  member: Member;
  organisationId: string;
  workspace: Workspace;
  choices: readonly MemberRole[];
}) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState(member.role);
  const name = member.name || member.email;
  const close = () => setOpen(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setRole(member.role);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Manage ${name}`}>
          Manage
        </Button>
      </DialogTrigger>
      <DialogContent title={name} description="Changes apply at once and are recorded.">
        <ChoiceGroup
          legend="Role"
          name="role"
          options={choices.map((value) => ({ value, ...ROLE_DETAILS[value] }))}
          onChange={(event) => setRole(event.target.value as MemberRole)}
          selected={role}
        />
        <div className="mt-6 flex flex-wrap justify-between gap-3">
          <ActionButton
            action={() => changeRole(organisationId, member.userId, role)}
            onDone={close}
            pendingLabel="Saving…"
            disabled={role === member.role}
          >
            Save role
          </ActionButton>
          <ActionButton
            variant="danger"
            action={() => removeMember(organisationId, member.userId, workspace)}
            onDone={close}
            pendingLabel="Removing…"
          >
            Remove access
          </ActionButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
