import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

/*
 * Stands in for Google in tests: it gives and takes back keys the way Google documents it, and keeps
 * the emails it was given. No test reaches a real mailbox.
 */

export const CLIENT = { id: "client-id.apps.googleusercontent.com", secret: "test-client-secret" };
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

type Account = { address: string; scope: string };
type Answer = { status: number; body?: unknown; headers?: Record<string, string> } | "hang up";
export type Email = { from: string; to: string; raw: string; text: string; html: string };

export async function fakeGoogle() {
  const codes = new Map<string, Account & { nonce: string; challenge: string }>();
  const refresh = new Map<string, Account>();
  const access = new Map<string, string>();
  const state = {
    /** What was sent, and by whom. */
    emails: [] as Email[],
    /** What the next calls that send get instead of a success. */
    answers: [] as Answer[],
    /** What a call for a new key gets instead of one. */
    renewal: null as string | null,
    revoked: [] as string[],
    renewals: 0,
  };

  const server = createServer(async (request, response) => {
    let body = "";
    for await (const part of request) body += part;
    const reply = (status: number, value: unknown, headers: Record<string, string> = {}) => {
      response.writeHead(status, { "Content-Type": "application/json", ...headers });
      response.end(JSON.stringify(value));
    };
    const form = new URLSearchParams(body);
    const giveAccess = (token: string) => {
      const key = `access-${randomUUID()}`;
      access.set(key, token);
      return { access_token: key, expires_in: 3599, token_type: "Bearer" };
    };
    switch (new URL(request.url!, "http://google").pathname) {
      case "/certs":
        return reply(200, { key: publicKey.export({ type: "spki", format: "pem" }) });
      case "/token": {
        const known =
          request.headers.authorization ===
            `Basic ${Buffer.from(`${CLIENT.id}:${CLIENT.secret}`).toString("base64")}` ||
          (form.get("client_id") === CLIENT.id && form.get("client_secret") === CLIENT.secret);
        if (!known) return reply(401, { error: "invalid_client" });
        if (form.get("grant_type") === "refresh_token") {
          state.renewals++;
          if (state.renewal) return reply(400, { error: state.renewal });
          const token = form.get("refresh_token")!;
          return refresh.has(token)
            ? reply(200, giveAccess(token))
            : reply(400, { error: "invalid_grant" });
        }
        const code = codes.get(form.get("code") ?? "");
        const verifier = form.get("code_verifier") ?? "";
        codes.delete(form.get("code") ?? "");
        if (!code || createHash("sha256").update(verifier).digest("base64url") !== code.challenge) {
          return reply(400, { error: "invalid_grant" });
        }
        const token = `refresh-${randomUUID()}`;
        refresh.set(token, code);
        const now = Math.floor(Date.now() / 1000);
        const claims = `${base64url({ alg: "RS256", kid: "key" })}.${base64url({
          iss: "https://accounts.google.com",
          aud: CLIENT.id,
          sub: `sub-${code.address}`,
          email: code.address,
          email_verified: true,
          nonce: code.nonce,
          iat: now,
          exp: now + 3600,
        })}`;
        return reply(200, {
          ...giveAccess(token),
          refresh_token: token,
          scope: code.scope,
          id_token: `${claims}.${sign("sha256", Buffer.from(claims), privateKey).toString("base64url")}`,
        });
      }
      case "/revoke": {
        const given =
          form.get("token") ?? new URL(request.url!, "http://g").searchParams.get("token")!;
        state.revoked.push(given);
        const token = access.get(given) ?? given;
        return refresh.delete(token) ? reply(200, {}) : reply(400, { error: "invalid_token" });
      }
      case "/send": {
        const token = access.get(request.headers.authorization?.slice(7) ?? "");
        const account = token && refresh.get(token);
        if (!account) return reply(401, { error: { status: "UNAUTHENTICATED" } });
        const answer = state.answers.shift();
        const raw = Buffer.from(JSON.parse(body).raw, "base64url").toString();
        if (!answer || answer === "hang up") state.emails.push(read(raw));
        if (answer === "hang up") return request.socket.destroy();
        if (answer) return reply(answer.status, answer.body ?? {}, answer.headers);
        return reply(200, { id: `gmail-${state.emails.length}` });
      }
      default:
        return reply(404, {});
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    ...state,
    state,
    endpoints: {
      oauth2TokenUrl: `${at}/token`,
      oauth2RevokeUrl: `${at}/revoke`,
      oauth2FederatedSignonPemCertsUrl: `${at}/certs`,
    },
    sendUrl: `${at}/send`,
    /** A person says yes on Google's page. Gives the address Google sends them back to. */
    consent(page: string, address: string, { without = "" } = {}) {
      const asked = new URL(page).searchParams;
      const code = `code-${randomUUID()}`;
      codes.set(code, {
        address,
        scope: asked
          .get("scope")!
          .split(" ")
          .filter((scope) => scope !== without)
          .join(" "),
        nonce: asked.get("nonce")!,
        challenge: asked.get("code_challenge")!,
      });
      const back = new URL(asked.get("redirect_uri")!);
      back.searchParams.set("state", asked.get("state")!);
      back.searchParams.set("code", code);
      return back.toString();
    },
    /** What someone does under "Third-party apps" in their Google Account. */
    takeAway(address: string) {
      for (const [token, account] of refresh)
        if (account.address === address) refresh.delete(token);
    },
    close: () => server.close(),
  };
}

function read(raw: string): Email {
  const header = (name: string) => new RegExp(`^${name}: (.*)$`, "m").exec(raw)?.[1]?.trim() ?? "";
  const [text, html] = raw
    .split("Content-Transfer-Encoding: base64\r\n\r\n")
    .slice(1)
    .map((part) => Buffer.from(part.split("\r\n--")[0]!, "base64").toString());
  return { from: header("From"), to: header("To"), raw, text: text!, html: html! };
}
