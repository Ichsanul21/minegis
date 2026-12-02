import { useEffect } from 'react';

const BLOCKED_KEYS = new Set(['u', 's', 'p']);
const BLOCKED_SHIFT_KEYS = new Set(['i', 'j', 'c', 'k']);

function isEditable(target: EventTarget | null): boolean {
  return target instanceof Element
    && Boolean(target.closest('input, textarea, [contenteditable="true"]'));
}

/**
 * Deterrent only. Browser menus, extensions, and remote debugging still work.
 * Copy/paste shortcuts are intentionally not blocked.
 */
export function AppGuards() {
  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      if (isEditable(event.target)) return;
      event.preventDefault();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const modifier = event.ctrlKey || event.metaKey;
      const blocked = event.key === 'F12'
        || (modifier && event.shiftKey && BLOCKED_SHIFT_KEYS.has(key))
        || (modifier && BLOCKED_KEYS.has(key));
      if (!blocked) return;
      event.preventDefault();
      event.stopPropagation();
    };

    document.addEventListener('contextmenu', onContextMenu, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('contextmenu', onContextMenu, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);

  return null;
}
