import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { Names } from "./cards";

const PIECES = /(\*\*[^*\n]+\*\*|\[{0,2}(?:person|run|schedule)-[0-9a-f]{10}\]{0,2})/;
const CODE = /(?:person|run|schedule)-[0-9a-f]{10}/;

/** Words, with real names where the model only had references. */
const inline = (text: string, names: Names): ReactNode[] =>
  text.split(PIECES).map((piece, index) => {
    if (index % 2 === 0) return <Fragment key={index}>{piece}</Fragment>;
    const code = CODE.exec(piece)?.[0];
    if (!code) {
      return (
        <strong key={index} className="font-semibold">
          {piece.slice(2, -2)}
        </strong>
      );
    }
    const known = Object.hasOwn(names, code) ? names[code] : undefined;
    return known ? (
      <Link
        key={index}
        href={known.href}
        className="font-medium underline decoration-input/60 underline-offset-4 hover:decoration-current"
      >
        {known.name}
      </Link>
    ) : (
      <Fragment key={index}>a record you cannot see</Fragment>
    );
  });

const ITEM = /^\s*(?:[-*•]|\d+[.)])\s+/;

/**
 * What a model or the application wrote. Only paragraphs, lists, bold and names are understood;
 * everything else, HTML included, is shown as the plain text it is.
 */
export function Written({
  children,
  names,
  streaming = false,
}: {
  children: string;
  names: Names;
  streaming?: boolean;
}) {
  // A reference that is still arriving would show as brackets for a moment.
  const text = streaming ? children.replace(/\[{1,2}[^\]]*\]?$/, "") : children;
  const blocks = text
    .split(/\n{2,}/)
    .map((block) => block.split("\n").filter((line) => line.trim() !== ""))
    .filter((lines) => lines.length > 0);
  return (
    <div className="max-w-2xl space-y-3 leading-relaxed">
      {blocks.map((lines, index) => {
        const from = lines.findIndex((line) => ITEM.test(line));
        const words = from === -1 ? lines : lines.slice(0, from);
        const items = from === -1 ? [] : lines.slice(from);
        const List = items[0] && /^\s*\d/.test(items[0]) ? "ol" : "ul";
        return (
          <Fragment key={index}>
            {words.length > 0 ? (
              <p className="whitespace-pre-line">{inline(words.join("\n"), names)}</p>
            ) : null}
            {items.length > 0 ? (
              <List className={`space-y-1.5 pl-5 ${List === "ol" ? "list-decimal" : "list-disc"}`}>
                {items.map((line, at) => (
                  <li key={at} className="marker:text-muted-foreground">
                    {inline(line.replace(ITEM, ""), names)}
                  </li>
                ))}
              </List>
            ) : null}
          </Fragment>
        );
      })}
    </div>
  );
}
