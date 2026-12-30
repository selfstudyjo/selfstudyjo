// npm run check:chatfiles - files a conversation makes: found, named, worked out and written.
import fs from 'node:fs';
import { answerFile, cleanName, docBlocks, rescueFile, FILE_RULES, formatsFor, parseCsv, readSheets, readSlides, showCell, splitReply, spokenReply, toCsv, wantsFile, type ChatFile } from '../../src/utils/chatFiles/model';
import { buildDocx, buildXlsx } from '../../src/utils/chatFiles/office';
import { renderMarkdown } from '../../src/utils/aichatMarkdown';
import { unzipStore } from '../../src/utils/interviewReport/zip';

let bad = 0;
const ok = (n: string, v: unknown, d?: unknown) => { console.log(`  ${v ? 'ok  ' : 'FAIL'}  ${n}`); if (!v) { bad++; if (d !== undefined) console.log('       ', JSON.stringify(d)); } };
const T = '`'.repeat(3), F = '`'.repeat(4);
const reply = `Here is the budget.\n\n${F}file budget.xlsx\nItem,Q1,Q2,Total\n"Rent, office",1200,1300,=B2+C2\nPaper,50.5,20,=SUM(B3:C3)\nTotal,=SUM(B2:B3),=SUM(C2:C3),=SUM(D2:D3)\n${F}\nAnything else?`;
const p = splitReply(reply);
ok('a reply is cut into words, file, words', p.map(x => x.kind).join() === 'text,file,text', p);
const file = (p[1] as { file: ChatFile }).file;
ok('the file has its name and kind', file.name === 'budget.xlsx' && file.kind === 'sheet');
const [sheet] = readSheets(file);
ok('a comma inside quotes stays in its cell', sheet!.rows[1]![0]!.v === 'Rent, office', sheet!.rows[1]);
ok('formulas are worked out, also through other formulas', showCell(sheet!.rows[3]![3]) === '2570.5', sheet!.rows[3]);
ok('a formula keeps its commas', parseCsv('A,B\n=IF(1>0,"x","y"),2')[1]!.length === 2, parseCsv('A,B\n=IF(1>0,"x","y"),2'));
ok('a wrong formula is shown as an error, not as a number', readSheets({ ext: 'xlsx', source: 'A\n=1/0' })[0]!.rows[1]![0]!.t === 'e');
ok('a leading zero is not a number', readSheets({ ext: 'csv', source: 'Phone\n0791234567' })[0]!.rows[1]![0]!.v === '0791234567');
ok('several sheets', readSheets({ ext: 'xlsx', source: '=== One ===\na,b\n1,2\n=== Two ===\nc\n3' }).map(s => s.name).join() === 'One,Two');
ok('a CSV holds results, marked as UTF-8', toCsv([sheet!]).startsWith('\ufeff') && toCsv([sheet!]).includes('2570.5') && !toCsv([sheet!]).includes('=SUM'));
ok('text that begins like a formula cannot run in a CSV', toCsv(readSheets({ ext: 'csv', source: 'A\n@cmd' })).includes("'@cmd"));
const nested = splitReply(`${F}file guide.pdf\n# Guide\n\n${T}bash\nls -la\n${T}\n\n## End\n${F}\nbye`);
ok('code inside a document does not end the file', nested.length === 2 && (nested[0] as any).file.source.includes('## End'), nested);
const three = splitReply(`${T}file guide.md\n# G\n${T}sql\nSELECT 1\n${T}\nmore\n${T}\nbye`);
ok('the same with three backticks', three.length === 2 && (three[0] as any).file.source.endsWith('more'), three);
ok('a reply cut short still gives its file, and says so', (splitReply(`${F}file a.md\n# T\nThe first step is to`)[0] as any).open === true);
const loose = splitReply(`${F}file j.pdf\n# J\n${T}sql\nSELECT 1\n${T}\nEnd.\n${T}\nThat is it.`);
ok('closed with three marks after four: complete, and the words after it are kept', loose.length === 2 && (loose[0] as any).open === false && (loose[0] as any).file.source.endsWith('End.') && loose[1]!.kind === 'text', loose);
ok('ordinary code is not a file', splitReply(`${T}python\nprint(1)\n${T}`)[0]!.kind === 'text');
ok('the voice does not read the file', spokenReply(reply) === 'Here is the budget.\n\nAnything else?');
ok('a name cannot carry a path', cleanName('../../etc/pass:wd.pdf').name === 'passwd.pdf' && cleanName('run.exe').ext === 'txt', [cleanName('../../etc/pass:wd.pdf'), cleanName('run.exe')]);
ok('what it was asked for comes first', formatsFor({ kind: 'doc', ext: 'docx' }).join() === 'docx,pdf,md');
for (const q of ['Make me an Excel file of 5 countries', 'can you create a pdf about python?', 'give me that as a CSV', 'أنشئ ملف إكسل للميزانية', '生成一个PDF文件']) ok('wants a file: ' + q, wantsFile(q));
for (const q of ['What is a PDF?', 'How do I open a file in Python?', 'Explain subnetting', 'كيف أفتح ملف في بايثون؟']) ok('does not: ' + q, !wantsFile(q));
ok('contents without the file block still become the file', rescueFile('Make a CSV file of capitals', 'Sure!\n\n```\nCountry,Capital\nJordan,Amman\nFrance,Paris\n```')?.source === 'Country,Capital\nJordan,Amman\nFrance,Paris' && !!rescueFile('Make an Excel file of capitals', '| Country | Capital |\n|---|---|\n| Jordan | Amman |'));
ok('an unquoted comma loses no row', readSheets(rescueFile('Make a CSV file of capitals', '```csv\nCountry,Capital\nJapan,Tokyo\nUnited States,Washington, D.C.\n```')!)[0]!.rows[2]![1]!.v === 'Washington, D.C.');
ok('a sentence is not a table', rescueFile('Make a CSV file of capitals', 'France, Jordan, and Japan are countries.') === null);
const md = '# Report\n\nText with **bold** and `code`.\n\n| Name | Score |\n|---|---:|\n| Sara | 90 |\n| Ali |\n\n1. one\n2. two\n\n> note';
const kinds = renderMarkdown(md).map(b => b.kind).join();
ok('a table is a table, a short row is filled', kinds === 'heading,paragraph,table,ordered,quote' && (renderMarkdown(md)[2] as any).rows[1].length === 2, kinds);
ok('a pipe in a sentence is not a table', renderMarkdown('Use ls | grep x\nthen --- done').every(b => b.kind === 'paragraph'));
ok('an answer keeps its table as a sheet', readSheets(answerFile(md, 'scores', 'xlsx'))[0]!.rows.length === 3);
ok('slides split at the lines', readSlides('# A\n- x\n---\n# B\n- y').map(s => s.title).join() === 'A,B');
const text = (z: ReturnType<typeof unzipStore>, n: string) => new TextDecoder().decode(z.find(e => e.name === n)!.data);
/** Every tag closed in order: what Office checks first. */
const wellFormed = (x: string) => { const st: string[] = []; for (const m of x.matchAll(/<(\/?)([\w:]+)([^<>]*?)(\/?)>/g)) { if (m[4]) continue; if (m[1]) { if (st.pop() !== m[2]) return false; } else st.push(m[2]!); } return !st.length && !/&(?!amp;|lt;|gt;|quot;|#)/.test(x); };
fs.mkdirSync('tools/chatfiles-check/dist/out', { recursive: true });
for (const [name, bytes] of [['a.xlsx', buildXlsx(readSheets({ ext: 'xlsx', source: file.source + '\n=== عربي ===\nالاسم,العدد\nعلي & <x>,5' }))], ['a.docx', buildDocx(docBlocks({ kind: 'doc', ext: 'docx', name: 'a.docx', source: md + '\n\n## القسم\n\nنص عربي\n\n- a\n- b' }), 'Report')]] as const) {
    const z = unzipStore(bytes);
    ok(name + ': every part is well formed and undamaged', z.every(e => e.crcOk && wellFormed(new TextDecoder().decode(e.data).replace(/^<\?xml[^>]*>/, ''))), z.filter(e => !wellFormed(new TextDecoder().decode(e.data).replace(/^<\?xml[^>]*>/, ''))).map(e => e.name));
    fs.writeFileSync('tools/chatfiles-check/dist/out/' + name, bytes);
    if (name === 'a.xlsx') ok('the sheet holds the formula and its result', /<f>SUM\(D2:D3\)<\/f><v>2570.5<\/v>/.test(text(z, 'xl/worksheets/sheet1.xml')));
}
// the rules a model is given are the same here and on app 27
const py = '../selfstudyai/aichat.py';
if (fs.existsSync(py)) { const s = fs.readFileSync(py, 'utf8'), a = s.indexOf('FILE_RULES = ('), body = s.slice(a, s.indexOf('\n)', a)); const got = [...body.matchAll(/^\s+("(?:[^"\\]|\\.)*")/gm)].map(m => JSON.parse(m[1]!)).join(''); ok('app 27 gives the same rules', got === FILE_RULES, got.slice(0, 200)); } else console.log('  skip  app 27 is not checked out here');
console.log(bad ? `\n${bad} FAILED` : '\nAll chat file checks passed.'); process.exit(bad ? 1 : 0);
