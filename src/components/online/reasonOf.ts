import { Refused, Unreachable } from '../../application/online/ports';

/** Why something that the user waits for did not work. */
export function reasonOf(error: unknown): string {
  if (error instanceof Unreachable) return 'No connection to the backup. Check your internet, then try again.';
  if (error instanceof Refused) return error.message;
  console.error(error);
  return 'That did not work. Try again.';
}
