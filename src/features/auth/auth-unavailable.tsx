import { Alert } from "@/components/ui/alert";

export function AuthUnavailable() {
  return (
    <Alert>
      Accounts are not set up on this deployment. Add the Supabase settings from .env.example and
      restart.
    </Alert>
  );
}
