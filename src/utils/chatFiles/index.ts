/** Builds a conversation's file in the format asked for. Loaded on the first Preview or Download. */
import { docBlocks, readSheets, readSlides, titleFromName, toCsv, type ChatFile } from './model';

export const MIME: Record<string, string> = {
    pdf: 'application/pdf', csv: 'text/csv;charset=utf-8', html: 'text/html;charset=utf-8', json: 'application/json', md: 'text/markdown;charset=utf-8', svg: 'image/svg+xml',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
export async function buildFile(file: ChatFile, ext: string, lang = 'en'): Promise<Blob> {
    const title = titleFromName(file.name), type = MIME[ext] || 'text/plain;charset=utf-8';
    let data: Uint8Array | string;
    if (ext === 'xlsx') data = (await import('./office')).buildXlsx(readSheets(file));
    else if (ext === 'csv') data = toCsv(readSheets(file));
    else if (ext === 'docx') data = (await import('./office')).buildDocx(docBlocks(file), title, lang);
    else if (ext === 'pdf') data = await (await import('./pdf')).buildDocPdf(docBlocks(file), title, lang);
    else if (ext === 'pptx') data = await (await import('./slides')).buildPptx(readSlides(file.source), title);
    else data = file.source;
    return new Blob([data as BlobPart], { type });
}
export async function saveFile(file: ChatFile, ext: string, lang = 'en'): Promise<void> {
    const url = URL.createObjectURL(await buildFile(file, ext, lang)), a = document.createElement('a');
    a.href = url; a.download = file.name.replace(/\.[^.]+$/, '') + '.' + ext;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
}
