import { app } from './app.svelte';
import { exportBackup } from './core/backup';
import { parisDate } from './core/dates';

export function saveTextFile(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Download a complete copy of everything (including the recycle bin). The file is plain text: keep it somewhere private. */
export function exportBackupFile() {
  const file = exportBackup(app.store, __APP_VERSION__);
  const stamp = parisDate(new Date());
  saveTextFile(`ines-backup-${stamp}.json`, JSON.stringify(file, null, 2));
  app.toast('Backup downloaded. It is not encrypted, so keep it somewhere private.');
}
