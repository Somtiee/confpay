import "server-only";
import { randomUUID } from "node:crypto";
import { type DocumentUpload, MAX_FILE_BYTES } from "@/features/documents/schema";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { openBytes, sealBytes, sealingConfigured } from "./sealed";
import { supabaseAdmin } from "./supabase/admin";
import { requireSupabase } from "./supabase/client";
import type { MediaType } from "./supabase/database.types";

/*
 * Files. The database says who may add and open what; Supabase Storage holds the bytes, encrypted
 * here first. The bucket is private and has no access rules, so nothing but this server's secret key
 * gets anything out of it, and that only gets ciphertext.
 */

const BUCKET = "documents";

/** What a file really is. Its name and the type a browser claims can say anything. */
export function mediaTypeOf(bytes: Uint8Array): MediaType | null {
  const starts = (...expected: number[]) => expected.every((byte, index) => bytes[index] === byte);
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  return null;
}

/** A name that is safe in a header and on any disk. */
export const safeFileName = (name: string) =>
  name
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}"\\/:*?<>|]/gu, "_")
    .slice(-200) || "document";

async function put(version: string, sealed: Buffer) {
  const storage = supabaseAdmin().storage;
  const upload = () =>
    storage.from(BUCKET).upload(version, sealed, { contentType: "application/octet-stream" });
  const first = await upload();
  if (!first.error) return;
  // The first file ever: make the place for it. Two at once is fine, one of them finds it made.
  await storage.createBucket(BUCKET, { public: false });
  const second = await upload();
  if (second.error) throw new Error("Could not store the file", { cause: second.error });
}

export async function removeFiles(versions: readonly string[]) {
  if (versions.length === 0) return;
  const { error } = await supabaseAdmin()
    .storage.from(BUCKET)
    .remove([...versions]);
  // The record is gone, so nobody can reach the file any more. What is left is unreadable clutter.
  if (error) console.error("[documents] deleting files failed", { count: versions.length });
}

export async function storeDocument(
  userId: string,
  { file, organisationId, workerId, documentId, kind, title, shared }: DocumentUpload,
): Promise<ActionResult> {
  if (!sealingConfigured) {
    return failed("Documents are not switched on yet: this site has no encryption key.");
  }
  const admin = supabaseAdmin();
  const place = {
    target_user: userId,
    target_organisation: organisationId,
    target_worker: workerId,
    document_kind: kind,
  };
  const allowed = await admin.rpc("may_add_document", place);
  if (allowed.error) throw new Error("Could not check access", { cause: allowed.error });
  if (!allowed.data) return failed("You cannot add this document here.");

  if (file.size === 0 || file.size > MAX_FILE_BYTES) return failed("Use a file of up to 4 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = mediaTypeOf(bytes);
  if (!type) return failed("Use a PDF, PNG or JPEG file.");

  const version = randomUUID();
  await put(version, sealBytes("document", version, bytes));
  const { error } = await admin.rpc("record_document", {
    ...place,
    target_document: documentId ?? randomUUID(),
    document_title: title,
    visible: shared,
    new_version: version,
    name_of_file: safeFileName(file.name),
    type_of_file: type,
    size_of_file: bytes.length,
  });
  if (!error) return done;
  await removeFiles([version]);
  if (error.message === "not_allowed") return failed("You cannot add this document here.");
  throw new Error("Could not record the document", { cause: error });
}

/** Null for a document that does not exist and for one that is not theirs: the same answer. */
export async function readDocument(version: string) {
  const { data, error } = await (
    await requireSupabase()
  ).rpc("open_document", {
    target_version: version,
  });
  if (error?.message === "not_allowed") return null;
  if (error) throw new Error("Could not check access", { cause: error });
  const [document] = data;
  if (!document) return null;

  const stored = await supabaseAdmin().storage.from(BUCKET).download(version);
  if (stored.error) throw new Error("Could not load the file", { cause: stored.error });
  return {
    name: document.file_name,
    type: document.media_type,
    bytes: openBytes("document", version, new Uint8Array(await stored.data.arrayBuffer())),
  };
}
