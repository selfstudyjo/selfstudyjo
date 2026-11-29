// Dumps every interface key with its Arabic and Chinese translation, so
// `_i18n/fill_ui.py` can translate the catalogue into the other locales with the
// two existing translations as context. `npm run i18n:export`.
import { writeFileSync } from 'node:fs';
import ar from '../../src/i18n/messages/ar';
import zh from '../../src/i18n/messages/zh';

const out: Record<string, unknown> = {};
for (const [key, value] of Object.entries(ar)) {
    out[key] = { ar: value, zh: (zh as Record<string, unknown>)[key] ?? null };
}
const target = process.argv[2] || '../_i18n/ui.keys.json';
writeFileSync(target, JSON.stringify(out, null, 0), 'utf-8');
console.log(`exported ${Object.keys(out).length} keys -> ${target}`);
