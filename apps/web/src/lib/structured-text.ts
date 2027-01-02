import type { HackathonPrizeItemDto } from "@iot-club/shared";
import {
  Award,
  Briefcase,
  Gift,
  Handshake,
  Sparkles,
  Trophy,
  type LucideIcon,
} from "lucide-react";

export type StructuredTextBlock =
  | { type: "paragraph"; text: string }
  | { type: "unordered-list"; items: string[] }
  | { type: "ordered-list"; items: string[] };

export interface StructuredTextSection {
  heading: string | null;
  blocks: StructuredTextBlock[];
}

export type PrizeIconKey =
  | "briefcase"
  | "handshake"
  | "trophy"
  | "award"
  | "gift"
  | "sparkles";

export interface NormalizedPrizeItem {
  title: string;
  description: string;
  iconKey: PrizeIconKey;
}

export const PRIZE_ICON_MAP: Record<PrizeIconKey, LucideIcon> = {
  briefcase: Briefcase,
  handshake: Handshake,
  trophy: Trophy,
  award: Award,
  gift: Gift,
  sparkles: Sparkles,
};

const HEADING_RE = /^[A-Za-z0-9][A-Za-z0-9\s&/()-]{1,40}:$/;
const UNORDERED_ITEM_RE = /^(?:[-*•])\s+(.+)$/;
const ORDERED_ITEM_RE = /^\d+\.\s+(.+)$/;
const LEADING_BULLET_RE = /^(?:[-*•]\s+)/;
const COLON_PAIR_RE = /^(.+?):\s+(.+)$/;
const DASH_PAIR_RE = /^(?:[-*•]\s+)?(.+?)\s+[—–-]\s+(.+)$/;

function normalizeText(raw: string): string {
  return raw.replace(/\r\n?/g, "\n").trim();
}

function parseSectionBlocks(lines: string[]): StructuredTextBlock[] {
  const blocks: StructuredTextBlock[] = [];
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
 * Parses any multiline admin text (such as a problem-statement brief) into
 * structured sections with optional headings, paragraphs, and ordered/unordered lists.
 */
export function parseStructuredSections(raw: string): StructuredTextSection[] {
  const normalized = normalizeText(raw);
  if (!normalized) return [];

  const lines = normalized.split("\n");
  const sections: StructuredTextSection[] = [];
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

function matchPrizeIconKey(title: string): PrizeIconKey {
  const lower = title.toLowerCase();
  if (/(career|internship|job|placement)/.test(lower)) return "briefcase";
  if (/(industrial|industry|exposure|network|mentor|connect)/.test(lower)) {
    return "handshake";
  }
  if (/(cash|prize|reward|win|pool|trophy)/.test(lower)) return "trophy";
  if (/(certificate|cert|participation)/.test(lower)) return "award";
  if (/(swag|goodie|kit|merch)/.test(lower)) return "gift";
  return "sparkles";
}

function parseSinglePrizeLine(line: string): NormalizedPrizeItem {
  const colonMatch = COLON_PAIR_RE.exec(line);
  if (colonMatch?.[1] && colonMatch[2]) {
    const title = colonMatch[1].replace(LEADING_BULLET_RE, "").trim();
    return {
      title,
      description: colonMatch[2].trim(),
      iconKey: matchPrizeIconKey(title),
    };
  }

  const dashMatch = DASH_PAIR_RE.exec(line);
  if (dashMatch?.[1] && dashMatch[2]) {
    const title = dashMatch[1].trim();
    return {
      title,
      description: dashMatch[2].trim(),
      iconKey: matchPrizeIconKey(title),
    };
  }

  const title = line.replace(LEADING_BULLET_RE, "").trim();
  return {
    title,
    description: "",
    iconKey: matchPrizeIconKey(title),
  };
}

/**
 * Normalizes hackathon prizes (structured array or multiline/delimited text)
 * into display-ready items with keyword-mapped Lucide icon keys.
 */
export function normalizePrizeItems(
  rawPrizes: string | HackathonPrizeItemDto[] | null | undefined,
): NormalizedPrizeItem[] {
  if (!rawPrizes) return [];

  if (Array.isArray(rawPrizes)) {
    return rawPrizes
      .map((item) => {
        const title = item.place.trim();
        const description = item.reward.trim();
        if (!title && !description) return null;
        return {
          title: title || description,
          description: title ? description : "",
          iconKey: matchPrizeIconKey(title || description),
        };
      })
      .filter((item): item is NormalizedPrizeItem => item !== null);
  }

  const normalized = normalizeText(rawPrizes);
  if (!normalized) return [];

  const blocks = normalized
    .split(/\n\s*\n+/)
    .map((block) =>
      block
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .filter((lines) => lines.length > 0);

  const items: NormalizedPrizeItem[] = [];

  for (const lines of blocks) {
    if (lines.length === 1) {
      const onlyLine = lines[0];
      if (onlyLine) items.push(parseSinglePrizeLine(onlyLine));
      continue;
    }

    const everyLineStructured = lines.every(
      (line) => COLON_PAIR_RE.test(line) || DASH_PAIR_RE.test(line),
    );
    if (everyLineStructured) {
      for (const line of lines) {
        items.push(parseSinglePrizeLine(line));
      }
      continue;
    }

    const firstLine = lines[0];
    if (firstLine) {
      const title = firstLine.replace(LEADING_BULLET_RE, "").trim();
      const description = lines.slice(1).join(" ").trim();
      items.push({
        title,
        description,
        iconKey: matchPrizeIconKey(title),
      });
    }
  }

  return items;
}
