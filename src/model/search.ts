import type { Block, Deck } from './types';

/** Which kind of text a match sits in. */
export type SearchField =
  | 'title'
  | 'subtitle'
  | 'paragraph'
  | 'item'
  | 'block-title'
  | 'caption'
  | 'table-cell'
  | 'code'
  | 'math';

export interface SearchMatch {
  slideId: string;
  slideIndex: number;
  blockId: string | null;
  field: SearchField;
  itemId?: string;
  row?: number;
  col?: number;
  /** Character offset of this occurrence inside the field text. */
  start: number;
  /** Human label, e.g. "Slide 2 · Quantum intro · List item". */
  label: string;
  /** Short window of the field text around the match, newlines flattened. */
  snippet: string;
  /** Offset of the match inside {@link snippet}. */
  hit: number;
  /** Length of the match inside {@link snippet}. */
  hitLength: number;
}

export interface SearchOptions {
  caseSensitive?: boolean;
}

interface SlotRef {
  blockId: string | null;
  field: SearchField;
  itemId?: string;
  row?: number;
  col?: number;
}

const FIELD_LABELS: Record<SearchField, string> = {
  title: 'Title',
  subtitle: 'Subtitle',
  paragraph: 'Paragraph',
  item: 'List item',
  'block-title': 'Block title',
  caption: 'Caption',
  'table-cell': 'Table cell',
  code: 'Code',
  math: 'Formula',
};

const SNIPPET_WINDOW = 32;

function makeMatcher(needle: string, caseSensitive: boolean): RegExp | null {
  if (!needle) return null;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escaped, caseSensitive ? 'g' : 'gi');
}

function makeSnippet(text: string, start: number, length: number) {
  const flat = text.replace(/\s*\n\s*/g, ' ');
  // Flattening newlines can shift offsets, so rebuild the window from the
  // flattened string around the match rather than from the original offsets.
  const prefixLength = text.slice(0, start).replace(/\s*\n\s*/g, ' ').length;
  const hitLength = text.slice(start, start + length).replace(/\s*\n\s*/g, ' ').length;
  const from = Math.max(0, prefixLength - SNIPPET_WINDOW);
  const to = Math.min(flat.length, prefixLength + hitLength + SNIPPET_WINDOW);
  return {
    snippet: `${from > 0 ? '…' : ''}${flat.slice(from, to)}${to < flat.length ? '…' : ''}`,
    hit: prefixLength - from + (from > 0 ? 1 : 0),
    hitLength,
  };
}

function forEachSlot(blocks: Block[], visit: (ref: SlotRef, text: string) => void): void {
  for (const block of blocks) {
    switch (block.type) {
      case 'paragraph':
        visit({ blockId: block.id, field: 'paragraph' }, block.text);
        break;
      case 'list':
        for (const item of block.items) {
          visit({ blockId: block.id, field: 'item', itemId: item.id }, item.text);
        }
        break;
      case 'block':
        visit({ blockId: block.id, field: 'block-title' }, block.title);
        forEachSlot(block.body, visit);
        break;
      case 'columns':
        forEachSlot(block.left, visit);
        forEachSlot(block.right, visit);
        break;
      case 'image':
        if (block.caption !== undefined) {
          visit({ blockId: block.id, field: 'caption' }, block.caption);
        }
        break;
      case 'math':
        visit({ blockId: block.id, field: 'math' }, block.tex);
        break;
      case 'code':
        visit({ blockId: block.id, field: 'code' }, block.text);
        if (block.caption !== undefined) {
          visit({ blockId: block.id, field: 'caption' }, block.caption);
        }
        break;
      case 'table':
        block.rows.forEach((row, r) =>
          row.forEach((cell, c) =>
            visit({ blockId: block.id, field: 'table-cell', row: r, col: c }, cell),
          ),
        );
        if (block.caption !== undefined) {
          visit({ blockId: block.id, field: 'caption' }, block.caption);
        }
        break;
      case 'tikz':
        if (block.caption !== undefined) {
          visit({ blockId: block.id, field: 'caption' }, block.caption);
        }
        break;
      case 'toc':
        break;
    }
  }
}

function mapSlots(blocks: Block[], rewrite: (ref: SlotRef, text: string) => string): Block[] {
  return blocks.map((block): Block => {
    switch (block.type) {
      case 'paragraph':
        return { ...block, text: rewrite({ blockId: block.id, field: 'paragraph' }, block.text) };
      case 'list':
        return {
          ...block,
          items: block.items.map((item) => ({
            ...item,
            text: rewrite({ blockId: block.id, field: 'item', itemId: item.id }, item.text),
          })),
        };
      case 'block':
        return {
          ...block,
          title: rewrite({ blockId: block.id, field: 'block-title' }, block.title),
          body: mapSlots(block.body, rewrite),
        };
      case 'columns':
        return {
          ...block,
          left: mapSlots(block.left, rewrite),
          right: mapSlots(block.right, rewrite),
        };
      case 'image':
        return block.caption === undefined
          ? block
          : { ...block, caption: rewrite({ blockId: block.id, field: 'caption' }, block.caption) };
      case 'math':
        return { ...block, tex: rewrite({ blockId: block.id, field: 'math' }, block.tex) };
      case 'code': {
        const next: Block = {
          ...block,
          text: rewrite({ blockId: block.id, field: 'code' }, block.text),
        };
        return next.caption === undefined
          ? next
          : { ...next, caption: rewrite({ blockId: block.id, field: 'caption' }, next.caption) };
      }
      case 'table': {
        const next: Block = {
          ...block,
          rows: block.rows.map((row, r) =>
            row.map((cell, c) =>
              rewrite({ blockId: block.id, field: 'table-cell', row: r, col: c }, cell),
            ),
          ),
        };
        return next.caption === undefined
          ? next
          : { ...next, caption: rewrite({ blockId: block.id, field: 'caption' }, next.caption) };
      }
      case 'tikz':
        return block.caption === undefined
          ? block
          : { ...block, caption: rewrite({ blockId: block.id, field: 'caption' }, block.caption) };
      case 'toc':
        return block;
    }
  });
}

function sameSlot(ref: SlotRef, match: SearchMatch): boolean {
  return (
    ref.blockId === match.blockId &&
    ref.field === match.field &&
    ref.itemId === match.itemId &&
    ref.row === match.row &&
    ref.col === match.col
  );
}

/** All occurrences of `needle` in the deck's user text, in document order. */
export function findMatches(
  deck: Deck,
  needle: string,
  options: SearchOptions = {},
): SearchMatch[] {
  const matcher = makeMatcher(needle, options.caseSensitive ?? false);
  if (!matcher) return [];
  const matches: SearchMatch[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    const prefix = `Slide ${slideIndex + 1}${slide.title ? ` · ${slide.title}` : ''}`;
    const scan = (ref: SlotRef, text: string) => {
      if (!text) return;
      matcher.lastIndex = 0;
      let hit = matcher.exec(text);
      while (hit) {
        const window = makeSnippet(text, hit.index, hit[0].length);
        matches.push({
          slideId: slide.id,
          slideIndex,
          blockId: ref.blockId,
          field: ref.field,
          itemId: ref.itemId,
          row: ref.row,
          col: ref.col,
          start: hit.index,
          label: `${prefix} · ${FIELD_LABELS[ref.field]}`,
          ...window,
        });
        if (hit[0].length === 0) matcher.lastIndex += 1;
        hit = matcher.exec(text);
      }
    };
    if (slide.title) scan({ blockId: null, field: 'title' }, slide.title);
    if (slide.subtitle) scan({ blockId: null, field: 'subtitle' }, slide.subtitle);
    forEachSlot(slide.body, scan);
  });
  return matches;
}

/** Replaces every occurrence of `needle`; returns the same deck when there is nothing to do. */
export function replaceAll(
  deck: Deck,
  needle: string,
  replacement: string,
  options: SearchOptions = {},
): Deck {
  const matcher = makeMatcher(needle, options.caseSensitive ?? false);
  if (!matcher) return deck;
  let changed = false;
  const rewriteAll = (text: string) => {
    if (!text || text.search(matcher) < 0) return text;
    changed = true;
    return text.replace(matcher, () => replacement);
  };
  const slides = deck.slides.map((slide) => ({
    ...slide,
    title: rewriteAll(slide.title),
    subtitle: slide.subtitle === undefined ? slide.subtitle : rewriteAll(slide.subtitle),
    body: mapSlots(slide.body, (_ref, text) => rewriteAll(text)),
  }));
  return changed ? { ...deck, slides } : deck;
}

/** Replaces the single occurrence described by `match`; a stale match leaves the deck untouched. */
export function replaceOne(
  deck: Deck,
  match: SearchMatch,
  needle: string,
  replacement: string,
  options: SearchOptions = {},
): Deck {
  const length = needle.length;
  if (!length) return deck;
  const caseSensitive = options.caseSensitive ?? false;
  let done = false;
  const rewrite = (ref: SlotRef, text: string) => {
    if (done || !sameSlot(ref, match) || match.start + length > text.length) return text;
    const found = text.slice(match.start, match.start + length);
    const equal = caseSensitive ? found === needle : found.toLowerCase() === needle.toLowerCase();
    if (!equal) return text;
    done = true;
    return text.slice(0, match.start) + replacement + text.slice(match.start + length);
  };
  const slides = deck.slides.map((slide) => {
    if (slide.id !== match.slideId) return slide;
    return {
      ...slide,
      title: match.field === 'title' ? rewrite({ blockId: null, field: 'title' }, slide.title) : slide.title,
      subtitle:
        match.field === 'subtitle' && slide.subtitle !== undefined
          ? rewrite({ blockId: null, field: 'subtitle' }, slide.subtitle)
          : slide.subtitle,
      body: mapSlots(slide.body, rewrite),
    };
  });
  return done ? { ...deck, slides } : deck;
}
