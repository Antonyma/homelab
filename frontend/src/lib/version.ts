/**
 * Single source of truth is package.json, injected at build time by
 * next.config.ts as NEXT_PUBLIC_APP_VERSION (never bundled as a whole).
 */
export function formatVersion(version?: string | null): string {
  const match = /^(\d+)\.(\d+)/.exec(String(version ?? "").trim());
  return match ? `v${match[1]}.${match[2]}` : "v0.0";
}

export const APP_VERSION = formatVersion(process.env.NEXT_PUBLIC_APP_VERSION);
