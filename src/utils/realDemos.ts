/**
 * src/utils/realDemos.ts - what the assistant DOES in a real application.
 *
 * A script is a list of steps that name things by what the student SEES - a
 * tab's label, a button's text, a field's label - so the same script drives
 * the student's real playground (app 11's LabWorkspace in playground mode, with
 * its real consoles, editors and product portals), the page the student is
 * already working in, or the real Network Simulator canvas. Nothing here is a
 * mock-up: the commands run in the student's own environment and the portals
 * are the ones the labs use.
 *
 * Plain: no Vue, no DOM, so `check:assistant` drives it in node. The DOM half
 * is `uiDriver.ts`; the screen is `components/assistant/AssistantStage.vue`.
 *
 * The portal click-paths are NOT written here: they are the GUI recipes in
 * `labWalkthrough/maps/<skin>.json`, traced from each skin's own source for the
 * lab "Graphical interface" tab, reused so a renamed button is fixed once.
 */
import awsMap from './labWalkthrough/maps/aws.json';
import azureMap from './labWalkthrough/maps/azure.json';
import jenkinsMap from './labWalkthrough/maps/jenkins.json';
import dockerMap from './labWalkthrough/maps/docker.json';
import githubMap from './labWalkthrough/maps/githubdesktop.json';
import k8sMap from './labWalkthrough/maps/k8s.json';

export type DriveStep =
    | { do: 'tab'; text: string; say?: string; tool?: string }
    // `in` = a part of the product's own screen (guiDemo.ts): the step stays inside the portal
    | { do: 'click'; text: string; say?: string; optional?: boolean; in?: string }
    | { do: 'type'; field: string; text: string; say?: string; in?: string }
    | { do: 'select'; field: string; text: string; say?: string; in?: string }
    | { do: 'open'; text: string; say?: string; in?: string }     // the result of a portal search
    | { do: 'check'; text: string; say?: string; in?: string }    // tick the row or box with this text
    | { do: 'look'; text: string; say?: string; in?: string }     // point at it
    | { do: 'run'; text: string; say?: string }
    | { do: 'write'; text: string; say?: string; in?: string }
    | { do: 'note'; text: string }
    | { do: 'scroll'; text?: string; say?: string }
    | { do: 'wait'; ms: number };

export interface DriveScript {
    title: string;
    /** where it runs: the student's real playground, the page they are on, or the real network simulator */
    target: 'playground' | 'page' | 'netsim';
    playground?: string;
    /** netsim only: the network request ("2 PCs and a switch"), built by the simulator's own quickBuild */
    net?: string;
    intro: string;
    steps: DriveStep[];
    /** Screen-grounded mode: she reads the screen and picks ONE action at a time toward this goal. */
    goal?: string;
    /** Screen-grounded mode only: what runs if the planner cannot answer (the playground's own verified steps). */
    fallback?: DriveStep[];
    /** Every line was rehearsed in this student's playground: nothing is checked again while it plays. */
    proven?: boolean;
    /** Clicks only: the planner sees the product's own screen, not the workbench round it. */
    gui?: boolean;
    /** A ready-made path that missed a step: she goes on from what is on the screen, toward this. */
    rescue?: string;
}

export const MAX_DRIVE_STEPS = 30;

/* ------------------------------------------------------------------ *
 * The playgrounds she can open, and how to reach each tool in them.
 * Pane labels are labCatalogue's family labels; tool labels are app 11's.
 * ------------------------------------------------------------------ */
interface PlaygroundInfo { id: string; title: string; words: RegExp; pane: string; console?: { pane: string; tool: string }; portal?: { pane: string; tool: string; map: PortalMap } }
interface PortalMap { product: string; nav: string[]; recipes: Array<{ id: string; title: string; steps: Array<{ say?: string; action: string; target: string; value?: string }> }> }

export const PLAYGROUNDS: PlaygroundInfo[] = [
    { id: 'play-python', title: 'Python', words: /\bpython|compiler|interpreter|بايثون|パイソン/i, pane: 'Python' },
    { id: 'play-sql', title: 'SQL', words: /\bsql\b|query|queries|select\b|database|قاعدة بيانات|استعلام/i, pane: 'SQL' },
    { id: 'play-linux', title: 'Linux', words: /\blinux|terminal|shell|bash|command line|لينكس|طرفية/i, pane: 'Terminal & Files',
      console: { pane: 'Terminal & Files', tool: 'Linux Terminal' } },
    { id: 'play-docker', title: 'Docker', words: /\bdocker|container/i, pane: 'Docker',
      console: { pane: 'Docker', tool: 'Docker CLI' }, portal: { pane: 'Docker', tool: 'Docker Desktop', map: dockerMap as PortalMap } },
    { id: 'play-git', title: 'Git', words: /\bgit\b|github|commit|branch/i, pane: 'Git',
      console: { pane: 'Git', tool: 'Git' }, portal: { pane: 'Git', tool: 'GitHub Desktop', map: githubMap as PortalMap } },
    { id: 'play-aws', title: 'AWS', words: /\baws\b|amazon|ec2|\bs3\b|lambda|\biam\b/i, pane: 'AWS',
      console: { pane: 'AWS', tool: 'AWS CLI' }, portal: { pane: 'AWS', tool: 'AWS Management Console', map: awsMap as PortalMap } },
    { id: 'play-azure', title: 'Azure', words: /\bazure|microsoft cloud|أزور|ازور/i, pane: 'Azure',
      console: { pane: 'Azure', tool: 'Azure CLI' }, portal: { pane: 'Azure', tool: 'Azure portal', map: azureMap as PortalMap } },
    { id: 'play-jenkins', title: 'Jenkins', words: /\bjenkins|pipeline|ci\/cd/i, pane: 'Jenkins',
      console: { pane: 'Jenkins', tool: 'Jenkins CLI' }, portal: { pane: 'Jenkins', tool: 'Jenkins', map: jenkinsMap as PortalMap } },
    { id: 'play-kubernetes', title: 'Kubernetes', words: /\bkubernetes|k8s|kubectl|\bpods?\b/i, pane: 'Kubernetes',
      console: { pane: 'Kubernetes', tool: 'kubectl' }, portal: { pane: 'Kubernetes', tool: 'Kubernetes Dashboard', map: k8sMap as PortalMap } },
    { id: 'play-hardware', title: 'Hardware Bench', words: /\bhardware|computer|\bpc\b|motherboard|\bcpu\b|\bram\b|\bgpu\b|assemble|build a (pc|computer)|حاسوب|كمبيوتر|عتاد|电脑/i, pane: 'hardware' },
];
export const PLAYGROUND_IDS = PLAYGROUNDS.map(p => p.id);
/** Any of app 11's playground records (and the two studio workspaces) may be opened on the stage. */
export const PLAYGROUND_ID_RE = /^(play-[a-z0-9-]+|carla-studio|hardware-studio)$/;

const NETWORK_WORDS = /\bnetwork|router|switch|subnet|\blan\b|vlan|topolog|ping\b|شبكة|راوتر|网络/i;
/** "show me", "give me an example", "build", "set up"... in the languages that matter most here. */
const DEMO_INTENT = /\b(show|demo|demonstrate|example|see|watch|playground|compiler|run it|try it|build|assemble|set ?up|in practice|real|simulate)\b|أرني|اعرض|مثال|طبق|ابن|演示|示例/i;

/** Does this question ask her to DO something in a tool? Never for a bare definition. */
export function wantsDemo(question: string): boolean { return DEMO_INTENT.test(question); }

export function playgroundFor(question: string): PlaygroundInfo | null {
    return PLAYGROUNDS.find(p => p.words.test(question)) || null;
}

/* ------------------------------------------------------------------ *
 * Ready-made scripts. Every command here was run against app 11's own
 * engine (the playground "try" lines, and the hardware sequence below).
 * ------------------------------------------------------------------ */
function consoleScript(p: PlaygroundInfo, title: string, intro: string, lines: Array<[string, string]>): DriveScript {
    const c = p.console!;
    return { title, target: 'playground', playground: p.id, intro, steps: [
        { do: 'tab', text: c.pane, say: `I am opening the ${c.tool}.` },
        { do: 'tab', text: c.tool },
        ...lines.map(([line, say]) => ({ do: 'run' as const, text: line, say })),
    ] };
}

export function hardwareScript(stamp = Date.now()): DriveScript {
    const name = `noor-pc-${String(stamp).slice(-4)}`;
    const run = (text: string, say: string): DriveStep => ({ do: 'run', text, say });
    return {
        title: 'Assembling a desktop computer', target: 'playground', playground: 'play-hardware',
        intro: 'Watch the bench: I will build a desktop computer part by part, wire it, and press the power button.',
        steps: [
            { do: 'tab', text: 'hardware' }, { do: 'tab', text: 'Hardware Console' },
            run(`hw new desktop --name ${name}`, 'First, an empty desktop on the bench.'),
            run('hw install case-o11', 'The case holds everything.'),
            run('hw install psu-850-atx3', 'The power supply converts mains power for every part.'),
            run('hw install mb-z790-d5', 'The motherboard connects all the parts together.'),
            run('hw install cpu-i7-13700k', 'The processor goes into the socket, aligned with the gold triangle.'),
            run('hw paste apply', 'A pea-sized dot of thermal paste carries heat to the cooler.'),
            run('hw install cool-aio360', 'Then the cooler on top of the processor.'),
            run('hw install ram-ddr5-6000-16', 'Memory sticks click into the slots.'),
            run('hw install ram-ddr5-6000-16', 'A second stick, for dual channel.'),
            run('hw install ssd-nvme4-2000', 'An NVMe drive stores the operating system and files.'),
            run('hw install gpu-rtx4070', 'The graphics card goes into the long PCIe slot.'),
            run('hw connect atx24', 'Now the cables: the 24-pin powers the motherboard.'),
            run('hw connect eps', 'The 8-pin EPS powers the processor.'),
            run('hw connect fpanel', 'The front panel wires make the power button work.'),
            run('hw connect cpu_fan', 'The cooler fan connects to the CPU fan header.'),
            run('hw connect pcie gpu9', 'And the graphics card gets its own power cable.'),
            run('hw monitor gpu --cable dp', 'A DisplayPort cable from the graphics card to the monitor.'),
            run('hw psu on', 'Switch on the power supply.'),
            run('hw power on', 'And press the power button. It reaches the BIOS - next we would install an operating system.'),
            { do: 'tab', text: '3D Workbench', say: 'Here is the finished computer on the 3D bench.' },
            { do: 'click', text: 'Refresh' },
            { do: 'select', field: 'device', text: name },
        ],
    };
}

const DEFAULTS: Record<string, (q: string) => DriveScript> = {
    'play-python': () => ({ title: 'A Python program', target: 'playground', playground: 'play-python',
        intro: 'I will write a short Python program in the editor and run it.', steps: [
            { do: 'tab', text: 'Python' },
            { do: 'write', text: 'fruits = ["apple", "banana", "cherry"]\n\nfor i, fruit in enumerate(fruits, start=1):\n    print(i, fruit.upper())\n\nprint("Total:", len(fruits))\n',
              say: 'A list, then a loop that numbers every item.' },
            { do: 'click', text: 'Run', say: 'Now I run it, and the output appears below.' },
            { do: 'wait', ms: 1500 },
        ] }),
    'play-sql': () => ({ title: 'Querying with SQL', target: 'playground', playground: 'play-sql',
        intro: 'I will query the practice database in the SQL editor.', steps: [
            { do: 'tab', text: 'SQL' },
            { do: 'write', text: 'SELECT * FROM orders LIMIT 10;', say: 'Ten rows from the orders table.' },
            { do: 'click', text: 'Run', say: 'Running it shows the result grid.' },
            { do: 'wait', ms: 1500 },
        ] }),
};

const CONSOLE_DEFAULTS: Record<string, Array<[string, string]>> = {
    'play-linux': [['ls -la', 'List what is here, hidden files too.'], ['mkdir -p practice && cd practice && pwd', 'Make a folder, go into it, and print where I am.'],
                   ['echo hello > note.txt && cat note.txt', 'Write a file and read it back.']],
    'play-docker': [['docker images', 'The images available on this machine.'], ['docker run -d --name web -p 8080:80 nginx', 'Start a web server container in the background.'],
                    ['docker ps', 'And here it is, running.']],
    'play-git': [['git init', 'Start a repository.'], ['git add README.md', 'Stage a file.'], ['git commit -m "first commit"', 'Save a snapshot.'],
                 ['git log --oneline', 'The history now has one commit.']],
    'play-aws': [['aws s3 mb s3://my-practice-bucket', 'Create an S3 bucket.'], ['aws s3 ls', 'List the buckets.'], ['aws ec2 describe-vpcs', 'And the networks in this account.']],
    'play-azure': [['az group create --name rg-practice --location westeurope', 'Create a resource group.'], ['az group list -o table', 'List the resource groups.']],
    'play-jenkins': [['jenkins list-jobs', 'The jobs on this Jenkins server.']],
    'play-kubernetes': [['kubectl get nodes', 'The nodes of the cluster.'], ['kubectl apply -f deployment.yaml', 'Deploy an application.'], ['kubectl get pods', 'And its pods.']],
};

/** Simple word set for matching a question to a recipe title. */
function words(s: string): Set<string> {
    const common = new Set(['the', 'and', 'your', 'you', 'for', 'with', 'show', 'see', 'open', 'how', 'what', 'this', 'that', 'into', 'from',
        'aws', 'azure', 'console', 'portal', 'jenkins', 'docker', 'kubernetes', 'github', 'desktop', 'dashboard', 'interface', 'please', 'want']);
    return new Set(s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 2 && !common.has(w)));
}
const fill = (s: string, field = '') => s.replace(/\{(\d)\}/g, (_m, n) => (/region|location/i.test(field) ? 'West Europe'
    : /size|type|sku|tier/i.test(field) ? '' : `noor-demo-${n}`));

/** A portal demo from the traced GUI recipes: the real buttons, in the real portal. */
export function portalScript(p: PlaygroundInfo, question: string): DriveScript | null {
    const portal = p.portal;
    if (!portal || !portal.map.recipes?.length) return null;
    const q = words(question);
    const creates = (title: string) => /^(create|launch|add|new|deploy)\b/i.test(title);
    const destroys = (title: string) => /^(delete|empty|remove|download|stop|update|move)\b/i.test(title);
    // A tour must work on a fresh playground: creating something needs nothing to exist
    // first, while "open the bucket {1}" needs a bucket nobody made.
    const needsExisting = (r: PortalMap['recipes'][number]) => !creates(r.title)
        && r.steps.some(st => /\{\d\}/.test(st.target || ''));
    let best = portal.map.recipes[0], score = -99;
    for (const r of portal.map.recipes) {
        const w = [...words(r.title)].filter(x => q.has(x)).length * 3 + (creates(r.title) ? 2 : 0)
            - (destroys(r.title) ? 4 : 0) - (needsExisting(r) ? 3 : 0);
        if (w > score) { score = w; best = r; }
    }
    // Nothing in the question names a task: the portal's first CREATE recipe is the tour.
    const named = portal.map.recipes.some(r => [...words(r.title)].some(x => q.has(x) && !['create', 'show', 'see'].includes(x)));
    if (!named) best = portal.map.recipes.find(r => creates(r.title)) || best;
    const steps: DriveStep[] = [{ do: 'tab', text: portal.pane }, { do: 'tab', text: portal.tool, say: `This is the ${portal.map.product}.` }];
    for (const st of best.steps.slice(0, 14)) {
        const say = st.say ? fill(st.say) : undefined;
        const target = fill(st.target || '');
        if (!target) continue;
        if (st.action === 'type') {
            const value = fill(st.value || 'noor-demo-1', target);
            steps.push({ do: 'type', field: target, text: value, say });
            // typed into a portal's search box: open the result, as a person would
            if (/search/i.test(target)) steps.push({ do: 'click', text: value });
        }
        else if (st.action === 'select') steps.push({ do: 'select', field: target, text: fill(st.value || '', target), say });
        else steps.push({ do: 'click', text: target, say });
    }
    return { title: best.title, target: 'playground', playground: p.id, intro: `I will show you how to ${best.title.toLowerCase()} in the ${portal.map.product}.`, steps };
}

/** Portals whose GUI recipes were driven end to end against the real skin with no misses. */
export const CLICK_VERIFIED = new Set(['play-aws']);

/** The local, instant decision: which real demo (if any) answers this question. */
export function localDemo(question: string, stamp = Date.now()): DriveScript | null {
    if (!wantsDemo(question)) return null;
    if (NETWORK_WORDS.test(question)) {
        return { title: 'Building a network', target: 'netsim', net: question, intro: 'Watch the Network Simulator: I will place each device, cable them, and send a ping across.', steps: [] };
    }
    const p = playgroundFor(question);
    if (!p) return null;
    if (p.id === 'play-hardware') return hardwareScript(stamp);
    if (p.portal && /\b(portal|console|interface|gui|ui|dashboard|desktop|click|screen)\b|واجهة|بوابة/i.test(question)) {
        // Click-through recipes measured end to end against the real portal (8 of 8 steps
        // for AWS). Elsewhere: the real CLI, then the same result in the real portal.
        if (CLICK_VERIFIED.has(p.id)) { const s = portalScript(p, question); if (s) return s; }
        if (CONSOLE_DEFAULTS[p.id] && p.console) {
            const s = consoleScript(p, `${p.title}: command line and ${p.portal.map.product}`,
                `I will make a change with the real ${p.console.tool}, then show it in the ${p.portal.map.product}.`, CONSOLE_DEFAULTS[p.id]);
            s.steps.push({ do: 'tab', text: p.portal.tool, say: `And here is the same result in the ${p.portal.map.product}.` },
                         { do: 'click', text: 'Refresh' });
            return s;
        }
    }
    if (DEFAULTS[p.id]) return DEFAULTS[p.id](question);
    if (CONSOLE_DEFAULTS[p.id] && p.console) return consoleScript(p, `${p.title} in practice`, `I will open the real ${p.title} playground and run a few commands.`, CONSOLE_DEFAULTS[p.id]);
    return p.portal ? portalScript(p, question) : null;
}

/** A script a model wrote is untrusted: known playgrounds and step kinds only, capped. */
export function normaliseScript(raw: unknown): DriveScript | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, any>;
    const target = r.target === 'netsim' || r.target === 'page' ? r.target : 'playground';
    const playground = String(r.playground || '').trim();
    if (target === 'playground' && !PLAYGROUND_ID_RE.test(playground)) return null;
    const s = (v: unknown, n: number) => String(v ?? '').slice(0, n);
    const steps: DriveStep[] = (Array.isArray(r.steps) ? r.steps : []).flatMap((st: any): DriveStep[] => {
        if (!st || typeof st !== 'object') return [];
        const say = st.say ? s(st.say, 240) : undefined;
        switch (st.do) {
            case 'tab': case 'click': return st.text ? [{ do: st.do, text: s(st.text, 80), say }] : [];
            case 'type': case 'select': return st.field && st.text != null ? [{ do: st.do, field: s(st.field, 80), text: s(st.text, 400), say }] : [];
            case 'run': return st.text ? [{ do: 'run', text: s(st.text, 600).replace(/\n/g, ' '), say }] : [];
            case 'write': return st.text ? [{ do: 'write', text: s(st.text, 2000), say }] : [];
            case 'note': return st.text ? [{ do: 'note', text: s(st.text, 200) }] : [];
            case 'wait': return [{ do: 'wait', ms: Math.max(200, Math.min(4000, Number(st.ms) || 800)) }];
            case 'scroll': return [{ do: 'scroll', text: st.text ? s(st.text, 80) : undefined, say }];
            default: return [];
        }
    }).slice(0, MAX_DRIVE_STEPS);
    if (target !== 'netsim' && !steps.length) return null;
    return { title: s(r.title, 100) || 'Demonstration', target, playground: target === 'playground' ? playground : undefined,
        net: target === 'netsim' ? s(r.net || r.title, 300) : undefined, intro: s(r.intro || r.say, 300), steps };
}

/** The prompt section that teaches her to operate the real tools. */
export function drivingPrompt(): string {
    const pgs = Object.entries(SYNONYMS).filter(([id]) => PLAYGROUND_ID_RE.test(id))
        .map(([id, words]) => `${id}: ${words.split(' ').slice(0, 6).join(' ')}`).join('\n  ');
    return `OPERATING REAL TOOLS - when the reader asks you to SHOW something, give an example in a
tool, solve a step, build a network or assemble hardware, add "drive" to your JSON. You then
operate the student's REAL playground on screen with a visible cursor (they watch):
  "drive": {"target": "playground|page|netsim", "playground": "<id>", "title": "...",
            "intro": "<one sentence>", "net": "<netsim only: e.g. 2 PCs and a switch to a router>",
            "steps": [{"do":"tab","text":"<pane or tool label>"} | {"do":"click","text":"<visible text>"}
              | {"do":"type","field":"<field label>","text":"..."} | {"do":"run","text":"<one console line>"}
              | {"do":"write","text":"<code for the open editor>"} | {"do":"note","text":"..."}],
            each step may carry "say": "<what you say while doing it>"}
  Playgrounds:
  ${pgs}
  "page" = the application the reader has open right now (use its visible labels).
  Use only real commands for that tool. 3-15 steps. ONLY drive the playground the question is about; if no
  playground fits the question, do NOT add "drive" at all.`;
}


/* ================================================================== *
 * EVERY PLAYGROUND (2026-12-18). The table above is the hand-tuned part;
 * this is the general one: any of app 11's playgrounds, from the list app 11
 * itself serves (`GET /api/labs/playgrounds/`: tools and the `try` lines its
 * own check script runs) and its tool catalogue (pane family + label).
 * ================================================================== */
export interface PgRow { id: string; title: string; summary?: string; track?: string; tools: Array<{ id: string; label?: string; kind?: string }>; try?: Array<{ tool: string; line: string }>; route?: string }
export interface PgTool { id: string; label: string; kind: string; family: string }

/** Words people use for a tool that are not in its title. Keyed by playground id. */
const SYNONYMS: Record<string, string> = {
    'play-aws': 'aws amazon ec2 s3 lambda iam vpc cloudwatch rds',
    'play-azure': 'azure microsoft cloud vm entra arm bicep أزور ازور',
    'play-cloudops': 'servicenow cloud operations incident change itsm',
    'play-terraform': 'terraform hcl infrastructure as code iac',
    'play-sql': 'sql sqlite select join database قاعدة استعلام',
    'play-postgres': 'postgres postgresql pgadmin psql',
    'play-snowflake': 'snowflake warehouse snowsight',
    'play-lakehouse': 'lakehouse delta iceberg lake parquet',
    'play-airflow-dbt': 'airflow dag dbt orchestration',
    'play-streaming': 'kafka flink streaming stream',
    'play-dataquality': 'data quality great expectations datahub feast lineage',
    'play-bigdata': 'hadoop hive spark hdfs mapreduce big data',
    'play-fabric': 'fabric microsoft fabric lakehouse notebook dax power bi',
    'play-linux': 'linux terminal shell bash command line لينكس',
    'play-git': 'git github commit branch merge',
    'play-docker': 'docker container image compose',
    'play-kubernetes': 'kubernetes k8s kubectl pod helm deployment',
    'play-jenkins': 'jenkins pipeline jenkinsfile ci cd',
    'play-ansible': 'ansible playbook inventory',
    'play-puppet': 'puppet manifest',
    'play-chef': 'chef cookbook recipe knife',
    'play-qa': 'qa testing selenium testrail postman bug test case',
    'play-sre': 'sre prometheus grafana slo alert incident reliability',
    'play-soc': 'soc kql defender xdr sentinel siem splunk advanced hunting security analyst incident alert microsoft defender',
    'play-roblox': 'roblox luau studio',
    'play-python': 'python compiler interpreter script بايثون',
    'play-web': 'html css javascript web page',
    'play-django': 'django',
    'play-flask': 'flask',
    'play-ionic': 'ionic mobile app',
    'play-webdev': 'web developer workstation vscode',
    'play-claude-studio': 'claude studio app connector artifact',
    'play-claude-api': 'claude api anthropic messages',
    'play-claude-code': 'claude code',
    'play-cowork': 'cowork',
    'play-mcp': 'mcp model context protocol',
    'play-mlops': 'mlops mlflow model training',
    'play-agents': 'llm agents agent',
    'play-manage': 'jira management team scrum sprint',
    'play-wireshark': 'wireshark pcap packet capture',
    'play-hardware': 'hardware computer pc motherboard cpu ram gpu assemble build a pc حاسوب كمبيوتر',
    'netsim-studio': 'network networking router switch subnet vlan topology lan wan ping dhcp dns cisco ipv4 ipv6 شبكة شبكات',
    'self-driving-studio': 'self driving carla autonomous car vehicle',
    'hardware-studio': 'hardware studio',
};
/** The workspace record a LINKED playground opens on the stage. */
export const LINKED_RECORD: Record<string, string> = { 'self-driving-studio': 'carla-studio', 'hardware-studio': 'play-hardware' };

function tokensOf(s: string): string[] {
    return s.toLowerCase().replace(/[^\p{L}\p{N}\s+#]/gu, ' ').split(/\s+/).filter(w => w.length > 1);
}
const GENERIC = new Set(['the', 'and', 'for', 'with', 'how', 'what', 'show', 'see', 'me', 'my', 'is', 'are', 'to', 'in', 'on', 'of', 'a', 'an',
    'can', 'you', 'it', 'this', 'that', 'do', 'use', 'help', 'explain', 'about', 'want', 'playground', 'tool', 'tools', 'studio', 'data', 'web',
    'cloud', 'code', 'app', 'microsoft', 'management', 'operations', 'workstation', 'developer']);

const WEAK = new Set(['query', 'queries', 'server', 'model', 'test', 'testing', 'app', 'mobile', 'page', 'script', 'pipeline', 'cloud',
    'container', 'incident', 'alert', 'notebook', 'lake', 'stream', 'packet', 'agent', 'messages', 'code', 'deployment', 'security', 'build', 'pc']);

/** Every playground the assistant knows, with no network: matching must never depend on a list that failed to load. */
export const STATIC_ROWS: PgRow[] = Object.keys(SYNONYMS).map(id => ({ id, title: id.replace(/^play-/, '').replace(/-/g, ' '), tools: [] }));

/**
 * Product names and topics that are several words long. A phrase is the strongest
 * evidence there is ("network simulator", "cisco packet tracer", "advanced hunting"),
 * matched on stemmed words, so "networking simulator" counts too.
 */
const PHRASES: Record<string, string[]> = {
    'netsim-studio': ['network simulator', 'networking simulator', 'packet tracer', 'cisco packet tracer', 'gns3', 'small network',
        'build a network', 'set up a network', 'networking', 'computer network', 'ip address', 'subnet mask', 'default gateway', 'osi model', 'tcp ip'],
    'self-driving-studio': ['self driving', 'driving simulator', 'carla simulator', 'autonomous driving'],
    'play-soc': ['advanced hunting', 'microsoft defender', 'defender xdr', 'microsoft sentinel', 'kql query'],
    'play-claude-code': ['claude code'], 'play-claude-api': ['claude api', 'messages api', 'anthropic api'],
    'play-dataquality': ['great expectations', 'data quality'], 'play-cloudops': ['cloud operations'],
    'play-webdev': ['web developer', 'developer workstation'], 'play-sre': ['site reliability', 'error budget'],
    'play-mcp': ['model context protocol'], 'play-hardware': ['build a pc', 'assemble a computer', 'computer hardware', 'pc parts'],
    'play-streaming': ['kafka topic', 'kafka topics', 'apache kafka', 'apache flink'], 'play-bigdata': ['apache spark', 'apache hive'],
    'play-web': ['html page', 'web page', 'css flexbox'], 'play-manage': ['team management', 'scrum board'],
};
/** Words that say WHAT THE READER WANTS, never which tool: they must not pick a playground. */
const IGNORE = new Set(['topic', 'topics', 'basic', 'basics', 'learn', 'explain', 'example', 'examples', 'show', 'teach', 'lesson', 'simulator',
    'simulation', 'want', 'please', 'okay', 'then', 'after', 'first', 'help', 'tool', 'tools', 'playground', 'environment', 'lab', 'open',
    'practice', 'real', 'small', 'simple', 'how', 'what', 'step', 'steps', 'consist', 'consisting', 'device', 'devices']);
const stemWord = (w: string) => (w.length >= 5 && /^[a-z]+$/.test(w)
    ? (['ations', 'ation', 'ings', 'ing', 'ies', 'ed', 'es', 's'].reduce((x, suf) => (x !== w ? x : w.endsWith(suf) && w.length - suf.length >= 3
        ? (suf === 'ies' ? w.slice(0, -3) + 'y' : w.slice(0, -suf.length)) : x), w)) : w);
const stemmed = (s: string) => tokensOf(s).map(stemWord);

/**
 * The playground a question is about, or null. Evidence, strongest first: a known
 * multi-word name (5), a distinctive tool word (2), a shared word (1). Words that
 * only say what the reader wants (topic, learn, simulator...) count for nothing,
 * and a question with only weak evidence opens nothing.
 */
/**
 * Did the reader EXPLICITLY ask to be shown something - a demonstration, a lab
 * or playground walkthrough? Only then may the assistant open a playground or
 * drive the page. A question about the platform, a product or a concept
 * ("what is SelfStudyJo?", "what is Docker?", "explain DNS") is answered in
 * words, and never opens a lab on its own initiative.
 */
const DEMO_RE = new RegExp([
    String.raw`\b(show|walk)\s+(me|us)\b`, String.raw`\bdemonstrat\w*`, String.raw`\bdemo\b`,
    String.raw`\bwalk-?\s?through\b`, String.raw`\bstep[\s-]by[\s-]step\b`, String.raw`\bhands[\s-]?on\b`,
    String.raw`\b(open|start|launch|use)\s+(the|a|my)?\s*(lab|playground|simulator|portal|console|terminal)\b`,
    String.raw`\b(in|on|using)\s+(the|a|my)\s+(lab|playground|simulator|portal|console|terminal)\b`,
    String.raw`\b(do|try)\s+it\b`, String.raw`\bin action\b`,
    'أرني', 'أريني', 'اعرض لي', 'وضح لي عمليا', 'خطوة بخطوة', 'طبق', 'في المختبر', 'في المحاكي', 'افتح المختبر',
    '演示', '示范', '展示给我', '一步一步', '在实验', '打开实验',
].join('|'), 'i');
export function wantsDemonstration(question: string): boolean {
    return DEMO_RE.test(question || '');
}
/** A visual lesson / animation is opened automatically only when asked for (or a demonstration). */
const VISUAL_RE = /\b(lesson|animat\w*|slides?|slideshow|visuali[sz]e|illustrat\w*|diagram|draw|teach me)\b|درس|رسوم|متحرك|ارسم|علمني|动画|课程|图解|教我/i;
export function wantsVisual(question: string): boolean {
    return wantsDemonstration(question) || VISUAL_RE.test(question || '');
}

export function matchPlayground(question: string, rows: PgRow[]): PgRow | null {
    const qs = stemmed(question);
    const q = ` ${qs.join(' ')} `;
    const scored = rows.map(r => {
        let s = 0, strong = false;
        for (const ph of PHRASES[r.id] || []) {
            if (q.includes(` ${stemmed(ph).join(' ')} `)) { s += 5; strong = true; }
        }
        const words = new Set(stemmed(`${SYNONYMS[r.id] || ''} ${r.title} ${r.track || ''}`)
            .filter(w => !GENERIC.has(w) && !IGNORE.has(w)));
        for (const w of words) {
            if (!q.includes(` ${w} `)) continue;
            if (WEAK.has(w)) s += 1; else { s += 2; strong = true; }
        }
        return { r, s, strong };
    }).filter(x => x.strong && x.s >= 2).sort((a, b) => b.s - a.s);
    return scored[0]?.r || null;
}

export function paneOf(tool: PgTool): string { return tool.family; }

/** What the model is told about the playground it is about to operate. */
export function playgroundContext(row: PgRow, catalogue: Record<string, PgTool>, paneLabel: (family: string) => string): string {
    const tools = row.tools.map(t => catalogue[t.id]).filter(Boolean)
        .filter(t => t.kind !== 'ai')
        .map(t => `  - "${t.label}" (${t.kind}) in the "${paneLabel(t.family)}" pane`);
    const tries = (row.try || []).map(t => `  - [${catalogue[t.tool]?.label || t.tool}] ${t.line}`);
    return `THE PLAYGROUND YOU ARE OPERATING: ${row.title} (${row.id}). ${row.summary || ''}
Its tools (open one with {"do":"tab","text":"<pane>"} then {"do":"tab","text":"<tool label>"}):
${tools.join('\n')}
Commands known to work here:
${tries.join('\n') || '  (none listed)'}`;
}

/** The playground's own verified commands, as a narrated demonstration (the fallback). */
export function genericScript(row: PgRow, catalogue: Record<string, PgTool>, paneLabel: (family: string) => string, playground = row.id): DriveScript {
    const steps: DriveStep[] = [];
    let open = '';
    for (const t of (row.try || []).slice(0, 5)) {
        const tool = catalogue[t.tool];
        if (!tool) continue;
        if (open !== tool.id) {
            steps.push({ do: 'tab', text: paneLabel(tool.family) }, { do: 'tab', text: tool.label, say: `This is the ${tool.label}.` });
            open = tool.id;
        }
        if (tool.kind === 'console') steps.push({ do: 'run', text: t.line, say: `I run: ${t.line}` });
        else if (tool.kind === 'code' || tool.kind === 'query') steps.push({ do: 'write', text: t.line, say: 'I write this here.' }, { do: 'click', text: 'Run' });
    }
    const portal = row.tools.map(t => catalogue[t.id]).find(t => t && (t.kind === 'portal' || t.kind === 'gui'));
    if (portal) steps.push({ do: 'tab', text: paneLabel(portal.family) }, { do: 'tab', text: portal.label, say: `And here is the same work in the ${portal.label}.` }, { do: 'click', text: 'Refresh', optional: true });
    if (!steps.length) {
        const first = row.tools.map(t => catalogue[t.id]).find(t => t && t.kind !== 'ai');
        if (first) steps.push({ do: 'tab', text: paneLabel(first.family) }, { do: 'tab', text: first.label, say: `This is the ${first.label}.` });
    }
    return { title: row.title, target: 'playground', playground, intro: `Here is your ${row.title} playground.`, steps };
}

/**
 * Make a model's script reachable: a step that names a TOOL's tab gets that
 * tool's PANE opened first (a tool tab is only drawn inside its pane), and a
 * console line with no tool opened before it gets the playground's first console.
 */
export function withPanes(script: DriveScript, row: PgRow, catalogue: Record<string, PgTool>, paneLabel: (family: string) => string): DriveScript {
    const tools = row.tools.map(t => catalogue[t.id]).filter((t): t is PgTool => !!t && t.kind !== 'ai');
    const byLabel = new Map(tools.map(t => [t.label.toLowerCase(), t]));
    const out: DriveStep[] = [];
    let pane = '', toolOpen: PgTool | null = null;
    for (const st of script.steps) {
        if ((st.do === 'tab' || st.do === 'click') && byLabel.has(st.text.toLowerCase())) {
            const tool = byLabel.get(st.text.toLowerCase())!;
            const want = paneLabel(tool.family);
            if (pane !== want) { out.push({ do: 'tab', text: want }); pane = want; }
            out.push({ ...st, do: 'tab' });
            toolOpen = tool;
            continue;
        }
        if ((st.do === 'tab' || st.do === 'click') && tools.some(t => paneLabel(t.family).toLowerCase() === st.text.toLowerCase())) pane = st.text;
        if ((st.do === 'run' && (!toolOpen || toolOpen.kind !== 'console')) || (st.do === 'write' && !toolOpen)) {
            const want = tools.find(t => st.do === 'run' ? t.kind === 'console' && t.family !== 'shell' : t.kind === 'code' || t.kind === 'query')
                || tools.find(t => st.do === 'run' ? t.kind === 'console' : t.kind === 'editor');
            if (want) {
                if (pane !== paneLabel(want.family)) { out.push({ do: 'tab', text: paneLabel(want.family) }); pane = paneLabel(want.family); }
                out.push({ do: 'tab', text: want.label });
                toolOpen = want;
            }
        }
        out.push(st);
    }
    return { ...script, steps: out.slice(0, MAX_DRIVE_STEPS) };
}

/** Does the model's chosen playground fit the question? It must be the one the question names, if it names any. */
export function driveFits(question: string, playground: string | undefined, rows: PgRow[]): boolean {
    if (!playground) return true;
    const named = matchPlayground(question, rows.length ? rows : STATIC_ROWS);
    if (named) return (LINKED_RECORD[named.id] || named.id) === playground;
    return false; // a question naming no tool gets no demonstration in some random tool
}

const GUI_WORDS = /\b(gui|graphical|interface|portal|console|dashboard|screen|ui|click|browser|desktop|واجهة|بوابة|图形)\b/i;
/**
 * The tool inside the playground that the question names ("Defender XDR",
 * "Kibana", "ServiceNow", "pgAdmin"...), or - when the question asks for the
 * graphical interface - the playground's portal. Opened BEFORE she starts, so a
 * question about a GUI never begins in a console.
 */
export function toolFor(question: string, row: PgRow, catalogue: Record<string, PgTool>): PgTool | null {
    const q = ` ${tokensOf(question).join(' ')} `;
    const tools = row.tools.map(t => catalogue[t.id]).filter((t): t is PgTool => !!t && t.kind !== 'ai');
    let best: PgTool | null = null, score = 0;
    const wantsGui = GUI_WORDS.test(question);
    for (const t of tools) {
        const words = tokensOf(t.label).filter(w => w.length > 2 && !GENERIC.has(w));
        let sc = words.filter(w => q.includes(` ${w} `)).length * 3;
        if (wantsGui && (t.kind === 'portal' || t.kind === 'gui')) sc += 2;
        if (!wantsGui && t.kind === 'console' && t.family !== 'shell') sc += 1;
        if (sc > score) { score = sc; best = t; }
    }
    return score >= 2 ? best : null;
}
