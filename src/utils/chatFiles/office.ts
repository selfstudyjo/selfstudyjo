/** Excel and Word files, written directly (Office Open XML is a zip of XML parts). Plain module. */
import { zipStore } from '@/utils/interviewReport/zip';
import { inlineSpans } from '@/utils/aichatMarkdown';
import { idxToCol } from './sheets/model.mjs';
import { isRtl, showCell, type DocBlock, type SheetData } from './model';

/** Legal XML text: escaped, and without the control characters that make Office call a file corrupt. */
const x = (s: string): string => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])/g, '')
    .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PKG = 'http://schemas.openxmlformats.org/package/2006';
const rels = (list: [string, string, string][]) => `${HEAD}<Relationships xmlns="${PKG}/relationships">${list.map(([id, type, to]) => `<Relationship Id="${id}" Type="${type}" Target="${to}"/>`).join('')}</Relationships>`;
const types = (parts: [string, string][]) => `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${parts.map(([p, t]) => `<Override PartName="${p}" ContentType="${t}"/>`).join('')}</Types>`;

/* ---------------- Excel ---------------- */
const SHEET_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
/** Cell styles: 0 text, 1 header, 2 whole number, 3 decimal, 4 percent, 5-7 the same in a total row, 8 total text. */
const STYLES = `${HEAD}<styleSheet xmlns="${SHEET_NS}"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>`
    + '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4E79"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF6"/></patternFill></fill></fills>'
    + '<borders count="3"><border/><border><bottom style="hair"><color rgb="FFBFC5CE"/></bottom></border><border><top style="medium"><color rgb="FF1F4E79"/></top></border></borders>'
    + '<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="9">'
    + '<xf fontId="0" borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
    + '<xf fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
    + '<xf numFmtId="3" borderId="1" applyNumberFormat="1" applyBorder="1"/><xf numFmtId="4" borderId="1" applyNumberFormat="1" applyBorder="1"/><xf numFmtId="10" borderId="1" applyNumberFormat="1" applyBorder="1"/>'
    + '<xf numFmtId="3" fontId="2" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="4" fontId="2" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="10" fontId="2" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/><xf fontId="2" fillId="3" borderId="2" applyFont="1" applyFill="1" applyBorder="1"/>'
    + '</cellXfs></styleSheet>';
/** Years and ids are numbers nobody wants a thousands comma in. */
const PLAIN = /\b(year|id|no|number|code|zip|phone)\b|سنة|رقم|年|号/i;
const TOTAL = /^(grand )?(total|sum|average|avg)\b|^(المجموع|الإجمالي|الاجمالي|المتوسط)|^(合计|总计|平均)/i;

export function buildXlsx(sheets: SheetData[]): Uint8Array {
    const xml = sheets.map(s => {
        const width = Array.from({ length: s.cols }, (_, c) => Math.min(60, Math.max(9, ...s.rows.slice(0, 400).map(r => { const t = showCell(r[c]); let n = 0; for (const ch of t) n += ch > '\u2e80' ? 2 : 1; return n + (r[c]?.t === 'n' ? 4 : 2); }))));
        const rows = s.rows.map((r, y) => {
            const total = y > 0 && y === s.rows.length - 1 && TOTAL.test(r[0]?.v ? String(r[0].v) : '');
            const cells = Array.from({ length: s.cols }, (_, c) => {
                const v = r[c], at = `${idxToCol(c)}${y + 1}`, head = y === 0;
                if (!v || (v.v === '' && !v.f)) return total || head ? `<c r="${at}" s="${head ? 1 : 8}"/>` : '';
                const plain = PLAIN.test(String(s.rows[0]?.[c]?.v ?? ''));
                const num = v.t === 'n' ? (v.pct ? 4 : Number.isInteger(v.v) ? (plain ? 0 : 2) : 3) : 0;
                const style = head ? 1 : total ? (num >= 2 ? num + 3 : 8) : num;
                const f = v.f ? `<f>${x(v.f)}</f>` : '';
                if (v.t === 'n') return `<c r="${at}" s="${style}">${f}<v>${v.v}</v></c>`;
                if (v.t === 'e') return `<c r="${at}" s="${style}" t="e">${f}<v>${x(v.v)}</v></c>`;
                return f ? `<c r="${at}" s="${style}" t="str">${f}<v>${x(v.v)}</v></c>` : `<c r="${at}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${x(v.v.slice(0, 32000))}</t></is></c>`;
            }).join('');
            return `<row r="${y + 1}"${y ? '' : ' ht="22" customHeight="1"'}>${cells}</row>`;
        }).join('');
        const last = `${idxToCol(s.cols - 1)}${Math.max(1, s.rows.length)}`;
        return `${HEAD}<worksheet xmlns="${SHEET_NS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0"${s.rtl ? ' rightToLeft="1"' : ''}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
            + `<cols>${width.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData>${s.rows.length > 1 ? `<autoFilter ref="A1:${last}"/>` : ''}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${s.cols > 6 ? 'landscape' : 'portrait'}" fitToHeight="0"/></worksheet>`;
    });
    const M = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    return zipStore([
        { name: '[Content_Types].xml', data: types([['/xl/workbook.xml', M + 'sheet.main+xml'], ['/xl/styles.xml', M + 'styles+xml'], ...xml.map((_, i): [string, string] => [`/xl/worksheets/sheet${i + 1}.xml`, M + 'worksheet+xml'])]) },
        { name: '_rels/.rels', data: rels([['rId1', REL + '/officeDocument', 'xl/workbook.xml']]) },
        { name: 'xl/workbook.xml', data: `${HEAD}<workbook xmlns="${SHEET_NS}" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
        { name: 'xl/_rels/workbook.xml.rels', data: rels([...xml.map((_, i): [string, string, string] => [`rId${i + 1}`, REL + '/worksheet', `worksheets/sheet${i + 1}.xml`]), [`rId${xml.length + 1}`, REL + '/styles', 'styles.xml']]) },
        { name: 'xl/styles.xml', data: STYLES },
        ...xml.map((d, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: d })),
    ]);
}

/* ---------------- Word ---------------- */
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const ACCENT = '1F4E79';
function runs(text: string, rtl: boolean, extra = ''): string {
    return inlineSpans(text).map(s => {
        const code = s.kind === 'code', bold = s.kind === 'strong';
        const pr = (code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : '') + (bold ? '<w:b/><w:bCs/>' : '') + extra + (code ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF1F5"/>' : '') + (rtl && !code ? '<w:rtl/>' : '');
        return `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${x(s.text)}</w:t></w:r>`;
    }).join('');
}
function para(text: string, o: { style?: string; ppr?: string; run?: string } = {}): string {
    const rtl = isRtl(text);
    return `<w:p><w:pPr>${o.style ? `<w:pStyle w:val="${o.style}"/>` : ''}${o.ppr?.startsWith('<w:num') ? o.ppr : ''}${rtl ? '<w:bidi/>' : ''}${o.ppr && !o.ppr.startsWith('<w:num') ? o.ppr : ''}</w:pPr>${runs(text, rtl, o.run)}</w:p>`;
}
export function buildDocx(blocks: DocBlock[], title: string, lang = 'en-US'): Uint8Array {
    let lists = 0; const starts: number[] = [];
    const body = blocks.map((b, i) => {
        if (b.kind === 'heading') return para(b.text, { style: i === 0 && (b.level || 1) === 1 ? 'Title' : `Heading${Math.min(3, Math.max(1, (b.level || 2) - (blocks[0]?.kind === 'heading' && (blocks[0].level || 1) === 1 ? 1 : 0)))}` });
        if (b.kind === 'paragraph') return para(b.text);
        if (b.kind === 'quote') return para(b.text, { style: 'Quote' });
        if (b.kind === 'code') return b.text.split('\n').map(l => `<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr><w:r><w:t xml:space="preserve">${x(l)}</w:t></w:r></w:p>`).join('') + '<w:p/>';
        if (b.kind === 'list') return b.items.map(t => para(t, { ppr: '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' })).join('');
        if (b.kind === 'ordered') { starts.push(b.start || 1); const n = ++lists + 1; return b.items.map(t => para(t, { ppr: `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${n}"/></w:numPr>` })).join(''); }
        const cols = Math.max(1, b.head.length), wide = Math.floor(9360 / cols), rtl = isRtl(b.head.join(' '));
        const cell = (t: string, head: boolean, odd: boolean) => `<w:tc><w:tcPr><w:tcW w:w="${wide}" w:type="dxa"/>${head || odd ? `<w:shd w:val="clear" w:color="auto" w:fill="${head ? ACCENT : 'F3F6FA'}"/>` : ''}</w:tcPr>${para(t, { ppr: '<w:spacing w:before="40" w:after="40"/>', run: head ? '<w:b/><w:bCs/><w:color w:val="FFFFFF"/>' : '' })}</w:tc>`;
        const row = (r: string[], head: boolean, odd = false) => `<w:tr>${head ? '<w:trPr><w:tblHeader/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${Array.from({ length: cols }, (_, c) => cell(r[c] || '', head, odd)).join('')}</w:tr>`;
        return `<w:tbl><w:tblPr>${rtl ? '<w:bidiVisual/>' : ''}<w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(e => `<w:${e} w:val="single" w:sz="4" w:space="0" w:color="C9D1DC"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${wide}"/>`.repeat(cols)}</w:tblGrid>${row(b.head, true)}${b.rows.map((r, n) => row(r, false, n % 2 === 1)).join('')}</w:tbl><w:p/>`;
    }).join('');
    const style = (id: string, name: string, ppr: string, rpr: string) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
    const h = (n: number, size: number) => style(`Heading${n}`, `heading ${n}`, `<w:keepNext/><w:spacing w:before="${360 - n * 60}" w:after="80"/><w:outlineLvl w:val="${n - 1}"/>`, `<w:b/><w:bCs/><w:color w:val="${ACCENT}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`);
    const styles = `${HEAD}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="${x(lang)}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>`
        + style('Title', 'Title', `<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="${ACCENT}"/></w:pBdr><w:spacing w:after="240"/>`, `<w:b/><w:bCs/><w:color w:val="${ACCENT}"/><w:sz w:val="44"/><w:szCs w:val="44"/>`)
        + h(1, 32) + h(2, 26) + h(3, 23) + style('Quote', 'Quote', `<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="7FA3C9"/></w:pBdr><w:ind w:left="300"/>`, '<w:i/><w:iCs/><w:color w:val="475569"/>')
        + style('Code', 'Code', '<w:shd w:val="clear" w:color="auto" w:fill="F3F5F8"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/>', '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/><w:szCs w:val="19"/>') + '</w:styles>';
    const lvl = (fmt: string, text: string, start = 1) => `<w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="${start}"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="500" w:hanging="300"/></w:pPr></w:lvl>`;
    const numbering = `${HEAD}<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0">${lvl('bullet', '•')}</w:abstractNum>${starts.map((s, i) => `<w:abstractNum w:abstractNumId="${i + 1}">${lvl('decimal', '%1.', s)}</w:abstractNum>`).join('')}${[0, ...starts].map((_, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${i}"/></w:num>`).join('')}</w:numbering>`;
    const footer = `${HEAD}<w:ftr xmlns:w="${W}"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;
    const M = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
    return zipStore([
        { name: '[Content_Types].xml', data: types([['/word/document.xml', M + 'document.main+xml'], ['/word/styles.xml', M + 'styles+xml'], ['/word/numbering.xml', M + 'numbering+xml'], ['/word/footer1.xml', M + 'footer+xml'], ['/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml']]) },
        { name: '_rels/.rels', data: rels([['rId1', REL + '/officeDocument', 'word/document.xml'], ['rId2', PKG + '/relationships/metadata/core-properties', 'docProps/core.xml']]) },
        { name: 'docProps/core.xml', data: `${HEAD}<cp:coreProperties xmlns:cp="${PKG}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(title)}</dc:title></cp:coreProperties>` },
        { name: 'word/document.xml', data: `${HEAD}<w:document xmlns:w="${W}" xmlns:r="${REL}"><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1270" w:bottom="1200" w:left="1270" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>` },
        { name: 'word/_rels/document.xml.rels', data: rels([['rId1', REL + '/styles', 'styles.xml'], ['rId2', REL + '/numbering', 'numbering.xml'], ['rId3', REL + '/footer', 'footer1.xml']]) },
        { name: 'word/styles.xml', data: styles }, { name: 'word/numbering.xml', data: numbering }, { name: 'word/footer1.xml', data: footer },
    ]);
}
