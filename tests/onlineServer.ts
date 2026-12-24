import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HttpBackupServer } from '../src/data/httpBackupServer';

const folder = join(import.meta.dirname, '../server');
/** The server is not part of every copy of this project. */
export const hasServer = existsSync(join(folder, 'node_modules/wrangler'));

/** The real server on a real local database, without a network. */
export async function openServer() {
  const wrangler = pathToFileURL(createRequire(join(folder, 'package.json')).resolve('wrangler')).href;
  const { getPlatformProxy } = (await import(/* @vite-ignore */ wrangler)) as {
    getPlatformProxy: (options: object) => Promise<{ env: { DB: { prepare(sql: string): { run(): Promise<unknown> } } }; dispose(): Promise<void> }>;
  };
  const platform = await getPlatformProxy({ configPath: join(folder, 'wrangler.jsonc'), persist: false });
  const db = platform.env.DB;
  for (const file of readdirSync(join(folder, 'migrations')).sort())
    for (const statement of readFileSync(join(folder, 'migrations', file), 'utf8').replace(/--.*$/gm, '').split(';'))
      if (statement.trim()) await db.prepare(statement).run();

  const mails: { to: string; text: string }[] = [];
  const module = join(folder, 'src/server.ts');
  const { createServer } = (await import(/* @vite-ignore */ module)) as {
    createServer: (options: object) => { handle(request: Request, later: (work: Promise<unknown>) => void): Promise<Response> };
  };
  const core = createServer({
    db, serverKey: 'a-key-that-is-only-used-in-tests-0123456789', now: () => Date.now(), allowedOrigins: ['http://app.test'],
    mailer: { send: (mail: { to: string; text: string }) => { mails.push(mail); return Promise.resolve(); } }, isWithinEdgeLimit: () => Promise.resolve(true),
  });

  /** What the network does to the next requests: nothing, cut them off, or lose the answer. */
  const network = { fails: null as null | ((path: string) => 'before' | 'after' | null), requests: 0, ip: 1, during: null as null | (() => Promise<void>) };
  const fetcher = async (address: string | URL | Request, init?: RequestInit) => {
    const request = new Request(address, init);
    request.headers.set('CF-Connecting-IP', `198.51.100.${network.ip}`);
    network.requests++;
    const fault = network.fails?.(new URL(request.url).pathname);
    if (fault === 'before') throw new TypeError('Failed to fetch');
    const response = await core.handle(request, () => {});
    // What the user does while the answer is on its way.
    await network.during?.();
    if (fault === 'after') throw new TypeError('Failed to fetch');
    return response;
  };
  const server = new HttpBackupServer('http://server.test', fetcher);
  const codeFor = (email: string) => /code is (\d+)/.exec(mails.findLast(({ to }) => to === email)!.text)![1]!;
  return { server, network, mails, codeFor, close: () => platform.dispose() };
}
export type TestServer = Awaited<ReturnType<typeof openServer>>;
