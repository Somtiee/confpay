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

/**
 * Reads a CSV file as spreadsheets write them: quoted cells, any line ending, and a comma, semicolon
 * or tab between cells. Returns null when a quote is never closed. Empty lines are left out.
 */
export function parseCsv(text: string): string[][] | null {
  const input = text.replace(/^\uFEFF/, "");
  const header = input.split(/\r?\n/, 1)[0]!;
  const count = (mark: string) => header.split(mark).length;
  const separator = [";", "\t"].reduce(
    (best, mark) => (count(mark) > count(best) ? mark : best),
    ",",
  );

  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  const endCell = () => {
    row.push(value.trim());
    value = "";
  };
  const endRow = () => {
    endCell();
    if (row.some((text) => text !== "")) rows.push(row);
    row = [];
  };
  for (let index = 0; index < input.length; index++) {
    const character = input[index]!;
    if (quoted) {
      if (character !== '"') value += character;
      else if (input[index + 1] === '"') value += input[++index];
      else quoted = false;
    } else if (character === '"' && value.trim() === "") {
      value = "";
      quoted = true;
    } else if (character === separator) endCell();
    else if (character === "\n") endRow();
    else if (character !== "\r" || input[index + 1] !== "\n") {
      if (character === "\r") endRow();
      else value += character;
    }
  }
  if (quoted) return null;
  endRow();
  return rows;
}
