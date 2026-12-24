import Dexie, { type Table } from 'dexie';
import type { CopyInfo, SafetyCopies, SafetyCopy } from '../application/ports';
import { copiesToDrop } from '../application/safetyCopy';
import { retryIfLost } from './lostConnection';

class CopyDatabase extends Dexie {
  // Texts are megabytes long, so they are kept apart to keep listing cheap.
  infos!: Table<CopyInfo, number, Omit<CopyInfo, 'id'>>;
  texts!: Table<{ id: number; text: string }, number>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({ infos: '++id', texts: 'id' });
  }
}

export class DexieSafetyCopies implements SafetyCopies {
  private readonly db: CopyDatabase;

  constructor(name = 'habit-tracker-copies') {
    this.db = new CopyDatabase(name);
  }

  list() {
    return retryIfLost(this.db, () => this.newestFirst());
  }

  async readText(id: number) {
    const found = await retryIfLost(this.db, () => this.db.texts.get(id));
    if (!found) throw new Error('That copy no longer exists.');
    return found.text;
  }

  save({ text, ...info }: SafetyCopy) {
    return retryIfLost(this.db, () => this.db.transaction('rw', this.db.infos, this.db.texts, async () => {
      const id = await this.db.infos.add(info);
      await this.db.texts.add({ id, text });
      const drop = copiesToDrop(await this.newestFirst());
      await this.db.infos.bulkDelete(drop);
      await this.db.texts.bulkDelete(drop);
    }));
  }

  // By id, not by time, because the clock of a phone can be set back.
  private newestFirst() {
    return this.db.infos.reverse().toArray();
  }
}
