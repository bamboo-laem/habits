import { Refused, Unreachable, type AccountAnswer, type BackupServer, type ChangesAnswer, type PushAnswer, type SentCode } from '../application/online/ports';

const TIMEOUT_MS = 30_000;

interface Request {
  token?: string;
  /** An object, or text that is sent as it is. */
  body?: unknown;
}

export class HttpBackupServer implements BackupServer {
  constructor(private readonly address: string, private readonly fetcher: typeof fetch = (...request) => fetch(...request)) {}

  sendCode = (email: string) => this.send<SentCode>('POST', '/v1/sign-in/code', { body: { email } });
  signIn = (request: { email: string; challenge: string; code: string; deviceName: string }) =>
    this.send<{ token: string; account: string; isNew: boolean }>('POST', '/v1/sign-in', { body: request });
  account = (token: string) => this.send<AccountAnswer>('GET', '/v1/account', { token });
  cancelEmailChange = (token: string) => this.send<void>('DELETE', '/v1/account/email', { token });
  signOut = (token: string, deviceId = 'this') => this.send<void>('DELETE', `/v1/devices/${encodeURIComponent(deviceId)}`, { token });
  sendDeleteCode = (token: string) => this.send<SentCode>('POST', '/v1/account/delete/code', { token });
  deleteAccount = (token: string, request: { challenge: string; code: string }) => this.send<void>('POST', '/v1/account/delete', { token, body: request });
  push = (token: string, text: string) => this.send<PushAnswer>('POST', '/v1/backup/push', { token, body: text });
  changes = (token: string, after: number, page: string | null) =>
    this.send<ChangesAnswer>('GET', `/v1/backup/changes?after=${after}${page ? `&page=${encodeURIComponent(page)}` : ''}`, { token });

  private async send<T>(method: string, path: string, { token, body }: Request): Promise<T> {
    let response: Response;
    let text: string;
    try {
      response = await this.fetcher(this.address + path, {
        method,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
      });
      text = await response.text();
    } catch {
      throw new Unreachable();
    }
    let answer: unknown;
    try {
      answer = text ? JSON.parse(text) : undefined;
    } catch {
      // A page of the network in between, such as a hotel's sign-in page.
      throw new Unreachable();
    }
    if (response.ok) return answer as T;
    const { error } = (answer ?? {}) as { error?: { code: string; message: string } };
    if (!error) throw new Unreachable();
    const wait = Number(response.headers.get('Retry-After'));
    throw new Refused(error.code, error.message, wait > 0 ? wait : null);
  }
}
