/**
 * The file name a backup is saved under, with the local date (toISOString would
 * give the UTC date, which is a day off in the morning east of UTC).
 */
import { format } from "date-fns";

export function backupFileName(now = new Date()) {
  return `calendash-backup-${format(now, "yyyy-MM-dd")}.json`;
}
