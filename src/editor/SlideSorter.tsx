import { useEffect, useMemo } from 'react';
import { slideDropIndex, useDeckStore } from '../model/store';
import { Inline } from '../render/inline';
import { ScaledSlide } from '../render/SlideCanvas';
import { resolveTheme } from '../themes/resolve';
import { useSlideDrag } from './useSlideDrag';

const THUMB_WIDTH = 224;

export function SlideSorter() {
  const open = useDeckStore((state) => state.showSorter);
  const deck = useDeckStore((state) => state.deck);
  const selectedSlideId = useDeckStore((state) => state.selectedSlideId);
  const setShowSorter = useDeckStore((state) => state.setShowSorter);
  const selectSlide = useDeckStore((state) => state.selectSlide);
  const moveSlideTo = useDeckStore((state) => state.moveSlideTo);
  const theme = useMemo(
    () => resolveTheme(deck.theme, deck.aspect, deck.document.fontSize),
    [deck.theme, deck.aspect, deck.document.fontSize],
  );
  const scale = THUMB_WIDTH / theme.page.w;

  const drag = useSlideDrag((dragId, targetId, side) => {
    const slides = useDeckStore.getState().deck.slides;
    const from = slides.findIndex((slide) => slide.id === dragId);
    const over = slides.findIndex((slide) => slide.id === targetId);
    if (from < 0 || over < 0) return;
    moveSlideTo(dragId, slideDropIndex(from, over, side));
  }, 'x');

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowSorter(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setShowSorter]);

  if (!open) return null;

  return (
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setShowSorter(false);
      }}
    >
      <div className="modal sorter-modal" role="dialog" aria-modal="true" aria-label="Slide sorter">
        <header className="modal-head">
          <div>
            <h2>Slide sorter</h2>
            <p className="muted small">
              Drag slides to reorder them, click one to jump to it. {deck.slides.length} slides.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn close-btn"
            onClick={() => setShowSorter(false)}
            aria-label="Close"
          >
            ✕
          </button>
        </header>
        <div className="sorter-grid">
          {deck.slides.map((slide, index) => {
            const selected = slide.id === selectedSlideId;
            return (
              <div
                key={slide.id}
                className={`sorter-item${selected ? ' is-selected' : ''}${
                  drag.draggingId === slide.id ? ' is-dragging' : ''
                }${
                  drag.drop?.id === slide.id
                    ? drag.drop.side === 'before'
                      ? ' is-drop-before'
                      : ' is-drop-after'
                    : ''
                }`}
                onClick={() => {
                  selectSlide(slide.id);
                  setShowSorter(false);
                }}
                {...drag.propsFor(slide.id)}
              >
                <div className="sorter-thumb">
                  <ScaledSlide
                    deck={deck}
                    slide={slide}
                    slideIndex={index}
                    theme={theme}
                    scale={scale}
                  />
                  <span className={`rail-kind kind-${slide.kind}`}>
                    {slide.kind === 'title' ? 'T' : slide.kind === 'section' ? 'S' : index + 1}
                  </span>
                </div>
                <div className="sorter-caption" title={slide.title || 'Untitled'}>
                  {index + 1}.{' '}
                  {slide.kind === 'title' ? (
                    'Title page'
                  ) : slide.kind === 'section' ? (
                    <>
                      Section · <Inline text={slide.title || 'Untitled'} />
                    </>
                  ) : (
                    <Inline text={slide.title || 'Untitled frame'} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
