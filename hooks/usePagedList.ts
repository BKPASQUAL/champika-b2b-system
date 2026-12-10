"use client";

import { useEffect, useMemo, useState } from "react";

/**
 * Client-side paging for an in-memory list.
 * Goes back to page 1 whenever the list itself changes (new search/filter).
 */
export function usePagedList<T>(items: T[], initialPageSize = 10) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialPageSize);

  useEffect(() => {
    setPage(1);
  }, [items]);

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);

  const pageItems = useMemo(
    () => items.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [items, currentPage, pageSize]
  );

  const setPageSize = (size: number) => {
    setPageSizeState(size);
    setPage(1);
  };

  return { page: currentPage, setPage, pageSize, setPageSize, totalPages, total, pageItems };
}
