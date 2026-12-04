const net = require('node:net');
function isLocalUrl(value) {
  try {
    const u = new URL(value);
    if (!['http:', 'https:'].includes(u.protocol)) return false;
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
    const kind = net.isIP(host);
    if (kind === 6) return host === '::1' || /^f[cd]/.test(host) || /^fe[89ab]/.test(host);
    if (kind !== 4) return false;
    const [a,b] = host.split('.').map(Number);
    return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
  } catch { return false; }
}
function assertOnline(offline, url) {
  if (offline && (!url || !isLocalUrl(url))) throw Error('Mode hors ligne : les services Internet sont désactivés. Les ressources locales restent accessibles.');
}
function searchUrl(query, engine = 'google') {
  const q = encodeURIComponent(String(query).trim());
  const base = engine === 'duckduckgo' ? 'https://duckduckgo.com/?q=' : engine === 'bing' ? 'https://www.bing.com/search?q=' : 'https://www.google.com/search?q=';
  return base + q;
}
function normalizeAddress(input, engine = 'google') {
  const s = String(input).trim();
  if (!s) throw Error('Saisissez une adresse ou une recherche.');
  if (s.includes('://')) return new URL(s).href;
  const localHost = /^(localhost|(?:\d{1,3}\.){3}\d{1,3}|\[[\da-f:]+\])(?::\d+)?(?:[/?#]|$)/i.test(s);
  if (localHost) return new URL('http://' + s).href;
  if (!/\s/.test(s) && /^[^/]+\.[^/]+/.test(s)) return new URL('https://' + s).href;
  return searchUrl(s, engine);
}
module.exports = { isLocalUrl, assertOnline, searchUrl, normalizeAddress };
