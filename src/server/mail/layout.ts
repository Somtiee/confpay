import { clientEnv } from "@/env/client";
import { type Content, oneLine } from "./message";

/*
 * The one look of every email. Tables and inline styles, because that is what mail programs agree
 * on. It reads well with pictures and style sheets blocked: those only add the logo and dark colours.
 */

export type Letter = {
  subject: string;
  /** What a list of emails shows after the subject. */
  preview: string;
  heading: string;
  greeting?: string;
  paragraphs: readonly string[];
  /** Words that someone at the organisation wrote, set apart from ours. */
  quote?: string;
  facts?: readonly (readonly [label: string, value: string])[];
  /** To type into CONFPAY. */
  code?: string;
  action?: { label: string; href: string; /** Also in full, to copy. */ spelledOut?: boolean };
  notes?: readonly string[];
  /** Who sent this, why, and how to stop it. */
  footer: readonly (string | { label: string; href: string })[];
};

const escape = (value: string) =>
  value

    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const site = clientEnv.NEXT_PUBLIC_SITE_URL;
const INK = "#10131a";
const QUIET = "#575e6c";
const LINE = "#e1e4ea";
const BLUE = "#1858f5";
const FONT =
  "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const PROMISE =
  "CONFPAY never asks for a seed phrase, a private key or a password, in an email or anywhere else.";
const TESTNET = "CONFPAY runs on a test network. Its tokens have no real value.";

/** Only links to our own site, whatever ends up in a letter. */
function ownLink(href: string) {
  const url = new URL(href, site);
  if (url.origin !== new URL(site).origin) throw new Error("An email may only link to CONFPAY");
  return url.toString();
}

const lines = (value: string) => escape(value).replace(/\r?\n/g, "<br>");

function html(letter: Letter) {
  const { subject, preview, heading, greeting, paragraphs, quote, facts, code, action, notes } =
    letter;
  const paragraph = (text: string, style = `color:${INK}`, name = "ink") =>
    `<p class="${name}" style="margin:0 0 16px;${FONT};font-size:16px;line-height:25px;${style}">${lines(text)}</p>`;
  const small = (content: string) =>
    `<p class="quiet" style="margin:0 0 10px;${FONT};font-size:13px;line-height:20px;color:${QUIET}">${content}</p>`;
  const link = (href: string, label: string) =>
    `<a class="link" href="${escape(ownLink(href))}" style="color:#164bd6;text-decoration:underline">${escape(label)}</a>`;

  return `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escape(subject)}</title>
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (max-width:480px){.pad{padding-left:20px!important;padding-right:20px!important}.button a{display:block!important}}
@media (prefers-color-scheme:dark){
.page{background:#08090c!important}.card{background:#101318!important;border-color:#232833!important}
.ink{color:#f4f6fa!important}.quiet{color:#98a2b5!important}.link{color:#8db0ff!important}
.line{border-color:#232833!important}.quote{background:#1a1e26!important;border-color:#2f68ff!important}
}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:#f7f8fa">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escape(preview)}${"&#847;&zwnj;&nbsp;".repeat(40)}</div>
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f7f8fa" style="background:#f7f8fa">
<tr><td align="center" style="padding:28px 12px">
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border:1px solid ${LINE};border-radius:12px;overflow:hidden">
<tr><td class="pad" bgcolor="#08090c" style="background:#08090c;padding:18px 32px">
<img src="${escape(ownLink("/brand/confpay-dark.png"))}" width="57" height="52" alt="CONFPAY" style="display:block;border:0;${FONT};font-size:18px;font-weight:700;letter-spacing:1px;color:#ffffff">
</td></tr>
<tr><td class="pad" style="padding:32px 32px 16px">
<h1 class="ink" style="margin:0 0 20px;${FONT};font-size:24px;line-height:31px;font-weight:700;color:${INK}">${escape(heading)}</h1>
${greeting ? paragraph(greeting) : ""}
${paragraphs.map((text) => paragraph(text)).join("\n")}
${
  quote
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px"><tr><td class="quote ink" style="padding:14px 18px;background:#eff1f5;border-left:3px solid ${BLUE};${FONT};font-size:16px;line-height:25px;color:${INK}">${lines(quote)}</td></tr></table>`
    : ""
}
${
  facts?.length
    ? `<table class="line" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 24px;border-top:1px solid ${LINE}">${facts
        .map(
          ([label, value]) =>
            `<tr><th scope="row" align="left" valign="top" width="38%" class="quiet line" style="padding:11px 12px 11px 0;border-bottom:1px solid ${LINE};${FONT};font-size:14px;line-height:21px;font-weight:400;color:${QUIET}">${escape(label)}</th><td valign="top" class="ink line" style="padding:11px 0;border-bottom:1px solid ${LINE};${FONT};font-size:14px;line-height:21px;font-weight:600;color:${INK};word-break:break-word">${escape(value)}</td></tr>`,
        )
        .join("")}</table>`
    : ""
}
${
  code
    ? `<p class="ink quote" style="margin:4px 0 24px;padding:16px 12px;background:#eff1f5;border-radius:8px;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:28px;line-height:36px;font-weight:700;letter-spacing:3px;color:${INK}">${escape(code)}</p>`
    : ""
}
${
  action
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="button" style="margin:4px 0 24px"><tr><td align="center" bgcolor="${BLUE}" style="background:${BLUE};border-radius:8px"><a href="${escape(ownLink(action.href))}" style="display:inline-block;padding:13px 24px;${FONT};font-size:16px;line-height:22px;font-weight:600;color:#ffffff;text-decoration:none">${escape(action.label)}</a></td></tr></table>`
    : ""
}
${
  action?.spelledOut
    ? small(
        `Or open this address:<br>${link(action.href, ownLink(action.href)).replace("<a ", '<a dir="ltr" ').replace("text-decoration", "word-break:break-all;text-decoration")}`,
      )
    : ""
}
${(notes ?? []).map((note) => small(escape(note))).join("\n")}
</td></tr>
<tr><td class="pad" style="padding:0 32px 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="line" style="border-top:1px solid ${LINE};padding-top:18px">
${small(
  letter.footer
    .map((piece) => (typeof piece === "string" ? escape(piece) : link(piece.href, piece.label)))
    .join(" "),
)}
${small(escape(PROMISE))}
${small(escape(TESTNET))}
</td></tr></table>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

/** The same for programs that show no HTML, and for people who prefer it. */
function text(letter: Letter) {
  const { heading, greeting, paragraphs, quote, facts, code, action, notes, footer } = letter;
  return `${[
    heading,
    greeting,
    ...paragraphs,
    quote &&
      quote
        .split(/\r?\n/)
        .map((line) => `> ${line}`)
        .join("\n"),
    facts?.map(([label, value]) => `${label}: ${oneLine(value)}`).join("\n"),
    code,
    action && `${action.label}:\n${ownLink(action.href)}`,
    ...(notes ?? []),
    "--",
    footer
      .map((piece) =>
        typeof piece === "string" ? piece : `${piece.label}: ${ownLink(piece.href)}`,
      )
      .join(" "),
    PROMISE,
    TESTNET,
  ]
    .filter(Boolean)
    .join("\n\n")}\n`;
}

export const render = (letter: Letter): Content => ({
  subject: oneLine(letter.subject),
  html: html(letter),
  text: text(letter),
});
