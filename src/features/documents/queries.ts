import "server-only";
import { requireSupabase } from "@/server/supabase/client";
import type { DocumentKind } from "@/server/supabase/database.types";

export type DocumentRecord = {
  id: string;
  kind: DocumentKind;
  title: string;
  shared: boolean;
  /** Who it is about, or null when it belongs to the organisation. */
  person: { id: string; name: string } | null;
  createdBy: string | null;
  createdAt: string;
  /** Newest first. */
  versions: { id: string; number: number; name: string; bytes: number; at: string }[];
};

/** The documents someone may read. Row level security leaves out the rest without a word. */
export async function getDocuments(
  organisationId: string,
  filter: { workerId?: string; kind?: DocumentKind; limit?: number } = {},
): Promise<DocumentRecord[]> {
  let query = (await requireSupabase())
    .from("documents")
    .select(
      "id, kind, title, shared, worker_id, created_by, created_at, workers(worker_name), document_versions(id, version, file_name, size_bytes, created_at)",
    )
    .eq("organisation_id", organisationId);
  if (filter.workerId) query = query.eq("worker_id", filter.workerId);
  if (filter.kind) query = query.eq("kind", filter.kind);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(filter.limit ?? 200);
  if (error) throw new Error("Could not load the documents", { cause: error });
  return data.map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    shared: row.shared,
    person: row.worker_id ? { id: row.worker_id, name: row.workers?.worker_name ?? "" } : null,
    createdBy: row.created_by,
    createdAt: row.created_at,
    versions: row.document_versions
      .map((version) => ({
        id: version.id,
        number: version.version,
        name: version.file_name,
        bytes: version.size_bytes,
        at: version.created_at,
      }))
      .sort((a, b) => b.number - a.number),
  }));
}
