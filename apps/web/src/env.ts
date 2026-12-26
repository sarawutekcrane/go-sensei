/** The preview build is served beside the real site, from the same origin, so everything it stores has its own names. */
export const PREVIEW = import.meta.env.VITE_PREVIEW === '1';
export const stored = (name: string) => (PREVIEW ? `preview-${name}` : name);

/** Set when the site is built. Empty means online rooms are not available in this build. */
export const ONLINE_URL: string = import.meta.env.VITE_ONLINE_URL ?? '';
