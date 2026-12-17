import { useEffect, useMemo, useRef, useState } from 'react';
import { findMatches, type SearchMatch } from '../model/search';
import { useDeckStore } from '../model/store';

export function FindDialog() {
  const open = useDeckStore((state) => state.showFind);
  const deck = useDeckStore((state) => state.deck);
  const setShowFind = useDeckStore((state) => state.setShowFind);
  const selectSlide = useDeckStore((state) => state.selectSlide);
  const selectBlock = useDeckStore((state) => state.selectBlock);
  const replaceAllText = useDeckStore((state) => state.replaceAllText);
  const replaceTextMatch = useDeckStore((state) => state.replaceTextMatch);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const queryRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(
    () => findMatches(deck, query, { caseSensitive }),
    [deck, query, caseSensitive],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowFind(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setShowFind]);

  useEffect(() => {
    if (open) queryRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const options = { caseSensitive };
  const jumpTo = (match: SearchMatch) => {
    selectSlide(match.slideId);
    selectBlock(match.blockId);
  };

  return (
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setShowFind(false);
      }}
    >
      <div className="modal find-modal" role="dialog" aria-modal="true" aria-label="Find and replace">
        <header className="modal-head">
          <div>
            <h2>Find & replace</h2>
            <p className="muted small">
              Searches slide titles, text, lists, block titles, captions, tables, code and
              formulas. TikZ drawing labels are not searched.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn close-btn"
            onClick={() => setShowFind(false)}
            aria-label="Close"
          >
            ✕
          </button>
        </header>
        <div className="find-controls">
          <input
            ref={queryRef}
            type="text"
            placeholder="Find"
            aria-label="Find"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            spellCheck={false}
          />
          <input
            type="text"
            placeholder="Replace with"
            aria-label="Replace with"
            value={replacement}
            onChange={(event) => setReplacement(event.target.value)}
            spellCheck={false}
          />
          <label className="check-row find-check">
            <input
              type="checkbox"
              checked={caseSensitive}
              onChange={(event) => setCaseSensitive(event.target.checked)}
            />
            Match case
          </label>
          <span className="find-count muted small">
            {query
              ? matches.length === 0
                ? 'No matches'
                : matches.length === 1
                  ? '1 match'
                  : `${matches.length} matches`
              : 'Type to search'}
          </span>
          <button
            type="button"
            className="btn"
            disabled={matches.length === 0}
            onClick={() => replaceAllText(query, replacement, options)}
          >
            Replace all
          </button>
        </div>
        <div className="find-results">
          {matches.map((match) => (
            <div
              key={`${match.slideId}-${match.blockId ?? 'slide'}-${match.field}-${match.itemId ?? ''}-${match.row ?? ''}-${match.col ?? ''}-${match.start}`}
              className="find-row"
            >
              <button
                type="button"
                className="find-jump"
                title="Go to this match"
                onClick={() => jumpTo(match)}
              >
                <span className="find-label">{match.label}</span>
                <span className="find-snippet">
                  {match.snippet.slice(0, match.hit)}
                  <mark>{match.snippet.slice(match.hit, match.hit + match.hitLength)}</mark>
                  {match.snippet.slice(match.hit + match.hitLength)}
                </span>
              </button>
              <button
                type="button"
                className="btn btn-tiny"
                title="Replace this occurrence"
                onClick={() => replaceTextMatch(match, query, replacement, options)}
              >
                Replace
              </button>
            </div>
          ))}
          {query && matches.length === 0 ? (
            <p className="find-empty muted small">Nothing matches “{query}”.</p>
          ) : null}
          {!query ? <p className="find-empty muted small">Start typing to search the deck.</p> : null}
        </div>
        <footer className="modal-foot muted small">
          {matches.length > 0 ? (
            <>
              Click a match to jump to its slide. Each replace is one undo step (Ctrl+Z).
            </>
          ) : (
            <>Find and replace runs across every slide of the presentation.</>
          )}
        </footer>
      </div>
    </div>
  );
}
