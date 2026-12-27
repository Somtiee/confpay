/** A page of a longer list, and how long that list is. */
export type Page<Row> = { rows: Row[]; total: number; page: number };

export const lastPage = (total: number, size: number) => Math.max(1, Math.ceil(total / size));

/** The page an address asks for. Anything that is not one means the first. */
export function pageFrom(value: string | string[] | undefined): number {
  const page = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1;
}

/** One page of a list that is already here. Past the end means the last page. */
export function cutPage<Row>(rows: readonly Row[], page: number, size: number): Page<Row> {
  const at = Math.min(Math.max(1, page), lastPage(rows.length, size));
  return { rows: rows.slice((at - 1) * size, at * size), total: rows.length, page: at };
}

type Found<Row> = {
  data: Row[] | null;
  error: { code?: string; message: string } | null;
  count: number | null;
};

/**
 * Asks the database for one page only. A page past the end, from an old link or because something
 * was removed, becomes one that exists. The query has to count exactly and to sort without ties.
 */
export async function readPage<Row>(
  page: number,
  size: number,
  read: (from: number, to: number) => PromiseLike<Found<Row>>,
  problem: string,
): Promise<Page<Row>> {
  const at = (wanted: number) => read((wanted - 1) * size, wanted * size - 1);
  let wanted = page;
  let found = await at(wanted);
  // The database refuses to start past the end, and then does not say how many there are.
  if (found.error?.code === "PGRST103") found = await at((wanted = 1));
  if (!found.error && found.data?.length === 0 && wanted > 1) {
    found = await at((wanted = lastPage(found.count ?? 0, size)));
  }
  if (found.error) throw new Error(problem, { cause: found.error });
  return { rows: found.data ?? [], total: found.count ?? 0, page: wanted };
}
