import { Gfx, W, H, buildExplainer, beatStart } from '../../src/utils/labDocs2d/explainers';
import { SCENE_KINDS } from '../../src/utils/labDocs';
const params = new URLSearchParams(location.search);
const dark = params.get('mode') !== 'light';
const pal = dark ? { ink: '#e5e7eb', muted: '#9ca3af', accent: '#667eea', accent2: '#f472b6', accent3: '#22d3ee', surface: '#f8fafc', good: '#22c55e', bad: '#ef4444' }
  : { ink: '#1e293b', muted: '#475569', accent: '#1d4ed8', accent2: '#be185d', accent3: '#0e7490', surface: '#fff', good: '#059669', bad: '#dc2626' };
const kinds = (params.get('kinds') || SCENE_KINDS.join(',')).split(',');
const root = document.getElementById('g')!;
for (const kind of kinds) {
  const ex = buildExplainer(kind as never, ['Client', 'Load balancer', 'Server', 'Node C'])!;
  ex.beats.forEach((b, i) => {
    const wrap = document.createElement('div');
    const c = document.createElement('canvas'); c.width = 960; c.height = 440;
    const g = new Gfx(c.getContext('2d')!, pal);
    g.background(); ex.draw(g, { t: beatStart(ex.beats, i) + b.dur * 0.7, beat: i, k: 0.7 });
    const p = document.createElement('p'); p.textContent = `[${kind}] ${b.caption}`;
    wrap.append(c, p); root.append(wrap);
  });
}
(window as any).done = true;
