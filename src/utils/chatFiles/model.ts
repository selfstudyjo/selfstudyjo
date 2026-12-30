/**
 * FILES A CONVERSATION MAKES. Plain module (no Vue, no DOM): `npm run check:chatfiles`.
 *
 * A model writes a file as ONE fenced block, opened by four backticks, the word `file` and a
 * name, with a source it can write well: CSV for a table, Markdown for a document. The real
 * file (Excel, PDF, Word, PowerPoint) is built HERE, in the browser, from that source - no
 * upload, no server, the same offline - so a model never has to produce binary data, and what
 * the preview shows is what the file holds.
 *
 * Every string in here came from a model: it is DATA. Nothing is ever markup; the preview
 * draws typed blocks and cells.
 */
import { renderMarkdown, type MdBlock } from '@/utils/aichatMarkdown';
import { Workbook, isErr } from './sheets/model.mjs';

export type FileKind = 'sheet' | 'doc' | 'slides' | 'web' | 'text';
export interface ChatFile { name: string; ext: string; kind: FileKind; source: string }

const DOCS = ['pdf', 'docx', 'md', 'markdown'], SHEETS = ['xlsx', 'csv', 'tsv'], SLIDES = ['pptx'];
const TEXT = ['txt', 'json', 'xml', 'yaml', 'yml', 'sql', 'py', 'js', 'ts', 'css', 'java', 'c', 'cpp', 'cs', 'go', 'rs', 'php', 'rb', 'sh', 'ps1', 'bat', 'r', 'tex', 'ics', 'vcf', 'srt', 'vtt', 'log', 'ini', 'toml', 'env', 'dockerfile', 'tf', 'ipynb', 'svg'];
export function kindOfExt(ext: string): FileKind | null {
    if (SHEETS.includes(ext)) return 'sheet';
    if (DOCS.includes(ext)) return 'doc';
    if (SLIDES.includes(ext)) return 'slides';
    if (ext === 'html' || ext === 'htm') return 'web';
    return TEXT.includes(ext) ? 'text' : null;
}
/** What a file of this kind can also be saved as. The first is what it was asked for. */
export function formatsFor(file: Pick<ChatFile, 'kind' | 'ext'>): string[] {
    const all = file.kind === 'sheet' ? ['xlsx', 'csv', 'pdf'] : file.kind === 'doc' ? ['pdf', 'docx', 'md'] : file.kind === 'slides' ? ['pptx', 'pdf', 'docx'] : [file.ext];
    const own = file.ext === 'markdown' ? 'md' : file.ext === 'tsv' ? 'csv' : file.ext;
    return [own, ...all.filter(x => x !== own)];
}

/** A name safe on every system: no path, no reserved letters, an extension that is known. */
export function cleanName(raw: string, fallbackExt = 'txt'): { name: string; ext: string } {
    let base = String(raw || '').split(/[\\/]/).pop()!.replace(/["'`<>:|?*\u0000-\u001f]/g, '').replace(/^\.+/, '').trim().slice(0, 100);
    let ext = (/\.([A-Za-z0-9]{1,10})$/.exec(base)?.[1] || '').toLowerCase();
    if (!ext || !kindOfExt(ext)) { ext = fallbackExt; base = `${base.replace(/\.+$/, '') || 'file'}.${ext}`; }
    return { name: base, ext };
}

const OPEN = /^\s*(`{3,}|~{3,})\s*file\b[\s:=]*(?:name\s*=\s*)?["']?([^"'`]+?)["']?\s*$/i;
export type Part = { kind: 'text'; text: string } | { kind: 'file'; file: ChatFile; open: boolean };

/**
 * A reply split into what is said and the files in it. A file closes on a line holding only
 * its own marker, as long or longer, so a document may contain ordinary ``` blocks. A model
 * that opens with three backticks and then uses them inside: an inner block that is opened
 * with a language is skipped as a pair. A reply cut off in the middle still gives its file.
 */
export function splitReply(text: string): Part[] {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n'), out: Part[] = [];
    let plain: string[] = [];
    const flush = () => { const s = plain.join('\n').trim(); if (s) out.push({ kind: 'text', text: s }); plain = []; };
    for (let i = 0; i < lines.length; i++) {
        const m = OPEN.exec(lines[i]!);
        if (!m) { plain.push(lines[i]!); continue; }
        flush();
        const mark = m[1]![0]!, size = m[1]!.length, body: string[] = [];
        let inner = false, closed = false;
        for (i++; i < lines.length; i++) {
            const f = /^\s*(`{3,}|~{3,})\s*(\S*)\s*$/.exec(lines[i]!);
            if (f && f[1]![0] === mark && f[1]!.length >= size) {
                if (f[2]) inner = true;
                else if (inner) inner = false;
                else { closed = true; break; }
            }
            body.push(lines[i]!);
        }
        // Many models close with three marks what they opened with four. An odd number of marks in
        // the body means the last bare one was meant as the end of the file.
        if (!closed) {
            const marks = body.map((l, n) => ({ n, f: /^\s*(`{3,}|~{3,})\s*(\S*)\s*$/.exec(l) })).filter(q => q.f && q.f[1]![0] === mark), end = marks[marks.length - 1];
            if (marks.length % 2 && end && !end.f![2]) { const rest = body.splice(end.n).slice(1).join('\n').trim(); closed = true; if (rest) plain.push(rest); }
            else if (marks.length % 2 === 0) closed = /[.!?:;|)\]}>"'`*\d\u061f\u3002]\s*$/.test(body.join('\n').trimEnd());      // it ends like something finished
        }
        const { name, ext } = cleanName(m[2]!);
        const source = body.join('\n').replace(/^\n+|\s+$/g, '');
        if (source) out.push({ kind: 'file', file: { name, ext, kind: kindOfExt(ext) || 'text', source }, open: !closed });
    }
    flush();
    return out;
}
/** The reply in words only, for a voice, a preview line or a copy. */
export const spokenReply = (text: string): string => splitReply(text).filter((p): p is Extract<Part, { kind: 'text' }> => p.kind === 'text').map(p => p.text).join('\n\n');

/* ---------------- does the reader want a file? ---------------- */
const NOUN = /\b(excel|xlsx|spreadsheet|csv|pdf|docx|pptx|power\s?point|slides?|slide deck|word (?:file|doc(?:ument)?)|text file|markdown file|html file|json file|download(?:able)?|file)\b|إكسل|اكسل|بي دي اف|وورد|بوربوينت|عرض تقديمي|جدول بيانات|ملف|表格文件|电子表格|文件|文档|幻灯片|演示文稿/i;
const MAKE = /\b(make|create|generate|build|write|produce|prepare|export|save|give|send|convert|turn|put|design|draft|need|want)\b|أنشئ|انشئ|أنشيء|اعمل|اصنع|اكتب|ولّد|ولد|جهز|جهّز|حوّل|حول|صدّر|احفظ|أعطني|اعطني|أريد|اريد|生成|创建|制作|写|导出|保存|做|转换|给我/i;
const ABOUT = /\b(how (?:do|can|to|does)|what is|what are|explain|why)\b|كيف|ما هو|ما هي|اشرح|如何|怎么|什么是/i;
/** "Make me an Excel file of..." yes; "How do I open a file in Python?" no. */
export function wantsFile(q: string): boolean {
    const s = String(q || '');
    if (!NOUN.test(s) || !MAKE.test(s)) return false;
    return !(ABOUT.test(s) && !/\b(as|in|into) (?:an? )?(excel|csv|pdf|word|power\s?point)|\b(excel|csv|pdf|word|docx|xlsx|pptx)\b.*\b(for me|download)/i.test(s) && /^\s*(how|what|why|explain|كيف|ما |اشرح|如何|怎么|什么)/i.test(s));
}

/** The rules a model is given. The same text is in app 27 (aichat.py): check:chatfiles compares them. */
export const FILE_RULES = [
    'FILES: you CAN give the user real files. When they ask for a file, a document, a spreadsheet, a CSV, a PDF, a Word file or slides, write it as one block that opens with four backticks, the word file and a name, and closes with four backticks:',
    '````file sales-2026.xlsx',
    'Month,Sales,Cost,Profit',
    'January,1200,700,=B2-C2',
    'Total,=SUM(B2:B2),=SUM(C2:C2),=SUM(D2:D2)',
    '````',
    '- .xlsx or .csv: comma-separated rows, the first row is the header, "quotes" around a value with a comma, plain numbers with no currency sign or thousands comma. In .xlsx use real Excel formulas for anything calculated. More than one sheet: a line === Sheet name === before each.',
    '- .pdf or .docx: Markdown with one # title, ## sections, lists and | tables |. Write the whole document, complete and well organised.',
    '- .pptx: Markdown, slides separated by a line ---, each with a # title and 3 to 5 short bullets.',
    '- .txt .md .html .json .sql .py and other code: the exact contents.',
    'Before the block say in one or two sentences what the finished file holds; the user sees the real file, so never mention Markdown, blocks or converting it. Never say you cannot create or attach files, never print the contents a second time, and do not write base64.',
].join('\n');

/* ---------------- tables ---------------- */
/** RFC 4180, with a tab file read the same way. */
export function parseCsv(text: string, sep = ','): string[][] {
    const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i]!;
        if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
        if (c === '"' && !cell.trim()) { q = true; cell = ''; continue; }
        // a formula keeps its commas: =IF(A1>1,"a","b")
        if (c === sep && cell.trimStart().startsWith('=') && sep === ',' && depth(cell) > 0) { cell += c; continue; }
        if (c === sep) { row.push(cell.trim()); cell = ''; continue; }
        if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; continue; }
        cell += c;
    }
    if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
    return rows.filter(r => r.some(x => x !== ''));
}
function depth(s: string): number { let n = 0, q = false; for (const c of s) { if (c === '"') q = !q; else if (!q) n += c === '(' ? 1 : c === ')' ? -1 : 0; } return q ? 1 : n; }

export type Cell = { t: 'n'; v: number; f?: string; pct?: boolean } | { t: 's'; v: string; f?: string } | { t: 'e'; v: string; f?: string };
export interface SheetData { name: string; rows: Cell[][]; cols: number; rtl: boolean }

function literal(raw: string): Cell {
    const s = raw.trim();
    // a code, a phone number or an id with a leading zero stays text
    if (/^-?\d{1,15}(\.\d+)?$/.test(s) && !/^-?0\d/.test(s)) return { t: 'n', v: Number(s) };
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return { t: 'n', v: Number(s.replace(/,/g, '')) };
    if (/^-?\d+(\.\d+)?%$/.test(s)) return { t: 'n', v: Number(s.slice(0, -1)) / 100, pct: true };
    return { t: 's', v: raw };
}
export const MAX_ROWS = 20000;
/** The sheets of a table file, every formula worked out here so the preview and the file show results. */
export function readSheets(file: Pick<ChatFile, 'source' | 'ext'>): SheetData[] {
    const parts: { name: string; text: string }[] = [];
    let cur = { name: 'Sheet1', text: '' };
    for (const line of file.source.split('\n')) {
        const m = /^\s*={3,}\s*(.+?)\s*={3,}\s*$/.exec(line);
        if (m) { if (cur.text.trim()) parts.push(cur); cur = { name: m[1]!, text: '' }; } else cur.text += line + '\n';
    }
    if (cur.text.trim()) parts.push(cur);
    const used = new Set<string>(), book = new Workbook(); book.sheets = [];
    const raw = parts.slice(0, 20).map((p, i) => {
        let name = p.name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 28) || `Sheet${i + 1}`;
        while (used.has(name.toLowerCase())) name = `${name.slice(0, 25)} ${i + 1}`;
        used.add(name.toLowerCase());
        const tab = file.ext === 'tsv' || (!p.text.includes(',') && p.text.includes('\t'));
        const rows = p.text.trimStart().startsWith('|') ? tableRows(p.text) : parseCsv(p.text, tab ? '\t' : ',');
        book.addSheet(name);
        const sheet = book.sheets[book.sheets.length - 1]!;
        rows.slice(0, MAX_ROWS).forEach((r, y) => r.forEach((s, x) => {
            if (!s) return;
            if (s.startsWith('=') && s.length > 1) sheet.cells.set(y * 20000 + x, { f: s, v: null });
            else sheet.cells.set(y * 20000 + x, { v: literal(s).v });
        }));
        return { name, rows: rows.slice(0, MAX_ROWS), sheet };
    });
    return raw.map(({ name, rows, sheet }) => ({
        name, cols: Math.max(1, ...rows.map(r => r.length)), rtl: isRtl((rows[0] || []).join(' ')),
        rows: rows.map((r, y) => r.map((s, x): Cell => {
            if (!s.startsWith('=') || s.length < 2) return literal(s);
            let v: unknown; try { v = book.value(sheet, y, x); } catch { v = null; }
            const f = s.slice(1);
            if (isErr(v)) return { t: 'e', v: v.error, f };
            return typeof v === 'number' && Number.isFinite(v) ? { t: 'n', v, f } : { t: 's', v: v == null ? '' : String(v), f };
        })),
    }));
}
/** How a number is shown, here and in Excel's own number format. */
export function showCell(c: Cell | undefined): string {
    if (!c) return '';
    if (c.t !== 'n') return c.v;
    if (c.pct) return `${Math.round(c.v * 10000) / 100}%`;
    return Number.isInteger(c.v) ? String(c.v) : String(Math.round(c.v * 100) / 100);
}
/** CSV with the RESULTS (a formula means nothing in a CSV), and a mark so Excel reads Arabic. */
export function toCsv(sheets: SheetData[]): string {
    const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    // a text that begins like a formula must not run when the file is opened
    const safe = (c: Cell) => (c.t === 's' && /^[=+\-@\t]/.test(c.v) && !/^[-+]?[\d.,% ]+$/.test(c.v) ? `'${c.v}` : showCell(c));
    return '\ufeff' + sheets.map(s => (sheets.length > 1 ? q(s.name) + '\r\n' : '') + s.rows.map(r => r.map(c => q(safe(c))).join(',')).join('\r\n')).join('\r\n\r\n') + '\r\n';
}

/* ---------------- documents ---------------- */
export type DocBlock = MdBlock;
export const isRtl = (s: string): boolean => { const m = /[A-Za-z\u00c0-\u024f\u0400-\u04ff\u0590-\u08ff\u3040-\u9fff\uac00-\ud7af]/.exec(s); return !!m && /[\u0590-\u08ff]/.test(m[0]); };
export function tableRows(text: string): string[][] {
    const b = renderMarkdown(text).find(x => x.kind === 'table');
    return b && b.kind === 'table' ? [b.head, ...b.rows] : [];
}
/** A document's blocks. A table file asked for as a PDF or Word file becomes one table a sheet. */
export function docBlocks(file: Pick<ChatFile, 'kind' | 'source' | 'ext' | 'name'>): DocBlock[] {
    if (file.kind === 'sheet') {
        const sheets = readSheets(file);
        return [{ kind: 'heading', text: titleFromName(file.name), level: 1 }, ...sheets.flatMap((s): DocBlock[] => {
            const [head = [], ...rows] = s.rows.map(r => Array.from({ length: s.cols }, (_, i) => showCell(r[i])));
            return [...(sheets.length > 1 ? [{ kind: 'heading' as const, text: s.name, level: 2 }] : []), { kind: 'table' as const, head, rows }];
        })];
    }
    if (file.kind === 'text' || file.kind === 'web') return [{ kind: 'code', text: file.source, lang: file.ext }];
    return renderMarkdown(file.kind === 'slides' ? file.source.replace(/^\s*---+\s*$/gm, '') : file.source);
}
export const titleFromName = (name: string): string => name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().replace(/^./, c => c.toUpperCase());
export interface Slide { title: string; blocks: DocBlock[] }
/** Slides: split at ---, or at each # / ## heading when the model forgot the lines. */
export function readSlides(source: string): Slide[] {
    let parts = source.split(/^\s*-{3,}\s*$/m).map(s => s.trim()).filter(Boolean);
    if (parts.length < 2) parts = source.split(/^(?=#{1,2} )/m).map(s => s.trim()).filter(Boolean);
    return parts.slice(0, 60).map((p, i) => {
        const blocks = renderMarkdown(p), at = blocks.findIndex(b => b.kind === 'heading');
        const head = at >= 0 ? blocks.splice(at, 1)[0]! : null;
        return { title: head && head.kind === 'heading' ? head.text : `${i + 1}`, blocks };
    });
}
/** An answer kept as a document: its own first heading, or the question, is the title. */
export function answerFile(answer: string, title: string, ext: string): ChatFile {
    const words = spokenReply(answer), base = (title || 'answer').replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 50) || 'answer';
    const tables = renderMarkdown(words).filter(b => b.kind === 'table');
    if (kindOfExt(ext) === 'sheet') {
        const csv = (r: string[]) => r.map(x => (/[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x)).join(',');
        const source = tables.map((b, i) => (tables.length > 1 ? `=== Table ${i + 1} ===\n` : '') + (b.kind === 'table' ? [b.head, ...b.rows].map(r => csv(r.map(plainInline))).join('\n') : '')).join('\n');
        return { name: `${base}.${ext}`, ext, kind: 'sheet', source };
    }
    const own = /^\s*#\s/.test(words);
    return { name: `${base}.${ext}`, ext, kind: 'doc', source: own ? words : `# ${title || base}\n\n${words}` };
}
/** The format a request names, or '' when it only says "a file". */
export function askedExt(q: string): string {
    const s = String(q || '').toLowerCase();
    const named = /\.?\b(xlsx|csv|pdf|docx|pptx|html|json|txt|md)\b/.exec(s)?.[1];
    if (named) return named;
    if (/excel|spreadsheet|إكسل|اكسل|جدول بيانات|电子表格|表格/.test(s)) return 'xlsx';
    if (/power\s?point|slide|بوربوينت|عرض تقديمي|شرائح|幻灯片|演示/.test(s)) return 'pptx';
    if (/\bword\b|وورد/.test(s)) return 'docx';
    if (/بي دي اف/.test(s)) return 'pdf';
    return '';
}
/**
 * A small model (the offline one) answers with the CONTENTS and forgets the file block. The
 * contents are what matters: a table or comma-separated lines become the sheet, prose the
 * document. Null when the answer holds nothing the format could be made of.
 */
export function rescueFile(request: string, reply: string): ChatFile | null {
    const ext = askedExt(request), kind = ext ? kindOfExt(ext) : null, text = String(reply || '').trim();
    if (!kind || !text) return null;
    const topic = request.replace(/^.*?\b(?:about|of|with|for|on)\b\s*/i, '').replace(/[^\p{L}\p{N} ]+/gu, ' ').trim().split(/\s+/).slice(0, 5).join('-').toLowerCase().slice(0, 40) || 'file';
    const name = `${topic}.${ext}`, blocks = renderMarkdown(text), code = blocks.find(b => b.kind === 'code');
    if (kind === 'sheet') {
        const from = blocks.some(b => b.kind === 'table') ? answerFile(text, topic, ext).source
            : code && code.kind === 'code' ? code.text : text.split('\n').map(l => l.trim()).filter(l => l.includes(',') && !/[.!?:]$/.test(l)).join('\n');
        const read = parseCsv(from), wide = read[0]?.length || 0;
        // `Washington, D.C.` without quotes: what is over belongs to the last column, no row is lost
        const rows = read.map(r => (r.length > wide ? [...r.slice(0, wide - 1), r.slice(wide - 1).join(', ')] : r));
        if (rows.length < 2 || wide < 2 || rows.some(r => r.length < wide)) return null;
        return { name, ext, kind, source: rows.map(r => r.map(x => (/[",\n]/.test(x) && !x.startsWith('=') ? `"${x.replace(/"/g, '""')}"` : x)).join(',')).join('\n') };
    }
    if (kind === 'text' || kind === 'web') return code && code.kind === 'code' ? { name, ext, kind, source: code.text } : null;
    if (text.length < 200) return null;
    return { name, ext, kind, source: /^\s*#\s/m.test(text) ? text : `# ${titleFromName(name)}\n\n${text}` };
}
/** Marks taken off: a cell or a slide shows words, not asterisks. */
export const plainInline = (s: string): string => s.replace(/\*\*([^*\s](?:[^*]*[^*\s])?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
