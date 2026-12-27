import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import { payrollToken } from "@/blockchain/network";
import { formatTokenAmount } from "@/lib/token-amount";

/* The look every file CONFPAY makes shares: A4, the logo, facts in rows, and what it is based on. */

const INK = "#11141a";
const MUTED = "#5b6472";
const RULE = "#d9dde4";
const ACCENT = "#1550ec";
const MARGIN = 56;

// Listed under outputFileTracingIncludes in next.config.ts, so that they are there once deployed.
const FONTS = join(process.cwd(), "src/server/pdf/fonts");
const LOGO = join(process.cwd(), "public/brand/confpay-light.png");
const LOGO_RATIO = 414 / 378;

export type Fact = readonly [term: string, detail: string | null];

export async function createPdf({
  title,
  about,
  body,
}: {
  title: string;
  /** Beside the title, such as a reference. */
  about: string;
  body: (page: Page) => void;
}): Promise<Buffer> {
  const [regular, bold, logo] = await Promise.all([
    readFile(join(FONTS, "NotoSans-Regular.ttf")),
    readFile(join(FONTS, "NotoSans-SemiBold.ttf")),
    readFile(LOGO),
  ]);
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    font: regular as unknown as string,
    lang: "en",
    displayTitle: true,
    info: { Title: title, Author: "CONFPAY", Creator: "CONFPAY", Producer: "CONFPAY" },
  });
  doc.registerFont("regular", regular).registerFont("bold", bold);
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const page = new Page(doc);
  doc.image(logo, MARGIN, MARGIN - 8, { height: 46, width: 46 * LOGO_RATIO });
  page.heading(title, about);
  body(page);
  page.finish();
  doc.end();
  return finished;
}

type Doc = InstanceType<typeof PDFDocument>;

/** What a file is written with, from top to bottom. */
export class Page {
  private readonly width: number;
  private unprintable = false;

  constructor(private readonly doc: Doc) {
    this.width = doc.page.width - 2 * MARGIN;
  }

  /** The font has Latin, Greek and Cyrillic. Anything else becomes a mark, and the file says so. */
  private printable(text: string) {
    const { font } = (this.doc as unknown as { _font: { font: FontkitFont } })._font;
    return [...text]
      .map((character) => {
        if (font.hasGlyphForCodePoint(character.codePointAt(0)!)) return character;
        this.unprintable = true;
        return "?";
      })
      .join("");
  }

  private text(
    text: string,
    x: number,
    y: number,
    width: number,
    align: "left" | "right" = "left",
  ) {
    this.doc.text(this.printable(text), x, y, { width, align });
    return this.doc.y;
  }

  heading(title: string, about: string) {
    const { doc, width } = this;
    doc.font("bold").fontSize(20).fillColor(INK);
    this.text(title, MARGIN, MARGIN - 6, width, "right");
    doc.font("regular").fontSize(9.5).fillColor(MUTED);
    this.text(about, MARGIN + 80, doc.y + 1, width - 80, "right");
    doc.y = Math.max(doc.y, MARGIN + 44) + 18;
    this.rule();
  }

  rule(colour = RULE) {
    const { doc } = this;
    doc
      .moveTo(MARGIN, doc.y)
      .lineTo(MARGIN + this.width, doc.y)
      .lineWidth(0.75)
      .stroke(colour);
    doc.y += 12;
  }

  section(title: string) {
    this.room(70);
    this.doc.y += 8;
    this.doc.font("bold").fontSize(11).fillColor(ACCENT);
    this.text(title, MARGIN, this.doc.y, this.width);
    this.doc.y += 6;
  }

  /** Term on the left, detail on the right. Those without a detail are left out. */
  facts(facts: readonly Fact[]) {
    const { doc, width } = this;
    for (const [term, detail] of facts) {
      if (!detail) continue;
      this.room(30);
      const top = doc.y;
      doc.font("regular").fontSize(9.5).fillColor(MUTED);
      const left = this.text(term, MARGIN, top, width * 0.36);
      doc.fillColor(INK);
      const right = this.text(detail, MARGIN + width * 0.38, top, width * 0.62, "right");
      doc.y = Math.max(left, right) + 5;
    }
  }

  /** One line of a sum. The total stands out. */
  amount(term: string, amount: bigint, total = false) {
    const { doc, width } = this;
    this.room(34);
    if (total) this.rule(INK);
    const top = doc.y;
    doc
      .font(total ? "bold" : "regular")
      .fontSize(total ? 13 : 10)
      .fillColor(INK);
    this.text(term, MARGIN, top, width * 0.5);
    this.text(money(amount), MARGIN + width * 0.4, top, width * 0.6, "right");
    doc.y += total ? 10 : 6;
  }

  note(text: string) {
    const { doc, width } = this;
    this.room(40);
    doc.font("regular").fontSize(8.5).fillColor(MUTED);
    this.text(text, MARGIN, doc.y, width);
    doc.y += 6;
  }

  finish() {
    if (this.unprintable) {
      this.note("Characters this file cannot print are shown as a question mark.");
    }
  }

  private room(needed: number) {
    if (this.doc.y + needed > this.doc.page.height - MARGIN) this.doc.addPage();
  }
}
type FontkitFont = { hasGlyphForCodePoint: (codePoint: number) => boolean };

export const money = (amount: bigint) =>
  `${amount < 0n ? "-" : ""}${formatTokenAmount(amount < 0n ? -amount : amount, payrollToken.decimals)} ${payrollToken.symbol}`;

/** Said on every file, so that none can pass for a record of real money. */
export const TEST_NOTE =
  "Testnet demonstration. cUSDCMock is a test token on BNB Smart Chain testnet and has no monetary value.";

/** A file CONFPAY made itself, for the person it is about. Kept by nobody on the way. */
export const pdfResponse = (bytes: Buffer, name: string, inline: boolean) =>
  new Response(new Uint8Array(bytes), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/pdf",
      "Content-Length": String(bytes.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`,
    },
  });
export const refused = (status: 401 | 404, message: string) =>
  new Response(message, { status, headers: { "Cache-Control": "private, no-store" } });
