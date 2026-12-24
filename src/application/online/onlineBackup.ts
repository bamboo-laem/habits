import type { Change, HabitRepository } from '../ports';
import type { SafetyService } from '../safetyService';
import { Refused, type BackupServer, type OnlineState, type OnlineStore, type SentCode } from './ports';
import { dayKey, type Day } from './merge';
import type { Scope } from './sync';

/** Long enough for a few taps in a row to travel together. */
const SETTLE_MS = 4000;
/** After opening, so that the first screen comes first. */
const START_MS = 2500;
const FIRST_RETRY_MS = 30_000;
const LONGEST_RETRY_MS = 15 * 60_000;

export type OnlineStatus =
  | { is: 'loading' }
  /** Nobody has signed in. */
  | { is: 'off' }
  | {
    is: 'on';
    email: string;
    /** "done" only if the server has everything. "signed-out" needs a new code, and nothing is lost by it. */
    sync: 'done' | 'waiting' | 'saving' | 'failed' | 'signed-out';
    doneAt: string | null;
    /** From 0 to 1, during a long upload. */
    progress: number | null;
    /** Why it failed, fit to show. */
    problem: string | null;
    /** Another address that is about to take over this backup. */
    pendingEmail: string | null;
  };

interface Parts {
  repository: HabitRepository;
  safety: Pick<SafetyService, 'copyNow'>;
  store: OnlineStore;
  server: BackupServer;
  /** Runs one piece of work at a time, across every window of the app. */
  alone: <T>(work: () => Promise<T>) => Promise<T>;
  now?: () => Date;
}

/**
 * The online backup as the screens see it, and what decides when it runs. The phone stays the place where habits are
 * kept, so nothing here ever holds up a tap.
 */
export class OnlineBackup {
  private status: OnlineStatus = { is: 'loading' };
  private readonly listeners = new Set<() => void>();
  private state: OnlineState | null = null;
  /** What changed since the last run. Everything, until a whole comparison has been made. */
  private touched: Day[] | 'all' = 'all';
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | undefined;
  private failures = 0;

  constructor(private readonly parts: Parts) {}

  getStatus = () => this.status;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Call the function it returns to stop. */
  start(): () => void {
    const stop = this.parts.repository.onChange((change) => this.note(change));
    this.parts.store.readState().then((state) => {
      this.state = state;
      this.show(state ? { sync: state.token ? 'waiting' : 'signed-out' } : {});
      if (state?.token) this.plan(START_MS);
    }).catch((error: unknown) => {
      console.error(error);
      this.set({ is: 'off' });
    });
    return () => {
      stop();
      clearTimeout(this.timer);
    };
  }

  sendCode(email: string) {
    return this.parts.server.sendCode(email.trim());
  }

  /** Resolves to whether there was a backup under this address already. What is on the phone is added to it. */
  async signIn(email: string, { challenge }: SentCode, code: string, deviceName: string): Promise<{ isNew: boolean }> {
    const { server, store, alone } = this.parts;
    const { token, account, isNew } = await server.signIn({ email: email.trim(), challenge, code, deviceName });
    await alone(async () => {
      const before = await store.readState();
      const isSame = before?.account === account;
      if (!isSame) await store.clear();
      this.state = {
        ...(isSame ? before : { cursor: 0, joined: false, mustReadAll: false, doneAt: null, number: 0, inFlight: null }),
        token, account, email: email.trim(), isOff: false,
      };
      await store.saveState(this.state);
    });
    this.touched = 'all';
    this.show({ sync: 'waiting' });
    void this.run();
    return { isNew };
  }

  /** The habits stay on the phone, and the backup stays online. What is known of it is kept for the next sign-in. */
  async signOut() {
    clearTimeout(this.timer);
    const token = this.state?.token;
    await this.parts.alone(async () => {
      const state = await this.parts.store.readState();
      if (!state) return;
      this.state = { ...state, token: '', isOff: true };
      await this.parts.store.saveState(this.state);
    });
    this.touched = 'all';
    this.show({});
    // The server forgets an unused sign-in by itself, so this may fail.
    if (token) await this.parts.server.signOut(token).catch(() => {});
  }

  /** For a phone that was lost, or a sign-in that was not the user's. */
  async signOutOthers() {
    const token = this.requireToken();
    const { devices } = await this.parts.server.account(token);
    for (const { id, isThisDevice } of devices) if (!isThisDevice) await this.parts.server.signOut(token, id);
  }

  sendDeleteCode() {
    return this.parts.server.sendDeleteCode(this.requireToken());
  }

  /** Deletes the online backup. The habits stay on the phone. */
  async deleteOnline({ challenge }: SentCode, code: string) {
    await this.parts.server.deleteAccount(this.requireToken(), { challenge, code });
    await this.forget();
  }

  async cancelEmailChange() {
    await this.parts.server.cancelEmailChange(this.requireToken());
    this.show({ pendingEmail: null });
  }

  /** Runs now, or as soon as the present run is done. */
  async run(): Promise<void> {
    clearTimeout(this.timer);
    if (this.running) {
      await this.running;
      if (this.status.is !== 'on' || this.status.sync !== 'waiting') return;
      return this.run();
    }
    if (!this.state?.token) return;
    this.running = this.runOnce().finally(() => { this.running = undefined; });
    return this.running;
  }

  /** For when the app is opened again or put away, or the network is back. */
  wake(isWholeCheck = false) {
    if (!this.state?.token || this.status.is !== 'on') return;
    if (isWholeCheck || this.status.sync !== 'done') void this.run();
  }

  private async runOnce() {
    const token = this.state?.token;
    const scope: Scope = this.touched;
    this.touched = [];
    this.show({ sync: 'saving', problem: null });
    try {
      const { sync } = await import('./sync');
      const { repository, safety, store, server, alone, now = () => new Date() } = this.parts;
      this.state = await alone(async () => {
        // Another window may have gone on, or signed out.
        const state = await store.readState();
        if (!state?.token) return state;
        return sync(state, scope, {
          repository, store, server, now,
          copyBeforeDeleting: () => safety.copyNow('delete'),
          onProgress: (sent, total) => { if (total > 500) this.show({ progress: sent / total }); },
        });
      });
      this.failures = 0;
      const isChanged = this.hasNews();
      this.show({ sync: isChanged ? 'waiting' : 'done', progress: null });
      if (isChanged) this.plan(SETTLE_MS);
      await this.lookAtAccount();
    } catch (error) {
      this.touched = 'all';
      await this.fail(error, token);
    }
  }

  /** `token` is the one that the failed run used. */
  private async fail(error: unknown, token: string | undefined) {
    const isRefused = error instanceof Refused && error.code === 'not-signed-in';
    // A sign-in may have been finished meanwhile, and its token must not be thrown away for the old one.
    await this.parts.alone(async () => {
      const { store } = this.parts;
      const state = await store.readState();
      if (isRefused && state && state.token === token) await store.saveState({ ...state, token: '' });
      this.state = await store.readState();
    }).catch(console.error);
    if (!this.state?.token) return this.show({ sync: 'signed-out', progress: null });
    if (!(error instanceof Refused)) console.error(error);
    this.show({ sync: 'failed', progress: null, problem: error instanceof Error ? error.message : 'The online backup did not work.' });
    const wait = Math.min(LONGEST_RETRY_MS, FIRST_RETRY_MS * 2 ** this.failures++);
    this.plan(Math.max(wait, ((error instanceof Refused && error.retryAfterSeconds) || 0) * 1000));
  }

  private async lookAtAccount() {
    if (!this.state?.token) return;
    try {
      const { pendingEmail } = await this.parts.server.account(this.state.token);
      this.show({ pendingEmail });
    } catch {
      // Asked again after the next backup.
    }
  }

  private note({ removed = [], cleared = [], day }: Change) {
    // Noted also while signed out, or by a window that does not know yet that another one signed in.
    if (removed.length > 0) void this.parts.store.noteRemoved(removed).catch(console.error);
    if (cleared.length > 0) void this.parts.store.noteCleared(cleared.map(dayKey)).catch(console.error);
    if (!this.state) return;
    if (!day) this.touched = 'all';
    else if (this.touched !== 'all') this.touched.push(day);
    if (!this.state.token) return;
    if (this.status.is === 'on' && this.status.sync === 'done') this.show({ sync: 'waiting' });
    this.plan(SETTLE_MS);
  }

  private hasNews() {
    return this.touched === 'all' || this.touched.length > 0;
  }

  private plan(delay: number) {
    clearTimeout(this.timer);
    // A browser takes a longer wait for no wait at all.
    this.timer = setTimeout(() => void this.run(), Math.min(delay, 2 ** 31 - 1));
  }

  private async forget() {
    clearTimeout(this.timer);
    await this.parts.alone(() => this.parts.store.clear());
    this.state = null;
    this.touched = 'all';
    this.set({ is: 'off' });
  }

  private requireToken() {
    if (!this.state?.token) throw new Error('Sign in first.');
    return this.state.token;
  }

  private show(change: Partial<Extract<OnlineStatus, { is: 'on' }>>) {
    if (!this.state || this.state.isOff) return this.set({ is: 'off' });
    const before = this.status.is === 'on' ? this.status : { sync: 'waiting' as const, progress: null, problem: null, pendingEmail: null };
    this.set({ ...before, ...change, is: 'on', email: this.state.email, doneAt: this.state.doneAt });
  }

  private set(status: OnlineStatus) {
    this.status = status;
    this.listeners.forEach((listener) => listener());
  }
}
