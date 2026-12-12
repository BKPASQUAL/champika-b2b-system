"use client";

// After a page change in a paginated list, bring the top of that list back
// into view. On phones the page buttons sit at the very bottom, so without
// this the new page opened with the user still looking at the buttons.

import { useEffect, useRef } from "react";

const TOP_BAR_OFFSET = 72; // sticky app header height + a little air

/** Scroll the list (card) that contains `from` so its top is visible. */
export function scrollListIntoView(from: Element | null) {
  if (!from) return;
  const listTop =
    (from.closest("[data-slot='card']") as HTMLElement | null) ??
    (from.closest("[role='tabpanel'], section") as HTMLElement | null) ??
    from.parentElement?.parentElement ??
    null;
  if (!listTop) return;
  requestAnimationFrame(() => {
    // Only move when the list top is out of view (above the sticky top bar)
    if (listTop.getBoundingClientRect().top < TOP_BAR_OFFSET) {
      listTop.style.scrollMarginTop = `${TOP_BAR_OFFSET}px`;
      listTop.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}

// iOS Safari does not focus a tapped <button>, so remember the last tap target.
let lastTap: Element | null = null;
let listening = false;
function trackTaps() {
  if (listening || typeof document === "undefined") return;
  listening = true;
  document.addEventListener(
    "pointerdown",
    (e) => {
      lastTap = e.target instanceof Element ? e.target : null;
    },
    { capture: true, passive: true }
  );
}

/**
 * Call with the list's current page number. When it changes because the user
 * tapped a page button, the list scrolls back to its top.
 */
export function useScrollListOnPageChange(page: unknown) {
  const first = useRef(true);

  useEffect(() => {
    trackTaps();
  }, []);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // Only react to page buttons, not to typing in a search box (which also resets the page)
    const tapped = lastTap?.closest("button, a, [role='button']");
    if (!tapped) return;
    scrollListIntoView(tapped);
  }, [page]);
}
