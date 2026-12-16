import { it, expect } from 'vitest';
import { mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JsonStore } from '../../server/src/storage/jsonStore';
it('retries Windows sharing violations without deleting the previous state', () => {
  const directory = mkdtempSync(join(tmpdir(), 'offscript-lock-'));
  try {
    let attempts = 0;
    const store = new JsonStore(join(directory, 'state.json'), (from, to) => {
      attempts++;
      if (attempts < 3) {
        const error = new Error('sharing violation');
        Object.assign(error, { code: 'EPERM' });
        throw error;
      }
      renameSync(from, to);
    });
    store.write({ revision: 1 });
    expect(store.read()).toEqual({ revision: 1 });
    expect(attempts).toBe(3);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
