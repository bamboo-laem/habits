import { useApp } from '../../app/AppContext';
import { offerFile } from '../../app/device';
import { saveSettings } from '../../app/useSettings';
import { writeBackup } from '../../application/writeBackup';
import { localDateOf } from '../../domain/localDate';
import { useToast } from '../Toast';

/** Offers the user a file with everything in it, and remembers when one was last taken. */
export function useSaveBackup() {
  const { repository } = useApp();
  const toast = useToast();

  return async () => {
    try {
      const now = new Date();
      if (!(await offerFile(`habits-${localDateOf(now)}.json`, writeBackup(await repository.readAll(), now)))) return;
      saveSettings({ lastBackup: now.toISOString() });
      toast('Backup made');
    } catch (error) {
      console.error(error);
      toast('The backup could not be made. Try again.');
    }
  };
}
