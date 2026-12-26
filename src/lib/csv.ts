/** Spreadsheets run cells that start with these. A quote in front makes them plain text. */
const FORMULA = /^[=+\-@\t\r]/;

const cell = (value: string) => {
  const safe = FORMULA.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

/** Rows of text as CSV, safe to open in a spreadsheet even when people chose their own names. */
export const toCsv = (rows: readonly (readonly string[])[]) =>
  rows.map((row) => row.map(cell).join(",")).join("\r\n");

/** Hands the rows to the browser as a file. Nothing leaves the device. */
export function downloadCsv(name: string, rows: readonly (readonly string[])[]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
