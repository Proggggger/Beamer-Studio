import { useRef, useState, type DragEvent } from 'react';

export type DropSide = 'before' | 'after';

export interface SlideDragProps {
  draggable: boolean;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDragLeave: (event: DragEvent<HTMLElement>) => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: (event: DragEvent<HTMLElement>) => void;
}

/**
 * HTML5 drag-and-drop reorder shared by the slide rail and the sorter grid.
 * `axis` decides which half of an item counts as "before" when hovering it.
 */
export function useSlideDrag(
  onReorder: (dragId: string, targetId: string, side: DropSide) => void,
  axis: 'x' | 'y' = 'y',
) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; side: DropSide } | null>(null);
  const draggingRef = useRef<string | null>(null);

  const sideOf = (event: DragEvent<HTMLElement>, element: HTMLElement): DropSide => {
    const rect = element.getBoundingClientRect();
    return axis === 'x'
      ? event.clientX < rect.left + rect.width / 2
        ? 'before'
        : 'after'
      : event.clientY < rect.top + rect.height / 2
        ? 'before'
        : 'after';
  };

  const propsFor = (id: string): SlideDragProps => ({
    draggable: true,
    onDragStart: (event) => {
      draggingRef.current = id;
      setDraggingId(id);
      setDrop(null);
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', id);
    },
    onDragOver: (event) => {
      const dragId = draggingRef.current;
      if (!dragId || dragId === id) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      const side = sideOf(event, event.currentTarget);
      setDrop((prev) => (prev && prev.id === id && prev.side === side ? prev : { id, side }));
    },
    onDragLeave: (event) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      setDrop((prev) => (prev && prev.id === id ? null : prev));
    },
    onDrop: (event) => {
      event.preventDefault();
      const dragId = draggingRef.current;
      const side = sideOf(event, event.currentTarget);
      draggingRef.current = null;
      setDraggingId(null);
      setDrop(null);
      if (dragId && dragId !== id) onReorder(dragId, id, side);
    },
    onDragEnd: () => {
      draggingRef.current = null;
      setDraggingId(null);
      setDrop(null);
    },
  });

  return { draggingId, drop, propsFor };
}
