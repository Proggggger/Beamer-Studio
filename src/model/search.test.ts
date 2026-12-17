import { describe, expect, it } from 'vitest';
import { createEmptyDeck } from './defaults';
import { findMatches, replaceAll, replaceOne } from './search';
import type { Deck, Slide } from './types';

function frame(id: string, patch: Partial<Slide>): Slide {
  return {
    id,
    kind: 'frame',
    title: '',
    layout: 'normal',
    images: [],
    body: [],
    ...patch,
  };
}

function deck(slides: Slide[]): Deck {
  return { ...createEmptyDeck(), slides };
}

function contentDeck(): Deck {
  return deck([
    frame('s1', {
      title: 'Quantum intro',
      subtitle: 'Quantum basics',
      body: [
        { id: 'p1', type: 'paragraph', text: 'Quantum mechanics covers waves.' },
        {
          id: 'l1',
          type: 'list',
          ordered: false,
          items: [
            { id: 'i1', text: 'Quantum states', depth: 0 },
            { id: 'i2', text: 'Operators', depth: 0 },
          ],
        },
        {
          id: 'b1',
          type: 'block',
          tone: 'normal',
          title: 'Quantum block',
          body: [{ id: 'p2', type: 'paragraph', text: 'Inner quantum text' }],
        },
        {
          id: 'c1',
          type: 'columns',
          left: [{ id: 'p3', type: 'paragraph', text: 'Left quantum' }],
          right: [{ id: 'p4', type: 'paragraph', text: 'Right side' }],
        },
        {
          id: 't1',
          type: 'table',
          rows: [
            ['Cell A', 'Quantum cell'],
            ['x', 'y'],
          ],
          align: ['left', 'left'],
          header: false,
          caption: 'Quantum table',
        },
        {
          id: 'cd1',
          type: 'code',
          lang: 'text',
          text: 'code quantum code',
          caption: 'code quantum cap',
        },
        { id: 'm1', type: 'math', tex: 'x^2 + quantum' },
        {
          id: 'k1',
          type: 'tikz',
          name: 'draw',
          widthPct: 50,
          caption: 'tikz quantum cap',
          drawing: {
            width: 10,
            height: 10,
            shapes: [{ id: 'sh1', kind: 'text', x: 1, y: 1, text: 'quantum shape' }],
          },
        },
      ],
    }),
    frame('s2', {
      title: 'Second slide',
      body: [{ id: 'p5', type: 'paragraph', text: 'A quantum of solace.' }],
    }),
  ]);
}

describe('findMatches', () => {
  it('finds matches in every searched field, in document order', () => {
    const matches = findMatches(contentDeck(), 'quantum');
    expect(matches.map((match) => match.field)).toEqual([
      'title',
      'subtitle',
      'paragraph',
      'item',
      'block-title',
      'paragraph',
      'paragraph',
      'table-cell',
      'caption',
      'code',
      'caption',
      'math',
      'caption',
      'paragraph',
    ]);
    expect(matches[0].label).toBe('Slide 1 · Quantum intro · Title');
    expect(matches.at(-1)?.slideId).toBe('s2');
    expect(matches.at(-1)?.label).toBe('Slide 2 · Second slide · Paragraph');
  });

  it('does not search TikZ drawing text', () => {
    const matches = findMatches(contentDeck(), 'shape');
    expect(matches).toHaveLength(0);
  });

  it('is case-insensitive by default and exact with caseSensitive', () => {
    expect(findMatches(contentDeck(), 'quantum')).toHaveLength(14);
    expect(findMatches(contentDeck(), 'Quantum', { caseSensitive: true })).toHaveLength(7);
    expect(findMatches(contentDeck(), 'quantum', { caseSensitive: true })).toHaveLength(7);
  });

  it('finds several occurrences inside one field with offsets and snippets', () => {
    const one = deck([
      frame('s1', { body: [{ id: 'p1', type: 'paragraph', text: 'ab ab ab' }] }),
    ]);
    const matches = findMatches(one, 'ab');
    expect(matches.map((match) => match.start)).toEqual([0, 3, 6]);
    const first = matches[0];
    expect(first.snippet.slice(first.hit, first.hit + first.hitLength)).toBe('ab');
    expect(first.hitLength).toBe(2);
  });

  it('returns nothing for an empty needle', () => {
    expect(findMatches(contentDeck(), '')).toHaveLength(0);
  });

  it('treats regex characters literally', () => {
    const one = deck([frame('s1', { body: [{ id: 'p1', type: 'paragraph', text: 'a.b axb' }] })]);
    const matches = findMatches(one, 'a.b');
    expect(matches).toHaveLength(1);
    expect(matches[0].start).toBe(0);
  });
});

describe('replaceAll', () => {
  it('replaces everywhere including nested blocks and table cells', () => {
    const next = replaceAll(contentDeck(), 'quantum', 'classical');
    expect(next.slides[0].title).toBe('classical intro');
    expect(next.slides[0].subtitle).toBe('classical basics');
    const text = JSON.stringify(next.slides[0].body);
    expect(text).toContain('classical mechanics covers waves.');
    expect(text).toContain('classical states');
    expect(text).toContain('classical block');
    expect(text).toContain('Inner classical text');
    expect(text).toContain('Left classical');
    expect(text).toContain('classical cell');
    expect(text).toContain('tikz classical cap');
    expect(text).toContain('x^2 + classical');
    expect(text).toContain('quantum shape');
  });

  it('keeps case when replacing case-insensitively one pattern at a time', () => {
    const next = replaceAll(contentDeck(), 'Quantum', 'CLASSICAL', { caseSensitive: true });
    expect(next.slides[0].title).toBe('CLASSICAL intro');
    expect(next.slides[0].subtitle).toBe('CLASSICAL basics');
  });

  it('returns the same deck when nothing matches', () => {
    const source = contentDeck();
    expect(replaceAll(source, 'no-such-text', 'x')).toBe(source);
    expect(replaceAll(source, '', 'x')).toBe(source);
  });
});

describe('replaceOne', () => {
  it('replaces only the targeted occurrence', () => {
    const source = contentDeck();
    const matches = findMatches(source, 'quantum');
    const target = matches.find((match) => match.field === 'item');
    expect(target).toBeDefined();
    const next = replaceOne(source, target!, 'quantum', 'classical');
    expect(next).not.toBe(source);
    expect(next.slides[0].title).toBe('Quantum intro');
    const body = JSON.stringify(next.slides[0].body);
    expect(body).toContain('classical states');
    expect(body).toContain('Quantum mechanics');
    expect(body).toContain('Inner quantum text');
  });

  it('replaces inside slide titles', () => {
    const source = contentDeck();
    const target = findMatches(source, 'quantum')[0];
    const next = replaceOne(source, target, 'quantum', 'classical');
    expect(next.slides[0].title).toBe('classical intro');
    expect(next.slides[0].subtitle).toBe('Quantum basics');
  });

  it('leaves the deck untouched when the match is stale', () => {
    const source = contentDeck();
    const [target] = findMatches(source, 'quantum');
    const stale = { ...target, start: target.start + 40 };
    expect(replaceOne(source, stale, 'quantum', 'x')).toBe(source);
    expect(replaceOne(source, target, '', 'x')).toBe(source);
  });
});
