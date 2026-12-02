const fs = require('node:fs/promises');
const path = require('node:path');

const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff': 'font/woff'
};
const roots = new Set(['assets', 'ui', 'engine', 'pet']);
const policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";

function localFiles(root) {
  return async function serve(request) {
    try {
      const url = new URL(request.url);
      if (url.protocol !== 'habitat:' || url.host !== 'studio' || request.method !== 'GET') return new Response(null, { status: 403 });
      const parts = decodeURIComponent(url.pathname).split('/').slice(1);
      if (!roots.has(parts[0]) || parts.some(part => !part || /[\\:\x00]/u.test(part) || part === '.' || part === '..')) return new Response(null, { status: 404 });
      const target = path.resolve(root, ...parts);
      const extension = path.extname(target).toLowerCase();
      if (!Object.hasOwn(mime, extension)) return new Response(null, { status: 404 });
      const realFile = await fs.realpath(target);
      const relative = path.relative(path.join(root, parts[0]), realFile);
      if (relative.startsWith('..') || path.isAbsolute(relative)) return new Response(null, { status: 404 });
      return new Response(await fs.readFile(realFile), { headers: {
        'Content-Type': mime[extension], 'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff'
      } });
    } catch {
      return new Response(null, { status: 404 });
    }
  };
}

module.exports = { localFiles };
