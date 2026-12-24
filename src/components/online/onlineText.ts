import type { OnlineStatus } from '../../application/online/onlineBackup';

const timeOf = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

/** Without a domain of its own, the mail service sends only to the owner. Remove this when anyone can get a code. */
export const TRIAL_NOTE = 'Still being tried out: for now it only works for the person who runs this app.';

/** The same in a few words. */
export function onlineSummary(status: Extract<OnlineStatus, { is: 'on' }>): string {
  switch (status.sync) {
    case 'done': return `Everything is backed up. ${timeOf(status.doneAt!)}`;
    case 'saving': return 'Backing up…';
    case 'waiting': return 'Your last changes are backed up in a moment';
    case 'signed-out': return 'Stopped. Sign in again to carry on';
    case 'failed': return 'The last backup did not work';
  }
}

export function onlineText(status: Extract<OnlineStatus, { is: 'on' }>): string {
  const last = status.doneAt ? ` Everything was last backed up on ${timeOf(status.doneAt)}.` : '';
  switch (status.sync) {
    case 'done': return `Everything is backed up. Last checked on ${timeOf(status.doneAt!)}.`;
    case 'saving': return status.progress === null ? 'Backing up…' : `Backing up… ${Math.floor(status.progress * 100)}%`;
    case 'waiting': return `Your last changes will be backed up in a moment.${last}`;
    case 'signed-out': return `This phone was signed out, so new changes are not backed up. Sign in again to carry on.${last}`;
    case 'failed': return `${status.problem ?? 'The backup did not work.'}${last}`;
  }
}
