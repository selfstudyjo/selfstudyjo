/**
 * The small, dependency-free half of story.ts: what a page needs to PREPARE its blocks
 * for ExplainStory. The scenes, the teaching objects and the player are a lazy chunk, so
 * a page may import this file and must not import story.ts (it would pull all of it in).
 */
export interface StoryBlock { kind: string; text?: string; items?: string[]; ordered?: boolean; language?: string; head?: string[]; rows?: string[][] }

/** The fence a lesson's film is written in (film.ts). */
export const isFilm = (b: { kind: string; language?: string }) => b.kind === 'code' && b.language === 'animation';

/** Blocks from a runbook's sections: each a heading, then its prose or its code. */
export function blocksFromSections(sections: ReadonlyArray<{ title: string; content: string; code: boolean }>): StoryBlock[] {
    const out: StoryBlock[] = [];
    for (const s of sections) {
        if (s.title) out.push({ kind: 'heading', text: s.title });
        if (s.code) out.push({ kind: 'code', text: s.content });
        else if (s.content) out.push({ kind: 'paragraph', text: s.content });
    }
    return out;
}
