import { readFile, writeFile, rename } from 'node:fs/promises';

export interface Settings {
  roles: Record<string, string>;
  channels: Record<string, string>;
  open: boolean;
  requests: Record<string, { userId: string; first: string; last: string; status: string }>;
  warnings: Record<string, string[]>;
  blacklist: Record<string, { reason: string; roles: string[] } | string>;
  memberNumbers?: Record<string, number>;
  memberJoinTimes?: Record<string, number>;
}
const path = 'data/settings.json';
export async function loadState(): Promise<Settings> {
  return JSON.parse(await readFile(path, 'utf8')) as Settings;
}
let pending = Promise.resolve();
export function saveState(state: Settings): Promise<void> {
  const data = JSON.stringify(state, null, 2) + '\n';
  const task = pending.then(async () => {
    await writeFile(path + '.tmp', data);
    await rename(path + '.tmp', path);
  });
  pending = task.catch(() => {});
  return task;
}
