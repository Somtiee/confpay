import { expect, it } from "vitest";
import { mediaTypeOf, safeFileName } from "./documents";

const bytes = (text: string) => new TextEncoder().encode(text);

it("judges a file by its content, not by its name", () => {
  expect(mediaTypeOf(bytes("%PDF-1.7\n"))).toBe("application/pdf");
  expect(mediaTypeOf(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
  expect(mediaTypeOf(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
    "image/png",
  );
  for (const other of [
    "<script>alert(1)</script>",
    "<svg onload=x>",
    " %PDF-1.7",
    "PK\x03\x04",
    "",
  ])
    expect(mediaTypeOf(bytes(other)), other).toBeNull();
});

it("makes file names safe for a header and a disk", () => {
  expect(safeFileName("Vertrag März 2026.pdf")).toBe("Vertrag März 2026.pdf");
  expect(safeFileName('../../etc/"x"\r\nSet-Cookie: a.pdf')).toBe(
    ".._.._etc__x___Set-Cookie_ a.pdf",
  );
  // Shows as slip-gpj.exe in some places.
  expect(safeFileName("slip-\u202eexe.jpg")).toBe("slip-_exe.jpg");
  expect(safeFileName("")).toBe("document");
  expect(safeFileName("a".repeat(400) + ".pdf")).toHaveLength(200);
});
