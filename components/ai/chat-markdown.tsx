"use client";

import React from "react";

interface ChatMarkdownProps {
  readonly content: string;
}

type MarkdownBlock =
  | { type: "heading"; text: string }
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
          className="px-1 py-0.5 rounded bg-bg-surface border border-border font-mono text-[11px] text-primary"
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

    const paragraphLines: string[] = [];
    while (
      idx < lines.length &&
      lines[idx].trim().length > 0 &&
      !isHeadingLine(lines[idx]) &&
      !isUnorderedItem(lines[idx]) &&
      !isOrderedItem(lines[idx]) &&
      !isTableStart(lines, idx)
    ) {
      paragraphLines.push(lines[idx]);
      idx += 1;
    }
    blocks.push({ type: "paragraph", lines: paragraphLines });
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
    <div className="space-y-2 text-xs leading-relaxed break-words">
      {blocks.map((block, blockIdx) => {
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
          return (
            <div
              key={`tbl-${blockIdx}`}
              className="overflow-x-auto rounded-md border border-border bg-bg-surface"
            >
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-border bg-bg-muted">
                    {block.headers.map((header, hIdx) => (
                      <th key={`th-${hIdx}`} className="px-2 py-1.5 font-semibold text-text-primary">
                        {renderInlineMarkdown(header)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr key={`tr-${rIdx}`} className="border-b last:border-b-0 border-border-subtle">
                      {row.map((cell, cIdx) => (
                        <td key={`td-${cIdx}`} className="px-2 py-1 text-text-secondary">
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
