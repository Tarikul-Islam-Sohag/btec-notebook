import { useEffect, useRef } from 'react';

interface BackEntry {
  id: number;
  onBack: () => void;
}

const overlayStack: BackEntry[] = [];
let tabPopHandler: (() => boolean) | null = null;
let nextId = 1;
let listenerAttached = false;
let suppressNextPop = 0;

function ensureListener() {
  if (listenerAttached || typeof window === 'undefined') return;
  listenerAttached = true;
  window.addEventListener('popstate', () => {
    if (suppressNextPop > 0) {
      suppressNextPop--;
      return;
    }
    // 1. Always close topmost overlay/modal/subject/PDF viewer first
    const top = overlayStack.pop();
    if (top) {
      top.onBack();
      return;
    }
    // 2. Otherwise let App.tsx step back to previous tab (or Home)
    if (tabPopHandler) {
      tabPopHandler();
    }
  });
}

export function registerTabBackListener(handler: () => boolean): () => void {
  ensureListener();
  tabPopHandler = handler;
  return () => {
    if (tabPopHandler === handler) tabPopHandler = null;
  };
}

export function pushTabHistoryEntry(tab: string): void {
  if (typeof window === 'undefined') return;
  ensureListener();
  try {
    window.history.pushState({ __btecTab: tab }, '');
  } catch {
    // ignore restricted history environments
  }
}

export function resetToHomeHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    window.history.replaceState({ __btecTab: 'home' }, '');
  } catch {
    // ignore
  }
}

function pushOverlayEntry(onBack: () => void): BackEntry {
  ensureListener();
  const entry: BackEntry = { id: nextId++, onBack };
  overlayStack.push(entry);
  try {
    window.history.pushState({ ...(window.history.state || {}), __btecBackId: entry.id }, '');
  } catch {
    // ignore
  }
  return entry;
}

function removeOverlayEntry(entry: BackEntry) {
  const idx = overlayStack.indexOf(entry);
  if (idx === -1) return;
  const isTop = idx === overlayStack.length - 1;
  overlayStack.splice(idx, 1);
  // Only pop if our own history entry is literally on top (prevents async back() races on nested unmounts)
  if (isTop && typeof window !== 'undefined' && window.history.state?.__btecBackId === entry.id) {
    suppressNextPop++;
    try {
      window.history.replaceState({ ...(window.history.state || {}), __btecBackId: undefined }, '');
      suppressNextPop = Math.max(0, suppressNextPop - 1);
    } catch {
      suppressNextPop = Math.max(0, suppressNextPop - 1);
    }
  }
}

/**
 * Intercepts browser/mobile hardware Back button & swipe gestures when `active` is true.
 * LIFO stack ensures nested overlays close in exact reverse order instead of exiting the app/website.
 */
export function useBackHandler(active: boolean, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const entry = pushOverlayEntry(() => onBackRef.current());
    return () => removeOverlayEntry(entry);
  }, [active]);
}
