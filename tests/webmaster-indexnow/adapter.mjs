// Stand-ins for the host project's server-only imports.
export const getSiteUrl = () => process.env.TEST_ORIGIN;
export const after = (callback) => globalThis.scheduleForTest(callback);
