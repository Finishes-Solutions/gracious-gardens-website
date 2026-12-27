// Local preview of the static files, canonical routes and security headers.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { isIPv4 } from 'node:net';

const root = new URL('../site/', import.meta.url);
const config = JSON.parse(await readFile(new URL('staticwebapp.config.json', root)));
const types = {
  ...config.mimeTypes,
  '.svg': 'image/svg+xml',
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};
const port = Number(process.env.PORT || 4173);

// Optionally bind to one private interface so a phone can reach the preview.
const phone = process.env.PHONE_HOST;
if (phone && !(isIPv4(phone) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(phone))) {
  throw Error('PHONE_HOST must be a private IPv4 address.');
}
async function serve(request, response) {
  try {
    const { pathname, search } = new URL(request.url, 'http://localhost');
    // This local preview has no Azure Functions. Drop counts without forwarding them.
    if (pathname === '/api/events' && request.method === 'POST') {
      request.resume();
      response.writeHead(204, { 'Cache-Control': 'no-store' }).end();
      return;
    }
    const route = config.routes.find(rule => rule.route === pathname);
    if (route?.redirect) {
      response.writeHead(route.statusCode, { Location: route.redirect + search }).end();
      return;
    }
    let file = route?.rewrite || pathname;
    // Resolve new assets on each request. Only serve plain paths below site/.
    let data;
    if (/^\/(?:[\w-]+\/)*[\w.-]+$/.test(file) && Object.hasOwn(types, extname(file))) {
      data = await readFile(new URL(file.slice(1), root)).catch(() => null);
    }
    const found = !!data;
    if (!found) {
      file = config.responseOverrides[404].rewrite;
      data = await readFile(new URL(file.slice(1), root));
    }
    if (phone && file.endsWith('.html')) {
      data = Buffer.from(data.toString().replace('<head>', '<head><meta name="phone-preview" content="http://'+phone+':'+port+'/">'));
    }
    response.writeHead(found ? 200 : 404, {
      ...config.globalHeaders,
      'Cache-Control': 'no-store',
      'Content-Type': types[extname(file)],
      'Content-Length': data.byteLength,
    }).end(data);
  } catch {
    response.writeHead(400).end('Unable to load this file.');
  }
}
for (const host of ['127.0.0.1', phone].filter(Boolean)) {
  createServer(serve).listen(port, host, () => console.log('Preview at http://' + host + ':' + port));
}
