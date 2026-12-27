/**
 * The SCREENS a narrated lesson cuts to (story.ts): the platform's own tools, drawn on
 * the explainer canvas so a step is shown where it is really done.
 *
 *   terminal   the lab console, typing the page's OWN command verbatim (never an invented one)
 *   sql        the query editor with the page's own SQL and a result grid
 *   editor     the file editor with the page's own code
 *   portal     the product screen (AWS console, Azure portal, Airflow, Jenkins, Terraform, ...)
 *   board      a whiteboard: the key points written out by hand, one by one
 *   dialog     a role-play between a student and a mentor
 *
 * `toolFor(text)` names the product a text is about and the self-study PLAYGROUND that
 * runs it (`/playground/play-*`), so the component can offer "Try it in the playground"
 * on exactly the step that shows it. Plain module (no Vue), like explainers.ts.
 */
import { Gfx, W, H, ease, withAlpha, fit } from './explainers';

export interface Tool { id: string; name: string; playground: string; color: string; words: string[]; route?: string; netsim?: boolean }

/** Most specific first: "dbt" before "sql", "Airflow" before "python". */
export const TOOLS: Tool[] = [
    { id: 'netsim', name: 'Network Simulator', playground: '', route: '/network-simulator/studio', netsim: true, color: '#00a3a3', words: ['vlan', 'subnet', 'router', 'switch', 'ospf', 'routing', 'dhcp', 'spanning tree', 'cisco', 'packet tracer', 'ping'] },
    { id: 'wireshark', name: 'Wireshark', playground: 'play-wireshark', color: '#1679a7', words: ['wireshark', 'pcap', 'packet capture', 'tcpdump'] },
    { id: 'selfdriving', name: 'Self-Driving Studio', playground: '', route: '/simulator', color: '#ff7043', words: ['carla', 'self-driving', 'self driving', 'autonomous', 'lidar', 'waypoint'] },
    { id: 'hwstudio', name: 'Hardware Studio', playground: '', route: '/hardware-studio', color: '#607d8b', words: ['hardware studio'] },
    { id: 'hardware', name: 'Hardware Workbench', playground: 'play-hardware', color: '#607d8b', words: ['motherboard', 'cpu', 'ram', 'bios', 'power supply', 'hardware', 'gpu'] },
    { id: 'roblox', name: 'Roblox Studio', playground: 'play-roblox', color: '#e2231a', words: ['roblox', 'luau', 'lua'] },
    { id: 'cloudops', name: 'Cloud operations & ServiceNow', playground: 'play-cloudops', color: '#62d84e', words: ['servicenow', 'incident ticket', 'change request', 'itsm'] },
    { id: 'lakehouse', name: 'Data lakehouse', playground: 'play-lakehouse', color: '#00add4', words: ['lakehouse', 'delta lake', 'iceberg', 'data lake'] },
    { id: 'dataquality', name: 'Data quality, DataHub & Feast', playground: 'play-dataquality', color: '#ff6b6b', words: ['great expectations', 'datahub', 'feast', 'data quality', 'lineage'] },
    { id: 'fabric', name: 'Microsoft Fabric', playground: 'play-fabric', color: '#117865', words: ['fabric', 'onelake', 'power bi'] },
    { id: 'puppet', name: 'Puppet', playground: 'play-puppet', color: '#ffae1a', words: ['puppet'] },
    { id: 'chef', name: 'Chef', playground: 'play-chef', color: '#f09820', words: ['chef', 'cookbook'] },
    { id: 'qa', name: 'QA toolchain', playground: 'play-qa', color: '#43a047', words: ['test case', 'selenium', 'playwright', 'postman', 'bug report', 'testrail'] },
    { id: 'sre', name: 'SRE production estate', playground: 'play-sre', color: '#00897b', words: ['sre', 'slo', 'error budget', 'prometheus', 'grafana', 'on-call', 'postmortem'] },
    { id: 'mcp', name: 'Model Context Protocol', playground: 'play-mcp', color: '#d97757', words: ['mcp', 'model context protocol'] },
    { id: 'claudecode', name: 'Claude Code', playground: 'play-claude-code', color: '#d97757', words: ['claude code', 'claude.md', 'hooks', 'subagent'] },
    { id: 'cowork', name: 'Claude Cowork', playground: 'play-cowork', color: '#d97757', words: ['cowork'] },
    { id: 'claudestudio', name: 'Claude Studio', playground: 'play-claude-studio', color: '#d97757', words: ['ccdv', 'deskmate', 'agent sdk', 'golden set', 'agentic loop'] },
    { id: 'claudeapi', name: 'Claude API', playground: 'play-claude-api', color: '#d97757', words: ['claude api', 'messages api', 'anthropic', 'tool use', 'prompt caching', 'bedrock', 'vertex'] },
    { id: 'agents', name: 'LLM agents', playground: 'play-agents', color: '#d97757', words: ['agent', 'agents', 'langgraph', 'crewai'] },
    { id: 'mlops', name: 'MLOps & MLflow', playground: 'play-mlops', color: '#0194e2', words: ['mlflow', 'mlops', 'model registry', 'experiment'] },
    { id: 'manage', name: 'Jira & team management', playground: 'play-manage', color: '#0052cc', words: ['jira', 'sprint', 'backlog', 'scrum', 'kanban'] },
    { id: 'ionic', name: 'Ionic (mobile)', playground: 'play-ionic', color: '#3880ff', words: ['ionic', 'capacitor', 'mobile app'] },
    { id: 'webdev', name: 'Web developer workstation', playground: 'play-webdev', color: '#e34c26', words: ['vs code', 'npm', 'node.js', 'webpack', 'vite'] },
    { id: 'airflow', name: 'Apache Airflow', playground: 'play-airflow-dbt', color: '#017cee', words: ['airflow', 'dag', 'dags'] },
    { id: 'dbt', name: 'dbt', playground: 'play-airflow-dbt', color: '#ff694b', words: ['dbt'] },
    { id: 'terraform', name: 'Terraform', playground: 'play-terraform', color: '#7b42bc', words: ['terraform', 'tfstate', 'hcl'] },
    { id: 'jenkins', name: 'Jenkins', playground: 'play-jenkins', color: '#d33833', words: ['jenkins', 'jenkinsfile'] },
    { id: 'kubernetes', name: 'Kubernetes', playground: 'play-kubernetes', color: '#326ce5', words: ['kubernetes', 'kubectl', 'k8s', 'pod', 'pods', 'deployment'] },
    { id: 'docker', name: 'Docker', playground: 'play-docker', color: '#2496ed', words: ['docker', 'dockerfile', 'container image'] },
    { id: 'ansible', name: 'Ansible', playground: 'play-ansible', color: '#ee0000', words: ['ansible', 'playbook'] },
    { id: 'aws', name: 'AWS Management Console', playground: 'play-aws', color: '#ff9900', words: ['aws', 'ec2', 's3', 'lambda', 'iam', 'vpc', 'cloudwatch', 'rds'] },
    { id: 'azure', name: 'Azure portal', playground: 'play-azure', color: '#0078d4', words: ['azure', 'entra', 'aks', 'bicep', 'resource group'] },
    { id: 'snowflake', name: 'Snowflake', playground: 'play-snowflake', color: '#29b5e8', words: ['snowflake', 'snowsight'] },
    { id: 'spark', name: 'Spark & Hadoop', playground: 'play-bigdata', color: '#e25a1c', words: ['spark', 'hadoop', 'hdfs', 'hive'] },
    { id: 'kafka', name: 'Kafka', playground: 'play-streaming', color: '#231f20', words: ['kafka', 'flink', 'streaming'] },
    { id: 'soc', name: 'Microsoft Sentinel', playground: 'play-soc', color: '#0078d4', words: ['sentinel', 'kql', 'siem', 'soc'] },
    { id: 'git', name: 'Git', playground: 'play-git', color: '#f05032', words: ['git', 'commit', 'branch', 'merge', 'pull request'] },
    { id: 'postgres', name: 'PostgreSQL', playground: 'play-postgres', color: '#336791', words: ['postgres', 'postgresql', 'psql'] },
    { id: 'django', name: 'Django', playground: 'play-django', color: '#092e20', words: ['django'] },
    { id: 'flask', name: 'Flask', playground: 'play-flask', color: '#3b3b3b', words: ['flask'] },
    { id: 'sql', name: 'SQL editor', playground: 'play-sql', color: '#8e44ad', words: ['sql', 'select', 'query', 'table'] },
    { id: 'python', name: 'Python', playground: 'play-python', color: '#3776ab', words: ['python', 'pip'] },
    { id: 'linux', name: 'Linux terminal', playground: 'play-linux', color: '#4eaa25', words: ['linux', 'bash', 'shell', 'terminal', 'command line', 'chmod'] },
    { id: 'web', name: 'Web playground', playground: 'play-web', color: '#e34c26', words: ['html', 'css', 'javascript'] },
];

const has = (t: string, w: string) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(t);

/** The product a text is mainly about: most mentions wins, ties go to the more specific (earlier) tool. */
export function toolFor(text: string): Tool | null {
    const t = ` ${text.toLowerCase()} `;
    let best: Tool | null = null, score = 0;
    for (const tool of TOOLS) {
        const s = tool.words.reduce((n, w) => n + (has(t, w) ? 1 : 0), 0) * (tool.id === 'sql' || tool.id === 'linux' ? 0.8 : 1);
        if (s > score) { score = s; best = tool; }
    }
    return best;
}

/** Which tool a code block runs in, from its fence language and its first word. */
export function codeKind(code: string, lang = ''): 'sql' | 'terminal' | 'editor' {
    const l = lang.toLowerCase();
    const first = code.trim().split(/\s+/)[0]?.toLowerCase() || '';
    if (/sql|kql/.test(l) || /^(select|with|insert|update|delete|create|alter|drop)$/.test(first)) return 'sql';
    if (/sh|bash|shell|console|zsh|powershell|cmd/.test(l)) return 'terminal';
    if (!l && /^(\$|sudo|cd|ls|kubectl|docker|terraform|git|dbt|pip|npm|python|ansible|aws|az|airflow|helm|curl|cat|mkdir|chmod)$/.test(first.replace(/^\$/, '') || first)) return 'terminal';
    return 'editor';
}

/* ------------------------------------------------------------------ *
 * Drawing helpers
 * ------------------------------------------------------------------ */
function wrap(line: string, max: number): string[] {
    const out: string[] = [];
    let s = line;
    while (s.length > max) { out.push(s.slice(0, max)); s = '  ' + s.slice(max); }
    out.push(s);
    return out;
}

/** A window frame with a title bar, centred, the stage under the title strip. */
function frame(g: Gfx, title: string, color: string, dark = false) {
    const x = 80, y = 70, w = W - 160, h = H - 100;
    g.shadow(true); g.rr(x, y, w, h, 12); g.fillStroke(dark ? '#0f172a' : (g.dark ? '#162033' : g.c.paper), g.c.bodyEdge, 1.5); g.shadow(false);
    g.ctx.save(); g.rr(x, y, w, 34, 12); g.ctx.clip(); g.ctx.fillStyle = color; g.ctx.fillRect(x, y, w, 34); g.ctx.restore();
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.ctx.fillStyle = c; g.ctx.beginPath(); g.ctx.arc(x + 18 + i * 16, y + 17, 5, 0, Math.PI * 2); g.ctx.fill(); });
    g.text(fit(title, 60), x + w / 2, y + 17, { size: 14, weight: 700, color: '#ffffff' });
    return { x, y: y + 34, w, h: h - 34 };
}

/** Type `lines` progressively (k 0..1), monospace, with a blinking caret. */
function typed(g: Gfx, lines: string[], x: number, y: number, k: number, t: number, color: string, lh = 20, max = 18) {
    const all = lines.slice(0, max);
    const total = all.reduce((n, l) => n + l.length, 0) || 1;
    let left = Math.floor(total * Math.min(1, k * 1.25));
    let cy = y, cx = x;
    for (const l of all) {
        const show = l.slice(0, Math.max(0, left));
        left -= l.length;
        g.text(show, x, cy, { size: 14, mono: true, align: 'left', color, weight: 500 });
        g.ctx.font = '500 14px ui-monospace, "Cascadia Code", Consolas, monospace';
        cx = x + g.ctx.measureText(show).width;
        if (left < 0) break;
        cy += lh;
    }
    if (Math.sin(t * 6) > 0) { g.rr(cx + 2, cy - 8, 8, 16, 1); g.fillStroke(color, ''); }
}

/* ------------------------------------------------------------------ *
 * The screens
 * ------------------------------------------------------------------ */
export function drawTerminal(g: Gfx, code: string, k: number, t: number, tool: Tool | null) {
    const f = frame(g, `${tool?.name || 'Terminal'} - student@lab:~`, '#1f2937', true);
    const lines = code.split('\n').flatMap((l) => wrap(l, 78)).map((l, i) => (i === 0 && !/^\$/.test(l) ? `$ ${l}` : l));
    typed(g, lines, f.x + 22, f.y + 26, k, t, '#a7f3d0');
}

export function drawSql(g: Gfx, code: string, k: number, t: number, tool: Tool | null) {
    const f = frame(g, `${tool?.name || 'SQL editor'} - query`, tool?.color || '#8e44ad');
    const lines = code.split('\n').flatMap((l) => wrap(l, 80)).slice(0, 7);
    g.rr(f.x + 12, f.y + 10, f.w - 24, 160, 6); g.fillStroke(g.dark ? '#111827' : '#f8fafc', g.c.line, 1);
    typed(g, lines, f.x + 26, f.y + 30, Math.min(1, k * 1.4), t, g.dark ? '#c4b5fd' : '#5b21b6', 20, 7);
    // Run, then a result grid fades in (shape only: the page's own result is not invented)
    const run = k > 0.7;
    g.rr(f.x + f.w - 104, f.y + 176, 88, 28, 6); g.fillStroke(run ? g.c.good : withAlpha(g.c.good, 0.5), ''); g.text('▶ Run', f.x + f.w - 60, f.y + 190, { size: 13, weight: 800, color: '#fff' });
    if (run) g.alpha(ease((k - 0.7) / 0.3), () => {
        for (let r = 0; r < 4; r += 1) for (let c = 0; c < 4; c += 1) {
            g.rr(f.x + 14 + c * ((f.w - 28) / 4), f.y + 212 + r * 18, (f.w - 28) / 4 - 4, 15, 2);
            g.fillStroke(r === 0 ? withAlpha(tool?.color || '#8e44ad', 0.5) : withAlpha(g.c.soft, 0.18), '');
        }
    });
}

export function drawEditor(g: Gfx, code: string, k: number, t: number, tool: Tool | null, file = '') {
    const f = frame(g, `${tool?.name || 'Editor'}${file ? ' - ' + file : ''}`, '#334155', true);
    g.rr(f.x, f.y, 150, f.h, 0); g.fillStroke('#0b1220', '');
    ['main', 'config', 'README'].forEach((n, i) => g.text(`📄 ${n}`, f.x + 16, f.y + 22 + i * 22, { size: 12, align: 'left', color: i === 0 ? '#e2e8f0' : '#64748b' }));
    const lines = code.split('\n').flatMap((l) => wrap(l, 62));
    lines.slice(0, 13).forEach((_, i) => g.text(String(i + 1), f.x + 168, f.y + 22 + i * 20, { size: 12, mono: true, color: '#475569' }));
    typed(g, lines, f.x + 188, f.y + 22, k, t, '#e2e8f0', 20, 13);
}

/** The product screen: recognisable layout per product, with the step written on it. */
export function drawPortal(g: Gfx, tool: Tool, caption: string, k: number, t: number) {
    const f = frame(g, tool.name, tool.color);
    const { ctx } = g;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    const card = (x: number, y: number, w: number, h: number, label: string, on = false) => {
        g.rr(x, y, w, h, 8); g.fillStroke(on ? withAlpha(tool.color, 0.25 + 0.2 * pulse) : (g.dark ? '#1e293b' : '#f1f5f9'), on ? tool.color : g.c.line, on ? 2.5 : 1);
        g.text(fit(label, 18), x + w / 2, y + h / 2, { size: 13, weight: 700 });
    };
    const reveal = (i: number) => k * 6 > i;
    switch (tool.id) {
        case 'airflow': case 'dbt': {
            // the graph's SHAPE only: task and model names are the page's, not invented here
            const names = tool.id === 'airflow' ? ['task 1', 'task 2', 'task 3', 'task 4', 'task 5'] : ['source', 'staging', 'model', 'test', 'mart'];
            names.forEach((n, i) => {
                if (!reveal(i)) return;
                const x = f.x + 30 + i * 150, y = f.y + 80 + (i % 2) * 70;
                card(x, y, 120, 44, n, Math.floor(k * 5) === i);
                if (i) g.arrow(x - 30, f.y + 102 + ((i - 1) % 2) * 70, x, y + 22, withAlpha(g.c.soft, 0.8), 1, undefined, 2);
                ctx.fillStyle = i < k * 5 ? '#22c55e' : '#94a3b8'; ctx.beginPath(); ctx.arc(x + 110, y + 8, 5, 0, Math.PI * 2); ctx.fill();
            });
            break;
        }
        case 'jenkins': {
            ['Checkout', 'Build', 'Test', 'Package', 'Deploy'].forEach((n, i) => {
                if (!reveal(i)) return;
                const x = f.x + 24 + i * 152;
                g.text(n, x + 66, f.y + 40, { size: 13, weight: 700 });
                for (let r = 0; r < 3; r += 1) { g.rr(x, f.y + 60 + r * 46, 132, 38, 4); g.fillStroke(r === 0 && i === Math.floor(k * 5) ? withAlpha('#38bdf8', 0.6 * pulse + 0.2) : withAlpha('#22c55e', 0.35), g.c.line, 1); }
            });
            break;
        }
        case 'terraform': {
            // the real workflow, not an invented plan output: init -> plan -> apply, then the state
            ['terraform init', 'terraform plan', 'terraform apply', 'state updated'].forEach((n, i) => {
                if (!reveal(i)) return;
                const x = f.x + 40 + i * 190;
                card(x, f.y + 90, 160, 50, n, Math.floor(k * 4) === i);
                if (i) g.arrow(x - 28, f.y + 115, x - 2, f.y + 115, withAlpha(g.c.soft, 0.8), 1, undefined, 2);
            });
            break;
        }
        case 'kubernetes': case 'docker': {
            const head = tool.id === 'docker' ? ['Container', 'Image', 'Status', 'Port'] : ['Pod', 'Ready', 'Status', 'Node'];
            head.forEach((h, i) => g.text(h, f.x + 60 + i * 180, f.y + 28, { size: 13, weight: 800, align: 'left', color: g.c.soft }));
            for (let r = 0; r < 4; r += 1) if (reveal(r)) {
                g.rr(f.x + 40, f.y + 46 + r * 40, f.w - 80, 32, 6); g.fillStroke(g.dark ? '#1e293b' : '#f8fafc', g.c.line, 1);
                ctx.fillStyle = r === Math.floor(k * 4) ? tool.color : '#22c55e'; ctx.beginPath(); ctx.arc(f.x + 56, f.y + 62 + r * 40, 6, 0, Math.PI * 2); ctx.fill();
                g.rr(f.x + 72, f.y + 56 + r * 40, 150, 12, 6); g.fillStroke(withAlpha(g.c.soft, 0.35), '');
                g.rr(f.x + 420, f.y + 56 + r * 40, 90, 12, 6); g.fillStroke(withAlpha('#16a34a', 0.5), '');
            }
            break;
        }
        default: {
            // a console of service tiles (AWS, Azure, Snowflake, ...): the step's service is lit
            const tiles = tool.id === 'aws' ? ['EC2', 'S3', 'IAM', 'VPC', 'Lambda', 'RDS', 'CloudWatch', 'Route 53']
                : tool.id === 'azure' ? ['Virtual machines', 'Storage', 'Entra ID', 'Networks', 'Functions', 'SQL', 'Monitor', 'Key Vault']
                    : ['Worksheets', 'Data', 'Pipelines', 'Monitoring', 'Admin', 'Users', 'Logs', 'Settings'];
            const lit = tiles.findIndex((n) => caption.toLowerCase().includes(n.toLowerCase().split(' ')[0] || n));
            tiles.forEach((n, i) => { if (reveal(i % 6)) card(f.x + 30 + (i % 4) * 190, f.y + 30 + Math.floor(i / 4) * 80, 170, 60, n, i === (lit >= 0 ? lit : Math.floor(k * 8) % 8)); });
        }
    }
    // the step, written as a banner along the bottom of the screen
    g.rr(f.x + 20, f.y + f.h - 54, f.w - 40, 40, 8); g.fillStroke(withAlpha(tool.color, 0.14), withAlpha(tool.color, 0.5), 1.5);
    g.text(fit(caption, 92), f.x + f.w / 2, f.y + f.h - 34, { size: 14, weight: 700 });
}

/** A whiteboard: the points written out one by one with a marker. */
export function drawBoard(g: Gfx, title: string, items: string[], k: number, t: number) {
    const x = 90, y = 70, w = W - 180, h = H - 110;
    g.shadow(true); g.rr(x, y, w, h, 10); g.fillStroke('#fdfdfb', '#9aa6bd', 6); g.shadow(false);
    g.text(fit(title, 60), x + 30, y + 34, { size: 20, weight: 800, align: 'left', color: '#1e3a8a' });
    const shown = Math.min(items.length, Math.floor(k * (items.length + 0.6)) + 1);
    items.slice(0, 7).forEach((it, i) => {
        if (i >= shown) return;
        const yy = y + 76 + i * 38;
        g.ctx.fillStyle = ['#dc2626', '#059669', '#2563eb', '#d97706'][i % 4] || '#2563eb'; g.ctx.beginPath(); g.ctx.arc(x + 40, yy, 6, 0, Math.PI * 2); g.ctx.fill();
        const part = i === shown - 1 ? it.slice(0, Math.ceil(it.length * Math.min(1, (k * (items.length + 0.6) - i) * 1.4))) : it;
        g.text(fit(part, 82), x + 58, yy, { size: 16, weight: 600, align: 'left', color: '#1f2937' });
    });
    // the marker
    const my = y + 76 + (shown - 1) * 38;
    g.at(x + 58 + Math.min(600, (k * 2000) % 620), my - 14, 1, () => { g.rr(-4, -26, 10, 30, 3); g.fillStroke('#2563eb', ''); }, 0.5);
    void t;
}

/** A role-play: the student asks, the mentor answers with the example. */
export function drawDialog(g: Gfx, ask: string, answer: string, k: number, t: number) {
    g.at(150, 270, 1, () => g.person('#7e57c2'));
    g.at(W - 150, 270, 1, () => g.person('#00897b'));
    g.tag('Student', 150, 340, '#7e57c2'); g.tag('Mentor', W - 150, 340, '#00897b');
    const bubble = (x: number, y: number, w: number, text: string, col: string, a: number, left: boolean) => g.alpha(a, () => {
        const lines = wrapWords(text, 46).slice(0, 4);
        const h = 24 + lines.length * 22;
        g.rr(x, y, w, h, 14); g.fillStroke(withAlpha(col, 0.14), col, 2);
        g.ctx.beginPath(); g.ctx.moveTo(left ? x + 30 : x + w - 30, y + h); g.ctx.lineTo(left ? x + 10 : x + w - 10, y + h + 22); g.ctx.lineTo(left ? x + 54 : x + w - 54, y + h); g.ctx.closePath(); g.ctx.fillStyle = withAlpha(col, 0.5); g.ctx.fill();
        lines.forEach((l, i) => g.text(l, x + 18, y + 24 + i * 22, { size: 15, weight: 600, align: 'left' }));
    });
    bubble(90, 60, 420, ask, '#7e57c2', ease(Math.min(1, k * 3)), true);
    bubble(W - 520, 150, 430, answer, '#00897b', ease(Math.max(0, Math.min(1, (k - 0.3) * 3))), false);
    void t;
}

function wrapWords(s: string, max: number): string[] {
    const out: string[] = [];
    let cur = '';
    for (const w of s.split(/\s+/)) {
        if ((cur + ' ' + w).trim().length > max) { if (cur) out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
    }
    if (cur) out.push(cur);
    return out;
}
