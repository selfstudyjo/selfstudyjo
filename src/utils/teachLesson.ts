/**
 * src/utils/teachLesson.ts — the assistant as a TEACHER.
 *
 * When a reader asks Noor to explain something ("explain Microsoft Azure",
 * "teach me Docker volumes", "how does DNS work?"), her reply may carry a
 * `lesson`: a short sequence of animated SCENES, each a layout of icons with
 * labels and one or two sentences of narration, plus tips and links to the
 * official documentation.
 *
 * Plain: no Vue, no DOM, no icon components, so `npm run check:assistant`
 * drives it in node. The view maps an icon id to a drawn glyph
 * (components/assistant/teachIcons.ts) — the CATALOGUE lives here so the
 * prompt and the validator read the same list.
 *
 * WHY A CLOSED CATALOGUE: a model asked for "an icon" invents names, and a
 * made-up name renders as an empty square. Ids not in `TEACH_ICONS` are
 * replaced with the closest keyword match, then with a neutral dot.
 *
 * WHY DOCS ARE IDS, NOT URLS: a model writes plausible deep links that 404,
 * and a link on this platform's own assistant is a promise. It picks an id from
 * `DOCS` (an official site) plus an optional search query, and the URL is built
 * here from an allow-listed template.
 */

import DEMOS from './assistantDemos.json';

export type TeachLayout = 'flow' | 'hub' | 'stack' | 'compare' | 'cycle' | 'list' | 'steps' | 'code' | 'float' | 'hero' | 'demo';
export const TEACH_LAYOUTS: readonly TeachLayout[] = ['flow', 'hub', 'stack', 'compare', 'cycle', 'list', 'steps', 'code', 'float', 'hero', 'demo'];

/* ------------------------------------------------------------------ *
 * DEMOS - the assistant's own read-only screen (assistantDemos.json).
 *
 * She opens a tool (a terminal, a Python editor, the Azure portal...) and
 * drives it with a visible cursor and keyboard; the student watches and cannot
 * touch it. A demo is DATA: steps that name a target from the tool's closed
 * list, so a model cannot point the cursor at something that is not drawn.
 * Unknown tools are dropped, unknown targets are dropped step by step.
 * ------------------------------------------------------------------ */
export type DemoStepKind = 'click' | 'type' | 'run' | 'output' | 'grid' | 'note';
export interface DemoStep { do: DemoStepKind; target: string; text: string; output: string; columns: string[]; rows: string[][] }
export interface Demo { tool: string; steps: DemoStep[] }
export interface DemoTool {
    title: string; kind: 'terminal' | 'editor' | 'query' | 'browser' | 'portal'; keywords: string;
    targets: Record<string, string>; nav?: Record<string, string>;
    prompt?: string; file?: string; language?: string; url?: string; brand?: string;
}
export interface DemoRecipe { id: string; match: string[]; title: string; tool: string; say: string; steps: unknown[] }
export const DEMO_TOOLS: Record<string, DemoTool> = (DEMOS as { tools: Record<string, DemoTool> }).tools;
export const DEMO_RECIPES: DemoRecipe[] = (DEMOS as { recipes: DemoRecipe[] }).recipes;
export const MAX_DEMO_STEPS = 14;

/** Is this a target the tool actually draws? `nav:<id>` reaches a portal's menu. */
export function demoTargetOk(tool: DemoTool, target: string): boolean {
    if (target.startsWith('nav:')) return !!tool.nav && !!tool.nav[target.slice(4)];
    return !!tool.targets[target];
}

export function normaliseDemo(raw: unknown): Demo | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, any>;
    const toolId = String(r.tool || '').toLowerCase().trim();
    const tool = DEMO_TOOLS[toolId];
    if (!tool) return null;
    const kinds: DemoStepKind[] = ['click', 'type', 'run', 'output', 'grid', 'note'];
    const steps: DemoStep[] = (Array.isArray(r.steps) ? r.steps : []).flatMap((st: any) => {
        if (!st || typeof st !== 'object') return [];
        const kind = String(st.do || '').toLowerCase() as DemoStepKind;
        if (!kinds.includes(kind)) return [];
        const target = String(st.target || '').trim();
        if ((kind === 'click' || kind === 'type') && !demoTargetOk(tool, target)) return [];
        if (kind === 'run' && tool.kind !== 'terminal') return [];
        const text = String(st.text ?? '').slice(0, 900);
        if ((kind === 'type' || kind === 'run' || kind === 'note' || kind === 'output') && !text.trim()) return [];
        const columns = Array.isArray(st.columns) ? st.columns.slice(0, 6).map((c: unknown) => String(c).slice(0, 30)) : [];
        const rows = Array.isArray(st.rows) ? st.rows.slice(0, 8).map((row: unknown) =>
            (Array.isArray(row) ? row : []).slice(0, 6).map(c => String(c ?? '').slice(0, 40))) : [];
        if (kind === 'grid' && !columns.length) return [];
        return [{ do: kind, target, text, output: String(st.output ?? '').slice(0, 900), columns, rows }];
    }).slice(0, MAX_DEMO_STEPS);
    return steps.length ? { tool: toolId, steps } : null;
}

/** A ready-made demo for a request the JSON model recognises ("show me git commit"). */
export function findRecipe(question: string): DemoRecipe | null {
    const q = ` ${question.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ')} `;
    let best: DemoRecipe | null = null, score = 0;
    for (const r of DEMO_RECIPES) {
        for (const m of r.match) {
            const words = m.toLowerCase().split(' ');
            const hit = words.filter(w => q.includes(` ${w} `)).length;
            const s = hit === words.length ? hit + 1 : 0;
            if (s > score) { score = s; best = r; }
        }
    }
    return best;
}

/** A recipe as a one-scene lesson the board can play. */
export function recipeLesson(r: DemoRecipe): Lesson | null {
    const demo = normaliseDemo({ tool: r.tool, steps: r.steps });
    if (!demo) return null;
    return { title: r.title, tips: [], docs: [],
        scenes: [{ layout: 'demo', title: r.title, say: r.say, items: [], code: '', demo }] };
}

/** id -> keywords. The ids are what the model writes; keywords help repair a near miss. */
export const TEACH_ICONS: Record<string, string> = {
    // cloud & infrastructure
    cloud: 'cloud azure aws gcp internet saas', 'cloud-upload': 'upload deploy push', 'cloud-download': 'download pull',
    server: 'server host vm machine compute', 'server-cog': 'managed service configure', database: 'database sql db storage table',
    'database-backup': 'backup restore snapshot', 'hard-drive': 'disk storage volume blob', cpu: 'cpu processor compute core',
    memory: 'ram memory cache', container: 'container docker image pod', boxes: 'microservices kubernetes cluster services',
    box: 'package artifact module', layers: 'layers tiers stack architecture', network: 'network topology vnet vpc',
    router: 'router gateway nat', globe: 'web global region dns internet', wifi: 'wifi wireless', cable: 'cable ethernet link',
    satellite: 'satellite remote edge', plug: 'plugin connector integration api', webhook: 'webhook event trigger',
    power: 'power start stop', gauge: 'performance metric speed sla', activity: 'monitoring health telemetry',
    // security
    shield: 'security protection firewall defender', 'shield-check': 'compliance secure verified policy', lock: 'lock encryption private',
    unlock: 'unlock open public access', key: 'key secret vault credential', fingerprint: 'identity biometric auth',
    'scan-face': 'face recognition identity', eye: 'view watch observe audit', 'eye-off': 'hidden privacy', bug: 'bug vulnerability error',
    siren: 'alert incident alarm', 'user-check': 'authorized identity verified user',
    // people & org
    user: 'user person student account', users: 'users team group people', 'user-cog': 'admin operator role',
    building: 'company organization tenant office', briefcase: 'business job work', handshake: 'partnership agreement deal',
    presentation: 'teach lecture slides', megaphone: 'announce marketing', 'message': 'message chat comment',
    messages: 'conversation chat discussion', mail: 'email mail notification', phone: 'phone call', bell: 'notification alert',
    // development
    code: 'code programming source', 'code-xml': 'html xml markup', braces: 'json object function', terminal: 'terminal shell cli command bash',
    'file-code': 'script file source code', file: 'file document', 'file-text': 'text document report', folder: 'folder directory',
    'folder-tree': 'tree hierarchy structure', 'git-branch': 'git branch version', 'git-merge': 'merge git', 'git-pull-request': 'pull request review',
    'git-commit': 'commit git history', workflow: 'pipeline workflow ci cd automation', rocket: 'launch deploy release',
    wrench: 'tool fix configure', hammer: 'build compile', settings: 'settings config options', puzzle: 'module component extension',
    'test-tube': 'test experiment qa', flask: 'lab science experiment', binary: 'binary bits data', hash: 'hash id number',
    'app-window': 'application app window ui', dashboard: 'dashboard portal console', table: 'table grid spreadsheet data',
    search: 'search query find', filter: 'filter select where', 'list-checks': 'checklist tasks requirements', clipboard: 'plan tasks list',
    // data & AI
    brain: 'ai brain think model neural', bot: 'bot agent assistant chatbot', sparkles: 'ai magic generate new', 'wand': 'automation magic',
    'bar-chart': 'chart statistics analytics bar', 'line-chart': 'trend chart time series', 'pie-chart': 'share proportion pie',
    'trending-up': 'growth increase', sigma: 'sum math statistics', calculator: 'calculate math', percent: 'percent ratio',
    atom: 'physics science atom', dna: 'biology dna genetics', microscope: 'research analysis science',
    // flow & state
    'arrow-right': 'next then flow', 'arrow-left-right': 'exchange sync two-way', 'arrow-down': 'down next', repeat: 'repeat loop cycle',
    refresh: 'refresh update sync', 'rotate': 'retry undo rollback', upload: 'upload send', download: 'download receive',
    link: 'link connect url', share: 'share distribute', route: 'route path journey', split: 'split branch fork', merge: 'merge combine join',
    check: 'yes correct done success', 'check-circle': 'success complete pass', x: 'no wrong fail', 'x-circle': 'error failed', alert: 'warning caution risk',
    info: 'info note', help: 'question help faq', lightbulb: 'idea tip insight', target: 'goal target objective', flag: 'milestone flag finish',
    milestone: 'milestone stage', timer: 'time latency duration', clock: 'clock schedule', calendar: 'calendar date schedule',
    plus: 'add create', minus: 'remove delete', trash: 'delete remove', archive: 'archive store', save: 'save persist',
    zap: 'fast event function serverless lambda', flame: 'hot burn trending', star: 'favorite rating important',
    // learning & achievement
    book: 'book read lesson', 'book-open': 'reading study lesson course', 'graduation-cap': 'graduate education course certificate',
    school: 'school class', library: 'library resources', award: 'award certificate achievement', trophy: 'trophy win exam pass',
    medal: 'medal achievement', crown: 'best top premium', 'pen': 'write edit', pencil: 'edit draft', palette: 'design color',
    languages: 'language translate', type: 'text font typography', image: 'image picture photo', video: 'video film', music: 'music audio',
    mic: 'microphone speak voice', headphones: 'listen audio', camera: 'camera photo', gamepad: 'game play',
    // devices
    laptop: 'laptop computer client', monitor: 'monitor desktop screen', smartphone: 'mobile phone app', tablet: 'tablet device',
    keyboard: 'keyboard input', mouse: 'mouse click', printer: 'printer print', usb: 'usb device', bluetooth: 'bluetooth', battery: 'battery energy',
    // business & money
    banknote: 'money cost price', 'credit-card': 'payment card billing', wallet: 'wallet budget', cart: 'shop cart ecommerce',
    store: 'store shop marketplace', scale: 'balance compare law', truck: 'delivery logistics shipping', factory: 'factory manufacturing',
    warehouse: 'warehouse storage inventory', home: 'home house', hospital: 'hospital health', stethoscope: 'doctor medical',
    // world & nature
    map: 'map region', 'map-pin': 'location place', compass: 'direction navigate', plane: 'travel flight', car: 'car vehicle drive',
    train: 'train transport', ship: 'ship sea shipping', earth: 'world planet earth', mountain: 'mountain nature', tree: 'tree nature',
    leaf: 'green eco environment', sun: 'sun day energy', moon: 'night moon', 'cloud-rain': 'weather rain', thermometer: 'temperature heat',
    droplet: 'water liquid', wind: 'wind air', snowflake: 'cold freeze', waves: 'stream waves flow', anchor: 'anchor stable',
};
export const TEACH_ICON_IDS = Object.keys(TEACH_ICONS);
export const FALLBACK_ICON = 'info';

/** The closest catalogue icon for whatever the model wrote. */
export function resolveIcon(raw: unknown): string {
    const id = String(raw || '').toLowerCase().trim().replace(/[\s_]+/g, '-');
    if (TEACH_ICONS[id]) return id;
    if (!id) return FALLBACK_ICON;
    const words = id.split('-').filter(Boolean);
    let best = '', score = 0;
    for (const [key, kw] of Object.entries(TEACH_ICONS)) {
        const hay = `${key} ${kw}`.split(/[\s-]+/);
        const s = words.reduce((n, w) => n + (hay.includes(w) ? 2 : hay.some(h => h.startsWith(w) || w.startsWith(h)) ? 1 : 0), 0);
        if (s > score) { score = s; best = key; }
    }
    return best || FALLBACK_ICON;
}

/** Official documentation the assistant may link to. `{q}` takes a search query. */
export const DOCS: Record<string, { title: string; url: string; search?: string }> = {
    azure: { title: 'Microsoft Learn — Azure', url: 'https://learn.microsoft.com/azure/', search: 'https://learn.microsoft.com/search/?terms={q}' },
    microsoft: { title: 'Microsoft Learn', url: 'https://learn.microsoft.com/', search: 'https://learn.microsoft.com/search/?terms={q}' },
    fabric: { title: 'Microsoft Fabric documentation', url: 'https://learn.microsoft.com/fabric/' },
    powerbi: { title: 'Power BI documentation', url: 'https://learn.microsoft.com/power-bi/' },
    aws: { title: 'AWS Documentation', url: 'https://docs.aws.amazon.com/', search: 'https://docs.aws.amazon.com/search/doc-search.html?searchQuery={q}' },
    gcp: { title: 'Google Cloud documentation', url: 'https://cloud.google.com/docs', search: 'https://cloud.google.com/s/results?q={q}' },
    kubernetes: { title: 'Kubernetes documentation', url: 'https://kubernetes.io/docs/home/', search: 'https://kubernetes.io/search/?q={q}' },
    docker: { title: 'Docker Docs', url: 'https://docs.docker.com/', search: 'https://docs.docker.com/search/?q={q}' },
    terraform: { title: 'Terraform documentation', url: 'https://developer.hashicorp.com/terraform/docs' },
    ansible: { title: 'Ansible documentation', url: 'https://docs.ansible.com/' },
    jenkins: { title: 'Jenkins User Documentation', url: 'https://www.jenkins.io/doc/' },
    git: { title: 'Git documentation', url: 'https://git-scm.com/doc' },
    github: { title: 'GitHub Docs', url: 'https://docs.github.com/', search: 'https://docs.github.com/search?query={q}' },
    linux: { title: 'Linux man pages', url: 'https://man7.org/linux/man-pages/index.html' },
    ubuntu: { title: 'Ubuntu documentation', url: 'https://help.ubuntu.com/' },
    python: { title: 'Python documentation', url: 'https://docs.python.org/3/', search: 'https://docs.python.org/3/search.html?q={q}' },
    mdn: { title: 'MDN Web Docs', url: 'https://developer.mozilla.org/', search: 'https://developer.mozilla.org/search?q={q}' },
    django: { title: 'Django documentation', url: 'https://docs.djangoproject.com/', search: 'https://docs.djangoproject.com/en/stable/search/?q={q}' },
    flask: { title: 'Flask documentation', url: 'https://flask.palletsprojects.com/' },
    vue: { title: 'Vue.js guide', url: 'https://vuejs.org/guide/introduction.html' },
    react: { title: 'React documentation', url: 'https://react.dev/learn' },
    node: { title: 'Node.js documentation', url: 'https://nodejs.org/docs/latest/api/' },
    typescript: { title: 'TypeScript handbook', url: 'https://www.typescriptlang.org/docs/' },
    postgres: { title: 'PostgreSQL documentation', url: 'https://www.postgresql.org/docs/current/', search: 'https://www.postgresql.org/search/?q={q}' },
    mysql: { title: 'MySQL documentation', url: 'https://dev.mysql.com/doc/' },
    sqlite: { title: 'SQLite documentation', url: 'https://www.sqlite.org/docs.html' },
    mongodb: { title: 'MongoDB documentation', url: 'https://www.mongodb.com/docs/' },
    redis: { title: 'Redis documentation', url: 'https://redis.io/docs/latest/' },
    spark: { title: 'Apache Spark documentation', url: 'https://spark.apache.org/docs/latest/' },
    hadoop: { title: 'Apache Hadoop documentation', url: 'https://hadoop.apache.org/docs/stable/' },
    kafka: { title: 'Apache Kafka documentation', url: 'https://kafka.apache.org/documentation/' },
    airflow: { title: 'Apache Airflow documentation', url: 'https://airflow.apache.org/docs/' },
    dbt: { title: 'dbt documentation', url: 'https://docs.getdbt.com/' },
    snowflake: { title: 'Snowflake documentation', url: 'https://docs.snowflake.com/' },
    databricks: { title: 'Databricks documentation', url: 'https://docs.databricks.com/' },
    pandas: { title: 'pandas documentation', url: 'https://pandas.pydata.org/docs/' },
    sklearn: { title: 'scikit-learn user guide', url: 'https://scikit-learn.org/stable/user_guide.html' },
    pytorch: { title: 'PyTorch documentation', url: 'https://pytorch.org/docs/stable/' },
    tensorflow: { title: 'TensorFlow guide', url: 'https://www.tensorflow.org/guide' },
    claude: { title: 'Claude documentation', url: 'https://docs.claude.com/' },
    roblox: { title: 'Roblox Creator Documentation', url: 'https://create.roblox.com/docs' },
    carla: { title: 'CARLA documentation', url: 'https://carla.readthedocs.io/' },
    cisco: { title: 'Cisco documentation', url: 'https://www.cisco.com/c/en/us/support/index.html' },
    owasp: { title: 'OWASP', url: 'https://owasp.org/www-project-top-ten/' },
    mitre: { title: 'MITRE ATT&CK', url: 'https://attack.mitre.org/' },
    nist: { title: 'NIST Cybersecurity', url: 'https://www.nist.gov/cyberframework' },
    sentinel: { title: 'Microsoft Sentinel documentation', url: 'https://learn.microsoft.com/azure/sentinel/' },
    elastic: { title: 'Elastic documentation', url: 'https://www.elastic.co/docs' },
    android: { title: 'Android Developers', url: 'https://developer.android.com/docs' },
    ionic: { title: 'Ionic documentation', url: 'https://ionicframework.com/docs' },
    wikipedia: { title: 'Wikipedia', url: 'https://en.wikipedia.org/', search: 'https://en.wikipedia.org/w/index.php?search={q}' },
};

export interface LessonItem { icon: string; label: string }
export interface LessonScene { layout: TeachLayout; title: string; say: string; items: LessonItem[]; code: string; demo?: Demo | null }
export interface LessonDoc { id: string; title: string; url: string }
export interface Lesson { title: string; scenes: LessonScene[]; tips: string[]; docs: LessonDoc[] }

export const MAX_SCENES = 6;
export const MAX_ITEMS = 6;

const str = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export function docLink(id: unknown, query: unknown): LessonDoc | null {
    const key = String(id || '').toLowerCase().trim();
    const d = DOCS[key];
    if (!d) return null;
    const q = str(query, 80);
    const url = q && d.search ? d.search.replace('{q}', encodeURIComponent(q)) : d.url;
    return { id: key, title: d.title, url };
}

/** A lesson from a model is untrusted: shape it, cap it, repair icons, build doc URLs. Null if unusable. */
export function normaliseLesson(raw: unknown): Lesson | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, any>;
    const scenes: LessonScene[] = (Array.isArray(r.scenes) ? r.scenes : []).slice(0, 20).flatMap((s: any) => {
        if (!s || typeof s !== 'object') return [];
        const layout = (TEACH_LAYOUTS as readonly string[]).includes(s.layout) ? s.layout as TeachLayout : 'flow';
        const items = (Array.isArray(s.items) ? s.items : []).slice(0, MAX_ITEMS)
            .map((it: any) => (typeof it === 'string' ? { icon: it, label: it } : it))
            .filter((it: any) => it && (it.label || it.icon))
            .map((it: any) => ({ icon: resolveIcon(it.icon || it.label), label: str(it.label || it.icon, 40) }));
        const say = str(s.say, 400);
        const code = layout === 'code' ? String(s.code || '').slice(0, 900) : '';
        const demo = layout === 'demo' ? normaliseDemo(s.demo || s) : null;
        if (!say && !items.length && !code && !demo) return [];
        let fixed: TeachLayout = layout;
        if (layout === 'code' && !code) fixed = 'list';
        if (layout === 'demo' && !demo) fixed = items.length ? 'flow' : 'hero';
        return [{ layout: fixed, title: str(s.title, 80), say, items, code, demo }];
   
    }).slice(0, MAX_SCENES);
    if (!scenes.length) return null;
    const seen = new Set<string>();
    const docs = (Array.isArray(r.docs) ? r.docs : []).slice(0, 4)
        .map((d: any) => (typeof d === 'string' ? docLink(d, '') : docLink(d?.id, d?.query)))
        .filter((d: LessonDoc | null): d is LessonDoc => !!d && !seen.has(d.url) && !!seen.add(d.url));
    return { title: str(r.title, 100) || scenes[0].title, scenes,
        tips: (Array.isArray(r.tips) ? r.tips : []).map((x: unknown) => str(x, 220)).filter(Boolean).slice(0, 4), docs };
}

/** The part of the system prompt that teaches her to teach. */
export function teachingPrompt(): string {
    return `TEACHING — when the reader asks you to explain, teach or show how something works
(any subject: a platform course, a lab tool, cloud, programming, science, a language…),
act as a patient instructor: simple words, one idea at a time, a real example, then check
understanding by inviting a follow-up question. Add a "lesson" to your JSON:

  "lesson": {"title": "...",
    "scenes": [{"layout": "<flow|hub|stack|compare|cycle|list|steps|code|float|hero|demo>",
                "title": "<short>", "say": "<1-2 sentences you will speak for this scene>",
                "items": [{"icon": "<icon id>", "label": "<1-4 words>"}],
                "code": "<only for layout code: a few lines>",
                "demo": {"tool": "<tool id>", "steps": [...]}  <- only for layout demo}],
    "tips": ["<practical tip>"],
    "docs": [{"id": "<doc id>", "query": "<optional search words>"}]}

  3-5 scenes, 2-5 items each. flow = steps left to right; hub = one centre with parts
  around it (first item is the centre); stack = layers top to bottom; compare = two
  groups (split the items in half); cycle = a loop; list/steps = points; code = a snippet;
  float = key ideas as floating cards; hero = one big icon and a key sentence;
  demo = YOU operate a real-looking tool on screen (the student only watches):
    tools: ${Object.entries(DEMO_TOOLS).map(([id, tl]) => `${id} (${tl.kind}; targets: ${Object.keys(tl.targets).join('/')}${tl.nav ? `; menu nav:${Object.keys(tl.nav).join('|nav:')}` : ''})`).join('; ')}
    steps: {"do":"click","target":"<target>"} | {"do":"type","target":"<target>","text":"..."}
      | {"do":"run","text":"<terminal command>","output":"<realistic output>"}
      | {"do":"output","text":"<program output>"} | {"do":"grid","columns":[...],"rows":[[...]]}
      | {"do":"note","text":"<short callout>"}. 3-10 steps. Use a demo whenever the reader
    asks HOW to do something in a tool, to solve a lab step, or "show me".
  Use ONLY these icon ids: ${TEACH_ICON_IDS.join(', ')}
  Doc ids (official sites only): ${Object.keys(DOCS).join(', ')}
  Your "say" then introduces the lesson in 1-2 sentences. Recommend a matching course,
  lab or runbook from the lists below with an action when one exists. No lesson for small talk.`;
}
