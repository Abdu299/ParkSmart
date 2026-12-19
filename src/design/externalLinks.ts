export const profileLinks = {
  privacy: 'https://smarkpark-phi.vercel.app/vilkar-og-personvern',
  support: 'https://smarkpark-phi.vercel.app/hjelp',
} as const;

const allowedHosts = new Set([
  'www.google.com', 'www.oslo.kommune.no', 'geodata.bymoslo.no',
  'parkreg-open.atlas.vegvesen.no', 'www.vegvesen.no', 'lovdata.no',
  'www.kartverket.no', 'oslobysykkel.no', 'www.oslobysykkel.no',
]);

export function isAllowedExternalLink(url: URL) {
  return url.protocol === 'https:' && (
    allowedHosts.has(url.hostname) ||
    url.href === profileLinks.privacy ||
    url.href === profileLinks.support
  );
}
