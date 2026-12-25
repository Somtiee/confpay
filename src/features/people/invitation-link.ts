import { clientEnv } from "@/env/client";

export const invitationLink = (id: string) =>
  new URL(`/invite/${id}`, clientEnv.NEXT_PUBLIC_SITE_URL).toString();
