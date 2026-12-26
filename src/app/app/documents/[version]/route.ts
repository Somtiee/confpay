import { z } from "zod";
import { getSession } from "@/server/auth/session";
import { readDocument } from "@/server/documents";

/** Hands a file to someone the database allows to open it, decrypted here and kept nowhere. */
export async function GET(_request: Request, { params }: { params: Promise<{ version: string }> }) {
  const { version } = await params;
  const headers = { "Cache-Control": "private, no-store" };
  if (!(await getSession())) {
    return new Response("Sign in to open this document.", { status: 401, headers });
  }
  const document = z.uuid().safeParse(version).success ? await readDocument(version) : null;
  if (!document) {
    // The same for one that is not there and one that is not theirs.
    return new Response("This document does not exist, or is not yours to open.", {
      status: 404,
      headers,
    });
  }
  return new Response(new Uint8Array(document.bytes), {
    headers: {
      ...headers,
      "Content-Type": document.type,
      "Content-Length": String(document.bytes.length),
      // Saved, never shown inside CONFPAY's own origin.
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(document.name)}`,
      "Content-Security-Policy": "sandbox; default-src 'none'",
    },
  });
}
