// The teaching objects and the generated stories, posed - `npx vite tools/story-gallery` (?mode=light, ?sheet=1)
import { Gfx, beatStart } from '../../src/utils/labDocs2d/explainers';
import { buildStory } from '../../src/utils/labDocs2d/story';
import { EDU_OBJECTS, drawObject } from '../../src/utils/labDocs2d/eduObjects';
const params = new URLSearchParams(location.search);
const dark = params.get('mode') !== 'light';
const pal = dark ? { ink: '#e5e7eb', muted: '#9ca3af', accent: '#667eea', accent2: '#f472b6', accent3: '#22d3ee', surface: '#f8fafc', good: '#22c55e', bad: '#ef4444' }
  : { ink: '#1e293b', muted: '#475569', accent: '#1d4ed8', accent2: '#be185d', accent3: '#0e7490', surface: '#fff', good: '#059669', bad: '#dc2626' };
const root = document.getElementById('g')!;
if (params.get('sheet')) {
  const c = document.createElement('canvas'); const cols = 24, cell = 120; const rows = Math.ceil(EDU_OBJECTS.length / cols);
  c.width = cols * cell; c.height = rows * cell;
  const g = new Gfx(c.getContext('2d')!, pal);
  g.ctx.fillStyle = dark ? '#141a2e' : '#fff'; g.ctx.fillRect(0, 0, c.width, c.height);
  EDU_OBJECTS.forEach((o, i) => { const x = (i % cols) * cell + cell / 2, y = Math.floor(i / cols) * cell + cell / 2 + 6;
    g.at(x, y, 0.55, () => drawObject(g, o, 1.3, 0)); g.text(o.name.slice(0, 16), x, y + 50, { size: 10, weight: 600 }); });
  root.append(c);
} else {
  const samples = [
    { title: 'Kubernetes Pod', text: 'A pod is the smallest deployable unit in Kubernetes. It wraps one or more containers that share a network namespace and storage volumes. The scheduler places each pod on a node. A Deployment keeps the right number of pod replicas running and replaces a pod that fails.' },
    { title: 'Terraform state', text: 'Terraform records what it created in a state file. The plan compares your configuration with the state and the real resources in AWS. Apply makes the changes and writes the new state, so the next plan knows what already exists.' },
    { title: 'Deploy a Django app', steps: ['Create the virtual environment: python -m venv env keeps the packages apart.', 'Run the migrations: the ORM turns each model into a SQL table.', 'Start the web server: Nginx forwards each HTTP request to the Django app.'], text: '' },
  ];
  for (const s of samples) {
    const ex = buildStory(s as any);
    ex.beats.forEach((b, i) => {
      const wrap = document.createElement('div');
      const c = document.createElement('canvas'); c.width = 960; c.height = 440;
      const g = new Gfx(c.getContext('2d')!, pal);
      g.background(); ex.draw(g, { t: beatStart(ex.beats, i) + b.dur * 0.7, beat: i, k: 0.7 });
      const p = document.createElement('p'); p.textContent = `[${s.title}] ${b.caption}  -- objects: ${ex.objects.map((o) => o.name).join(', ')}`;
      wrap.append(c, p); root.append(wrap);
    });
  }
}
(window as any).done = true;
