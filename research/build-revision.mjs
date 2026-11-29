import { stat } from 'node:fs/promises';
import { join } from 'node:path';

// Astro removes dist/.prerender after page generation. Keep the previous
// catalogue while the next build is writing, including when dist is empty.
export async function buildRevision(dist, previous) {
  async function info(file) {
    try { return await stat(join(dist,file),{bigint:true}); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const [home, building] = await Promise.all([info('index.html'),info('.prerender')]);
  if (!home || building) {
    if (previous) return previous;
    throw new Error('Finish pnpm build before starting the research preview.');
  }
  return `${home.mtimeNs}-${home.size}`;
}
