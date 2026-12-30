/** A long page is taught, not only read: a plan, parts, and questions with time to think. */
import { buildStory, THINK } from '../../src/utils/labDocs2d/story';
export function taught(check: (name: string, ok: boolean, detail?: unknown) => void): void {
    const p = (a: string, b: string, c: string) => [{ kind: 'heading' as const, text: a }, { kind: 'paragraph' as const, text: b }, { kind: 'paragraph' as const, text: c }, { kind: 'list' as const, items: ['Open the console.', 'Create the network.'] }];
    const s = buildStory({ title: 'Subnets', blocks: [...p('What a subnet is', 'A subnet is a range of addresses inside a network. It keeps machines apart.', 'Each subnet lives in one zone, and a zone may hold several of them.'), ...p('Routes', 'Traffic leaves a subnet through a route table that names a target.', 'Without a route the packet is dropped.'), ...p('Limits', 'Five addresses of every subnet are reserved by the provider.', 'Plan the size before you create it.')] });
    const c = s.beats.map(b => b.caption), q = c.findIndex(x => x.startsWith('Quick check.'));
    check('a page of three parts opens with its plan', c[1]!.startsWith('Here is our plan') && c[1]!.includes('Routes') && c[1]!.includes('Limits'), c.slice(0, 3));
    check('each part says which one it is', c.some(x => x.startsWith('Part 2 of 3: Routes')), c);
    check('a part ends with a question about its own term, and quiet to think in', q > 0 && c[q]!.includes('What is a subnet?') && s.beats[q]!.rest === THINK, c[q]);
    check('and the answer is the page\'s own sentence', c[q + 1] === 'The answer: A subnet is a range of addresses inside a network.', c[q + 1]);
    check('a short page is not weighed down with any of it', buildStory({ title: 'X', text: 'A disk stores files. It is slow.' }).beats.every(b => !/plan for this|Quick check/.test(b.caption)));
}
