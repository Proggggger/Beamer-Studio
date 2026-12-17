import JSZip from 'jszip';
import type { Deck } from '../model/types';
import { dataUrlToBlob, downloadBlob, slugify } from './download';
import { collectImages, toLatex } from './toLatex';

/**
 * Bundles the generated source with every referenced image as one archive:
 * `main.tex` sits next to its images, so `xelatex main.tex` compiles as-is.
 */
export async function buildZip(deck: Deck): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file('main.tex', toLatex(deck));
  for (const image of collectImages(deck)) {
    const bytes = await dataUrlToBlob(image.dataUrl).arrayBuffer();
    zip.file(image.name, bytes);
  }
  return zip.generateAsync({ type: 'arraybuffer' });
}

export async function downloadZip(deck: Deck): Promise<void> {
  const bytes = await buildZip(deck);
  downloadBlob(`${slugify(deck.meta.title)}.zip`, bytes, 'application/zip');
}
