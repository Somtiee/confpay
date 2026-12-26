"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { requireSession } from "@/server/auth/session";
import { removeFiles, storeDocument } from "@/server/documents";
import { requireSupabase } from "@/server/supabase/client";
import { uploadSchema } from "./schema";

const uuid = z.uuid();
const refused = failed("You cannot change this document.");
const refresh = () => revalidatePath("/app", "layout");

export async function uploadDocument(form: FormData): Promise<ActionResult> {
  const { userId } = await requireSession();
  const parsed = uploadSchema.safeParse({
    file: form.get("file"),
    organisationId: form.get("organisationId"),
    workerId: form.get("workerId") || null,
    documentId: form.get("documentId") || null,
    kind: form.get("kind"),
    title: form.get("title"),
    shared: form.get("shared") === "on",
  });
  if (!parsed.success) return failed(parsed.error.issues[0]!.message);
  try {
    const result = await storeDocument(userId, parsed.data);
    if (result.ok) refresh();
    return result;
  } catch (error) {
    console.error("[documents] storing failed", error instanceof Error ? error.message : "");
    return failed("We could not store this file. Try again in a moment.");
  }
}

export async function shareDocument(documentId: string, shared: boolean): Promise<ActionResult> {
  await requireSession();
  if (!uuid.safeParse(documentId).success || typeof shared !== "boolean") return refused;
  const { error } = await (
    await requireSupabase()
  ).rpc("share_document", { target_document: documentId, visible: shared });
  if (error) return refused;
  refresh();
  return done;
}

export async function deleteDocument(documentId: string): Promise<ActionResult> {
  await requireSession();
  if (!uuid.safeParse(documentId).success) return refused;
  const { data, error } = await (
    await requireSupabase()
  ).rpc("delete_document", { target_document: documentId });
  if (error) return refused;
  await removeFiles(data);
  refresh();
  return done;
}
