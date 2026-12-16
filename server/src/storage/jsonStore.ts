import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
export class JsonStore {
  constructor(
    public path: string,
    private rename: typeof renameSync = renameSync,
  ) {}
  read(): unknown {
    if (!existsSync(this.path)) return null;
    return JSON.parse(readFileSync(this.path, 'utf8'));
  }
  write(value: unknown) {
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path + '.tmp', JSON.stringify(value, null, 2), 'utf8');
    // Windows indexers/virus scanners can briefly hold the destination open.
    // Keep atomic replacement, retry only transient file-lock errors, never unlink the good copy.
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        this.rename(this.path + '.tmp', this.path);
        return;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (!['EPERM', 'EACCES', 'EBUSY'].includes(code ?? '') || attempt === 7) throw error;
        Atomics.wait(
          new Int32Array(new SharedArrayBuffer(4)),
          0,
          0,
          10 * 2 ** Math.min(attempt, 4),
        );
      }
    }
  }
}
