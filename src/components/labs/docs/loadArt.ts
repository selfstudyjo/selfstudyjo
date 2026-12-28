/**
 * Fills the art shelf (labDocs2d/art.ts): the Self-Study Roblox library models the 3D stages
 * already ship, and the line icons of the assistant's lessons. Once a page load, after a
 * press; a failure leaves the drawn objects in place and is not retried in a loop.
 */
import type { VNode } from 'vue';
import { fillShelf, setIconWords, type IconNode } from '@/utils/labDocs2d/art';

let job: Promise<void> | null = null;
export function loadArt(): Promise<void> {
  if (!job) job = (async () => {
    const [lib, icons, lesson] = await Promise.all([
      import('@/stage3d/library/kit').then((m) => m.loadLibrary()).catch(() => null),
      import('@/components/assistant/teachIcons').catch(() => null),
      import('@/utils/teachLesson').catch(() => null),
    ]);
    const nodes: Record<string, IconNode> = {};
    // a Lucide icon is a function that hands its shapes to the Icon component: read them off that
    for (const [id, icon] of Object.entries(icons?.TEACH_ICON_COMPONENTS || {})) {
      try { const node = (icon as unknown as (p: object, c: object) => VNode)({}, { slots: {}, attrs: {} }).props?.iconNode; if (node) nodes[id] = node as IconNode; } catch { /* drawn without it */ }
    }
    if (lesson) setIconWords(lesson.TEACH_ICONS);
    const models = Object.fromEntries(Object.entries(lib?.assets || {}).map(([key, a]) => [key, a.parts]));
    fillShelf({ colors: lib?.colors || [], models: models as never, icons: nodes });
  })();
  return job;
}
