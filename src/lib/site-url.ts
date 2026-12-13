const configured = process.env.SITE_URL?.trim();

export const siteUrl = (() => {
  if (!configured) return undefined;
  const parsed = new URL(configured);
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error('SITE_URL must be a public http(s) URL without credentials.');
  }
  return new URL('/', parsed);
})();
