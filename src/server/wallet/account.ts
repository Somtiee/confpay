import "server-only";
import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/server/supabase/admin";
import { requireSupabase } from "@/server/supabase/client";
import type { VerifiedWallet } from "./challenge";

/**
 * Supabase wants an email address for every account. This one can never receive mail: ".invalid" is
 * reserved for that. private.contact_email() in the database hides it.
 */
export const placeholderEmail = (userId: string) => `${userId}@wallet.invalid`;

type Outcome = { data: unknown; error: { message: string } | null };

function check<T extends Outcome>(what: string, { data, error }: T) {
  if (error) throw new Error(`${what} failed: ${error.message}`, { cause: error });
  return data as Extract<T, { error: null }>["data"];
}

/** The account a verified wallet belongs to. A wallet we have not seen gets a new one, with no role. */
async function accountOf({ address, kind }: VerifiedWallet): Promise<string> {
  const admin = supabaseAdmin();
  const find = async () =>
    check("Finding the account", await admin.rpc("wallet_account", { wallet_address: address }));
  const verify = (userId: string) =>
    admin.rpc("verify_wallet", {
      target_user: userId,
      wallet_address: address,
      wallet_kind: kind,
    });

  const known = await find();
  if (known) {
    check("Verifying the wallet", await verify(known));
    return known;
  }
  const id = randomUUID();
  const created = await admin.auth.admin.createUser({
    id,
    email: placeholderEmail(id),
    email_confirm: true,
  });
  check("Creating the account", created);
  const { error } = await verify(id);
  if (!error) return id;

  // Someone signed in with this wallet at the same moment, and that account is the one that counts.
  await admin.auth.admin.deleteUser(id);
  const winner = error.message === "wallet_taken" ? await find() : null;
  if (!winner) throw new Error(`Saving the wallet failed: ${error.message}`, { cause: error });
  return winner;
}

/** Signs this browser in as whoever owns the wallet, ending any session it had. */
export async function startSession(wallet: VerifiedWallet): Promise<void> {
  const admin = supabaseAdmin();
  const userId = await accountOf(wallet);
  const supabase = await requireSupabase();
  await endSession(supabase, false);

  // Supabase opens a session for a one-time token. We make one and use it here; nothing is emailed.
  const openSession = async () => {
    const account = check("Loading the account", await admin.auth.admin.getUserById(userId));
    const link = check(
      "Preparing the session",
      await admin.auth.admin.generateLink({ type: "magiclink", email: account.user.email! }),
    );
    return supabase.auth.verifyOtp({
      type: "magiclink",
      token_hash: link.properties.hashed_token,
    });
  };
  let opened = await openSession();
  // A second sign-in to the same account at the same moment replaces the token.
  if (opened.error) opened = await openSession();
  check("Opening the session", opened);

  const { data } = await supabase.auth.getClaims();
  const started = await admin.rpc("start_wallet_session", {
    new_session: data!.claims.session_id,
    target_user: userId,
    wallet_address: wallet.address,
  });
  if (started.error) {
    await supabase.auth.signOut({ scope: "local" });
    check("Starting the session", started);
  }
}

/** The database stops honouring the session at once; Supabase's own token may live a little longer. */
export async function endSession(
  supabase: Awaited<ReturnType<typeof requireSupabase>>,
  everywhere: boolean,
) {
  const { data } = await supabase.auth.getClaims();
  if (!data) return;
  await supabase.rpc("end_wallet_sessions", { everywhere });
  await supabase.auth.signOut({ scope: everywhere ? "global" : "local" });
}
