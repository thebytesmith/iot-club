export type BriefBlock =
  | { type: "paragraph"; text: string }
  | { type: "unordered-list"; items: string[] }
  | { type: "ordered-list"; items: string[] };

export interface BriefSection {
  heading: string | null;
  blocks: BriefBlock[];
}

const HEADING_RE = /^[A-Za-z0-9][A-Za-z0-9\s&/()-]{1,40}:$/;
const UNORDERED_ITEM_RE = /^(?:[-*•])\s+(.+)$/;
const ORDERED_ITEM_RE = /^\d+\.\s+(.+)$/;

function parseSectionBlocks(lines: string[]): BriefBlock[] {
  const blocks: BriefBlock[] = [];
  let paragraphLines: string[] = [];
  let unorderedItems: string[] = [];
  let orderedItems: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push({ type: "paragraph", text: paragraphLines.join(" ") });
      paragraphLines = [];
    }
  };

  const flushUnordered = () => {
    if (unorderedItems.length > 0) {
      blocks.push({ type: "unordered-list", items: unorderedItems });
      unorderedItems = [];
    }
  };

  const flushOrdered = () => {
    if (orderedItems.length > 0) {
      blocks.push({ type: "ordered-list", items: orderedItems });
      orderedItems = [];
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushParagraph();
      flushUnordered();
      flushOrdered();
      continue;
    }

    const ulMatch = UNORDERED_ITEM_RE.exec(trimmed);
    if (ulMatch?.[1]) {
      flushParagraph();
      flushOrdered();
      unorderedItems.push(ulMatch[1].trim());
      continue;
    }

    const olMatch = ORDERED_ITEM_RE.exec(trimmed);
    if (olMatch?.[1]) {
      flushParagraph();
      flushUnordered();
      orderedItems.push(olMatch[1].trim());
      continue;
    }

    flushUnordered();
    flushOrdered();
    paragraphLines.push(trimmed);
  }

  flushParagraph();
  flushUnordered();
  flushOrdered();

  return blocks;
}

/**
 * Parses a raw problem-statement brief string into structured sections
 * (heading, constraint flag, paragraphs, and ordered/unordered lists).
 */
export function parseBriefSections(raw: string): BriefSection[] {
  const normalized = raw.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];

  const lines = normalized.split("\n");
  const sections: BriefSection[] = [];
  let currentHeading: string | null = null;
  let currentLines: string[] = [];

  const flushSection = () => {
    const blocks = parseSectionBlocks(currentLines);
    if (blocks.length > 0) {
      sections.push({
        heading: currentHeading,
        blocks,
      });
    }
    currentLines = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (HEADING_RE.test(trimmed)) {
      flushSection();
      currentHeading = trimmed.slice(0, -1).trim();
    } else {
      currentLines.push(line);
    }
  }

  flushSection();
  return sections;
}
