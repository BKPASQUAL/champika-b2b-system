"use client";

import { installApiCache } from "@/lib/client-api-cache";

// Installed when this module loads in the browser — before any page's effects
// start fetching — so the very first list loads already go through the cache.
installApiCache();

/** Renders nothing; see lib/client-api-cache.ts. */
export function ApiCacheInstaller() {
  return null;
}
