import { useEffect, type RefObject } from 'react';

const FOCUSABLE = 'a[href], button:not(:disabled)';

/**
 * Mientras `open`: el foco entra en el contenedor, Tab no sale de él y Escape lo cierra.
 * Al cerrar, el foco vuelve a donde estaba.
 */
export function useModalFocus(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  initialRef: RefObject<HTMLElement | null>,
  onEscape: () => void,
) {
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    initialRef.current?.focus();
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, [open, initialRef]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onEscape();
      if (event.key !== 'Tab') return;
      const items = Array.from(
        containerRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [],
      );
      const index = items.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey ? index - 1 : index + 1;
      if (index === -1 || next < 0 || next >= items.length) {
        event.preventDefault();
        items.at(event.shiftKey ? -1 : 0)?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, containerRef, onEscape]);
}
