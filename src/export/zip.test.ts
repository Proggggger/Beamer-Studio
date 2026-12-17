import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { createEmptyDeck } from '../model/defaults';
import type { Deck } from '../model/types';
import { toLatex } from './toLatex';
import { buildZip } from './zip';

const PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function imageDeck(): Deck {
  const empty = createEmptyDeck();
  return {
    ...empty,
    slides: [
      {
        id: 's1',
        kind: 'frame',
        title: 'Images',
        layout: 'normal',
        images: [],
        body: [
          { id: 'b1', type: 'image', src: PIXEL, name: 'chart.png', widthPct: 50 },
          { id: 'b2', type: 'image', src: PIXEL, name: 'chart.png', widthPct: 50 },
          {
            id: 'b3',
            type: 'block',
            tone: 'normal',
            title: 'Nested',
            body: [{ id: 'b4', type: 'image', src: PIXEL, name: 'nested.jpg', widthPct: 30 }],
          },
        ],
      },
    ],
  };
}

describe('buildZip', () => {
  it('bundles main.tex and every referenced image', async () => {
    const deck = imageDeck();
    const zip = await JSZip.loadAsync(await buildZip(deck));
    expect(Object.keys(zip.files).sort()).toEqual([
      'chart-2.png',
      'chart.png',
      'main.tex',
      'nested.jpg',
    ]);
    expect(zip.file('chart.png')).toBeTruthy();
  });

  it('stores the generated source as main.tex', async () => {
    const deck = imageDeck();
    const zip = await JSZip.loadAsync(await buildZip(deck));
    const tex = await zip.file('main.tex')!.async('string');
    expect(tex).toBe(toLatex(deck));
    expect(tex).toContain('\\includegraphics');
  });

  it('keeps image bytes intact', async () => {
    const zip = await JSZip.loadAsync(await buildZip(imageDeck()));
    const bytes = await zip.file('nested.jpg')!.async('uint8array');
    expect(bytes.byteLength).toBeGreaterThan(0);
    expect(bytes[0]).toBe(0x89);
  });

  it('contains only main.tex for a deck without images', async () => {
    const zip = await JSZip.loadAsync(await buildZip(createEmptyDeck()));
    expect(Object.keys(zip.files)).toEqual(['main.tex']);
  });
});
