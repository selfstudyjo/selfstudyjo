/**
 * WHAT EACH PART OF A LISTING DOES, said while that part is typed.
 *
 * The old show typed a whole file during one sentence about something else. Here a
 * listing is cut into short parts and each part has its own sentence: the author's own
 * comment when there is one, otherwise what the syntax itself says ("We import os",
 * "We keep only the rows that match"). NOTHING IS GUESSED: a line the rules do not
 * recognise is introduced plainly, never explained wrongly.
 *
 * Plain module. The sentences arrive already translated (CodeWords).
 */
export interface CodeWords {
    import: string; func: string; cls: string; set: string; call: string; when: string; loop: string; ret: string;
    select: string; from: string; join: string; where: string; group: string; sort: string;
    cmd: string; block: string; html: string; create: string; insert: string; show: string; lines: string; prints: string; row: string;
}
export const CODE_ENGLISH: CodeWords = {
    import: 'We import {v0}.', func: 'We define the function {v0}.', cls: 'We define the class {v0}.', set: 'We set {v0}.', call: 'We call {v0}.',
    when: 'This condition decides what happens next.', loop: 'This loop repeats the lines inside it.', ret: 'This line gives the result back.',
    select: 'We choose the columns {v0}.', from: 'The data comes from {v0}.', join: 'We join it with {v0}.', where: 'We keep only the rows that match this condition.',
    group: 'We group the rows by {v0}.', sort: 'We sort the result by {v0}.',
    cmd: 'We run {v0}.', block: 'This part configures {v0}.', html: 'We add {v0} to the page.', create: 'We create {v0}.', insert: 'We add rows to {v0}.', show: 'Look at these lines.', lines: 'Then we write these lines.', prints: 'It prints: {v0}', row: 'The first row shows {v0}.',
};
export interface CodePart { from: number; to: number; say: string }

const fill = (tpl: string, v: string) => tpl.replace('{v0}', () => v);
const list = (names: string[], max = 4) => Array.from(new Set(names.map((n) => n.trim()).filter(Boolean))).slice(0, max).join(', ');
const COMMENT = /^\s*(?:#(?!!)|\/\/|--|<!--|\/\*+|\*)\s*(.*?)\s*(?:-->|\*\/)?$/;
const human = (s: string) => /\p{L}{2,}/u.test(s) && s.split(/\s+/).length >= 2 && !/[{}<>=;]|^[-=*#]+/.test(s);
type Kind = keyof CodeWords | '';

/** The syntax of one line: which sentence, and the name in it. */
function lineOf(line: string, win: 'terminal' | 'sql' | 'editor'): { kind: Kind; name: string } {
    const l = line.trim(); let m: RegExpMatchArray | null;
    if (win === 'terminal') {
        const words = l.replace(/^\$\s?/, '').replace(/^(?:export\s+)?\w+=\$\(/, '').replace(/^sudo\s+/, '').replace(/\s*\\$/, '').split(/\s+/);
        if (!words[0] || /^-/.test(words[0])) return { kind: '', name: '' };
        if (/^(?:export\s+)?\w+=/.test(words.slice(0, 2).join(' '))) return { kind: 'set', name: words.join(' ').replace(/^export\s+/, '').split('=')[0]! };
        // the command and its action ("docker run", "git commit"), not its long list of options
        const word = (w?: string) => !!w && /^[a-z][\w-]*$/i.test(w), second = word(words[1]) ? ` ${words[1]}${word(words[2]) ? ` ${words[2]}` : ''}` : '';
        return { kind: 'cmd', name: words[0].replace(/^\.\//, '') + second };
    }
    if ((m = l.match(/^<([a-z][\w-]*)/i))) return { kind: 'html', name: m[1]!.toLowerCase() };
    if ((m = l.match(/^(FROM|RUN|COPY|ADD|WORKDIR|ENV|EXPOSE|CMD|ENTRYPOINT|USER|ARG|VOLUME|HEALTHCHECK)\s/)) || (m = l.match(/^\[([\w. -]+)\]$/)) || (m = l.match(/^([\w ]+?)\s+['"]?[\w./ -]*['"]?\s+do(?:\s*\|.*\|)?$/))) return { kind: 'block', name: m[1]! };
    if ((m = l.match(/^(?:from\s+([\w.]+)\s+import|import)\s+(.+?)(?:\s+from\s+['"]([^'"]+)['"])?;?$/))) return { kind: 'import', name: m[3] || (m[1] ? `${m[2]!.replace(/[()]/g, '')}` : m[2]!.replace(/\s+as\s+\w+/g, '')) };
    if ((m = l.match(/^(?:const|let|var)\s+\{?([\w,\s]+)\}?\s*=\s*require\(/))) return { kind: 'import', name: m[1]! };
    if ((m = l.match(/^(?:export\s+)?(?:default\s+)?(?:public\s+|private\s+)?(?:async\s+)?(?:def|function|func|fn)\s+([\w.:]+)/))) return { kind: 'func', name: m[1]! };
    if ((m = l.match(/^(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>/))) return { kind: 'func', name: m[1]! };
    if ((m = l.match(/^(?:export\s+)?(?:default\s+)?(?:public\s+)?class\s+(\w+)/))) return { kind: 'cls', name: m[1]! };
    if (/^(if|elif|else if|else|switch|case|when|unless)\b/.test(l)) return { kind: 'when', name: '' };
    if (/^(for|while|loop|repeat)\b/.test(l)) return { kind: 'loop', name: '' };
    if (/^(return|yield)\b/.test(l)) return { kind: 'ret', name: '' };
    if ((m = l.match(/^(resource|data|module|variable|output|provider|stage|service|class|node|task|job|agent|pipeline)\s*[("']*\s*["']?([\w./-]*)["']?\s*[)"']*\s*(?:["']([\w-]+)["'])?\s*\{?$/))) return { kind: 'block', name: [m[1], m[2], m[3]].filter(Boolean).join(' ') };
    if ((m = l.match(/^(?:const|let|var|local|\$)?\s*([A-Za-z_][\w.]*)\s*(?::\s*[\w[\]<>., ]+)?\s*(?:=|:=)\s*[^=]/))) return { kind: 'set', name: m[1]! };
    if ((m = l.match(/^-?\s*["']?([A-Za-z_][\w. -]{0,30}?)["']?\s*:\s*(.*)$/)) && !/[()]/.test(m[1]!)) return { kind: m[2] ? 'set' : 'block', name: m[1]! };
    if ((m = l.match(/^(?:await\s+|new\s+)?([A-Za-z_][\w.]*)\s*\(/))) return { kind: 'call', name: m[1]! };
    return { kind: '', name: '' };
}

/** Each clause of a query as one short sentence. */
function sqlSay(text: string, w: CodeWords, columns: (s: string) => string[]): string {
    const s = text.replace(/--.*$/gm, ' ').replace(/\s+/g, ' ').trim(); const out: string[] = [];
    const made = s.match(/\bcreate\s+(?:or replace\s+)?(?:temporary\s+|temp\s+|external\s+|materialized\s+)?(\w+)\s+(?:if not exists\s+)?([\w."$]+)/i), into = s.match(/\binsert\s+(?:into|overwrite)\s+(?:table\s+)?([\w."$]+)/i);
    if (made) out.push(fill(w.create, `${made[1]!.toLowerCase()} ${made[2]}`));
    if (into) out.push(fill(w.insert, into[1]!));
    if (/\bselect\b/i.test(s)) { const c = columns(s); if (c.length) out.push(fill(w.select, list(c, 5))); }
    const one = (re: RegExp, tpl: string) => { const names = Array.from(s.matchAll(re)).map((x) => x[1]!.trim()); if (names.length) out.push(fill(tpl, list(names))); };
    one(/\bfrom\s+([\w.$"`]+)/gi, w.from);
    one(/\bjoin\s+([\w.$"`]+)/gi, w.join);
    if (/\b(where|having|qualify)\b/i.test(s)) out.push(w.where);
    one(/\bgroup by\s+(.+?)(?=\s+(?:having|order|limit|qualify)\b|[;)]|$)/gi, w.group);
    one(/\border by\s+(.+?)(?=\s+limit\b|[;)]|$)/gi, w.sort);
    return out.join(' ');
}

const MAX_PART = 170;      // characters typed during one sentence: a hand, not a printer

/** The listing as parts in order, together covering every line exactly once. */
export function explainCode(raw: string, win: 'terminal' | 'sql' | 'editor', words: CodeWords, columns: (s: string) => string[], maxParts = 14, lang = ''): CodePart[] {
    const lines = raw.split('\n');
    // a diagram, a letter, a list of facts in a box: it is not code, so it is READ, not described
    const words1 = raw.match(/\p{L}{2,}/gu)?.length || 0, isProse = win === 'editor' && /^(text|markdown|md|console|)$/.test(lang) && words1 / Math.max(1, (raw.match(/[{}()=;<>[\]]/g) || []).length) > 2.2;
    const plain = (a: number, b: number) => lines.slice(a, b + 1).map((l) => l.replace(/[^\p{L}\p{N}\s.,:;%$'()/+-]+/gu, ' ').replace(/(?:[-+.=]\s*){3,}/g, ' ').replace(/\s+/g, ' ').trim()).filter((l) => /\p{L}{2}/u.test(l)).join('; '); const parts: Array<CodePart & { kind: Kind; names: string[] }> = [];
    let note = '', open: (CodePart & { kind: Kind; names: string[] }) | null = null;
    const size = (a: number, b: number) => lines.slice(a, b + 1).reduce((n, l) => n + l.trim().length, 0);
    const start = (i: number, kind: Kind, names: string[], say = '') => { open = { from: i, to: i, kind, names, say }; parts.push(open); };
    lines.forEach((line, i) => {
        // `--name` is an option in a terminal, and a comment only in SQL and Lua
        const c = win === 'terminal' && !/^\s*#/.test(line) ? null : line.match(COMMENT);
        if (!line.trim()) { if (open) open.to = i; else start(i, '', []); return; }
        if (c && !(win === 'terminal' && /^\$/.test(line.trim()))) {
            const text = c[1] || '';
            if (note && open && open.to === i - 1 && !open.names.length && human(text)) { note += ` ${text}`; open.say = note; open.to = i; return; }
            note = human(text) ? text : '';
            start(i, '', [], note); return;
        }
        const now = open as (CodePart & { kind: Kind; names: string[] }) | null;
        if (win === 'terminal' && now && /\\\s*$/.test(lines[i - 1] || '')) { now.to = i; return; }      // one command over several lines is one part
        if (win === 'sql') {
            // a clause is a part; a comment before it speaks for it
            const clause = /^\s*(select|with|from|left|right|inner|full|cross|join|where|group|having|order|insert|update|delete|create|alter|limit|union|qualify|on\s)/i.test(line);
            if (now && (!clause || size(now.from, i) < 60 || (now.say && !now.names.length))) { now.to = i; now.names.push('x'); return; }
            start(i, '', ['x']); return;
        }
        const { kind, name } = lineOf(line, win);
        const deeper = now && /^\s/.test(line) && line.search(/\S/) > (lines[now.from]!.search(/\S/));
        if (now && now.say && !now.names.length) { now.to = i; now.names.push(name || 'x'); now.kind = kind; return; }      // the comment's own lines
        if (now && size(now.from, i) <= MAX_PART) {
            if (kind === '' || (kind === now.kind && ['import', 'set', 'call', 'html', 'block'].includes(kind) && !now.say)) { now.to = i; if (name) now.names.push(name); return; }
            if (deeper && ['func', 'cls', 'block', 'when', 'loop'].includes(now.kind) && !['when', 'loop', 'func'].includes(kind) && i - now.from < 5) { now.to = i; return; }
        }
        start(i, kind, name ? [name] : []);
    });
    if (isProse) {      // three or four lines at a time, as somebody reading it would stop
        parts.length = 0;
        for (let i = 0; i < lines.length;) { let j = i, n = 0; while (j < lines.length && (j === i || (j - i < 4 && n + lines[j]!.length < 170))) { n += lines[j]!.trim().length; j += 1; } parts.push({ from: i, to: j - 1, say: plain(i, j - 1) || words.show, kind: '', names: [] }); i = j; }
        const read: CodePart[] = [];
        for (const p of parts) { if (size(p.from, p.to) === 0) { if (read.length) read[read.length - 1]!.to = p.to; continue; } read.push({ from: read.length ? p.from : 0, to: p.to, say: /[.!?:。！？؟।]$/.test(p.say) ? p.say : `${p.say}.` }); }
        return read;
    }
    // too many for a listing: the shortest neighbours are said together
    while (parts.length > maxParts) {
        let at = 0, least = Infinity;
        for (let i = 0; i + 1 < parts.length; i += 1) { const n = size(parts[i]!.from, parts[i + 1]!.to); if (n < least) { least = n; at = i; } }
        const a = parts[at]!, b = parts[at + 1]!;
        a.to = b.to; a.say = [a.say, b.say].filter(Boolean).join(' '); if (a.kind !== b.kind) a.names = a.names.concat(b.names);
        parts.splice(at + 1, 1);
    }
    const said = new Set<string>();
    const spoken = parts.filter((p) => size(p.from, p.to) > 0).map((p) => {
        let say = p.say;
        if (!say) {
            if (win === 'sql') say = sqlSay(lines.slice(p.from, p.to + 1).join('\n'), words, columns);
            else if (p.kind) { const tpl = words[p.kind], names = list(p.names); say = tpl.includes('{v0}') && !names ? '' : fill(tpl, names); }
        }
        say = (say || words.lines).trim();
        if (!/[.!?:。！？؟।]$/.test(say)) say += '.';
        // the same sentence twice in a row teaches nothing the second time
        if (said.has(say) && say !== words.lines && p.kind !== 'cmd') say = words.lines;
        said.add(say);
        return { from: p.from, to: p.to, say };
    });
    return spoken.reduce<CodePart[]>((out, p) => {      // two plain introductions in a row are one
        const last = out[out.length - 1];
        if (last && last.say === words.lines && p.say === words.lines && size(last.from, p.to) <= 260) last.to = p.to; else out.push(p);
        return out;
    }, []);
}
