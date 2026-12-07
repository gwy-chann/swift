"use client";

import React from "react";

interface ChatMarkdownProps {
  readonly content: string;
}

type MarkdownBlock =
  | { type: "heading"; text: string }
  | { type: "hr" }
  | { type: "unordered-list"; items: string[] }
  | { type: "ordered-list"; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "paragraph"; lines: string[] };

const INLINE_TOKEN_REGEX = /(\*\*[^*]+\*\*|`[^`]+`)/g;

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(INLINE_TOKEN_REGEX);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={`b-${idx}`} className="font-semibold text-text-primary">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={`c-${idx}`}
          className="inline-block max-w-full px-1 py-0.5 rounded bg-bg-surface border border-border font-mono text-[11px] text-primary break-all align-baseline"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`t-${idx}`}>{part}</React.Fragment>;
  });
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  return /^\|?[\s:-]+\|[\s|:-]*$/.test(line.trim());
}

function isUnorderedItem(line: string): boolean {
  return /^\s*[-*•]\s+/.test(line);
}

function isOrderedItem(line: string): boolean {
  return /^\s*\d+\.\s+/.test(line);
}

function isHeadingLine(line: string): boolean {
  return /^#{1,4}\s+/.test(line.trim());
}

function isHorizontalRule(line: string): boolean {
  return /^([-*_])\1{2,}\s*$/.test(line.trim());
}

function isTableStart(lines: string[], index: number): boolean {
  if (index + 1 >= lines.length) return false;
  return lines[index].includes("|") && isTableSeparator(lines[index + 1]);
}

function consumeTable(lines: string[], startIndex: number): { block: MarkdownBlock; nextIndex: number } {
  const headers = splitTableCells(lines[startIndex]);
  const rows: string[][] = [];
  let idx = startIndex + 2;

  while (idx < lines.length && lines[idx].trim().includes("|")) {
    rows.push(splitTableCells(lines[idx]));
    idx += 1;
  }

  return { block: { type: "table", headers, rows }, nextIndex: idx };
}

function consumeList(
  lines: string[],
  startIndex: number,
  ordered: boolean
): { block: MarkdownBlock; nextIndex: number } {
  const items: string[] = [];
  let idx = startIndex;
  const matcher = ordered ? isOrderedItem : isUnorderedItem;
  const stripRegex = ordered ? /^\s*\d+\.\s+/ : /^\s*[-*•]\s+/;

  while (idx < lines.length && matcher(lines[idx])) {
    items.push(lines[idx].replace(stripRegex, "").trim());
    idx += 1;
  }

  return {
    block: ordered
      ? { type: "ordered-list", items }
      : { type: "unordered-list", items },
    nextIndex: idx,
  };
}

function isBlockBoundary(lines: string[], idx: number): boolean {
  const line = lines[idx];
  return (
    line.trim().length === 0 ||
    isHorizontalRule(line) ||
    isHeadingLine(line) ||
    isUnorderedItem(line) ||
    isOrderedItem(line) ||
    isTableStart(lines, idx)
  );
}

function consumeParagraph(
  lines: string[],
  startIndex: number
): { block: MarkdownBlock; nextIndex: number } {
  const paragraphLines: string[] = [];
  let idx = startIndex;

  while (idx < lines.length && !isBlockBoundary(lines, idx)) {
    paragraphLines.push(lines[idx]);
    idx += 1;
  }

  return { block: { type: "paragraph", lines: paragraphLines }, nextIndex: idx };
}

function parseMarkdownBlocks(content: string): MarkdownBlock[] {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx];
    const trimmed = line.trim();

    if (!trimmed) {
      idx += 1;
      continue;
    }

    if (isHorizontalRule(line)) {
      blocks.push({ type: "hr" });
      idx += 1;
      continue;
    }

    if (isHeadingLine(line)) {
      blocks.push({ type: "heading", text: trimmed.replace(/^#{1,4}\s+/, "") });
      idx += 1;
      continue;
    }

    if (isTableStart(lines, idx)) {
      const { block, nextIndex } = consumeTable(lines, idx);
      blocks.push(block);
      idx = nextIndex;
      continue;
    }

    if (isUnorderedItem(line)) {
      const { block, nextIndex } = consumeList(lines, idx, false);
      blocks.push(block);
      idx = nextIndex;
      continue;
    }

    if (isOrderedItem(line)) {
      const { block, nextIndex } = consumeList(lines, idx, true);
      blocks.push(block);
      idx = nextIndex;
      continue;
    }

    const { block, nextIndex } = consumeParagraph(lines, idx);
    blocks.push(block);
    idx = nextIndex;
  }

  return blocks;
}

/**
 * Lightweight, XSS-safe Markdown renderer for SWIFT AI Assistant messages.
 * Renders React nodes directly (never dangerouslySetInnerHTML).
 */
export function ChatMarkdown({ content }: ChatMarkdownProps) {
  const blocks = parseMarkdownBlocks(content);

  return (
    <div className="min-w-0 max-w-full overflow-x-hidden space-y-2.5 text-[13px] leading-relaxed wrap-break-word">
      {blocks.map((block, blockIdx) => {
        if (block.type === "hr") {
          return <hr key={`hr-${blockIdx}`} className="border-border-subtle my-1.5" />;
        }

        if (block.type === "heading") {
          return (
            <p key={`h-${blockIdx}`} className="font-semibold text-text-primary">
              {renderInlineMarkdown(block.text)}
            </p>
          );
        }

        if (block.type === "unordered-list") {
          return (
            <ul key={`ul-${blockIdx}`} className="list-disc pl-4 space-y-1">
              {block.items.map((item, itemIdx) => (
                <li key={`uli-${itemIdx}`}>{renderInlineMarkdown(item)}</li>
              ))}
            </ul>
          );
        }

        if (block.type === "ordered-list") {
          return (
            <ol key={`ol-${blockIdx}`} className="list-decimal pl-4 space-y-1">
              {block.items.map((item, itemIdx) => (
                <li key={`oli-${itemIdx}`}>{renderInlineMarkdown(item)}</li>
              ))}
            </ol>
          );
        }

        if (block.type === "table") {
          // Render 3+ column tables as stacked key-value cards so narrow chat bubbles never scroll horizontally
          if (block.headers.length >= 3) {
            return (
              <div key={`tbl-${blockIdx}`} className="space-y-2">
                {block.rows.map((row, rIdx) => (
                  <div
                    key={`card-${rIdx}`}
                    className="rounded-md border border-border bg-bg-surface px-2.5 py-2 space-y-1 text-[11px]"
                  >
                    {block.headers.map((header, cIdx) => {
                      const cell = row[cIdx] ?? "";
                      if (!cell) return null;
                      return (
                        <div
                          key={`kv-${cIdx}`}
                          className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 border-b last:border-b-0 border-border-subtle/60 pb-1 last:pb-0"
                        >
                          <span className="font-semibold text-text-primary shrink-0">
                            {renderInlineMarkdown(header)}:
                          </span>
                          <span className="text-text-secondary text-right min-w-0 wrap-break-word">
                            {renderInlineMarkdown(cell)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            );
          }

          return (
            <div
              key={`tbl-${blockIdx}`}
              className="overflow-hidden rounded-md border border-border bg-bg-surface"
            >
              <table className="w-full table-fixed text-left border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-border bg-bg-muted">
                    {block.headers.map((header, hIdx) => (
                      <th key={`th-${hIdx}`} className="px-2 py-1.5 font-semibold text-text-primary wrap-break-word">
                        {renderInlineMarkdown(header)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr key={`tr-${rIdx}`} className="border-b last:border-b-0 border-border-subtle">
                      {row.map((cell, cIdx) => (
                        <td key={`td-${cIdx}`} className="px-2 py-1 text-text-secondary wrap-break-word">
                          {renderInlineMarkdown(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return (
          <p key={`p-${blockIdx}`} className="whitespace-pre-wrap">
            {block.lines.map((line, lIdx) => (
              <React.Fragment key={`pl-${lIdx}`}>
                {lIdx > 0 && <br />}
                {renderInlineMarkdown(line)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
