"use client";

import { useEffect, useRef, type RefObject } from "react";

/** Read a JSON value saved for this browser tab (sessionStorage), or null. */
export function readSessionValue<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(`ss:${key}`);
    return raw !== null ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Save a JSON value for this browser tab (cleared when the tab closes). */
export function writeSessionValue(key: string, value: unknown) {
  try {
    window.sessionStorage.setItem(`ss:${key}`, JSON.stringify(value));
  } catch {
    // storage full / disabled: page still works, it just won't remember
  }
}

/** The element that actually scrolls the page: nearest scrollable ancestor, else the window. */
function scrollParent(el: HTMLElement | null): HTMLElement | Window {
  let node = el?.parentElement ?? null;
  while (node) {
    const oy = getComputedStyle(node).overflowY;
    if (oy === "auto" || oy === "scroll") return node;
    node = node.parentElement;
  }
  return window;
}

const getY = (t: HTMLElement | Window) => (t instanceof Window ? t.scrollY : t.scrollTop);

/**
 * Remembers the scroll position of a list page and restores it once the list has
 * loaded (`ready`), so Back lands on the same row. `anchorRef` is any element inside
 * the page; the dashboard layouts scroll an inner panel, not the window.
 */
export function useSessionScroll(
  key: string,
  ready: boolean,
  anchorRef: RefObject<HTMLElement | null>
) {
  const storageKey = `ss:${key}:scroll`;
  const restored = useRef(false);

  useEffect(() => {
    if (!ready) return;
    const target = scrollParent(anchorRef.current);

    if (!restored.current) {
      restored.current = true;
      const y = Number(window.sessionStorage.getItem(storageKey) || 0);
      if (y > 0) {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => target.scrollTo({ top: y }))
        );
      }
    }

    const save = () => {
      try {
        window.sessionStorage.setItem(storageKey, String(getY(target)));
      } catch {}
    };
    target.addEventListener("scroll", save, { passive: true });
    return () => target.removeEventListener("scroll", save);
  }, [storageKey, ready, anchorRef]);
}
