import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
/**
 * Lightweight atomic file-backed persistence adapter for SpendGuard ledger entries,
 * ensuring session/daily/monthly spend survives gateway restarts with zero paid DBs.
 */
export class JsonSpendStore {
    filePath;
    writeChain = Promise.resolve();
    constructor(filePath) {
        this.filePath = path.resolve(filePath);
    }
    async load() {
        const result = new Map();
        try {
            const raw = await readFile(this.filePath, 'utf8');
            const parsed = JSON.parse(raw);
            if (parsed.ledger && typeof parsed.ledger === 'object') {
                for (const [key, entries] of Object.entries(parsed.ledger)) {
                    if (Array.isArray(entries)) {
                        result.set(key, entries);
                    }
                }
            }
        }
        catch {
            // File absent or unreadable on first boot; start empty
        }
        return result;
    }
    save(ledger) {
        const snapshot = {
            version: 1,
            ledger: Object.fromEntries(ledger.entries()),
        };
        // Serialize atomic temp-file + rename writes so concurrent reconciles never corrupt state
        this.writeChain = this.writeChain
            .then(async () => {
            const dir = path.dirname(this.filePath);
            await mkdir(dir, { recursive: true });
            const tmpPath = `${this.filePath}.${process.pid}.tmp`;
            await writeFile(tmpPath, JSON.stringify(snapshot, null, 2), 'utf8');
            await rename(tmpPath, this.filePath);
        })
            .catch(() => {
            // Non-fatal persistence error; keep in-memory guard authoritative
        });
        return this.writeChain;
    }
}
