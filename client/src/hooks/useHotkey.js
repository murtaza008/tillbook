import { useEffect, useEffectEvent } from 'react';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const modKeyLabel = isMac ? '⌘' : 'Ctrl';

function matches(event, combo) {
  const parts = combo.toLowerCase().split('+');
  const key = parts.pop();
  const wantMod = parts.includes('mod');
  const wantShift = parts.includes('shift');
  const wantAlt = parts.includes('alt');
  const mod = isMac ? event.metaKey : event.ctrlKey;
  return (
    event.key.toLowerCase() === key &&
    mod === wantMod &&
    event.shiftKey === wantShift &&
    event.altKey === wantAlt
  );
}

/**
 * Global keyboard shortcut. combo examples: "mod+k", "f2", "escape", "shift+?".
 * `allowInInputs` lets function keys work while a text field has focus (POS search).
 */
export function useHotkey(combo, handler, { enabled = true, allowInInputs = false } = {}) {
  const onKey = useEffectEvent((event) => {
    if (!matches(event, combo)) return;
    const target = event.target;
    const typing =
      target instanceof HTMLElement &&
      (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
    if (typing && !allowInInputs && !combo.includes('mod')) return;
    handler(event);
  });

  useEffect(() => {
    if (!enabled) return undefined;
    const listener = (event) => onKey(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [enabled]);
}
