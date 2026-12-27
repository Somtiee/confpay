import "server-only";
import { type Page, readPage } from "@/lib/pages";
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

type DocumentFilter = {
  workerId?: string;
  /** Payslips have a page of their own. */
  payslips?: "only" | "none";
  about?: "organisation" | "people";
  addedBy?: { user: string; themselves: boolean };
};

/**
 * One page of the documents someone may read, newest first. Row level security leaves out the rest
 * without a word.
 */
export async function getDocuments(
  organisationId: string,
  { workerId, payslips, about, addedBy }: DocumentFilter,
  page: number,
  size: number,
): Promise<Page<DocumentRecord>> {
  const supabase = await requireSupabase();
  const found = await readPage(
    page,
    size,
    (from, to) => {
      let query = supabase
        .from("documents")
        .select(
          "id, kind, title, shared, worker_id, created_by, created_at, workers(worker_name), document_versions(id, version, file_name, size_bytes, created_at)",
          { count: "exact" },
        )
        .eq("organisation_id", organisationId);
      if (workerId) query = query.eq("worker_id", workerId);
      if (payslips === "only") query = query.eq("kind", "payslip");
      if (payslips === "none") query = query.neq("kind", "payslip");
      if (about === "organisation") query = query.is("worker_id", null);
      if (about === "people") query = query.not("worker_id", "is", null);
      if (addedBy) {
        query = addedBy.themselves
          ? query.eq("created_by", addedBy.user)
          : // Whoever added it may be gone.
            query.or(`created_by.is.null,created_by.neq.${addedBy.user}`);
      }
      return query.order("created_at", { ascending: false }).order("id").range(from, to);
    },
    "Could not load the documents",
  );
  return { ...found, rows: found.rows.map(toRecord) };
}

type Row = {
  id: string;
  kind: DocumentKind;
  title: string;
  shared: boolean;
  worker_id: string | null;
  created_by: string | null;
  created_at: string;
  workers: { worker_name: string | null } | null;
  document_versions: {
    id: string;
    version: number;
    file_name: string;
    size_bytes: number;
    created_at: string;
  }[];
};

function toRecord(row: Row): DocumentRecord {
  return {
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
  };
}
