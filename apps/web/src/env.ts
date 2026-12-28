/** Set when the site is built. Empty means online rooms are not available in this build. */
export const ONLINE_URL: string = import.meta.env.VITE_ONLINE_URL ?? '';

/** Accounts, friends, statistics, ratings and Ranked. The owner put them on hold on 28 December 2026: people play with a nickname, and nothing here may set this without the owner's word. */
export const MEMBERS: boolean = __MEMBERS__;
