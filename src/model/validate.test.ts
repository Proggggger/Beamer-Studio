import { describe, expect, it } from 'vitest';
import { createEmptyDeck } from './defaults';
import type { Block, Deck } from './types';
import { parseDeck } from './validate';

function flatTwoColumnDeck(body: Block[]): Deck {
  const deck = createEmptyDeck();
  deck.slides[1] = { ...deck.slides[1], layout: 'two-column', body };
  return JSON.parse(JSON.stringify(deck)) as Deck;
}

describe('parseDeck block colors', () => {
  function deckWithColors(colors: unknown): unknown {
    const raw = JSON.parse(JSON.stringify(createEmptyDeck())) as {
      slides: Array<{ body: unknown[] }>;
    };
    raw.slides[1].body = [
      { id: 'b1', type: 'block', tone: 'alert', title: 'T', body: [], colors },
    ];
    return raw;
  }

  it('normalizes valid hex channels and drops invalid ones', () => {
    const parsed = parseDeck(
      deckWithColors({ titleBg: '#ABC', titleFg: 'nope', bodyFg: '#112233' }),
    );
    const block = parsed?.slides[1].body[0];
    if (block?.type !== 'block') throw new Error('expected block');
    expect(block.colors).toEqual({ titleBg: '#aabbcc', bodyFg: '#112233' });
  });

  it('omits the override object when no channel is valid', () => {
    const parsed = parseDeck(deckWithColors({ titleBg: 'red', bodyFg: '#12345' }));
    const block = parsed?.slides[1].body[0];
    if (block?.type !== 'block') throw new Error('expected block');
    expect(block.colors).toBeUndefined();
  });
});

describe('parseDeck document settings', () => {
  function legacy(theme: unknown, extra: Record<string, unknown> = {}): unknown {
    const raw = JSON.parse(JSON.stringify(createEmptyDeck())) as Record<string, unknown>;
    delete raw.document;
    raw.theme = { ...(raw.theme as object), ...(theme as object) };
    return { ...raw, ...extra };
  }

  it('fills document settings on decks saved before XeLaTeX support', () => {
    const parsed = parseDeck(legacy({ fontFamily: 'sans' }));
    expect(parsed?.document).toEqual({
      mainLanguage: 'english',
      otherLanguages: [],
      fontSize: 11,
      scriptFont: 'auto',
    });
  });

  it('maps the legacy font family values onto the font catalog', () => {
    expect(parseDeck(legacy({ fontFamily: 'serif' }))?.theme.fontFamily).toBe('latin-modern-roman');
    expect(parseDeck(legacy({ fontFamily: 'sans' }))?.theme.fontFamily).toBe('latin-modern-sans');
    expect(parseDeck(legacy({ fontFamily: 'tex-gyre-pagella' }))?.theme.fontFamily).toBe(
      'tex-gyre-pagella',
    );
  });

  it('keeps the custom font id and sanitizes the family name', () => {
    const parsed = parseDeck(
      legacy({ fontFamily: 'custom', customFont: 'Bahnschrift}\\lets{x}{' }),
    );
    expect(parsed?.theme.fontFamily).toBe('custom');
    expect(parsed?.theme.customFont).toBe('Bahnschrift lets x');
  });

  it('dedupes additional languages, drops the main one and rejects unknown ids', () => {
    const parsed = parseDeck(
      legacy(
        {},
        {
          document: {
            mainLanguage: 'russian',
            otherLanguages: ['english', 'english', 'russian', 'klingon', 'greek'],
            fontSize: 14,
          },
        },
      ),
    );
    expect(parsed?.document).toEqual({
      mainLanguage: 'russian',
      otherLanguages: ['english', 'greek'],
      fontSize: 14,
      scriptFont: 'auto',
    });
  });

  it('falls back to 11pt for an unsupported font size', () => {
    const parsed = parseDeck(legacy({}, { document: { fontSize: 13 } }));
    expect(parsed?.document.fontSize).toBe(11);
  });

  it('accepts only catalog font ids or auto for the script font', () => {
    expect(
      parseDeck(legacy({}, { document: { scriptFont: 'segoe-ui' } }))?.document.scriptFont,
    ).toBe('segoe-ui');
    expect(parseDeck(legacy({}, { document: { scriptFont: 'custom' } }))?.document.scriptFont).toBe(
      'auto',
    );
    expect(parseDeck(legacy({}, { document: { scriptFont: 'nonsense' } }))?.document.scriptFont).toBe(
      'auto',
    );
  });
});

describe('parseDeck backgrounds', () => {
  function withBackgrounds(backgrounds: unknown): unknown {
    const raw = JSON.parse(JSON.stringify(createEmptyDeck())) as Record<string, unknown>;
    raw.theme = { ...(raw.theme as object), backgrounds };
    return raw;
  }

  const src = 'data:image/png;base64,AAAA';

  it('fills empty slots for decks saved before backgrounds existed', () => {
    expect(parseDeck(createEmptyDeck())?.theme.backgrounds).toEqual({
      all: [],
      title: [],
      section: [],
    });
    expect(parseDeck(createEmptyDeck())?.theme.foregrounds).toEqual({
      all: [],
      title: [],
      section: [],
    });
  });

  it('migrates a legacy single image into a one-layer stack', () => {
    const parsed = parseDeck(
      withBackgrounds({
        all: {
          src,
          name: ' hero.png ',
          opacity: 240,
          scale: 2,
          mode: 'stretch',
          position: 'bottom-right',
        },
      }),
    );
    expect(parsed?.theme.backgrounds.all).toEqual([
      {
        id: 'bg-all-0',
        src,
        name: 'hero.png',
        opacity: 100,
        scale: 5,
        mode: 'stretch',
        position: 'bottom-right',
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
      },
    ]);
    expect(parsed?.theme.backgrounds.title).toEqual([]);
  });

  it('keeps layer order and clamps offsets', () => {
    const parsed = parseDeck(
      withBackgrounds({
        all: [
          { id: 'back', src, name: 'backdrop.png', offsetX: 80, offsetY: -80 },
          { src, name: 'logo.png', offsetX: 12.6, offsetY: -4.4 },
        ],
      }),
    );
    const layers = parsed?.theme.backgrounds.all ?? [];
    expect(layers.map((layer) => layer.name)).toEqual(['backdrop.png', 'logo.png']);
    expect(layers[0]).toMatchObject({ id: 'back', offsetX: 50, offsetY: -50 });
    expect(layers[1]).toMatchObject({ id: 'bg-all-1', offsetX: 13, offsetY: -4 });
  });

  it('falls back to defaults for unknown enums and scrubs the name', () => {
    const parsed = parseDeck(
      withBackgrounds({
        section: { src, name: 'bad\\name{}', opacity: -4, mode: 'zoom', position: 'middle' },
      }),
    );
    expect(parsed?.theme.backgrounds.section).toEqual([
      {
        id: 'bg-section-0',
        src,
        name: 'badname',
        opacity: 0,
        scale: 100,
        mode: 'scale',
        position: 'center',
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
      },
    ]);
  });

  it('drops slots without an embedded image', () => {
    const parsed = parseDeck(
      withBackgrounds({
        all: { src: 'https://example.com/bg.png', name: 'remote' },
        title: { src: '', name: 'empty' },
      }),
    );
    expect(parsed?.theme.backgrounds.all).toEqual([]);
    expect(parsed?.theme.backgrounds.title).toEqual([]);
  });
});

describe('parseDeck foregrounds', () => {
  function withForegrounds(foregrounds: unknown): unknown {
    const raw = JSON.parse(JSON.stringify(createEmptyDeck())) as Record<string, unknown>;
    raw.theme = { ...(raw.theme as object), foregrounds };
    return raw;
  }

  const src = 'data:image/png;base64,BBBB';

  it('fills empty foreground slots when the theme has no stack', () => {
    expect(parseDeck(withForegrounds(undefined))?.theme.foregrounds).toEqual({
      all: [],
      title: [],
      section: [],
    });
  });

  it('migrates a legacy single foreground image and prefixes its id', () => {
    const parsed = parseDeck(withForegrounds({ all: { src, name: 'seal.png', rotation: 45 } }));
    expect(parsed?.theme.foregrounds.all).toEqual([
      {
        id: 'fg-all-0',
        src,
        name: 'seal.png',
        opacity: 100,
        scale: 100,
        mode: 'scale',
        position: 'center',
        offsetX: 0,
        offsetY: 0,
        rotation: 45,
      },
    ]);
    expect(parsed?.theme.foregrounds.section).toEqual([]);
  });

  it('clamps rotation to -180..180 and rounds to whole degrees', () => {
    const parsed = parseDeck(
      withForegrounds({
        title: [
          { src, name: 'a.png', rotation: 240 },
          { src, name: 'b.png', rotation: -181.4 },
          { src, name: 'c.png', rotation: 12.6 },
        ],
      }),
    );
    const layers = parsed?.theme.foregrounds.title ?? [];
    expect(layers.map((layer) => layer.rotation)).toEqual([180, -180, 13]);
    expect(layers.map((layer) => layer.id)).toEqual(['fg-title-0', 'fg-title-1', 'fg-title-2']);
  });

  it('ignores foregrounds that are not embedded data URLs', () => {
    const parsed = parseDeck(
      withForegrounds({ section: [{ src: 'https://example.com/logo.png', name: 'remote' }] }),
    );
    expect(parsed?.theme.foregrounds.section).toEqual([]);
  });
});

describe('parseDeck slide images', () => {
  const src = 'data:image/png;base64,CCCC';

  function withSlideImages(images: unknown): unknown {
    const raw = JSON.parse(JSON.stringify(createEmptyDeck())) as {
      slides: Array<{ images?: unknown }>;
    };
    raw.slides[1].images = images;
    return raw;
  }

  it('fills an empty stack for decks saved before slide images existed', () => {
    expect(parseDeck(createEmptyDeck())?.slides[1].images).toEqual([]);
  });

  it('prefixes generated ids with fs and clamps the layer settings', () => {
    const parsed = parseDeck(
      withSlideImages([{ src, name: 'stamp.png', rotation: 200, opacity: -3 }]),
    );
    expect(parsed?.slides[1].images).toEqual([
      {
        id: 'fs-slide-0',
        src,
        name: 'stamp.png',
        opacity: 0,
        scale: 100,
        mode: 'scale',
        position: 'center',
        offsetX: 0,
        offsetY: 0,
        rotation: 180,
      },
    ]);
  });

  it('drops slide images that are not embedded data URLs', () => {
    const parsed = parseDeck(
      withSlideImages([{ src: 'https://example.com/stamp.png', name: 'remote' }]),
    );
    expect(parsed?.slides[1].images).toEqual([]);
  });
});

describe('parseDeck two-column migration', () => {
  it('moves a flat two-column body into a columns container split in half', () => {
    const parsed = parseDeck(
      flatTwoColumnDeck([
        { id: 'p1', type: 'paragraph', text: 'A' },
        { id: 'p2', type: 'paragraph', text: 'B' },
        { id: 'p3', type: 'paragraph', text: 'C' },
      ]),
    );
    expect(parsed).not.toBeNull();
    const body = parsed?.slides[1].body ?? [];
    expect(body).toHaveLength(1);
    const columns = body[0];
    expect(columns.type).toBe('columns');
    if (columns.type !== 'columns') throw new Error('expected columns');
    expect(columns.left.map((block) => block.id)).toEqual(['p1', 'p2']);
    expect(columns.right.map((block) => block.id)).toEqual(['p3']);
  });

  it('leaves an existing columns container alone on later loads', () => {
    const once = parseDeck(
      flatTwoColumnDeck([
        { id: 'p1', type: 'paragraph', text: 'A' },
        { id: 'p2', type: 'paragraph', text: 'B' },
      ]),
    );
    const twice = parseDeck(JSON.parse(JSON.stringify(once)));
    const body = twice?.slides[1].body ?? [];
    expect(body).toHaveLength(1);
    expect(body[0].type).toBe('columns');
    expect(body[0].id).toBe(once?.slides[1].body[0].id);
  });
});

describe('parseDeck tikz', () => {
  it('keeps a tikz block and clamps its drawing', () => {
    const raw = JSON.parse(JSON.stringify(createEmptyDeck())) as {
      slides: Array<{ body: unknown[] }>;
    };
    raw.slides[1].body = [
      {
        id: 'tz1',
        type: 'tikz',
        name: 'Plot',
        widthPct: 250,
        drawing: {
          width: 5,
          height: 500,
          shapes: [
            { id: 'r1', kind: 'rect', x: 0, y: 0, x2: 10, y2: 10, stroke: '#FF0000' },
            { id: 'bad', kind: 'spiral', x: 0, y: 0 },
            { id: 'p1', kind: 'path', x: 0, y: 0, points: [{ x: 0, y: 0 }] },
          ],
        },
      },
    ];
    const block = parseDeck(raw)?.slides[1].body[0];
    if (block?.type !== 'tikz') throw new Error('expected tikz block');
    expect(block.name).toBe('Plot');
    expect(block.widthPct).toBe(100);
    expect(block.drawing.width).toBe(10);
    expect(block.drawing.height).toBe(400);
    expect(block.drawing.shapes).toHaveLength(1);
    expect(block.drawing.shapes[0].stroke).toBe('#ff0000');
  });

  it('accepts tikz layers without a source and rejects blank image layers', () => {
    const raw = JSON.parse(JSON.stringify(createEmptyDeck())) as {
      slides: Array<{ images: unknown[] }>;
    };
    raw.slides[1].images = [
      { id: 'v1', kind: 'tikz', name: 'Vector', drawing: { width: 160, height: 90, shapes: [] } },
      { id: 'i1', name: 'broken.png' },
    ];
    const images = parseDeck(raw)?.slides[1].images ?? [];
    expect(images).toHaveLength(1);
    expect(images[0].kind).toBe('tikz');
    expect(images[0].src).toBe('');
    expect(images[0].drawing).toEqual({ width: 160, height: 90, shapes: [], code: undefined });
  });

  it('keeps labels, corner radius and opacity on tikz shapes', () => {
    const raw = JSON.parse(JSON.stringify(createEmptyDeck())) as {
      slides: Array<{ body: unknown[] }>;
    };
    raw.slides[1].body = [
      {
        id: 'tz2',
        type: 'tikz',
        name: 'Labeled',
        drawing: {
          width: 80,
          height: 50,
          shapes: [
            {
              id: 'r1',
              kind: 'rect',
              x: 0,
              y: 0,
              x2: 20,
              y2: 10,
              text: 'Flow',
              fontSize: 99,
              textColor: '#FF0000',
              textOpacity: 250,
              cornerRadius: 99,
              strokeOpacity: -5,
              fillOpacity: 42,
            },
          ],
        },
      },
    ];
    const block = parseDeck(raw)?.slides[1].body[0];
    if (block?.type !== 'tikz') throw new Error('expected tikz block');
    expect(block.drawing.shapes[0]).toMatchObject({
      kind: 'rect',
      text: 'Flow',
      fontSize: 40,
      textColor: '#ff0000',
      cornerRadius: 20,
      strokeOpacity: 0,
      fillOpacity: 42,
    });
    expect(block.drawing.shapes[0].textOpacity).toBeUndefined();
  });

  it('keeps valid shape fonts and drops unknown ones', () => {
    const raw = JSON.parse(JSON.stringify(createEmptyDeck())) as {
      slides: Array<{ body: unknown[] }>;
    };
    raw.slides[1].body = [
      {
        id: 'tz3',
        type: 'tikz',
        name: 'Fonts',
        drawing: {
          width: 80,
          height: 50,
          shapes: [
            { id: 't1', kind: 'text', x: 10, y: 10, text: 'Odd', font: { family: 'tex-gyre-termes' } },
            {
              id: 't2',
              kind: 'text',
              x: 20,
              y: 10,
              text: 'Custom',
              font: { family: 'custom', custom: '  Bahnschrift  ' },
            },
            { id: 't3', kind: 'text', x: 30, y: 10, text: 'Bad', font: { family: 'no-such-face' } },
          ],
        },
      },
    ];
    const block = parseDeck(raw)?.slides[1].body[0];
    if (block?.type !== 'tikz') throw new Error('expected tikz block');
    const shapes = block.drawing.shapes;
    expect(shapes[0].font).toEqual({ family: 'tex-gyre-termes' });
    expect(shapes[1].font).toEqual({ family: 'custom', custom: 'Bahnschrift' });
    expect(shapes[2].font).toBeUndefined();
  });
});

describe('parseDeck code blocks and font overrides', () => {
  it('normalizes code metadata and keeps valid slide/block fonts', () => {
    const raw = JSON.parse(JSON.stringify(createEmptyDeck())) as {
      slides: Array<{
        font?: unknown;
        body: unknown[];
      }>;
    };
    raw.slides[1].font = { family: 'tex-gyre-pagella' };
    raw.slides[1].body = [
      {
        id: 'p',
        type: 'paragraph',
        text: 'x',
        font: { family: 'custom', custom: 'Bad} tricky {' },
      },
      {
        id: 'b',
        type: 'code',
        lang: 'ts',
        text: 'let x = 1',
        caption: 'Demo',
        lineNumbers: true,
        font: { family: 'nonsense' },
      },
    ];
    const slide = parseDeck(raw)?.slides[1];
    if (!slide) throw new Error('expected slide');
    expect(slide.font).toEqual({ family: 'tex-gyre-pagella' });
    expect(slide.body[0].font).toEqual({ family: 'custom', custom: 'Bad tricky' });
    expect(slide.body[1]).toMatchObject({
      type: 'code',
      lang: 'typescript',
      caption: 'Demo',
      lineNumbers: true,
    });
    expect(slide.body[1].font).toBeUndefined();
  });

  it('falls back to plain text for unknown or missing code languages', () => {
    const raw = JSON.parse(JSON.stringify(createEmptyDeck())) as {
      slides: Array<{ body: unknown[] }>;
    };
    raw.slides[1].body = [
      { id: 'a', type: 'code', lang: 'klingon', text: '' },
      { id: 'b', type: 'code', text: '' },
    ];
    const body = parseDeck(raw)?.slides[1].body ?? [];
    expect(body[0]).toMatchObject({ type: 'code', lang: 'text' });
    expect(body[1]).toMatchObject({ type: 'code', lang: 'text' });
  });
});

describe('parseDeck tables', () => {
  function tableDeck(table: Record<string, unknown>): unknown {
    const raw = JSON.parse(JSON.stringify(createEmptyDeck())) as {
      slides: Array<{ body: unknown[] }>;
    };
    raw.slides[1].body = [{ id: 't', type: 'table', ...table }];
    return raw;
  }

  function firstTable(raw: unknown): Extract<Block, { type: 'table' }> {
    const block = parseDeck(raw)?.slides[1].body[0];
    if (block?.type !== 'table') throw new Error('expected table');
    return block;
  }

  it('pads ragged rows and alignments to one rectangular shape', () => {
    const table = firstTable(
      tableDeck({
        rows: [['a'], ['b', 'c', 'd']],
        align: ['center'],
      }),
    );
    expect(table.align).toEqual(['center', 'left', 'left']);
    expect(table.rows).toEqual([
      ['a', '', ''],
      ['b', 'c', 'd'],
    ]);
  });

  it('defaults to a header and no borders', () => {
    const table = firstTable(tableDeck({ rows: [['only']] }));
    expect(table.header).toBe(true);
    expect(table.bordered).toBe(false);
    expect(table.rows).toEqual([['only']]);
    expect(table.align).toEqual(['left']);
  });

  it('normalizes multi-line cells and caps the grid size', () => {
    const rows = Array.from({ length: 60 }, () => Array.from({ length: 14 }, () => 'x'));
    rows[0][0] = 'two\nlines';
    const table = firstTable(tableDeck({ rows, align: [] }));
    expect(table.rows).toHaveLength(40);
    expect(table.rows[0]).toHaveLength(12);
    expect(table.rows[0][0]).toBe('two lines');
  });

  it('drops unknown alignments and keeps flags only when requested', () => {
    const table = firstTable(
      tableDeck({
        rows: [['a', 'b']],
        align: ['right', 'sideways'],
        header: false,
        bordered: true,
        caption: 'Summary',
      }),
    );
    expect(table.align).toEqual(['right', 'left']);
    expect(table.header).toBe(false);
    expect(table.bordered).toBe(true);
    expect(table.caption).toBe('Summary');
  });
});
