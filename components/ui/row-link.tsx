"use client";

import Link from "next/link";
import type React from "react";

/**
 * Click handler for a clickable list row / card. Opens `href` unless the click was on
 * the row's own controls (checkbox, buttons, links, inputs) or the user is selecting text.
 * Ctrl / ⌘ + click opens a new tab.
 */
export function handleRowOpen(
  e: React.MouseEvent,
  href: string,
  navigate: (href: string) => void
) {
  const target = e.target as HTMLElement;
  if (target.closest("button, a, input, label, select, textarea, [role='checkbox'], [role='menuitem'], [role='combobox']")) return;
  if (window.getSelection()?.toString()) return;
  if (e.ctrlKey || e.metaKey) {
    window.open(href, "_blank");
    return;
  }
  navigate(href);
}

/** Classes for a clickable table row. */
export const clickableRowClass = "cursor-pointer hover:bg-blue-50/50";

/** Stop a cell (e.g. the checkbox cell) from opening the row. */
export const stopRowClick = (e: React.MouseEvent) => e.stopPropagation();

/** Customer name that opens the customer profile (Back returns to the list). */
export function CustomerLink({
  href,
  name,
  className,
}: {
  href?: string | null;
  name: React.ReactNode;
  className?: string;
}) {
  if (!href) return <div className={className}>{name}</div>;
  return (
    <Link
      href={href}
      className={`${className ?? ""} block w-fit hover:text-blue-700 hover:underline underline-offset-2`}
      title="Open customer profile"
    >
      {name}
    </Link>
  );
}
