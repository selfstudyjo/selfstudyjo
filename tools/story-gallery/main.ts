// The teaching objects and the generated stories, posed - `npx vite tools/story-gallery` (?mode=light, ?sheet=1)
import { Gfx, beatStart } from '../../src/utils/labDocs2d/explainers';
import { buildStory } from '../../src/utils/labDocs2d/story';
import { buildExample, NARROW } from '../../src/utils/labDocs2d/example';
import { blocks } from '../../src/utils/lessonContent';
import { EDU_OBJECTS, drawObject } from '../../src/utils/labDocs2d/eduObjects';
const params = new URLSearchParams(location.search);
const dark = params.get('mode') !== 'light';
const pal = dark ? { ink: '#e5e7eb', muted: '#9ca3af', accent: '#667eea', accent2: '#f472b6', accent3: '#22d3ee', surface: '#f8fafc', good: '#22c55e', bad: '#ef4444' }
  : { ink: '#1e293b', muted: '#475569', accent: '#1d4ed8', accent2: '#be185d', accent3: '#0e7490', surface: '#fff', good: '#059669', bad: '#dc2626' };
const root = document.getElementById('g')!;
/** ?film=1: every scene kind a lesson film can use (film.ts), one line each. */
const FILM = `chat user: My jacket arrived with a torn sleeve ; claude: I am sorry. What is your order number? ; tool: get_order("A-1042") || A conversation with a tool call in it.
flow Customer > DeskMate > Claude > Order tools > Answer || The request moves through the parts.
loop Ask Claude > tool_use > Run the tool > Send result @ until end_turn || The agentic loop.
stack System 12, Tools 18, History 50, Reply 14 / 100 @ Context window || Everything must fit.
tokens Re|funds| take| five| working| days|. || One piece at a time.
gate Request ? Deny rule ? Hook ? Ask a person ? Run ! 2 || The hook stops it.
compare Workflow: fixed steps, cheap, easy to test / Agent: chooses steps, flexible, needs limits || Two designs.
bars Opus 5.6 20, Sonnet 5.6 10, Haiku 5.5 0.5 @ dollars per million output tokens || Prices.
code while True: ¦     r = client.messages.create(...) ¦     if r.stop_reason != "tool_use": ¦         break ¦     run_tools(r) || The loop in code.
term $ claude -p "run the tests" ¦ Bash(pytest) denied ¦ $ claude -p "run the tests" --allowedTools "Bash" ¦ 12 passed || Say yes before the run.
tree Coordinator > Reviews reader, Returns reader, Stock checker || Two directions.
events message_start, content_block_start, content_block_delta, content_block_stop, message_delta, message_stop || The order of events.
points Check stop_reason ; Parse the JSON ; Check the values || Three checks.
big 401 @ Fix the key, do not retry || One status code.`;
/** ?example=1 (&narrow=1): the practical example of every page in ./sample.json ([{title, content}]), one tile per beat. */
if (params.get('example')) {
  const narrow = !!params.get('narrow'), w = narrow ? NARROW : 960, at = Number(params.get('k') || 0.7);
  const pages: Array<{ title: string; content: string }> = await fetch('./sample.json').then((r) => r.json());
  for (const page of pages) {
    const ex = buildExample({ title: page.title, blocks: blocks(page.content) as any }); ex.setWidth(w);
    ex.beats.forEach((b, i) => {
      const wrap = document.createElement('div'), c = document.createElement('canvas'); c.width = w * 1.5; c.height = 660; c.style.width = `${w / 2}px`;
      const g = new Gfx(c.getContext('2d')!, pal); g.ctx.scale(1.5, 1.5);
      g.background(); ex.draw(g, { t: 1.2, beat: i, k: at });
      const p = document.createElement('p'); p.textContent = `${b.kind}: ${b.caption}`; wrap.append(c, p); root.append(wrap);
    });
  }
} else if (params.get('sheet')) {
  const c = document.createElement('canvas'); const cols = 24, cell = 120; const rows = Math.ceil(EDU_OBJECTS.length / cols);
  c.width = cols * cell; c.height = rows * cell;
  const g = new Gfx(c.getContext('2d')!, pal);
  g.ctx.fillStyle = dark ? '#141a2e' : '#fff'; g.ctx.fillRect(0, 0, c.width, c.height);
  EDU_OBJECTS.forEach((o, i) => { const x = (i % cols) * cell + cell / 2, y = Math.floor(i / cols) * cell + cell / 2 + 6;
    g.at(x, y, 0.55, () => drawObject(g, o, 1.3, 0)); g.text(o.name.slice(0, 16), x, y + 50, { size: 10, weight: 600 }); });
  root.append(c);
} else {
  const samples = params.get('film') ? [{ title: 'Every film scene', blocks: [{ kind: 'code', language: 'animation', text: FILM }] }] : [
    { title: "Runbook: Orchestration - repairing a dbt incremental model", blocks: [
      { kind: "heading", text: "What this runbook is for" }, { kind: "paragraph", text: "Use this runbook when an incremental dbt model such as fct_orders has wrong or duplicated rows. It shows how to measure, fix and rebuild safely." },
      { kind: "heading", text: "Step 1 - Measure the damage" }, { kind: "paragraph", text: "Check the unique key and compare the model with its source for the affected dates before changing anything." },
      { kind: "heading", text: "Find duplicate keys in the model" }, { kind: "code", text: "select order_id, count(*) as copies\nfrom ANALYTICS.MARTS.fct_orders\ngroup by order_id having count(*) > 1" },
      { kind: "heading", text: "Run a targeted full refresh with tests" }, { kind: "code", text: "dbt build --select fct_orders+ --full-refresh --target prod" },
      { kind: "heading", text: "Never full-refresh a snapshot" }, { kind: "list", items: ["A snapshot holds history the source has overwritten", "Rebuilding it destroys that history", "Restore from a backup instead"] } ] },
    { title: "Terraform state", text: "Terraform records what it created in a state file. The plan compares your configuration with the state and the real resources in AWS.", example: "You add a second EC2 instance to main.tf; terraform plan shows one to add, and apply creates only that one.", ask: "How does Terraform state work in practice?" },
  ];
  for (const s of samples) {
    const ex = buildStory(s as any); console.log(ex.beats.map((b) => b.scene).join(","));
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
