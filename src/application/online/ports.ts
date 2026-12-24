import type { LocalDate } from '../../domain/localDate';

/** A habit or a category as the server keeps it, without its id. The server does not mind fields it does not know. */
export type Content = Record<string, unknown>;

/** What was logged on one day, as it travels. */
export interface DayEntry {
  value: number;
  target: number;
  skipped?: true;
}

export interface RemoteItem {
  id: string;
  deleted: boolean;
  habit?: Content;
  /** Every day of it that the phone holds is out of date. */
  replace?: boolean;
}

export interface PushAnswer {
  account: string;
  revision: number;
  /** The revision before this push, or null if the push had been stored before. */
  previous: number | null;
  habits: RemoteItem[];
  days: { habitId: string; date: LocalDate; entry: DayEntry | null }[];
}

export interface ChangesAnswer {
  account: string;
  revision: number;
  habits: RemoteItem[];
  months: { habitId: string; month: string; days: ({ date: LocalDate } & DayEntry)[] }[];
  next: string | null;
}

export interface AccountAnswer {
  email: string;
  /** Another address that takes over later. Someone who did not ask for it must be able to stop it. */
  pendingEmail: string | null;
  pendingUntil: number | null;
  devices: { id: string; isThisDevice: boolean }[];
}

/** An emailed code belongs to the request that asked for it. */
export interface SentCode {
  challenge: string;
}

export interface BackupServer {
  sendCode(email: string): Promise<SentCode>;
  signIn(request: { email: string; challenge: string; code: string; deviceName: string }): Promise<{ token: string; account: string; isNew: boolean }>;
  account(token: string): Promise<AccountAnswer>;
  cancelEmailChange(token: string): Promise<void>;
  /** Without a device, it signs out this one. */
  signOut(token: string, deviceId?: string): Promise<void>;
  sendDeleteCode(token: string): Promise<SentCode>;
  deleteAccount(token: string, request: { challenge: string; code: string }): Promise<void>;
  /** Takes the request as text, because a retry must repeat it word for word. */
  push(token: string, text: string): Promise<PushAnswer>;
  changes(token: string, after: number, page: string | null): Promise<ChangesAnswer>;
}

/** The server understood, and said no. The message is fit to show. */
export class Refused extends Error {
  constructor(readonly code: string, message: string, readonly retryAfterSeconds: number | null = null) {
    super(message);
  }
}

/** There was no answer, so nobody knows whether the request was carried out. */
export class Unreachable extends Error {
  constructor() {
    super('The online backup cannot be reached. Your habits are safe on this phone, and will be backed up later.');
  }
}

/** A push that was made but not answered yet. */
export interface InFlight {
  text: string;
  /** What the phone held for each habit and category in it. Null for a deletion. */
  held: Record<string, Content | null>;
}

export interface OnlineState {
  /** Empty when signed out. The rest is kept, so that signing in again does not take what is new here for an old copy. */
  token: string;
  /** The user signed out, and it is not something to warn about. */
  isOff?: boolean;
  email: string;
  /** Changes when the server's database was put back, and is another one for every account. */
  account: string;
  /** Everything up to this revision has been read. */
  cursor: number;
  /** The number of the last push. */
  number: number;
  inFlight: InFlight | null;
  /** Until everything on the phone has been offered once, its changes count as those of a phone new to the account. */
  joined: boolean;
  /** The phone may lack something that the server holds. */
  mustReadAll: boolean;
  /** ISO time of the last moment at which everything was backed up. */
  doneAt: string | null;
}

/** The days of one habit in one month, by day of the month, such as "07". */
export type MonthDays = Record<string, DayEntry>;

export interface KnownMonth {
  id: string;
  month: string;
  days: MonthDays;
}

/**
 * What the phone knows of the online backup, kept apart from the habits. Comparing the two shows what still has to be
 * uploaded, so no way of changing a habit can be forgotten, and losing this costs no more than another upload.
 */
export interface OnlineStore {
  readState(): Promise<OnlineState | null>;
  saveState(state: OnlineState): Promise<void>;
  /** Forgets everything, the state included. */
  clear(): Promise<void>;
  /** Forgets what the server holds, but not the sign-in. */
  forgetContents(state: OnlineState): Promise<void>;

  items(): Promise<Map<string, Content>>;
  /** Null forgets it, with its months. */
  saveItem(id: string, content: Content | null): Promise<void>;
  months(id: string): Promise<KnownMonth[]>;
  month(id: string, month: string): Promise<MonthDays>;
  /** A month without days is forgotten. */
  saveMonths(months: KnownMonth[]): Promise<void>;

  /** The revision that was known when something still waiting was changed, by its key. */
  bases(): Promise<Map<string, number>>;
  saveBases(bases: ReadonlyMap<string, number>): Promise<void>;
  dropBases(keys: string[]): Promise<void>;

  /** Days that the user cleared, by the same keys as the bases. Any other day that is gone here was lost, not cleared. */
  cleared(): Promise<Set<string>>;
  noteCleared(keys: string[]): Promise<void>;
  dropCleared(keys: string[]): Promise<void>;

  /** Habits and categories that the user deleted, and that the server may still hold. */
  removed(): Promise<Set<string>>;
  noteRemoved(ids: string[]): Promise<void>;
  dropRemoved(ids: string[]): Promise<void>;
}
