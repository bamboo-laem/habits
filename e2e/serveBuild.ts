import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};

/** Serves the build under /habits/, as GitHub Pages does, and can pretend that a newer one was published. */
export async function serveBuild() {
  let version = 1;
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url!, 'http://localhost');
    const name = pathname.slice('/habits/'.length) || 'index.html';
    const file = join('dist', name);
    if (!pathname.startsWith('/habits/') || !existsSync(file)) return void response.writeHead(404).end();
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    if (name === 'sw.js') response.end(`${readFileSync(file, 'utf8')}\n// ${version}`);
    else createReadStream(file).pipe(response);
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}/habits/`,
    publish: () => { version++; },
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
