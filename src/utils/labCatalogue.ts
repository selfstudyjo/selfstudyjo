/**
 * The lab catalogue's browser-side model: grouping, filtering, ordering and the
 * GUI panel spec.
 *
 * A plain module — no Vue, no DOM, no service imports — on the same precedent as
 * `photoMask.ts`, `drawEngine.ts`, `newscastEngine.ts`, `appNav.ts` and
 * `dashboardProgress.ts`, and for the same reason: every decision in here is one
 * nobody can see in a screenshot, and `npm run check:labs` drives it in node in
 * about a second.
 *
 * Three of those decisions are worth stating up front.
 *
 * **A track with no labs is not shown.** The backend serves twelve tracks from
 * its built-in tier and a thirteenth could exist in a repo this build has not
 * heard of, so a card for an empty track is a promise the page cannot keep.
 *
 * **The ordering is total.** The catalogue is re-derived inside a computed that
 * re-evaluates on every keystroke in the filter box, so an unstable sort is a
 * list that visibly reorders itself as somebody types. Same trap `examShuffle.ts`
 * documents for option order and `leaderboardEngine.ts` for its rows.
 *
 * **A GUI is a SPEC, not a component per family.** Seven simulated families with
 * up to four dashboards each would be a dozen near-identical Vue files, and the
 * twelfth would drift from the first. `GUI_PANELS` says which panels a family's
 * dashboard has, where each one's rows come from in the backend's `view` payload,
 * and which columns to draw; `LabGui.vue` renders that. Adding a family is a
 * table entry.
 */

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';
export type TaskStatus = 'passed' | 'pending' | 'unavailable';
export type LabStatus = 'not_started' | 'in_progress' | 'completed';

export interface LabTrack {
    id: string;
    title: string;
    subtitle?: string;
    icon?: string;
    order?: number;
    blurb?: string;
    topics?: string[];
    labs?: number;
    repo?: string;
    source?: string;
    /**
     * The three-language copies of the track's own text, when its repo carries
     * them.
     *
     * Declared even though the built-in tracks have none, so `$td(track,
     * 'title')` type-checks - and it is honest: a track's metadata comes from
     * `track.json` in its GitHub repo, which an operator can translate exactly
     * as they translate a course title. `$td` falls back to the record's own
     * English, so an untranslated track renders as it does today.
     */
    translations?: Record<string, Record<string, string>>;
}

export interface LabSummary {
    id: string;
    track: string;
    title: string;
    summary: string;
    difficulty: string;
    minutes: number;
    order: number;
    topics: string[];
    tools: string[];
    tool_labels: string[];
    task_count: number;
    points: number;
    datasets: string[];
    simulated: boolean;
    source: string;
    translations?: Record<string, Record<string, string>>;
}

export interface LabTool {
    id: string;
    label: string;
    kind: 'console' | 'code' | 'query' | 'editor' | 'web' | 'gui'
        | 'portal' | 'preview' | 'mobile' | 'drive' | 'capture' | 'external' | 'ai';
    engine: string;
    icon: string;
    summary: string;
    simulated: boolean;
    prompt: string;
    fidelity: string;
    family: string;
    order: number;
    href?: string;
    /** A portal's product: aws, azure, ambari, sparkui, fabric, jira, servicenow. */
    skin?: string;
}

export interface LabTask {
    id: string;
    title: string;
    detail: string;
    hint: string;
    points: number;
    status: TaskStatus;
    note: string;
    requires: string;
    manual: boolean;
    /**
     * The lab's PORTALS that can do this task - decided by app 11's grader,
     * beside the check, because the browser never sees a check. Empty means
     * terminal (or Files) only; absent means a replica a release behind.
     */
    gui?: string[];
    /**
     * A READING task: the student types a value they read (a metric, a PID,
     * a count). Only the box's label is sent - never the expected value.
     */
    answer?: { label: string; unit: string; placeholder: string } | null;
    /** The value last submitted for a reading task. */
    answer_given?: string;
    /**
     * True when the task passed earlier and the environment has since moved on
     * (a later task changed what it looked at). It still counts: a verified
     * task stays verified. Absent on a replica a release behind.
     */
    kept?: boolean;
    /** The structure the task's information window is drawn from. */
    guide?: TaskGuide;
    /**
     * What the student is to do, in full: written per task so nothing is left
     * to guess. `done_when` is written FROM the grader's check. English;
     * absent on a task nobody has written one for, and the card then shows the
     * manifest's own detail.
     */
    instructions?: TaskInstructions | null;
}

export interface TaskInstructions {
    goal: string;
    steps: string[];
    done_when: string;
    ask_ai: string;
}

/**
 * What app 11's grader says about HOW a task is done, read off its check.
 *
 * Structure, not sentences: the browser composes those in the reader's
 * language (`guideFor`), and paths, tables and commands stay as they are
 * because a translated command is one that does not run.
 */
export interface TaskGuide {
    kinds: string[];
    combine: '' | 'all' | 'any';
    where: string[];
    files: string[];
    parts: string[];
    tables: string[];
    families: string[];
    commands: string[];
    hint_commands: string[];
    negative: boolean;
    refusal: boolean;
    must_succeed: boolean;
    /** The grader's own sentence per check, English, rendered LTR. */
    steps: string[];
}

export interface LabGrade {
    tasks: LabTask[];
    done: number;
    total: number;
    earned: number;
    possible: number;
    percent: number;
    status: LabStatus;
    unavailable: string[];
}

export interface LabProgress {
    lab_id: string;
    track: string;
    status: LabStatus;
    tasks_done: string[];
    score: number;
    earned: number;
    possible: number;
    attempts: number;
    completed_at: string;
    last_active: string;
}

export interface Lab extends LabSummary {
    brief: string;
    objectives: string[];
    tasks: Array<Record<string, unknown>>;
    environment: Record<string, unknown>;
    tool_detail: LabTool[];
    families: string[];
    unknown_tools: string[];
    unreachable_checks: string[];
    resources: Array<{ label?: string; title?: string; url?: string }>;
}

/* ─────────────────── difficulty ─────────────────── */

const DIFFICULTY_RANK: Record<string, number> = {
    beginner: 0,
    intermediate: 1,
    advanced: 2,
};

export function difficultyRank(value: string): number {
    return DIFFICULTY_RANK[String(value || '').toLowerCase()] ?? 1;
}

/** The catalogue's English labels. Keys, so `check:i18n` can prove coverage. */
export const DIFFICULTY_LABELS: Record<string, string> = {
    beginner: 'Beginner',
    intermediate: 'Intermediate',
    advanced: 'Advanced',
};

export const STATUS_LABELS: Record<LabStatus, string> = {
    not_started: 'Not started',
    in_progress: 'In progress',
    completed: 'Completed',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
    passed: 'Done',
    pending: 'To do',
    unavailable: 'Cannot be checked',
};

/* ─────────────────── what Check my work says ─────────────────── */

export type GradeToneId = 'good' | 'warn' | 'bad' | 'quiet';

export interface GradeReport {
    tone: GradeToneId;
    /** A catalogue key, so `check:i18n` can prove all three languages cover it. */
    key: string;
    params: Record<string, string | number>;
}

/**
 * The sentence to put under the Check my work button.
 *
 * It exists because the button was SILENT in every one of its outcomes, and
 * that is the whole of "I click Check my work and nothing happens". Three of the
 * four things it can do are invisible:
 *
 *  * the grade did not move — which is the commonest outcome and the one a
 *    student most needs a word about, because the alternative reading is that
 *    the button is broken;
 *  * every task in the lab is SELF-MARKED, so it can never move however much
 *    work has been done. The whole Networking track is like that, and nothing on
 *    screen said so;
 *  * the lab service did not answer. `labsService.gradeLab` swallows a transport
 *    failure on purpose — the tools must keep working when app 11 is cold — so a
 *    dead replica and a passing grade produced the identical nothing.
 *
 * Only the fourth (a task went green) is visible without it, and only if the
 * student happens to be looking at the right row.
 *
 * A REPORT rather than a string: this module has no Vue and no `$t`, and the
 * platform's own rule is that the key is the English text. The view spends it.
 */
export function gradeReport(
    before: LabGrade | null,
    after: LabGrade | null,
): GradeReport {
    if (!after) {
        return { tone: 'bad', key: 'The lab service did not answer. Nothing has been lost — try again in a moment.', params: {} };
    }
    const gained = after.done - (before?.done ?? 0);
    if (after.total > 0 && after.done === after.total) {
        return { tone: 'good', key: 'Every task is done. {v0} of {v1} points.', params: { v0: after.earned, v1: after.possible } };
    }
    if (gained > 0) {
        return { tone: 'good', key: '{v0} more done — {v1} of {v2} now.', params: { v0: gained, v1: after.done, v2: after.total } };
    }
    if (after.unavailable.length > 0 && after.unavailable.length === after.total) {
        return { tone: 'bad', key: 'This lab cannot be checked on this replica. Tell an operator.', params: {} };
    }
    // The environment lost something a task had already passed on — a reset, or
    // a container removed. Reported BEFORE the self-marked case, and before
    // "nothing new": both of those read as "carry on", and this one is the
    // student's work having gone backwards, which is the thing to say first.
    if (gained < 0) {
        return { tone: 'warn', key: 'Some work is no longer in your environment — {v0} of {v1} now.', params: { v0: after.done, v1: after.total } };
    }
    // Nothing moved. WHY it could not move is the useful half.
    //
    // Guarded on `tasks.length`, never on `total`: `[].every()` is TRUE, so a
    // lab that answered with a count and an empty task list would be told every
    // task in it is self-marked. `total` is meant to equal `tasks.length` and a
    // guard that only holds while two fields agree is a guard about the wrong
    // thing.
    if (after.tasks.length > 0 && after.tasks.every(task => task.manual)) {
        return { tone: 'quiet', key: 'Every task here is marked by you. Tick "I have done this" as you finish each one.', params: {} };
    }
    return { tone: 'warn', key: 'Nothing new yet — still {v0} of {v1}. Open a task for its hint.', params: { v0: after.done, v1: after.total } };
}

/** Every sentence `gradeReport` can answer with, so `check:i18n` sees them all. */
export const GRADE_REPORT_KEYS = [
    'The lab service did not answer. Nothing has been lost — try again in a moment.',
    'Every task is done. {v0} of {v1} points.',
    '{v0} more done — {v1} of {v2} now.',
    'This lab cannot be checked on this replica. Tell an operator.',
    'Every task here is marked by you. Tick "I have done this" as you finish each one.',
    'Some work is no longer in your environment — {v0} of {v1} now.',
    'Nothing new yet — still {v0} of {v1}. Open a task for its hint.',
];

/* ─────────────────── ordering and grouping ─────────────────── */

/**
 * Tracks in reading order, dropping the empty ones.
 *
 * `order` first, then the id — a TOTAL order, so two tracks that forgot to set
 * `order` do not swap places between renders.
 */
export function sortTracks(tracks: LabTrack[]): LabTrack[] {
    return [...(tracks || [])]
        .filter(track => (track.labs ?? 0) > 0)
        .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.id.localeCompare(b.id));
}

/**
 * Labs in reading order within a track: the lab's own `order`, then difficulty,
 * then the id. Difficulty is the tie-break rather than the primary key on
 * purpose — a track's author has put the labs in a teaching sequence, and
 * sorting by difficulty would reorder a course.
 */
export function sortLabs(labs: LabSummary[]): LabSummary[] {
    return [...(labs || [])].sort((a, b) =>
        (a.order ?? 0) - (b.order ?? 0)
        || difficultyRank(a.difficulty) - difficultyRank(b.difficulty)
        || a.id.localeCompare(b.id));
}

export interface TrackGroup {
    track: LabTrack;
    labs: LabSummary[];
    completed: number;
    started: number;
    minutes: number;
    points: number;
}

/**
 * The catalogue as the page draws it: one group per track, with the reader's own
 * progress folded in.
 *
 * Progress is folded in HERE rather than in the view because the counts are what
 * a track card leads with, and a view computing them inline would recompute them
 * for every card on every keystroke.
 */
export function groupByTrack(
    tracks: LabTrack[],
    labs: LabSummary[],
    progress: LabProgress[] = [],
): TrackGroup[] {
    const byLab = new Map<string, LabProgress>();
    for (const row of progress || []) {
        if (row?.lab_id) byLab.set(row.lab_id, row);
    }
    const groups: TrackGroup[] = [];
    for (const track of sortTracks(tracks)) {
        const inTrack = sortLabs((labs || []).filter(lab => lab.track === track.id));
        if (inTrack.length === 0) continue;
        let completed = 0;
        let started = 0;
        let points = 0;
        for (const lab of inTrack) {
            const row = byLab.get(lab.id);
            if (!row) continue;
            started += 1;
            if (row.status === 'completed') completed += 1;
            points += Number(row.earned || 0);
        }
        groups.push({
            track: { ...track, labs: inTrack.length },
            labs: inTrack,
            completed,
            started,
            points,
            minutes: inTrack.reduce((total, lab) => total + Number(lab.minutes || 0), 0),
        });
    }
    return groups;
}

/* ─────────────────── progress, as a colour and a next step ─────────────────── */

/**
 * How far through a track the reader is, 0-100. A completed lab counts whole and
 * a lab in progress counts by its score, so starting a track moves the bar - a
 * bar that stays empty until a whole lab is finished reads as "nothing saved".
 */
export function trackPercent(labs: LabSummary[], progress: LabProgress[] = []): number {
    if (!labs.length) return 0;
    const byLab = new Map((progress || []).map(row => [row.lab_id, row]));
    let done = 0;
    for (const lab of labs) {
        const row = byLab.get(lab.id);
        if (!row) continue;
        if (row.status === 'completed') done += 1;
        else done += Math.max(0, Math.min(0.95, Number(row.score || 0) / 100));
    }
    return Math.round((100 * done) / labs.length);
}

/**
 * The progress colour: red at 0, through orange and yellow, to green at 100.
 * A hue, so callers choose the alpha - a translucent fill behind a label must
 * never take the label's contrast away.
 */
export function progressHue(percent: number): number {
    const p = Math.max(0, Math.min(100, Number(percent) || 0));
    return Math.round((p / 100) * 135);
}

export function progressColor(percent: number, alpha = 1): string {
    return `hsl(${progressHue(percent)} 82% 48% / ${alpha})`;
}

/** The labs either side of one, in the track's own order. */
export function labNeighbours(labs: LabSummary[], labId: string):
    { previous: LabSummary | null; next: LabSummary | null; index: number; total: number } {
    const here = (labs || []).find(lab => lab.id === labId);
    if (!here) return { previous: null, next: null, index: -1, total: 0 };
    const inTrack = sortLabs(labs.filter(lab => lab.track === here.track));
    const index = inTrack.findIndex(lab => lab.id === labId);
    return { previous: inTrack[index - 1] || null, next: inTrack[index + 1] || null,
             index, total: inTrack.length };
}

export interface ResumePoint {
    lab: LabSummary;
    track: LabTrack | null;
    /** 'continue' a lab in progress, 'next' lab in the track just worked in, 'start' a first one. */
    reason: 'continue' | 'next' | 'start';
    percent: number;
    done: number;
    total: number;
}

/**
 * Where the reader should go next. The lab they touched most recently if it is
 * not finished; else the first unfinished lab of that track; else the first
 * unfinished lab of the next track they have started; else the very first lab.
 * Null only when every lab is completed (or there are none).
 */
export function resumePoint(tracks: LabTrack[], labs: LabSummary[],
                            progress: LabProgress[] = []): ResumePoint | null {
    const groups = groupByTrack(tracks, labs, progress);
    if (!groups.length) return null;
    const byLab = new Map((progress || []).map(row => [row.lab_id, row]));
    const point = (lab: LabSummary, reason: ResumePoint['reason']): ResumePoint => {
        const group = groups.find(g => g.track.id === lab.track) || null;
        return { lab, reason, track: group?.track || null,
                 percent: group ? trackPercent(group.labs, progress) : 0,
                 done: group?.completed || 0, total: group?.labs.length || 0 };
    };
    const recent = [...(progress || [])]
        .filter(row => labs.some(lab => lab.id === row.lab_id))
        .sort((a, b) => String(b.last_active || '').localeCompare(String(a.last_active || '')));
    const latest = recent[0];
    if (latest && latest.status !== 'completed') {
        return point(labs.find(lab => lab.id === latest.lab_id) as LabSummary, 'continue');
    }
    const unfinished = (group: TrackGroup) =>
        group.labs.find(lab => byLab.get(lab.id)?.status !== 'completed');
    const order: TrackGroup[] = [];
    if (latest) {
        const own = groups.find(g => g.track.id === latest.track
            || g.labs.some(lab => lab.id === latest.lab_id));
        if (own) order.push(own);
    }
    for (const row of recent) {
        const g = groups.find(x => x.labs.some(lab => lab.id === row.lab_id));
        if (g && !order.includes(g)) order.push(g);
    }
    for (const group of order) {
        const lab = unfinished(group);
        if (lab) return point(lab, 'next');
    }
    if (!latest) return point(groups[0].labs[0], 'start');
    for (const group of groups) {
        const lab = unfinished(group);
        if (lab) return point(lab, 'next');
    }
    return null;
}

/**
 * Filter the catalogue by a free-text query.
 *
 * Matches the title, the summary, the track, the topics AND the tool labels —
 * the last of those because "docker" and "kubectl" are how somebody looks for a
 * lab, and neither is necessarily in a title. Every language the record carries
 * is searched too, for the reason `records.ts` gives: a reader looking at an
 * Arabic list types Arabic, and the same person describing it to a colleague
 * types English, so a search that only matched the rendered language would
 * silently stop finding things when they change a setting.
 */
export function filterLabs(labs: LabSummary[], query: string): LabSummary[] {
    const terms = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return labs || [];
    return (labs || []).filter(lab => {
        const haystack = [
            lab.id, lab.title, lab.summary, lab.track, lab.difficulty,
            ...(lab.topics || []),
            ...(lab.tool_labels || []),
            ...(lab.tools || []),
            ...Object.values(lab.translations || {}).flatMap(
                entry => Object.values(entry || {})),
        ].join(' ').toLowerCase();
        return terms.every(term => haystack.includes(term));
    });
}

/* ─────────────────── progress ─────────────────── */

export function progressFor(
    labId: string, progress: LabProgress[],
): LabProgress | null {
    return (progress || []).find(row => row?.lab_id === labId) || null;
}

export interface ProgressSummary {
    started: number;
    completed: number;
    points: number;
    tasks: number;
    /** null, never 0, when nothing has been attempted. See below. */
    percent: number | null;
}

/**
 * The reader's own totals.
 *
 * `percent` is `null` rather than `0` when nothing has been started, and that is
 * the same call `dashboardProgress.ts` makes: reporting 0% is not a softer
 * version of "no data", it is a specific claim that they achieved nothing, drawn
 * as an empty ring on their own first day.
 */
export function summariseProgress(progress: LabProgress[]): ProgressSummary {
    const rows = progress || [];
    const earned = rows.reduce((total, row) => total + Number(row.earned || 0), 0);
    const possible = rows.reduce((total, row) => total + Number(row.possible || 0), 0);
    return {
        started: rows.length,
        completed: rows.filter(row => row.status === 'completed').length,
        points: earned,
        tasks: rows.reduce((total, row) => total + (row.tasks_done?.length || 0), 0),
        percent: possible > 0 ? Math.round((100 * earned) / possible) : null,
    };
}

/* ─────────────────── tools ─────────────────── */

/**
 * A lab's tools grouped into PANES, one per family, in reading order.
 *
 * A Big Data lab lists nine tools across one family; drawn as nine tabs the tab
 * bar is unreadable, and drawn as one pane with the console and its four
 * dashboards inside it, it is a workbench. That grouping is the whole reason
 * `family` exists on the tool record.
 */
export interface ToolPane {
    family: string;
    label: string;
    icon: string;
    simulated: boolean;
    tools: LabTool[];
    primary: LabTool;
}

const FAMILY_LABELS: Record<string, string> = {
    shell: 'Terminal & Files',
    python: 'Python',
    sql: 'SQL',
    web: 'Web',
    docker: 'Docker',
    kubernetes: 'Kubernetes',
    hadoop: 'Big Data',
    aws: 'AWS',
    azure: 'Azure',
    terraform: 'Terraform',
    git: 'Git',
    ansible: 'Ansible',
    jenkins: 'Jenkins',
    puppet: 'Puppet',
    chef: 'Chef',
    netsim: 'Network Simulator',
    django: 'Django',
    flask: 'Flask',
    ionic: 'Ionic',
    // `cowork` and `claudecode` are one ENGINE and two families, so the pane
    // is labelled for the product a student is learning rather than for the
    // implementation. See `view_families_for` in app 11's `utils/labtools.py`
    // for the half that makes the payload answer to both names.
    claudeapi: 'Claude API',
    // A THIRD Claude-adjacent family and not a surface of either of the
    // two below it: what its labs are about is the WIRE between a client
    // and a server rather than anybody's product.
    mcp: 'Model Context Protocol',
    claudecode: 'Claude Code',
    // The Claude app, its MCP connectors and the developer Console.
    claudeapp: 'Claude',
    cowork: 'Claude Cowork',
    // The AI engineering platform, agent orchestration, and the management
    // simulation. Three families rather than one `ai` family, because a lab
    // about a learning curve, a lab about an agent's step budget and a lab
    // about a one-to-one cadence share nothing at all.
    mlops: 'AI Engineering',
    agentlab: 'Agent Lab',
    manage: 'Management',
    // Self-driving: the CARLA console, the 3D Simulator and the run
    // dashboard are one engine, `sim:carla`, and one pane.
    carla: 'Self-Driving (CARLA)',
    webdev: 'Django Project',
    wireshark: 'Wireshark',
    // Cloud operations: ServiceNow, the AWS estate, Terraform/CDK and the
    // rest are one simulated estate, `sim:cloudops`, and one pane. The label
    // is the track's own title on purpose, so the two cannot disagree.
    cloudops: 'Cloud Operations Engineering',
    // Microsoft Fabric: the fab console, notebooks, T-SQL, DAX and
    // six dashboards are one simulated tenant, `sim:fabric`, and one
    // pane. The label is the track's own title, as for cloudops.
    fabric: 'Microsoft Fabric Data Engineering',
    // The ShopFlow data platform (`sim:dataplat`): PostgreSQL, Snowflake, the
    // lakehouse, Airflow, dbt, Kafka, Flink, data quality and Feast are one
    // simulated platform over real data, so one pane holds all of them.
    dataplat: 'ShopFlow Data Platform',
    // Site reliability: the ShopFront estate (`sim:sre`) - the SRE Console and
    // five dashboards are one pane.
    sre: 'Site Reliability Engineering',
    // Roblox (`sim:roblox`): the Studio Console and the Roblox Studio portal
    // edit one place, so they are one pane.
    roblox: 'Roblox Studio',
    ai: 'AI Tutor',
};

export function familyLabel(family: string): string {
    return FAMILY_LABELS[family] || family;
}

/** Every family label is a catalogue key, so `check:i18n` can prove coverage. */
export const FAMILY_LABEL_KEYS = Object.values(FAMILY_LABELS);

export function toolPanes(tools: LabTool[]): ToolPane[] {
    const order = [...(tools || [])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)
        || a.id.localeCompare(b.id));
    const panes = new Map<string, ToolPane>();
    for (const tool of order) {
        const family = tool.family || tool.id;
        let pane = panes.get(family);
        if (!pane) {
            pane = {
                family,
                label: familyLabel(family),
                icon: tool.icon,
                simulated: false,
                tools: [],
                primary: tool,
            };
            panes.set(family, pane);
        }
        pane.tools.push(tool);
        // A pane is "simulated" if ANY of its tools is - a Docker pane with a
        // real Files tool beside it is still a simulated Docker.
        if (tool.simulated) pane.simulated = true;
    }
    return [...panes.values()];
}

/**
 * The two families that are SUPPORTING tools rather than the subject of a lab.
 *
 * `shell` is the Files browser and the real terminal, and `ai` is the tutor.
 * Almost every lab in the catalogue carries one or both, and both sort ahead of
 * the lab's own tool on the global `order` — `editor` is 4 and `web` is 5 — so
 * "the first pane" is the wrong answer to "what is this lab about" for a large
 * part of the catalogue.
 */
export const AUX_FAMILIES = ['shell', 'ai'];

/**
 * Which pane a lab OPENS on.
 *
 * Not `panes[0]`, and that was the bug: a web lab opened on an empty file
 * browser and a networking lab opened on an empty file browser, because
 * `toolPanes` orders by each tool's global `order` and the supporting tools sort
 * first. What a student sees on opening `web-01-html` should be the web
 * playground, and on `net-01-addressing` the Network Simulator — the thing the
 * lab is named after.
 *
 * It answers a family rather than an index so a caller cannot hold a stale
 * position across a lab change, and it falls back to the first pane and then to
 * the brief, because a lab whose only tool is the tutor is a lab that still has
 * to render.
 */
export function defaultPane(panes: ToolPane[]): string {
    const rows = panes || [];
    const subject = rows.find(pane => AUX_FAMILIES.indexOf(pane.family) < 0);
    return (subject || rows[0])?.family || '__brief';
}

/**
 * Which `external` tools this build can render IN PLACE rather than link to.
 *
 * An external tool lives in another application — the Network Simulator is app
 * 27's studio — and the first version of the workbench drew a button that
 * navigated away. That loses the lab: the brief, the tasks and the Check my work
 * button are all on the page the student just left, so the one thing the
 * curriculum exists to provide is the thing the link throws away.
 *
 * Keyed on the TOOL ID rather than on a flag from the backend, because whether a
 * component exists in this bundle is a fact about the frontend and app 11 cannot
 * know it. A tool absent from here still renders its link, which is what a build
 * that has not learned to embed it should do.
 */
const EMBEDDABLE: Record<string, true> = { netsim: true };

export function canEmbed(tool: LabTool | null | undefined): boolean {
    return Boolean(tool && tool.kind === 'external' && EMBEDDABLE[tool.id]);
}

/* ─────────────────── the GUI spec ─────────────────── */

export type PanelKind = 'stats' | 'table' | 'cards' | 'tree' | 'log' | 'json';

export interface GuiColumn {
    key: string;
    label: string;
    /** `list` joins an array with commas; `code` renders monospaced. */
    kind?: 'text' | 'list' | 'code' | 'badge' | 'number';
}

export interface GuiPanel {
    id: string;
    title: string;
    kind: PanelKind;
    /** Dotted path into the family's `view` payload. */
    path: string;
    columns?: GuiColumn[];
    /** Which tool id this panel belongs to, so a lab that lists only some of a
     *  family's dashboards gets only those. */
    tool?: string;
    empty?: string;
}

function col(key: string, label: string, kind: GuiColumn['kind'] = 'text'): GuiColumn {
    return { key, label, kind };
}

/**
 * Which panels each simulated family's dashboards draw.
 *
 * `path` is a dotted path into exactly the payload
 * `GET /api/lab-tools/<lab>/views/<user>/` returns for that family, which is the
 * same payload the backend's own `view()` builds — so a panel and the console
 * cannot disagree about what the environment contains. A path that no longer
 * exists renders an empty panel rather than throwing, which is the right
 * degradation for a service that deploys separately from this bundle.
 */
export const GUI_PANELS: Record<string, GuiPanel[]> = {
    docker: [
        { id: 'stats', title: 'Engine', kind: 'stats', path: 'stats', tool: 'docker_gui' },
        {
            id: 'containers', title: 'Containers', kind: 'table', path: 'containers',
            tool: 'docker_gui', empty: 'No containers yet',
            columns: [col('name', 'Name'), col('image', 'Image'),
                col('status', 'Status', 'badge'), col('ports', 'Ports', 'list'),
                col('networks', 'Networks', 'list'), col('uptime', 'Uptime')],
        },
        {
            id: 'images', title: 'Images', kind: 'table', path: 'images',
            tool: 'docker_gui', empty: 'No images pulled yet',
            columns: [col('repository', 'Repository'), col('tag', 'Tag'),
                col('size', 'Size'), col('layers', 'Layers', 'number')],
        },
        {
            id: 'volumes', title: 'Volumes', kind: 'table', path: 'volumes',
            tool: 'docker_gui', empty: 'No volumes',
            columns: [col('name', 'Name'), col('driver', 'Driver'),
                col('used_by', 'Used by', 'list')],
        },
        {
            id: 'networks', title: 'Networks', kind: 'table', path: 'networks',
            tool: 'docker_gui', empty: 'No networks',
            columns: [col('name', 'Name'), col('driver', 'Driver'),
                col('subnet', 'Subnet', 'code'), col('members', 'Containers', 'list')],
        },
    ],
    kubernetes: [
        { id: 'stats', title: 'Cluster', kind: 'stats', path: 'stats', tool: 'k8s_gui' },
        {
            id: 'nodes', title: 'Nodes', kind: 'table', path: 'nodes', tool: 'k8s_gui',
            columns: [col('name', 'Name'), col('role', 'Role'),
                col('status', 'Status', 'badge'), col('version', 'Version'),
                col('ip', 'IP', 'code'), col('pods', 'Pods', 'list')],
        },
        {
            id: 'deployments', title: 'Deployments', kind: 'table',
            path: 'deployments', tool: 'k8s_gui', empty: 'No deployments yet',
            columns: [col('namespace', 'Namespace'), col('name', 'Name'),
                col('ready', 'Ready', 'number'), col('replicas', 'Wanted', 'number'),
                col('images', 'Images', 'list'), col('revision', 'Revision', 'number')],
        },
        {
            id: 'pods', title: 'Pods', kind: 'table', path: 'pods', tool: 'k8s_gui',
            empty: 'No pods yet',
            columns: [col('namespace', 'Namespace'), col('name', 'Name'),
                col('status', 'Status', 'badge'), col('ready', 'Ready'),
                col('node', 'Node'), col('ip', 'IP', 'code'),
                col('reason', 'Reason')],
        },
        {
            id: 'services', title: 'Services', kind: 'table', path: 'services',
            tool: 'k8s_gui', empty: 'No services yet',
            columns: [col('namespace', 'Namespace'), col('name', 'Name'),
                col('type', 'Type', 'badge'), col('cluster_ip', 'Cluster IP', 'code'),
                col('node_port', 'Node port')],
        },
        {
            id: 'config', title: 'ConfigMaps & Secrets', kind: 'table',
            path: 'configmaps', tool: 'k8s_gui', empty: 'No config yet',
            columns: [col('namespace', 'Namespace'), col('name', 'Name'),
                col('keys', 'Keys', 'list')],
        },
        {
            id: 'events', title: 'Events', kind: 'log', path: 'events',
            tool: 'k8s_gui', empty: 'Nothing has happened yet',
        },
    ],
    hadoop: [
        {
            id: 'namenode', title: 'NameNode', kind: 'stats', path: 'namenode',
            tool: 'namenode_gui',
        },
        {
            id: 'datanodes', title: 'DataNodes', kind: 'table', path: 'datanodes',
            tool: 'namenode_gui',
            columns: [col('host', 'Host'), col('ip', 'IP', 'code'),
                col('state', 'State', 'badge'), col('capacity_h', 'Capacity'),
                col('used_h', 'Used'), col('blocks', 'Blocks', 'number')],
        },
        {
            id: 'browser', title: 'Browse HDFS', kind: 'tree', path: 'browser',
            tool: 'namenode_gui',
        },
        {
            id: 'yarn', title: 'ResourceManager', kind: 'stats', path: 'yarn',
            tool: 'yarn_gui',
        },
        {
            id: 'apps', title: 'Applications', kind: 'table', path: 'yarn.apps',
            tool: 'yarn_gui', empty: 'No applications yet',
            columns: [col('id', 'Application'), col('name', 'Name'),
                col('type', 'Type', 'badge'), col('state', 'State', 'badge'),
                col('final', 'Result'), col('containers', 'Containers', 'number')],
        },
        {
            id: 'jobs', title: 'Jobs', kind: 'cards', path: 'spark.jobs',
            tool: 'spark_gui', empty: 'No jobs in the history yet',
        },
        {
            id: 'hive', title: 'Hive metastore', kind: 'table', path: 'hive.tables',
            tool: 'ambari_gui', empty: 'No tables',
            columns: [col('db', 'Database'), col('name', 'Table'),
                col('rows', 'Rows', 'number'), col('format', 'Format'),
                col('external', 'External', 'badge'),
                col('location', 'Location', 'code')],
        },
        {
            id: 'services', title: 'Services', kind: 'table', path: 'ambari.services',
            tool: 'ambari_gui',
            columns: [col('name', 'Service'), col('state', 'State', 'badge'),
                col('health', 'Health', 'badge'), col('metric', 'Metric'),
                col('components', 'Components', 'list')],
        },
        {
            id: 'alerts', title: 'Alerts', kind: 'log', path: 'ambari.alerts',
            tool: 'ambari_gui', empty: 'No alerts',
        },
    ],
    aws: [
        { id: 'stats', title: 'Account', kind: 'stats', path: 'stats', tool: 'aws_gui' },
        {
            id: 'buckets', title: 'S3', kind: 'table', path: 's3.buckets',
            tool: 'aws_gui', empty: 'No buckets',
            columns: [col('name', 'Bucket'), col('region', 'Region'),
                col('objects', 'Objects', 'number'), col('bytes_h', 'Size'),
                col('versioning', 'Versioning', 'badge'), col('arn', 'ARN', 'code')],
        },
        {
            id: 'instances', title: 'EC2', kind: 'table', path: 'ec2.instances',
            tool: 'aws_gui', empty: 'No instances',
            columns: [col('id', 'Instance'), col('name', 'Name'),
                col('type', 'Type'), col('state', 'State', 'badge'),
                col('az', 'Zone'), col('private_ip', 'Private IP', 'code'),
                col('public_ip', 'Public IP', 'code')],
        },
        {
            id: 'vpcs', title: 'VPCs & subnets', kind: 'table', path: 'ec2.vpcs',
            tool: 'aws_gui',
            columns: [col('id', 'VPC'), col('cidr', 'CIDR', 'code'),
                col('default', 'Default', 'badge'), col('subnets', 'Subnets', 'number')],
        },
        {
            id: 'sgs', title: 'Security groups', kind: 'table',
            path: 'ec2.security_groups', tool: 'aws_gui',
            columns: [col('id', 'Group'), col('name', 'Name'), col('vpc', 'VPC'),
                col('description', 'Description')],
        },
        {
            id: 'iam', title: 'IAM roles', kind: 'table', path: 'iam.roles',
            tool: 'aws_gui', empty: 'No roles',
            columns: [col('name', 'Role'), col('arn', 'ARN', 'code'),
                col('policies', 'Policies', 'list')],
        },
        {
            id: 'lambda', title: 'Lambda', kind: 'table', path: 'lambda',
            tool: 'aws_gui', empty: 'No functions',
            columns: [col('name', 'Function'), col('runtime', 'Runtime'),
                col('handler', 'Handler'), col('memory', 'Memory', 'number'),
                col('invocations', 'Invocations', 'number')],
        },
        {
            id: 'data', title: 'DynamoDB & RDS', kind: 'table', path: 'dynamodb',
            tool: 'aws_gui', empty: 'No tables',
            columns: [col('name', 'Table'), col('status', 'Status', 'badge'),
                col('items', 'Items', 'number'), col('billing', 'Billing')],
        },
        {
            id: 'logs', title: 'CloudWatch Logs', kind: 'log', path: 'logs.events',
            tool: 'aws_gui', empty: 'No log events',
        },
    ],
    azure: [
        { id: 'stats', title: 'Subscription', kind: 'stats', path: 'stats',
            tool: 'azure_gui' },
        {
            id: 'groups', title: 'Resource groups', kind: 'table', path: 'groups',
            tool: 'azure_gui', empty: 'No resource groups',
            columns: [col('name', 'Name'), col('location', 'Location'),
                col('resources', 'Resources', 'number'), col('id', 'Id', 'code')],
        },
        {
            id: 'resources', title: 'Resources', kind: 'table', path: 'resources',
            tool: 'azure_gui', empty: 'Nothing created yet',
            columns: [col('name', 'Name'), col('type', 'Type', 'code'),
                col('group', 'Group'), col('location', 'Location'),
                col('detail', 'Detail')],
        },
        {
            id: 'storage', title: 'Storage', kind: 'table', path: 'storage.accounts',
            tool: 'azure_gui', empty: 'No storage accounts',
            columns: [col('name', 'Account'), col('group', 'Group'),
                col('sku', 'SKU'), col('containers', 'Containers', 'number'),
                col('endpoint', 'Endpoint', 'code')],
        },
        {
            id: 'blobs', title: 'Blobs', kind: 'table', path: 'storage.blobs',
            tool: 'azure_gui', empty: 'No blobs',
            columns: [col('container', 'Container'), col('name', 'Blob'),
                col('size_h', 'Size'), col('tier', 'Tier')],
        },
        /* ── the platform layer ───────────────────────────────────────── */
        { id: 'platform', title: 'Platform', kind: 'stats', path: 'platform',
            tool: 'azure_network_gui' },
        {
            id: 'vnets', title: 'Virtual networks', kind: 'table',
            path: 'vnets', tool: 'azure_network_gui',
            empty: 'No virtual networks',
            columns: [col('name', 'Name'), col('cidr', 'Address space', 'code'),
                col('group', 'Resource group'), col('subnets', 'Subnets', 'number'),
                col('peers', 'Peered to', 'list'), col('dns', 'DNS'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'subnets', title: 'Subnets', kind: 'table', path: 'subnets',
            tool: 'azure_network_gui', empty: 'No subnets',
            // `nsg` and `route_table` are columns of their own and deliberately
            // EMPTY when absent: a subnet with no NSG has only the platform
            // defaults, which allow all VNet-to-VNet traffic, and that is the
            // fact the panel exists to make visible.
            columns: [col('vnet', 'VNet'), col('name', 'Subnet'),
                col('prefix', 'Prefix', 'code'), col('nsg', 'NSG'),
                col('route_table', 'Route table'),
                col('delegation', 'Delegated to'),
                col('endpoints', 'Service endpoints', 'list'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'nsg_rules', title: 'NSG rules', kind: 'table',
            path: 'nsg_rules', tool: 'azure_network_gui',
            empty: 'No rules of your own - only the platform defaults',
            columns: [col('nsg', 'NSG'), col('priority', 'Priority', 'number'),
                col('name', 'Rule'), col('direction', 'Direction'),
                col('access', 'Access', 'badge'), col('protocol', 'Protocol'),
                col('source', 'Source', 'code'),
                col('destination', 'Destination', 'code'),
                col('ports', 'Ports', 'code')],
        },
        {
            id: 'routes', title: 'Routes', kind: 'table', path: 'routes',
            tool: 'azure_network_gui', empty: 'No user-defined routes',
            columns: [col('table', 'Route table'), col('name', 'Route'),
                col('prefix', 'Prefix', 'code'),
                col('next_hop', 'Next hop', 'badge'),
                col('next_hop_ip', 'Next hop IP', 'code'),
                col('attached', 'Attached to', 'list')],
        },
        {
            id: 'peerings', title: 'Peerings', kind: 'table', path: 'peerings',
            tool: 'azure_network_gui', empty: 'No peerings',
            // `state` is the column that matters: a peering is TWO objects and
            // one alone leaves it Initiated, which reads as a timeout.
            columns: [col('vnet', 'From'), col('remote', 'To'),
                col('state', 'State', 'badge'),
                col('forwarded', 'Forwarded traffic', 'badge'),
                col('gateway_transit', 'Gateway transit', 'badge'),
                col('remote_gateways', 'Use remote gateways', 'badge')],
        },
        {
            id: 'private_endpoints', title: 'Private endpoints', kind: 'table',
            path: 'private_endpoints', tool: 'azure_network_gui',
            empty: 'No private endpoints',
            // `status` here is the whole lesson: an endpoint with no zone
            // group, or a zone that is not linked to the consuming VNet,
            // leaves the name resolving PUBLICLY - and everything works.
            columns: [col('name', 'Name'), col('target', 'Target'),
                col('group_id', 'Group id'), col('ip', 'Private IP', 'code'),
                col('fqdn', 'FQDN', 'code'), col('zone', 'Zone', 'code'),
                col('zone_linked', 'Zone linked', 'badge'),
                col('connection', 'Connection', 'badge'),
                col('status', 'Resolves', 'badge')],
        },
        {
            id: 'dns_zones', title: 'Private DNS zones', kind: 'table',
            path: 'dns_zones', tool: 'azure_network_gui',
            empty: 'No private DNS zones',
            columns: [col('name', 'Zone', 'code'), col('group', 'Resource group'),
                col('links', 'Linked networks', 'list'),
                col('records', 'Records', 'number'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'firewalls', title: 'Firewalls', kind: 'table',
            path: 'firewalls', tool: 'azure_network_gui', empty: 'No firewall',
            columns: [col('name', 'Name'), col('vnet', 'VNet'),
                col('sku', 'SKU'), col('private_ip', 'Private IP', 'code'),
                col('network_rules', 'Network rules', 'number'),
                col('application_rules', 'Application rules', 'number'),
                col('threat_intel', 'Threat intel')],
        },
        {
            id: 'firewall_rules', title: 'Firewall rules', kind: 'table',
            path: 'firewall_rules', tool: 'azure_network_gui',
            empty: 'No firewall rules - which means an implicit deny',
            // NETWORK rules are evaluated before APPLICATION rules, so the
            // `kind` column is what explains an FQDN restriction that never
            // fires.
            columns: [col('firewall', 'Firewall'), col('kind', 'Kind', 'badge'),
                col('collection', 'Collection'), col('name', 'Rule'),
                col('action', 'Action', 'badge'), col('protocol', 'Protocol'),
                col('source', 'Source', 'code'), col('target', 'Target', 'code'),
                col('ports', 'Ports', 'code')],
        },
        {
            id: 'path_tests', title: 'Path tests', kind: 'table',
            path: 'path_tests', tool: 'azure_network_gui',
            empty: 'No path tests yet',
            columns: [col('source', 'From', 'code'),
                col('destination', 'To', 'code'), col('port', 'Port', 'number'),
                col('protocol', 'Protocol'), col('hops', 'Hops', 'number'),
                col('status', 'Result', 'badge'), col('detail', 'Detail')],
        },
        {
            id: 'hierarchy', title: 'Management groups', kind: 'table',
            path: 'hierarchy', tool: 'azure_governance_gui',
            empty: 'No management groups',
            columns: [col('name', 'Name', 'code'), col('display', 'Display name'),
                col('parent', 'Parent'),
                col('subscriptions', 'Subscriptions', 'number'),
                col('policies', 'Policies', 'number'),
                col('status', 'Kind', 'badge')],
        },
        {
            id: 'policy_assignments', title: 'Policy assignments',
            kind: 'table', path: 'policy_assignments',
            tool: 'azure_governance_gui',
            empty: 'No policy - so anything is allowed',
            columns: [col('name', 'Assignment'), col('display', 'What it checks'),
                col('effect', 'Effect', 'badge'), col('scope', 'Scope', 'code'),
                col('identity', 'Identity', 'badge'),
                col('evaluated', 'Evaluated', 'number'),
                col('non_compliant', 'Non-compliant', 'number'),
                col('compliance', 'Rate'), col('status', 'Status', 'badge')],
        },
        {
            id: 'compliance', title: 'Compliance', kind: 'table',
            path: 'compliance', tool: 'azure_governance_gui',
            empty: 'Nothing evaluated yet',
            columns: [col('resource', 'Resource'), col('kind', 'Kind'),
                col('assignment', 'Assignment'), col('effect', 'Effect', 'badge'),
                col('scope', 'Scope', 'code'), col('status', 'State', 'badge'),
                col('reason', 'Why')],
        },
        {
            id: 'role_assignments', title: 'Role assignments', kind: 'table',
            path: 'role_assignments', tool: 'azure_governance_gui',
            empty: 'No role assignments',
            columns: [col('principal', 'Principal'), col('kind', 'Type', 'badge'),
                col('role', 'Role'), col('scope', 'Scope', 'code'),
                col('status', 'Breadth', 'badge'), col('note', 'What it grants')],
        },
        {
            id: 'principals', title: 'Principals', kind: 'table',
            path: 'principals', tool: 'azure_governance_gui',
            empty: 'No principals',
            columns: [col('name', 'Name'), col('kind', 'Type', 'badge'),
                col('id', 'Object id', 'code'),
                col('assignments', 'Role assignments', 'number')],
        },
        {
            id: 'workspaces', title: 'Workspaces', kind: 'table',
            path: 'workspaces', tool: 'azure_monitor_gui',
            empty: 'No Log Analytics workspace',
            columns: [col('name', 'Name'), col('group', 'Resource group'),
                col('sku', 'SKU'), col('retention', 'Retention days', 'number'),
                col('tables', 'Tables with data', 'number')],
        },
        {
            id: 'diagnostics', title: 'Diagnostic settings', kind: 'table',
            path: 'diagnostics', tool: 'azure_monitor_gui',
            empty: 'Nothing is sending logs',
            // A resource with no setting is SILENT however many queries you
            // write, which is why this panel lists every resource rather than
            // only the ones that are wired up.
            columns: [col('resource', 'Resource'), col('kind', 'Kind'),
                col('workspace', 'Workspace'), col('by', 'Created by'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'alerts', title: 'Alert rules', kind: 'table', path: 'alerts',
            tool: 'azure_monitor_gui', empty: 'No alert rules',
            columns: [col('name', 'Name'), col('condition', 'Condition', 'code'),
                col('window', 'Window'), col('frequency', 'Frequency'),
                col('severity', 'Severity', 'number'),
                col('action', 'Action group'), col('status', 'Status', 'badge')],
        },
        {
            id: 'queries', title: 'Queries you have run', kind: 'table',
            path: 'queries', tool: 'azure_monitor_gui', empty: 'No queries yet',
            columns: [col('query', 'KQL', 'code'), col('rows', 'Rows', 'number'),
                col('at', 'When')],
        },
        {
            id: 'cost', title: 'Monthly cost', kind: 'table', path: 'cost',
            tool: 'azure_cost_gui', empty: 'Nothing is costing anything yet',
            columns: [col('resource', 'Resource'), col('kind', 'Kind'),
                col('sku', 'SKU'), col('group', 'Resource group'),
                col('monthly', 'Per month', 'number'), col('share', 'Share'),
                col('owner', 'Owner tag'), col('status', 'Tagged', 'badge')],
        },
        {
            id: 'budgets', title: 'Budgets', kind: 'table', path: 'budgets',
            tool: 'azure_cost_gui', empty: 'No budget - so nobody is watching',
            columns: [col('name', 'Name'), col('amount', 'Amount', 'number'),
                col('run_rate', 'Run rate', 'number'), col('used', 'Used'),
                col('thresholds', 'Alert at'), col('action', 'Action'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'deployments', title: 'Deployments', kind: 'table',
            path: 'deployments', tool: 'azure_iac_gui', empty: 'No deployments',
            columns: [col('name', 'Name'), col('scope', 'Scope', 'badge'),
                col('group', 'Resource group'), col('template', 'Template', 'code'),
                col('created', 'Created', 'number'),
                col('updated', 'Updated', 'number'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'whatif', title: 'Last what-if', kind: 'table', path: 'whatif',
            tool: 'azure_iac_gui', empty: 'No what-if run yet',
            columns: [col('file', 'Template', 'code'),
                col('change', 'Change', 'badge'), col('name', 'Resource'),
                col('type', 'Type', 'code'), col('detail', 'What changes')],
        },
    ],
    terraform: [
        { id: 'stats', title: 'State', kind: 'stats', path: 'stats',
            tool: 'terraform_gui' },
        {
            id: 'resources', title: 'Managed resources', kind: 'table',
            path: 'state.resources', tool: 'terraform_gui',
            empty: 'Nothing in state yet - run terraform apply',
            columns: [col('address', 'Address', 'code'), col('type', 'Type'),
                col('provider', 'Provider', 'badge'), col('id', 'Id', 'code')],
        },
        {
            id: 'plan', title: 'Last plan', kind: 'table', path: 'plan.actions',
            tool: 'terraform_gui', empty: 'No plan yet',
            columns: [col('action', 'Action', 'badge'),
                col('address', 'Address', 'code'), col('type', 'Type')],
        },
        {
            id: 'graph', title: 'Dependencies', kind: 'table', path: 'graph',
            tool: 'terraform_gui', empty: 'No dependencies',
            columns: [col('address', 'Resource', 'code'),
                col('depends_on', 'Depends on', 'list')],
        },
        {
            id: 'outputs', title: 'Outputs', kind: 'table', path: 'outputs',
            tool: 'terraform_gui', empty: 'No outputs',
            columns: [col('name', 'Name'), col('value', 'Value', 'code')],
        },
    ],
    ansible: [
        { id: 'stats', title: 'Control node', kind: 'stats', path: 'stats',
            tool: 'ansible_gui' },
        {
            id: 'hosts', title: 'Managed nodes', kind: 'table', path: 'hosts',
            tool: 'ansible_gui', empty: 'No hosts in this environment',
            columns: [col('name', 'Host'), col('address', 'Address', 'code'),
                col('os', 'Distribution'), col('groups', 'Groups', 'list'),
                col('status', 'Status', 'badge'),
                col('packages', 'Packages', 'number'),
                col('services_running', 'Running', 'number')],
        },
        {
            id: 'groups', title: 'Inventory groups', kind: 'table', path: 'groups',
            tool: 'ansible_gui', empty: 'The inventory declares no groups yet',
            columns: [col('name', 'Group'), col('hosts', 'Hosts', 'list'),
                col('count', 'Size', 'number'), col('vars', 'Variables', 'number')],
        },
        {
            id: 'services', title: 'Services', kind: 'table', path: 'services',
            tool: 'ansible_gui', empty: 'Nothing has been installed yet',
            columns: [col('host', 'Host'), col('name', 'Unit'),
                col('state', 'State', 'badge'), col('enabled', 'At boot', 'badge')],
        },
        {
            id: 'packages', title: 'Packages', kind: 'table', path: 'packages',
            tool: 'ansible_gui', empty: 'Nothing has been installed yet',
            columns: [col('host', 'Host'), col('name', 'Package'),
                col('version', 'Version', 'code')],
        },
        {
            // THE COLUMN THIS TRACK EXISTS FOR. A run whose `changed` is 0 is
            // an idempotent run, and seeing that flip to yes on the second pass
            // is the whole lesson - so it is a column rather than something a
            // student has to read out of a recap.
            id: 'runs', title: 'Playbook runs', kind: 'table', path: 'runs',
            tool: 'ansible_gui', empty: 'No playbook has been run yet',
            columns: [col('playbook', 'Playbook'), col('at', 'When'),
                col('mode', 'Mode', 'badge'), col('ok', 'ok', 'number'),
                col('changed', 'changed', 'number'),
                col('failed', 'failed', 'number'),
                col('idempotent', 'Idempotent', 'badge')],
        },
        {
            id: 'roles', title: 'Roles', kind: 'table', path: 'roles',
            tool: 'ansible_gui', empty: 'No roles yet',
            columns: [col('name', 'Role'), col('tasks', 'Tasks', 'number')],
        },
    ],
    jenkins: [
        { id: 'stats', title: 'Controller', kind: 'stats', path: 'stats',
            tool: 'jenkins_gui' },
        {
            id: 'jobs', title: 'Jobs', kind: 'table', path: 'jobs',
            tool: 'jenkins_gui', empty: 'No jobs yet',
            columns: [col('name', 'Job'), col('source', 'Pipeline from'),
                col('builds', 'Builds', 'number'),
                col('status', 'Last result', 'badge'), col('last_at', 'When')],
        },
        {
            // The stage view of the LAST build, which is the thing a Jenkins
            // user actually looks at: it says WHERE a build broke without
            // opening the log, and NOT_EXECUTED is a status of its own.
            id: 'stages', title: 'Stage view', kind: 'table', path: 'stages',
            tool: 'jenkins_gui', empty: 'Nothing has been built yet',
            columns: [col('stage', 'Stage'), col('status', 'Result', 'badge'),
                col('steps', 'Steps', 'number'), col('note', 'Note')],
        },
        {
            id: 'builds', title: 'Build history', kind: 'table', path: 'builds',
            tool: 'jenkins_gui', empty: 'Nothing has been built yet',
            columns: [col('job', 'Job'), col('number', 'Build', 'code'),
                col('result', 'Result', 'badge'), col('at', 'Started'),
                col('took', 'Took'), col('tests', 'Tests'),
                col('artifacts', 'Artifacts', 'number')],
        },
        {
            id: 'nodes', title: 'Nodes', kind: 'table', path: 'nodes',
            tool: 'jenkins_gui', empty: 'No agents',
            columns: [col('name', 'Node'), col('status', 'Status', 'badge'),
                col('executors', 'Executors', 'number'),
                col('labels', 'Labels', 'list')],
        },
        {
            id: 'credentials', title: 'Credentials', kind: 'table',
            path: 'credentials', tool: 'jenkins_gui',
            empty: 'The credential store is empty',
            columns: [col('id', 'ID', 'code'), col('kind', 'Kind'),
                col('username', 'Username'), col('description', 'Description')],
        },
        {
            id: 'plugins', title: 'Plugins', kind: 'table', path: 'plugins',
            tool: 'jenkins_gui', empty: 'No plugins',
            columns: [col('id', 'Plugin', 'code'), col('name', 'Name'),
                col('version', 'Version', 'code')],
        },
    ],
    /*
      Puppet and Chef lead with the thing each tool BUILDS before it changes
      anything - the catalog and the resource collection - where Ansible's
      dashboard above leads with a list of managed nodes. That is the tools
      differing rather than this file: Ansible pushes to a fleet, and these two
      run ON the machine. A student has to learn to read the artefact, so it is
      the first table rather than something buried under the node state.
    */
    puppet: [
        { id: 'stats', title: 'Control', kind: 'stats', path: 'stats',
            tool: 'puppet_gui' },
        {
            // THE TABLE THIS TRACK EXISTS FOR. A run whose `changed` is 0 is an
            // idempotent run, and watching that flip to yes on the second apply
            // is the whole lesson - so it is a column rather than something a
            // student has to read out of a log.
            id: 'runs', title: 'Runs', kind: 'table', path: 'runs',
            tool: 'puppet_gui', empty: 'No manifest has been applied yet',
            columns: [col('manifest', 'Manifest'), col('node', 'Node'),
                col('at', 'When'), col('mode', 'Mode', 'badge'),
                col('total', 'Resources', 'number'),
                col('changed', 'changed', 'number'),
                col('failed', 'failed', 'number'),
                col('idempotent', 'Idempotent', 'badge')],
        },
        {
            id: 'catalog', title: 'Compiled catalog', kind: 'table',
            path: 'catalog', tool: 'puppet_gui',
            empty: 'Nothing has been compiled yet',
            columns: [col('ref', 'Resource', 'code'), col('type', 'Type'),
                col('scope', 'Declared in'),
                col('attributes', 'Attributes', 'number')],
        },
        {
            id: 'edges', title: 'Relationships', kind: 'table', path: 'edges',
            tool: 'puppet_gui',
            empty: 'This catalog declares no relationships',
            columns: [col('from', 'Before', 'code'), col('to', 'After', 'code'),
                col('kind', 'Kind', 'badge')],
        },
        {
            id: 'nodes', title: 'Nodes', kind: 'table', path: 'nodes',
            tool: 'puppet_gui', empty: 'No nodes in this environment',
            columns: [col('name', 'Certname'), col('address', 'Address', 'code'),
                col('os', 'Distribution'), col('family', 'Family'),
                col('certificate', 'Certificate', 'badge'),
                col('primary', 'This node', 'badge'),
                col('packages', 'Packages', 'number'),
                col('services_running', 'Running', 'number')],
        },
        {
            id: 'classes', title: 'Declared classes', kind: 'table',
            path: 'classes', tool: 'puppet_gui',
            empty: 'No classes have been declared',
            columns: [col('name', 'Class', 'code')],
        },
        {
            id: 'packages', title: 'Packages', kind: 'table', path: 'packages',
            tool: 'puppet_gui', empty: 'Nothing has been installed yet',
            columns: [col('node', 'Node'), col('name', 'Package'),
                col('version', 'Version', 'code')],
        },
        {
            id: 'services', title: 'Services', kind: 'table', path: 'services',
            tool: 'puppet_gui', empty: 'Nothing has been installed yet',
            columns: [col('node', 'Node'), col('name', 'Unit'),
                col('state', 'State', 'badge'),
                col('enabled', 'At boot', 'badge'),
                col('restarted', 'Refreshed', 'badge')],
        },
        {
            id: 'files', title: 'Managed files', kind: 'table', path: 'files',
            tool: 'puppet_gui', empty: 'No files are managed yet',
            columns: [col('node', 'Node'), col('path', 'Path', 'code'),
                col('mode', 'Mode', 'code'), col('owner', 'Owner'),
                col('bytes', 'Bytes', 'number')],
        },
    ],
    chef: [
        { id: 'stats', title: 'Node', kind: 'stats', path: 'stats',
            tool: 'chef_gui' },
        {
            id: 'runs', title: 'Runs', kind: 'table', path: 'runs',
            tool: 'chef_gui', empty: 'chef-client has not run yet',
            columns: [col('runlist', 'Run list'), col('at', 'When'),
                col('mode', 'Mode', 'badge'),
                col('total', 'Resources', 'number'),
                col('updated', 'updated', 'number'),
                col('failed', 'failed', 'number'),
                col('delayed', 'Notifications', 'number'),
                col('idempotent', 'Idempotent', 'badge')],
        },
        {
            // THE COMPILE PHASE, ON ITS OWN, ABOVE THE COLLECTION. That split
            // is not presentation - it IS the lesson this track is built
            // around, and a panel that interleaved the two would teach the
            // opposite of what Chef does.
            id: 'compile', title: 'Compile phase', kind: 'table',
            path: 'compile_log', tool: 'chef_gui',
            empty: 'The last run printed nothing at compile time',
            columns: [col('line', 'Output', 'code')],
        },
        {
            id: 'resources', title: 'Resource collection', kind: 'table',
            path: 'resources', tool: 'chef_gui',
            empty: 'Nothing has been compiled yet',
            columns: [col('ref', 'Resource', 'code'),
                col('cookbook', 'From'), col('actions', 'Actions'),
                col('guarded', 'Guarded', 'badge'),
                col('notifying', 'Notifies', 'badge'),
                col('updated', 'Updated', 'badge')],
        },
        {
            id: 'runlist', title: 'Run list', kind: 'table', path: 'runlist',
            tool: 'chef_gui', empty: 'The run list is empty',
            columns: [col('position', 'Order', 'number'),
                col('entry', 'Entry', 'code')],
        },
        {
            // The precedence level BESIDE the effective value, because "why is
            // this 9090" is the question this table exists to answer and a
            // merged value on its own cannot.
            id: 'attributes', title: 'Attributes', kind: 'table',
            path: 'attributes', tool: 'chef_gui',
            empty: 'No attributes have been set',
            columns: [col('attribute', 'Attribute', 'code'),
                col('level', 'Precedence', 'badge'), col('value', 'Set to'),
                col('effective', 'Effective value')],
        },
        {
            id: 'packages', title: 'Packages', kind: 'table', path: 'packages',
            tool: 'chef_gui', empty: 'Nothing has been installed yet',
            columns: [col('name', 'Package'),
                col('version', 'Version', 'code')],
        },
        {
            id: 'services', title: 'Services', kind: 'table', path: 'services',
            tool: 'chef_gui', empty: 'Nothing has been installed yet',
            columns: [col('name', 'Service'), col('state', 'State', 'badge'),
                col('enabled', 'At boot', 'badge'),
                col('restarted', 'Restarted', 'badge'),
                col('restarts', 'Restarts', 'number')],
        },
        {
            id: 'files', title: 'Managed files', kind: 'table', path: 'files',
            tool: 'chef_gui', empty: 'No files are managed yet',
            columns: [col('path', 'Path', 'code'), col('mode', 'Mode', 'code'),
                col('owner', 'Owner'), col('bytes', 'Bytes', 'number')],
        },
    ],
    // CS471 Web Technologies (labs 2-8): the student's Django project as the
    // sandbox last saw it, plus Git and GitHub. Read off `sim:webdev`'s view().
    webdev: [
        { id: 'stats', title: 'Project', kind: 'stats', path: 'stats', tool: 'webproject' },
        {
            id: 'venvs', title: 'Virtual environments', kind: 'table', path: 'venvs',
            tool: 'webproject', empty: 'No virtual environment yet',
            columns: [col('name', 'Name'), col('active', 'Active', 'badge'),
                col('django', 'Django', 'badge'), col('packages', 'Packages', 'list')],
        },
        {
            id: 'apps', title: 'Installed apps', kind: 'table', path: 'apps',
            tool: 'webproject', empty: 'No apps in INSTALLED_APPS yet',
            columns: [col('label', 'Label'), col('name', 'Name', 'code'),
                col('path', 'Folder', 'code')],
        },
        {
            id: 'urls', title: 'URL patterns', kind: 'table', path: 'urls',
            tool: 'webproject', empty: 'No URL patterns yet',
            columns: [col('route', 'Route', 'code'), col('name', 'Name', 'code'),
                col('view', 'View', 'code')],
        },
        {
            id: 'models', title: 'Models', kind: 'table', path: 'models',
            tool: 'webproject', empty: 'No models yet',
            columns: [col('app', 'App'), col('name', 'Model'), col('table', 'Table', 'code'),
                col('fields', 'Fields', 'list')],
        },
        {
            id: 'migrations', title: 'Migrations', kind: 'table', path: 'migrations',
            tool: 'webproject', empty: 'Run python manage.py migrate',
            columns: [col('app', 'App'), col('name', 'Migration', 'code'),
                col('applied', 'Applied', 'badge')],
        },
        {
            id: 'pages', title: 'Requests', kind: 'table', path: 'pages',
            tool: 'webproject', empty: 'Open a page in the Browser tab',
            columns: [col('method', 'Method'), col('path', 'Path', 'code'),
                col('status', 'Status', 'badge'), col('view', 'View', 'code'),
                col('queries', 'Queries', 'number')],
        },
        {
            id: 'commits', title: 'Git commits', kind: 'table', path: 'commits',
            tool: 'webproject', empty: 'No commits yet - git init, add, commit',
            columns: [col('sha', 'Commit', 'code'), col('message', 'Message'),
                col('author', 'Author')],
        },
        {
            id: 'github', title: 'GitHub', kind: 'table', path: 'github.repos',
            tool: 'webproject', empty: 'No repositories on GitHub yet',
            columns: [col('name', 'Repository'), col('visibility', 'Visibility', 'badge'),
                col('commits', 'Commits', 'number'), col('pushed', 'Pushed', 'badge')],
        },
    ],
    git: [
        {
            id: 'branches', title: 'Branches', kind: 'table', path: 'branches',
            tool: 'git', empty: 'No repository yet',
            columns: [col('name', 'Branch'), col('sha', 'Commit', 'code'),
                col('current', 'Current', 'badge'), col('message', 'Message')],
        },
        {
            id: 'commits', title: 'History', kind: 'cards', path: 'commits',
            tool: 'git', empty: 'No commits yet',
        },
    ],
    // The Claude API. The Requests panel leads on purpose: every lesson in the
    // three API courses is an arithmetic one - a cache hit is only visible as
    // a difference between two token counts, a truncation is only visible in
    // `stop_reason`, and a grounded answer is only distinguishable from an
    // invented one by a flag. Reading that table IS the skill.
    claudeapi: [
        { id: 'stats', title: 'Account', kind: 'stats', path: 'stats',
            tool: 'claude_gui' },
        {
            id: 'requests', title: 'Requests', kind: 'table', path: 'requests',
            tool: 'claude_gui', empty: 'Nothing sent yet',
            columns: [col('n', '#', 'number'), col('label', 'From'),
                col('model', 'Model'), col('temperature', 'Temp', 'number'),
                col('in_tokens', 'In', 'number'),
                col('out_tokens', 'Out', 'number'),
                col('cache_write', 'Cache w', 'number'),
                col('cache_read', 'Cache r', 'number'),
                col('stop_reason', 'Stopped', 'badge'),
                col('cost', 'Cost', 'number')],
        },
        {
            id: 'conversation', title: 'Last request', kind: 'table',
            path: 'conversation', tool: 'claude_gui',
            empty: 'No conversation yet',
            columns: [col('role', 'Role', 'badge'),
                col('blocks', 'Blocks', 'list'),
                col('tokens', 'Tokens', 'number'), col('text', 'Text')],
        },
        {
            id: 'tools', title: 'Tool definitions', kind: 'table',
            path: 'tools', tool: 'claude_gui', empty: 'No tools defined',
            columns: [col('name', 'Name', 'code'),
                col('required', 'Required', 'list'),
                col('properties', 'Properties', 'number'),
                col('description', 'Description')],
        },
        {
            id: 'tool_calls', title: 'Tool calls', kind: 'table',
            path: 'tool_calls', tool: 'claude_gui', empty: 'No tool calls',
            columns: [col('name', 'Tool', 'code'), col('id', 'Id', 'code'),
                col('input', 'Input', 'code'),
                col('answered', 'Answered', 'badge')],
        },
        {
            id: 'chunks', title: 'Retrieval index', kind: 'table',
            path: 'chunks', tool: 'claude_gui', empty: 'Nothing chunked yet',
            columns: [col('id', 'Chunk', 'code'),
                col('document', 'Document'), col('tokens', 'Tokens', 'number'),
                col('text', 'First words')],
        },
        {
            id: 'searches', title: 'Searches', kind: 'table', path: 'searches',
            tool: 'claude_gui', empty: 'No searches yet',
            columns: [col('query', 'Query'), col('mode', 'Mode', 'badge'),
                col('reranked', 'Reranked', 'badge'),
                col('top', 'Top hit', 'code'),
                col('top_score', 'Score', 'number'),
                col('documents', 'Documents', 'list')],
        },
        {
            id: 'evals', title: 'Evaluations', kind: 'table', path: 'evals',
            tool: 'claude_gui', empty: 'No evals run',
            columns: [col('name', 'Name'), col('grader', 'Grader', 'badge'),
                col('cases', 'Cases', 'number'),
                col('passed', 'Passed', 'number'),
                col('failed', 'Failed', 'number'),
                col('pass_rate', 'Rate %', 'number'),
                col('avg_score', 'Mean', 'number')],
        },
        {
            id: 'mcp', title: 'MCP servers', kind: 'table', path: 'mcp',
            tool: 'claude_gui', empty: 'No MCP servers',
            columns: [col('name', 'Server'), col('transport', 'Transport'),
                col('tools', 'Tools', 'number'),
                col('resources', 'Resources', 'number'),
                col('prompts', 'Prompts', 'number'),
                col('status', 'Status', 'badge')],
        },
    ],
    // Claude Code. The Tool calls panel is last and is the one that matters:
    // every other panel says what the configuration IS, and that one says what
    // it DID.
    claudecode: [
        { id: 'stats', title: 'Session', kind: 'stats', path: 'stats',
            tool: 'claudecode_gui' },
        {
            id: 'memory', title: 'Memory', kind: 'table', path: 'memory',
            tool: 'claudecode_gui', empty: 'No CLAUDE.md found',
            columns: [col('order', 'Order', 'number'),
                col('scope', 'Scope', 'badge'), col('path', 'File', 'code'),
                col('lines', 'Lines', 'number'),
                col('tokens', 'Tokens', 'number'),
                col('imports', 'Imports', 'list')],
        },
        {
            id: 'permissions', title: 'Permission rules', kind: 'table',
            path: 'permissions', tool: 'claudecode_gui', empty: 'No rules',
            columns: [col('effect', 'Effect', 'badge'),
                col('rule', 'Rule', 'code')],
        },
        {
            id: 'hooks', title: 'Hooks', kind: 'table', path: 'hooks',
            tool: 'claudecode_gui', empty: 'No hooks configured',
            columns: [col('event', 'Event', 'badge'),
                col('matcher', 'Matcher', 'code'),
                col('command', 'Command', 'code'),
                col('fired', 'Fired', 'number'),
                col('blocked', 'Blocked', 'number')],
        },
        {
            id: 'skills', title: 'Skills', kind: 'table', path: 'skills',
            tool: 'claudecode_gui', empty: 'No skills',
            columns: [col('name', 'Name'), col('scope', 'Scope', 'badge'),
                col('files', 'Files', 'number'),
                col('valid', 'Loaded', 'badge'),
                col('description', 'Description')],
        },
        {
            id: 'agents', title: 'Subagents', kind: 'table', path: 'agents',
            tool: 'claudecode_gui', empty: 'No subagents',
            columns: [col('name', 'Name'), col('scope', 'Scope', 'badge'),
                col('tools', 'Tools', 'list'), col('model', 'Model'),
                col('valid', 'Loaded', 'badge')],
        },
        {
            id: 'sessions', title: 'Runs', kind: 'table', path: 'sessions',
            tool: 'claudecode_gui', empty: 'Nothing run yet',
            columns: [col('prompt', 'Prompt'), col('mode', 'Mode', 'badge'),
                col('tools', 'Calls', 'number'),
                col('denied', 'Refused', 'number'),
                col('skill', 'Skill'), col('subagent', 'Subagent'),
                col('is_error', 'Error', 'badge'),
                col('cost', 'Cost', 'number')],
        },
        {
            id: 'tool_log', title: 'Tool calls', kind: 'table', path: 'tool_log',
            tool: 'claudecode_gui', empty: 'No tool calls yet',
            columns: [col('tool', 'Tool', 'badge'), col('target', 'Target', 'code'),
                // A SUBAGENT'S OWN CALLS ARE TAGGED WITH ITS NAME, and empty for
                // the caller's. The whole point of a subagent is that its work is
                // isolated from your context and NOT hidden from you, so a column
                // is where that shows: one Task in your session, and everything
                // the subagent did underneath it.
                col('agent', 'Agent', 'badge'),
                col('decision', 'Decision', 'badge'), col('reason', 'Why'),
                col('result', 'Result')],
        },
    ],
    // Cowork is the SAME engine and reads the same payload; a separate family
    // only so the pane carries the product a student is learning. It shows the
    // half a Cowork lab is about and leaves out the repository half.
    cowork: [
        { id: 'stats', title: 'Cowork', kind: 'stats', path: 'stats',
            tool: 'cowork_gui' },
        {
            id: 'instructions', title: 'Standing context', kind: 'table',
            path: 'memory', tool: 'cowork_gui', empty: 'No standing context',
            columns: [col('scope', 'Scope', 'badge'), col('path', 'File', 'code'),
                col('lines', 'Lines', 'number'),
                col('tokens', 'Tokens', 'number')],
        },
        {
            id: 'skills', title: 'Skills', kind: 'table', path: 'skills',
            tool: 'cowork_gui', empty: 'No skills',
            columns: [col('name', 'Name'), col('files', 'Files', 'number'),
                col('valid', 'Loaded', 'badge'),
                col('description', 'Description')],
        },
        {
            id: 'plugins', title: 'Plugins', kind: 'table', path: 'plugins',
            tool: 'cowork_gui', empty: 'No plugins installed',
            columns: [col('name', 'Plugin'), col('marketplace', 'From'),
                col('skills', 'Skills', 'number'),
                col('agents', 'Subagents', 'number'),
                col('hooks', 'Hooks', 'number')],
        },
        {
            id: 'tasks', title: 'Tasks', kind: 'table', path: 'sessions',
            tool: 'cowork_gui', empty: 'Nothing run yet',
            columns: [col('prompt', 'Task'), col('tools', 'Calls', 'number'),
                col('denied', 'Refused', 'number'), col('skill', 'Skill'),
                col('is_error', 'Error', 'badge')],
        },
        {
            id: 'tool_log', title: 'Tool calls', kind: 'table', path: 'tool_log',
            tool: 'cowork_gui', empty: 'No tool calls yet',
            columns: [col('tool', 'Tool', 'badge'), col('target', 'Target', 'code'),
                // A SUBAGENT'S OWN CALLS ARE TAGGED WITH ITS NAME, and empty for
                // the caller's. The whole point of a subagent is that its work is
                // isolated from your context and NOT hidden from you, so a column
                // is where that shows: one Task in your session, and everything
                // the subagent did underneath it.
                col('agent', 'Agent', 'badge'),
                col('decision', 'Decision', 'badge'), col('reason', 'Why'),
                col('result', 'Result')],
        },
    ],
    // The Model Context Protocol. The MESSAGES panel leads, and that is the
    // whole design rather than an ordering preference: MCP has two independent
    // ends and almost every problem is a disagreement between them that raises
    // nothing, so the wire log is the artefact - which side sent which frame,
    // which of them carry an id, and which can therefore never be answered.
    // Every other panel says what the two sides ARE; this one says what they
    // DID.
    mcp: [
        { id: 'stats', title: 'Session', kind: 'stats', path: 'stats',
            tool: 'mcp_gui' },
        {
            id: 'messages', title: 'Messages', kind: 'table', path: 'messages',
            tool: 'mcp_gui', empty: 'Nothing on the wire yet',
            // `id` is deliberately a column of its own and deliberately EMPTY
            // for a notification: that is the fact the whole protocol rests on,
            // not a gap in the data.
            columns: [col('n', '#', 'number'), col('dir', 'Direction', 'badge'),
                col('type', 'Type', 'badge'), col('id', 'Id', 'code'),
                col('method', 'Method', 'code'),
                col('params', 'Params'), col('result', 'Result'),
                col('error', 'Error')],
        },
        {
            id: 'tools', title: 'Tools', kind: 'table', path: 'tools',
            tool: 'mcp_gui', empty: 'No tools declared',
            columns: [col('name', 'Name', 'code'),
                col('schema', 'Input schema', 'code'),
                col('documented', 'Documented', 'badge'),
                col('samples', 'Samples', 'badge'),
                col('logs', 'Logs', 'badge'),
                col('progress', 'Progress', 'badge'),
                col('description', 'Description')],
        },
        {
            id: 'resources', title: 'Resources', kind: 'table',
            path: 'resources', tool: 'mcp_gui', empty: 'No resources declared',
            // `kind` distinguishes a fixed resource from a TEMPLATE, which are
            // two different lists on the wire - and mistaking one for the other
            // is the commonest "my resource is missing".
            columns: [col('uri', 'URI', 'code'), col('kind', 'Kind', 'badge'),
                col('mime', 'MIME'), col('description', 'Description')],
        },
        {
            id: 'prompts', title: 'Prompts', kind: 'table', path: 'prompts',
            tool: 'mcp_gui', empty: 'No prompts declared',
            columns: [col('name', 'Name', 'code'),
                col('arguments', 'Arguments', 'list'),
                col('description', 'Description')],
        },
        {
            id: 'capabilities', title: 'Capabilities', kind: 'table',
            path: 'capabilities', tool: 'mcp_gui', empty: 'Not connected',
            columns: [col('side', 'Side', 'badge'),
                col('capability', 'Capability', 'code'),
                col('declared', 'Declared', 'badge')],
        },
        {
            id: 'client', title: 'Client', kind: 'table', path: 'client',
            tool: 'mcp_gui', empty: 'No client file read',
            // Rows over the CANONICAL method list rather than over what the
            // file happens to call, so the panel shows the GAPS - a client with
            // no `initialize` is the commonest broken client there is.
            columns: [col('method', 'Wire method', 'code'),
                col('implemented', 'Implemented', 'badge')],
        },
        {
            id: 'calls', title: 'Tool calls', kind: 'table', path: 'calls',
            tool: 'mcp_gui', empty: 'No tool calls',
            columns: [col('tool', 'Tool', 'code'),
                col('arguments', 'Arguments', 'code'),
                col('ok', 'Ok', 'badge'), col('sampled', 'Sampled', 'badge'),
                col('text', 'Result')],
        },
        {
            id: 'sampling', title: 'Sampling', kind: 'table', path: 'sampling',
            tool: 'mcp_gui', empty: 'No sampling requests',
            columns: [col('tool', 'From tool', 'code'),
                col('allowed', 'Allowed', 'badge'), col('model', 'Model'),
                col('reason', 'Why')],
        },
        {
            id: 'notifications', title: 'Notifications', kind: 'table',
            path: 'notifications', tool: 'mcp_gui',
            empty: 'No notifications',
            // `delivered` is the column that matters: progress reported with no
            // progressToken in the request is NOT sent, and nothing errors.
            columns: [col('kind', 'Kind', 'badge'),
                col('method', 'Method', 'code'), col('level', 'Level', 'badge'),
                col('tool', 'From tool', 'code'),
                col('delivered', 'Sent', 'badge'), col('text', 'Text')],
        },
        {
            id: 'roots', title: 'Roots', kind: 'table', path: 'roots',
            tool: 'mcp_gui', empty: 'No roots offered',
            columns: [col('uri', 'URI', 'code'),
                col('declared', 'Capability', 'badge')],
        },
        {
            id: 'sessions', title: 'HTTP sessions', kind: 'table',
            path: 'sessions', tool: 'mcp_gui',
            empty: 'No session - stdio, or stateless',
            columns: [col('id', 'Mcp-Session-Id', 'code'),
                col('transport', 'Transport', 'badge'),
                col('stateful', 'Stateful', 'badge'), col('at', 'Issued')],
        },
    ],
    mlops: [
        { id: 'stats', title: 'Platform', kind: 'stats', path: 'stats',
            tool: 'mlops_gui' },
        {
            id: 'datasets', title: 'Datasets', kind: 'table', path: 'datasets',
            tool: 'mlops_gui', empty: 'No datasets',
            // `leaks` is the column the whole pane is for: a model trained on
            // a leaked split scores higher than it deserves to, and the model
            // is not better - the number is wrong.
            columns: [col('name', 'Dataset'), col('rows', 'Rows', 'number'),
                col('target', 'Target'), col('group', 'Natural grouping'),
                col('positive_rate', 'Positive'), col('method', 'Split'),
                col('train', 'Train', 'number'), col('val', 'Val', 'number'),
                col('test', 'Test', 'number'),
                col('features', 'Features', 'list'),
                col('status', 'Status', 'badge'), col('leaks', 'Leakage')],
        },
        {
            id: 'pipeline', title: 'Pipeline', kind: 'table', path: 'pipeline',
            tool: 'mlops_gui', empty: 'No pipeline stages',
            columns: [col('stage', 'Stage'), col('cmd', 'Command', 'code'),
                col('deps', 'Depends on', 'code'), col('outs', 'Outputs', 'code'),
                col('runs', 'Runs', 'number'), col('status', 'Status', 'badge')],
        },
        {
            id: 'runs', title: 'Runs', kind: 'table', path: 'runs',
            tool: 'mlops_gui', empty: 'No training runs yet',
            columns: [col('id', 'Run', 'code'), col('experiment', 'Experiment'),
                col('model', 'Base model'), col('method', 'Method', 'badge'),
                col('epochs', 'Epochs', 'number'),
                col('best_epoch', 'Best epoch', 'number'),
                col('val_loss', 'Val loss', 'number'),
                col('val_metric', 'Val metric', 'number'),
                col('memory_gb', 'VRAM GiB', 'number'),
                col('leak', 'Leak factor', 'number'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'curves', title: 'Learning curves', kind: 'table',
            path: 'curves', tool: 'mlops_gui', empty: 'Nothing trained yet',
            columns: [col('run', 'Run', 'code'), col('epoch', 'Epoch', 'number'),
                col('train_loss', 'Train loss', 'number'),
                col('val_loss', 'Val loss', 'number'),
                col('val_metric', 'Val metric', 'number'),
                col('status', 'Note', 'badge')],
        },
        {
            id: 'registry', title: 'Model registry', kind: 'table',
            path: 'registry', tool: 'mlops_gui', empty: 'Nothing registered',
            columns: [col('name', 'Model'), col('version', 'Version', 'number'),
                col('stage', 'Stage', 'badge'), col('run', 'Run', 'code'),
                col('base', 'Base'), col('format', 'Format'),
                col('size_mb', 'Size MB', 'number'),
                col('val_metric', 'Val metric', 'number')],
        },
        {
            id: 'evals', title: 'Evaluations', kind: 'table', path: 'evals',
            tool: 'mleval_gui', empty: 'No evaluations',
            // The four cells are columns of their own, because precision and
            // recall are the ratios OVER them and a student has to be able to
            // check the arithmetic.
            columns: [col('model', 'Model'), col('suite', 'Suite', 'badge'),
                col('rows', 'Rows', 'number'),
                col('threshold', 'Threshold', 'number'),
                col('accuracy', 'Accuracy', 'number'),
                col('precision', 'Precision', 'number'),
                col('recall', 'Recall', 'number'), col('f1', 'F1', 'number'),
                col('balanced', 'Balanced', 'number'),
                col('tp', 'TP', 'number'), col('fp', 'FP', 'number'),
                col('fn', 'FN', 'number'), col('tn', 'TN', 'number')],
        },
        {
            id: 'slices', title: 'Per slice', kind: 'table', path: 'slices',
            tool: 'mleval_gui', empty: 'Run an eval with --slices',
            columns: [col('model', 'Model'), col('slice', 'Slice', 'code'),
                col('rows', 'Rows', 'number'),
                col('accuracy', 'Accuracy', 'number'),
                col('precision', 'Precision', 'number'),
                col('recall', 'Recall', 'number'), col('f1', 'F1', 'number'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'traces', title: 'Knowledge tracing', kind: 'table',
            path: 'traces', tool: 'mleval_gui', empty: 'No traces',
            columns: [col('trace', 'Trace'), col('n', 'N', 'number'),
                col('answer', 'Answer', 'badge'),
                col('predicted', 'P(correct)', 'number'),
                col('prior', 'Prior', 'number'),
                col('posterior', 'Posterior', 'number'),
                col('mastery', 'Mastery', 'number')],
        },
        {
            id: 'recsys', title: 'Recommenders', kind: 'table', path: 'recsys',
            tool: 'mleval_gui', empty: 'No recommender runs',
            columns: [col('method', 'Method', 'badge'), col('k', 'k', 'number'),
                col('precision_at_k', 'precision@k', 'number'),
                col('recall_at_k', 'recall@k', 'number'),
                col('ndcg_at_k', 'NDCG@k', 'number'),
                col('catalogue_coverage', 'Coverage', 'number'),
                col('cold_start', 'Cold start')],
        },
        {
            id: 'serving', title: 'Serving', kind: 'table', path: 'serving',
            tool: 'mlserve_gui', empty: 'Nothing is being served',
            // Weights and KV cache are separate columns because the KV cache
            // is the part that surprises people: it scales with context AND
            // with concurrency, and it is usually the larger of the two.
            columns: [col('name', 'Name'), col('base', 'Base'),
                col('runtime', 'Runtime', 'badge'), col('dtype', 'Precision'),
                col('batch', 'Batch', 'number'),
                col('max_len', 'Max length', 'number'),
                col('weights_gb', 'Weights GiB', 'number'),
                col('kv_gb', 'KV cache GiB', 'number'),
                col('total_gb', 'Total GiB', 'number'),
                col('p50_ms', 'p50 ms', 'number'),
                col('p95_ms', 'p95 ms', 'number'),
                col('tokens_per_s', 'Tokens/s', 'number'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'monitors', title: 'Drift', kind: 'table', path: 'monitors',
            tool: 'mlserve_gui', empty: 'No drift monitors',
            columns: [col('model', 'Model'), col('feature', 'Feature'),
                col('psi', 'PSI', 'number'), col('verdict', 'Verdict'),
                col('baseline', 'At training', 'number'),
                col('current', 'Now', 'number'), col('window', 'Window'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'abtests', title: 'A/B tests', kind: 'table', path: 'abtests',
            tool: 'mlserve_gui', empty: 'No A/B tests',
            // `needed` is sized from the MDE declared up front, never from the
            // effect seen so far - sizing a test from its own interim result
            // is the arithmetic that makes peeking look rigorous.
            columns: [col('id', 'Test'), col('metric', 'Metric'),
                col('days', 'Days', 'number'), col('control', 'Control'),
                col('variant', 'Variant'), col('rate_a', 'Control rate'),
                col('rate_b', 'Variant rate'), col('lift', 'Lift'),
                col('p_value', 'p', 'number'), col('ci', 'CI'),
                col('mde', 'Declared MDE'),
                col('needed', 'Needed per arm', 'number'),
                col('status', 'Verdict', 'badge'),
                // EVERY VERDICT THIS TEST HAS REPORTED, not just the current
                // one. The lesson of the A/B lab is the comparison between an
                // interim call and a final one on the SAME test, and `status`
                // is overwritten by each report - so without this column the
                // thing the lab is about is the one thing the panel cannot
                // show.
                col('reported', 'Reported so far')],
        },
        {
            id: 'exports', title: 'Exports', kind: 'table', path: 'exports',
            tool: 'mlserve_gui', empty: 'Nothing exported',
            columns: [col('model', 'Model'), col('base', 'Base'),
                col('format', 'Format', 'badge'), col('opset', 'Opset', 'number'),
                col('size_mb', 'Size MB', 'number')],
        },
        {
            id: 'models', title: 'Model catalogue', kind: 'table',
            path: 'models', tool: 'mlserve_gui', empty: 'No models',
            columns: [col('name', 'Model', 'code'), col('params', 'Parameters'),
                col('kind', 'Architecture', 'badge'),
                col('hidden', 'Hidden', 'number'),
                col('layers', 'Layers', 'number'),
                col('context', 'Context', 'number'),
                col('local', 'Downloaded', 'badge')],
        },
    ],
    agentlab: [
        { id: 'stats', title: 'Agent', kind: 'stats', path: 'stats',
            tool: 'agent_gui' },
        {
            id: 'runs', title: 'Runs', kind: 'table', path: 'runs',
            tool: 'agent_gui', empty: 'Nothing has run yet',
            // `stopped_by` is the column that matters. "It did not finish" is
            // not a diagnosis; "it hit the step budget with two tools left in
            // its plan" is.
            columns: [col('id', 'Run'), col('task', 'Task'),
                col('planner', 'Planner', 'badge'), col('model', 'Model'),
                col('steps', 'Steps', 'number'),
                col('stopped_by', 'Stopped by', 'badge'),
                col('goal', 'Goal reached', 'badge'),
                col('tokens', 'Tokens', 'number'), col('cost', 'Cost', 'number'),
                col('seconds', 'Seconds', 'number'),
                col('peak_window', 'Peak window', 'number'),
                col('repeats', 'Repeats', 'number'),
                col('refusals', 'Refusals', 'number'),
                col('compactions', 'Compactions', 'number'),
                col('overflows', 'Overflows', 'number'),
                col('constraint', 'Constraint held', 'badge'),
                col('grade', 'Grade', 'number')],
        },
        {
            id: 'steps', title: 'Steps', kind: 'table', path: 'steps',
            tool: 'agent_gui', empty: 'No steps',
            columns: [col('run', 'Run'), col('n', '#', 'number'),
                col('tool', 'Tool', 'code'), col('args', 'Arguments', 'code'),
                col('decision', 'Decision', 'badge'), col('reason', 'Why'),
                col('obs_tokens', 'Observation', 'number'),
                col('window', 'Window', 'number'), col('note', 'Note')],
        },
        {
            id: 'checks', title: 'Trajectory checks', kind: 'table',
            path: 'checks', tool: 'agent_gui', empty: 'Nothing graded yet',
            columns: [col('run', 'Run'), col('check', 'Check'),
                col('status', 'Result', 'badge'), col('detail', 'Detail')],
        },
        {
            id: 'tools', title: 'Tools', kind: 'table', path: 'tools',
            tool: 'agent_gui', empty: 'No tools',
            columns: [col('tool', 'Tool', 'code'), col('args', 'Arguments'),
                col('destructive', 'Destructive', 'badge'),
                col('obs_tokens', 'Observation tokens', 'number'),
                col('latency_ms', 'Latency ms', 'number'),
                col('given', 'Given', 'badge'), col('status', 'Policy', 'badge'),
                col('summary', 'What it does')],
        },
        {
            id: 'policy', title: 'Guardrails', kind: 'table', path: 'policy',
            tool: 'agent_gui', empty: 'No policy',
            columns: [col('rule', 'Rule'), col('value', 'Value', 'code')],
        },
        {
            id: 'memory', title: 'Memory', kind: 'table', path: 'memory',
            tool: 'agent_gui', empty: 'Nothing remembered',
            columns: [col('tier', 'Tier', 'badge'),
                col('entries', 'Entries', 'number'),
                col('survives', 'Survives the run', 'badge'),
                col('text', 'Most recent')],
        },
        {
            id: 'approvals', title: 'Approvals', kind: 'table',
            path: 'approvals', tool: 'agent_gui', empty: 'None granted',
            columns: [col('tool', 'Tool', 'code'),
                col('args', 'Arguments', 'code'), col('used', 'Used', 'badge'),
                col('at', 'When')],
        },
        {
            id: 'planners', title: 'Planners', kind: 'table', path: 'planners',
            tool: 'agent_gui', empty: 'No planners',
            columns: [col('planner', 'Planner', 'code'), col('label', 'What it is'),
                col('overhead', 'Token overhead', 'number'),
                col('adapts', 'Adapts', 'badge'),
                col('reflects', 'Reflects', 'badge'), col('note', 'Trade')],
        },
    ],
    carla: [
        { id: 'stats', title: 'Your runs', kind: 'stats', path: 'stats',
            tool: 'carla_gui' },
        { id: 'last', title: 'Last run', kind: 'stats', path: 'last',
            tool: 'carla_gui' },
        {
            id: 'goals', title: 'Goals', kind: 'table', path: 'goals',
            tool: 'carla_gui', empty: 'This lab sets no simulator goals',
            columns: [col('id', 'Goal', 'code'), col('goal', 'What it asks'),
                col('achieved', 'Met', 'badge')],
        },
        {
            id: 'runs', title: 'Runs', kind: 'table', path: 'runs',
            tool: 'carla_gui', empty: 'No runs yet - python drive.py',
            // The driving score is the CARLA Leaderboard's: route completion
            // times the product of the infraction penalties.
            columns: [col('run', '#', 'number'), col('script', 'Script', 'code'),
                col('map', 'Map'), col('vehicle', 'Vehicle', 'code'),
                col('weather', 'Weather'), col('status', 'Status', 'badge'),
                col('sim_time', 'Sim time (s)', 'number'),
                col('distance', 'Distance (m)', 'number'),
                col('max_speed', 'Max speed (m/s)', 'number'),
                col('collisions', 'Collisions', 'number'),
                col('invasions', 'Lane invasions', 'number'),
                col('red_lights', 'Red lights', 'number'),
                col('score', 'Driving score', 'number'),
                col('goals_met', 'Goals met', 'number')],
        },
        { id: 'config', title: 'Defaults', kind: 'stats', path: 'config',
            tool: 'carla_gui' },
    ],
    manage: [
        { id: 'stats', title: 'This sprint', kind: 'stats', path: 'stats',
            tool: 'mgr_team_gui' },
        { id: 'scores', title: 'Scorecard', kind: 'stats', path: 'scores',
            tool: 'mgr_team_gui' },
        {
            id: 'team', title: 'Team', kind: 'table', path: 'team',
            tool: 'mgr_team_gui', empty: 'No team',
            // The five numbers flight risk is DERIVED from are each a column,
            // because a risk score with nothing behind it is a number nobody
            // can act on - and the whole point is that a manager can move
            // every one of them.
            columns: [col('name', 'Name'), col('role', 'Role'),
                col('level', 'Level'), col('availability', 'Availability'),
                col('capacity', 'Capacity', 'number'),
                col('morale', 'Morale', 'number'),
                col('engagement', 'Engagement', 'number'),
                col('growth', 'Growth', 'number'),
                col('burnout', 'Burnout', 'number'),
                col('risk', 'Flight risk', 'badge'), col('cadence', '1:1'),
                col('overdue', 'Overdue', 'number'),
                col('feedback', 'Evidence', 'number'),
                col('skills', 'Skills'), col('status', 'Status', 'badge'),
                col('why', 'Why')],
        },
        {
            id: 'oneonones', title: 'One-to-ones', kind: 'table',
            path: 'oneonones', tool: 'mgr_team_gui', empty: 'None scheduled',
            columns: [col('name', 'With'), col('cadence', 'Cadence'),
                col('last', 'Last held (sprint)', 'number'),
                col('overdue', 'Sprints overdue', 'number'),
                col('held', 'Held', 'number'),
                col('actions', 'With an action', 'number'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'performance', title: 'Performance', kind: 'table',
            path: 'performance', tool: 'mgr_team_gui', empty: 'Nothing rated',
            columns: [col('name', 'Name'), col('level', 'Level'),
                col('box', 'Impact / trajectory'),
                col('evidence', 'Specific feedback', 'number'),
                col('defensible', 'Defensible', 'badge'),
                col('at_level', 'Sprints at level', 'number'),
                col('promo', 'Promotion'), col('status', 'Status', 'badge')],
        },
        {
            id: 'board', title: 'Board', kind: 'table', path: 'board',
            tool: 'mgr_delivery_gui', empty: 'Empty backlog',
            // `cost` is the points the work will ACTUALLY take given who it is
            // assigned to. It is the column that makes a skills read a
            // planning input rather than a nicety.
            columns: [col('id', 'Id'), col('title', 'Title'),
                col('points', 'Points', 'number'), col('skill', 'Skill'),
                col('value', 'Value', 'badge'), col('status', 'State', 'badge'),
                col('assignee', 'Assignee'), col('cost', 'Real cost', 'number'),
                col('carried', 'Carried', 'number'), col('kr', 'Key result'),
                col('sprint', 'Sprint', 'number')],
        },
        {
            id: 'sprints', title: 'Sprints', kind: 'table', path: 'sprints',
            tool: 'mgr_delivery_gui', empty: 'No sprints',
            columns: [col('n', 'Sprint', 'number'), col('status', 'Status', 'badge'),
                col('capacity', 'Capacity', 'number'),
                col('committed', 'Committed', 'number'),
                col('delivered', 'Delivered', 'number'),
                col('carried', 'Carried', 'number'), col('say_do', 'Say / do'),
                col('items', 'Items', 'number')],
        },
        {
            id: 'okrs', title: 'OKRs', kind: 'table', path: 'okrs',
            tool: 'mgr_delivery_gui', empty: 'No objectives',
            columns: [col('objective', 'Objective'), col('id', 'KR'),
                col('kr', 'Key result'), col('owner', 'Owner'),
                col('baseline', 'Baseline', 'number'),
                col('current', 'Now', 'number'), col('target', 'Target', 'number'),
                col('progress', 'Progress'),
                col('confidence', 'Confidence', 'number'),
                col('checkins', 'Check-ins', 'number'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'raci', title: 'RACI', kind: 'table', path: 'raci',
            tool: 'mgr_delivery_gui', empty: 'No RACI recorded',
            columns: [col('item', 'Item'), col('responsible', 'Responsible', 'list'),
                col('accountable', 'Accountable', 'list'),
                col('consulted', 'Consulted', 'list'),
                col('informed', 'Informed', 'list'),
                col('status', 'Valid', 'badge')],
        },
        {
            id: 'raid', title: 'RAID register', kind: 'table', path: 'raid',
            tool: 'mgr_risk_gui', empty: 'The register is empty - which is not '
                                      + 'the same as having no risks',
            columns: [col('id', 'Id'), col('kind', 'Kind', 'badge'),
                col('title', 'Title'), col('owner', 'Owner'),
                col('impact', 'Impact', 'badge'),
                col('likelihood', 'Likelihood', 'badge'), col('due', 'Due'),
                col('mitigation', 'Mitigation'),
                col('age', 'Sprints open', 'number'),
                col('controlled', 'Controlled', 'badge'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'incidents', title: 'Incidents', kind: 'table',
            path: 'incidents', tool: 'mgr_risk_gui', empty: 'No incidents',
            columns: [col('id', 'Id'), col('severity', 'Severity', 'badge'),
                col('title', 'Title'), col('sprint', 'Sprint', 'number'),
                col('mtta', 'MTTA min', 'number'), col('mttr', 'MTTR min', 'number'),
                col('postmortem', 'Postmortem', 'badge'),
                col('actions', 'Actions', 'number'),
                col('blameless', 'Blameless', 'badge'),
                col('source', 'Came from'), col('status', 'Status', 'badge')],
        },
        {
            id: 'decisions', title: 'Decision log', kind: 'table',
            path: 'decisions', tool: 'mgr_risk_gui',
            empty: 'No decisions recorded - every one you make is being '
                 + 'forgotten',
            columns: [col('id', 'Id'), col('sprint', 'Sprint', 'number'),
                col('title', 'Decision'), col('options', 'Alternatives', 'number'),
                col('chosen', 'Chosen'), col('because', 'Why'),
                col('door', 'Door', 'badge'), col('consulted', 'Consulted', 'list'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'stakeholders', title: 'Stakeholders', kind: 'table',
            path: 'stakeholders', tool: 'mgr_org_gui', empty: 'No stakeholders',
            columns: [col('name', 'Name'), col('role', 'Role'),
                col('power', 'Power', 'badge'), col('interest', 'Interest', 'badge'),
                col('sentiment', 'Confidence', 'number'),
                col('since', 'Sprints since contact', 'number'),
                col('briefs', 'Briefings', 'number'), col('wants', 'What they want'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'hiring', title: 'Hiring funnel', kind: 'table', path: 'hiring',
            tool: 'mgr_org_gui', empty: 'No open requisitions',
            columns: [col('id', 'Id'), col('name', 'Candidate'),
                col('role', 'Role'), col('stage', 'Stage', 'badge'),
                col('in_stage', 'Sprints in stage', 'number'),
                col('cards', 'Scorecards', 'number'),
                col('evidenced', 'With evidence', 'number'),
                col('signals', 'Signals'), col('status', 'Status', 'badge')],
        },
        {
            id: 'cost', title: 'Budget', kind: 'table', path: 'cost',
            tool: 'mgr_org_gui', empty: 'No cost lines',
            columns: [col('line', 'Line'), col('monthly', 'Per month', 'number'),
                col('share', 'Share'), col('tagged', 'Tagged', 'badge'),
                col('note', 'Note')],
        },
        {
            id: 'signals', title: 'What the simulation noticed', kind: 'log',
            path: 'signals', tool: 'mgr_org_gui',
            empty: 'Nothing yet - signals appear when you `mgr advance`',
        },
        {
            id: 'retros', title: 'Retros', kind: 'table', path: 'retros',
            tool: 'mgr_org_gui', empty: 'No retros',
            columns: [col('sprint', 'Sprint', 'number'), col('keep', 'Keep'),
                col('change', 'Change'), col('action', 'Action')],
        },
    ],
    // Cloud Operations (app 11's `sim:cloudops`): one simulated estate behind
    // eight dashboards - ServiceNow, monitoring, the landing zone, the network,
    // the fleet, IaC, security and cost. Every path is a key of that engine's
    // `view()`; the fixture in `tools/labs-check/check.ts` is dumped from it.
    cloudops: [
        { id: 'shift', title: 'This shift', kind: 'stats', path: 'shift', tool: 'snow_gui' },
        {
            id: 'incidents', title: 'Incidents', kind: 'table', path: 'incidents',
            tool: 'snow_gui', empty: 'No incidents',
            columns: [col('number', 'Number', 'code'), col('priority', 'Priority', 'badge'),
                col('short', 'Short description'), col('state', 'State', 'badge'),
                col('group', 'Assignment group'), col('assigned_to', 'Assigned to'),
                col('pickup', 'Pick-up'), col('response', 'Response'),
                col('restore', 'Restore'), col('breached', 'Breached', 'list')],
        },
        {
            id: 'slas', title: 'SLAs', kind: 'table', path: 'slas', tool: 'snow_gui',
            empty: 'No SLAs running',
            columns: [col('incident', 'Incident', 'code'), col('sla', 'SLA'),
                col('target', 'Target'), col('elapsed', 'Elapsed'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'problems', title: 'Problems', kind: 'table', path: 'problems',
            tool: 'snow_gui', empty: 'No problem records',
            columns: [col('number', 'Number', 'code'), col('short', 'Short description'),
                col('state', 'State', 'badge'), col('incidents', 'Incidents', 'number'),
                col('fix', 'Fix change', 'code')],
        },
        {
            id: 'changes', title: 'Changes', kind: 'table', path: 'changes',
            tool: 'snow_gui', empty: 'No change requests',
            columns: [col('number', 'Number', 'code'), col('type', 'Type', 'badge'),
                col('short', 'Short description'), col('risk', 'Risk'),
                col('state', 'State', 'badge'), col('window', 'Window')],
        },
        {
            id: 'majors', title: 'Major incidents', kind: 'table', path: 'majors',
            tool: 'snow_gui', empty: 'No major incident declared',
            columns: [col('incident', 'Incident', 'code'), col('manager', 'Incident manager'),
                col('updates', 'Updates', 'number'), col('missed', 'Missed updates', 'number'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'pages', title: 'Pages', kind: 'table', path: 'pages', tool: 'snow_gui',
            empty: 'Nobody has been paged',
            columns: [col('id', 'Page', 'code'), col('incident', 'Incident', 'code'),
                col('who', 'Paged'), col('level', 'Level', 'number'),
                col('status', 'Status', 'badge'), col('acked_by', 'Acknowledged by'),
                col('escalations', 'Escalations', 'number')],
        },
        {
            id: 'groups', title: 'Assignment groups', kind: 'table', path: 'groups',
            tool: 'snow_gui',
            columns: [col('name', 'Name'), col('primary', 'Primary'),
                col('secondary', 'Secondary'), col('escalation', 'Escalation policy')],
        },

        { id: 'alerting', title: 'Alert quality', kind: 'stats', path: 'alerting', tool: 'ops_monitor_gui' },
        {
            id: 'alarms', title: 'CloudWatch alarms', kind: 'table', path: 'alarms',
            tool: 'ops_monitor_gui', empty: 'No alarms',
            columns: [col('name', 'Name'), col('metric', 'Metric', 'code'),
                col('threshold', 'Threshold', 'number'), col('periods', 'Period (s)', 'number'),
                col('datapoints', 'Datapoints', 'number'), col('state', 'State', 'badge'),
                col('fired', 'Fired', 'number'), col('false', 'False alarms', 'number')],
        },
        {
            id: 'monitors', title: 'Site24x7 monitors', kind: 'table', path: 'monitors',
            tool: 'ops_monitor_gui', empty: 'No monitors',
            columns: [col('name', 'Name'), col('target', 'Target', 'code'),
                col('locations', 'Locations', 'number'), col('confirm', 'Confirm from'),
                col('status', 'Status', 'badge'), col('alerts', 'Alerts', 'number'),
                col('false', 'False alarms', 'number')],
        },
        {
            id: 'events', title: 'ServiceNow events', kind: 'table', path: 'events',
            tool: 'ops_monitor_gui', empty: 'No events received',
            columns: [col('time', 'Time'), col('source', 'Source'), col('node', 'Node'),
                col('state', 'State', 'badge'), col('action', 'Action'),
                col('incident', 'Incident', 'code')],
        },
        {
            id: 'subscriptions', title: 'SNS subscriptions', kind: 'table',
            path: 'subscriptions', tool: 'ops_monitor_gui', empty: 'No subscriptions',
            columns: [col('topic', 'Topic', 'code'), col('protocol', 'Protocol'),
                col('endpoint', 'Endpoint', 'code'), col('status', 'Status', 'badge')],
        },

        { id: 'root', title: 'Root user', kind: 'stats', path: 'root', tool: 'ops_landing_gui' },
        {
            id: 'ous', title: 'Organizational units', kind: 'table', path: 'ous',
            tool: 'ops_landing_gui',
            columns: [col('name', 'Name'), col('id', 'Id', 'code'),
                col('parent', 'Parent', 'code'), col('scps', 'SCPs', 'list'),
                col('governed', 'Governed')],
        },
        {
            id: 'accounts', title: 'Accounts', kind: 'table', path: 'accounts',
            tool: 'ops_landing_gui',
            columns: [col('name', 'Name'), col('id', 'Id', 'code'), col('ou', 'OU'),
                col('status', 'Status', 'badge'), col('enrolled', 'Enrolled'),
                col('scps', 'SCPs')],
        },
        {
            id: 'scps', title: 'Service control policies', kind: 'table', path: 'scps',
            tool: 'ops_landing_gui',
            columns: [col('name', 'Name'), col('id', 'Id', 'code'),
                col('statements', 'Statements', 'number'), col('targets', 'Attached to', 'number')],
        },
        {
            id: 'simulations', title: 'Policy simulations', kind: 'table',
            path: 'simulations', tool: 'ops_landing_gui', empty: 'Nothing simulated yet',
            columns: [col('time', 'Time'), col('principal', 'Principal'),
                col('account', 'Account', 'code'), col('action', 'Action', 'code'),
                col('region', 'Region'), col('decision', 'Decision', 'badge')],
        },
        {
            id: 'users', title: 'IAM users', kind: 'table', path: 'users',
            tool: 'ops_landing_gui',
            columns: [col('name', 'Name'), col('active_keys', 'Active keys', 'number'),
                col('oldest_key_days', 'Oldest key (days)', 'number'),
                col('mfa', 'MFA'), col('admin', 'Administrator'),
                col('policies', 'Policies')],
        },
        {
            id: 'roles', title: 'IAM roles', kind: 'table', path: 'roles',
            tool: 'ops_landing_gui',
            columns: [col('name', 'Name'), col('oidc', 'OIDC'), col('admin', 'Administrator'),
                col('policies', 'Policies')],
        },
        {
            id: 'permission_sets', title: 'Permission sets', kind: 'table',
            path: 'permission_sets', tool: 'ops_landing_gui', empty: 'No permission sets',
            columns: [col('name', 'Name'), col('version', 'Version', 'number'),
                col('duration', 'Session'), col('accounts', 'Accounts', 'number'),
                col('stale', 'Stale', 'number')],
        },

        {
            id: 'subnets', title: 'Subnets', kind: 'table', path: 'subnets',
            tool: 'ops_network_gui',
            columns: [col('name', 'Name'), col('id', 'Id', 'code'),
                col('cidr', 'CIDR', 'code'), col('az', 'AZ'),
                col('route_table', 'Route table', 'code'), col('acl', 'Network ACL', 'code')],
        },
        {
            id: 'routes', title: 'Routes', kind: 'table', path: 'routes',
            tool: 'ops_network_gui',
            columns: [col('table', 'Route table', 'code'),
                col('destination', 'Destination', 'code'), col('target', 'Target', 'code')],
        },
        {
            id: 'tgw_routes', title: 'Transit Gateway routes', kind: 'table',
            path: 'tgw_routes', tool: 'ops_network_gui',
            columns: [col('destination', 'Destination', 'code'),
                col('attachment', 'Attachment', 'code'), col('type', 'Type'),
                col('blackhole', 'Blackhole')],
        },
        {
            id: 'endpoints', title: 'VPC endpoints', kind: 'table', path: 'endpoints',
            tool: 'ops_network_gui',
            columns: [col('id', 'Id', 'code'), col('service', 'Service'),
                col('type', 'Type', 'badge'), col('private_dns', 'Private DNS')],
        },
        {
            id: 'security_groups', title: 'Security groups', kind: 'table',
            path: 'security_groups', tool: 'ops_network_gui',
            columns: [col('name', 'Name'), col('id', 'Id', 'code'),
                col('ingress', 'Inbound'), col('open_admin', 'Admin port open')],
        },
        {
            id: 'nacl_rules', title: 'Network ACL rules', kind: 'table',
            path: 'nacl_rules', tool: 'ops_network_gui',
            columns: [col('acl', 'Network ACL', 'code'), col('direction', 'Direction'),
                col('rule', 'Rule', 'number'), col('protocol', 'Protocol'),
                col('ports', 'Ports'), col('cidr', 'CIDR', 'code'),
                col('action', 'Action', 'badge')],
        },
        {
            id: 'analyses', title: 'Reachability analyses', kind: 'table',
            path: 'analyses', tool: 'ops_network_gui', empty: 'No paths analysed yet',
            columns: [col('source', 'Source'), col('destination', 'Destination'),
                col('port', 'Port', 'number'), col('found', 'Path found'),
                col('blocked_at', 'Blocked at', 'code'), col('reason', 'Reason')],
        },

        { id: 'patching', title: 'Patch compliance', kind: 'stats', path: 'patching', tool: 'ops_fleet_gui' },
        {
            id: 'instances', title: 'Instances', kind: 'table', path: 'instances',
            tool: 'ops_fleet_gui',
            columns: [col('name', 'Name'), col('id', 'Id', 'code'), col('type', 'Type'),
                col('state', 'State', 'badge'), col('ssm', 'SSM', 'badge'),
                col('patch_group', 'Patch group'), col('compliance', 'Compliance', 'badge'),
                col('missing', 'Missing patches', 'number'), col('cost_center', 'Cost centre')],
        },
        {
            id: 'asgs', title: 'Auto Scaling groups', kind: 'table', path: 'asgs',
            tool: 'ops_fleet_gui',
            columns: [col('name', 'Name'), col('health_check', 'Health check', 'badge'),
                col('desired', 'Desired', 'number'), col('running', 'Running', 'number'),
                col('healthy', 'Healthy', 'number'), col('lt_version', 'Template version'),
                col('refresh', 'Instance refresh')],
        },
        {
            id: 'maintenance_windows', title: 'Maintenance windows', kind: 'table',
            path: 'maintenance_windows', tool: 'ops_fleet_gui', empty: 'No maintenance windows',
            columns: [col('name', 'Name'), col('schedule', 'Schedule', 'code'),
                col('duration', 'Duration'), col('cutoff', 'Cutoff'),
                col('concurrency', 'Concurrency'), col('next', 'Next run')],
        },
        {
            id: 'image_builds', title: 'Image builds', kind: 'table', path: 'image_builds',
            tool: 'ops_fleet_gui', empty: 'No image builds',
            columns: [col('pipeline', 'Pipeline'), col('status', 'Status', 'badge'),
                col('ami', 'AMI', 'code'), col('reason', 'Reason')],
        },
        {
            id: 'backup_jobs', title: 'Backup jobs', kind: 'table', path: 'backup_jobs',
            tool: 'ops_fleet_gui', empty: 'No backup jobs',
            columns: [col('time', 'Time'), col('resource', 'Resource'),
                col('vault', 'Vault'), col('state', 'State', 'badge'),
                col('message', 'Message')],
        },
        {
            id: 'restores', title: 'Restore tests', kind: 'table', path: 'restores',
            tool: 'ops_fleet_gui', empty: 'No restore has ever been run',
            columns: [col('resource', 'Resource'), col('status', 'Status', 'badge'),
                col('minutes', 'Minutes', 'number'), col('validation', 'Validation', 'badge'),
                col('region', 'Region')],
        },
        {
            id: 'workloads', title: 'DR targets', kind: 'table', path: 'workloads',
            tool: 'ops_fleet_gui',
            columns: [col('name', 'Workload'), col('strategy', 'Strategy'),
                col('rto_target', 'RTO target'), col('rto', 'RTO achieved'),
                col('rpo_target', 'RPO target'), col('rpo', 'RPO achieved'),
                col('meets', 'Meets targets')],
        },

        { id: 'terraform', title: 'Terraform backend', kind: 'stats', path: 'terraform', tool: 'ops_iac_gui' },
        {
            id: 'tf_resources', title: 'Terraform state', kind: 'table', path: 'tf_resources',
            tool: 'ops_iac_gui', empty: 'Nothing in state yet',
            columns: [col('address', 'Address', 'code'), col('type', 'Type'),
                col('id', 'Id', 'code'), col('drift', 'Drift')],
        },
        {
            id: 'tf_history', title: 'State history', kind: 'table', path: 'tf_history',
            tool: 'ops_iac_gui', empty: 'No state writes yet',
            columns: [col('time', 'Time'), col('who', 'Who'), col('what', 'What')],
        },
        {
            id: 'stacks', title: 'CloudFormation stacks', kind: 'table', path: 'stacks',
            tool: 'ops_iac_gui', empty: 'No stacks',
            columns: [col('name', 'Name'), col('status', 'Status', 'badge'),
                col('origin', 'Origin'), col('drift', 'Drift', 'badge'),
                col('protected', 'Termination protection')],
        },
        {
            id: 'changesets', title: 'Change sets', kind: 'table', path: 'changesets',
            tool: 'ops_iac_gui', empty: 'No change sets',
            columns: [col('name', 'Name'), col('stack', 'Stack'), col('type', 'Type'),
                col('changes', 'Changes', 'number'),
                col('replacements', 'Replacements', 'number'), col('executed', 'Executed')],
        },
        {
            id: 'runs', title: 'Pipeline runs', kind: 'table', path: 'runs',
            tool: 'ops_iac_gui', empty: 'No pipeline runs',
            columns: [col('id', 'Run', 'code'), col('event', 'Event'), col('repo', 'Repository'),
                col('role', 'Role'), col('static_keys', 'Static keys'),
                col('planned', 'Planned'), col('applied', 'Applied'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'ownership', title: 'Who owns what', kind: 'table', path: 'ownership',
            tool: 'ops_iac_gui',
            columns: [col('resource', 'Resource', 'code'), col('type', 'Type'),
                col('managed_by', 'Managed by', 'badge'), col('conflict', 'Conflict')],
        },

        { id: 'security', title: 'Security posture', kind: 'stats', path: 'security', tool: 'ops_security_gui' },
        {
            id: 'controls', title: 'CIS controls', kind: 'table', path: 'controls',
            tool: 'ops_security_gui', empty: 'Security Hub is not enabled',
            columns: [col('id', 'Control', 'code'), col('title', 'Title'),
                col('severity', 'Severity', 'badge'), col('status', 'Status', 'badge'),
                col('failed', 'Failed resources', 'number'),
                col('suppressed', 'Suppressed', 'number')],
        },
        {
            id: 'findings', title: 'GuardDuty findings', kind: 'table', path: 'findings',
            tool: 'ops_security_gui', empty: 'No findings',
            columns: [col('time', 'Time'), col('type', 'Type', 'code'),
                col('severity', 'Severity', 'number'), col('resource', 'Resource', 'code'),
                col('region', 'Region'), col('archived', 'Archived')],
        },
        {
            id: 'config_rules', title: 'Config rules', kind: 'table', path: 'config_rules',
            tool: 'ops_security_gui', empty: 'No Config rules',
            columns: [col('name', 'Name'), col('status', 'Status', 'badge'),
                col('non_compliant', 'Non-compliant', 'number'),
                col('remediation', 'Remediation')],
        },
        {
            id: 'trails', title: 'CloudTrail trails', kind: 'table', path: 'trails',
            tool: 'ops_security_gui',
            columns: [col('name', 'Name'), col('logging', 'Logging'),
                col('multi_region', 'Multi-region'), col('validation', 'Log validation'),
                col('bucket', 'Bucket', 'code')],
        },
        {
            id: 'playbook', title: 'Incident response timeline', kind: 'table',
            path: 'playbook', tool: 'ops_security_gui', empty: 'No response steps yet',
            columns: [col('time', 'Time'), col('step', 'Step', 'badge'), col('ref', 'Resource', 'code')],
        },
        {
            id: 'grc_register', title: 'Regulatory register', kind: 'table',
            path: 'grc_register', tool: 'ops_security_gui', empty: 'Nothing classified',
            columns: [col('incident', 'Incident', 'code'), col('major', 'DORA major'),
                col('personal_data', 'Personal data'), col('notified', 'Notified'),
                col('deadlines', 'Deadlines')],
        },
        {
            id: 'iso_controls', title: 'ISO 27001 evidence', kind: 'table',
            path: 'iso_controls', tool: 'ops_security_gui',
            columns: [col('control', 'Control', 'code'), col('title', 'Title'),
                col('status', 'Status', 'badge'), col('evidence', 'Evidence')],
        },

        { id: 'finops', title: 'This month', kind: 'stats', path: 'finops', tool: 'ops_cost_gui' },
        {
            id: 'bill', title: 'Monthly bill by service', kind: 'table', path: 'bill',
            tool: 'ops_cost_gui',
            columns: [col('service', 'Service'), col('monthly', 'Monthly (USD)', 'number')],
        },
        {
            id: 'rightsizing', title: 'Rightsizing', kind: 'table', path: 'rightsizing',
            tool: 'ops_cost_gui', empty: 'Nothing to rightsize',
            columns: [col('instance', 'Instance'), col('type', 'Type'),
                col('target', 'Recommended'), col('cpu_p95', 'CPU p95 %', 'number'),
                col('action', 'Action', 'badge'), col('saving', 'Saving / month', 'number')],
        },
        {
            id: 'savings_plans', title: 'Savings Plans', kind: 'table', path: 'savings_plans',
            tool: 'ops_cost_gui', empty: 'No commitments yet',
            columns: [col('type', 'Type'), col('term', 'Term'), col('payment', 'Payment'),
                col('commitment', 'Commitment ($/h)', 'number')],
        },
    ],
    // Microsoft Fabric (app 11's `sim:fabric`): one simulated tenant behind six
    // dashboards - the workspace and capacity view, OneLake, monitoring, the
    // semantic model, governance and security, and CI/CD. Every path is a key
    // of that engine's `view()`; the fixture in `tools/labs-check/check.ts` is
    // dumped from it after `_fablabs.py` drives and grades all twenty labs.
    // The ShopFlow data platform (app 11's `sim:dataplat`). Its products have
    // interactive portals; the one read-only dashboard is the Lakehouse
    // Explorer, because a lake has no single vendor console to replicate.
    // Paths are into `view.lake` of that engine.
    dataplat: [
        {
            id: 'lake_tables', title: 'Lakehouse tables', kind: 'table', path: 'lake.tables',
            tool: 'lake_gui', empty: 'No Delta or Iceberg tables yet',
            columns: [col('name', 'Table', 'code'), col('format', 'Format', 'badge'),
                col('rows', 'Rows', 'number'), col('files', 'Files', 'number'),
                col('size_bytes', 'Size (bytes)', 'number'), col('version', 'Version', 'number'),
                col('partition_by', 'Partitioned by', 'list'), col('location', 'Location', 'code')],
        },
        {
            id: 'lake_files', title: 'Objects in s3://shopflow-lake', kind: 'table', path: 'lake.files',
            tool: 'lake_gui', empty: 'The bucket is empty',
            columns: [col('path', 'Path', 'code'), col('format', 'Format', 'badge'),
                col('compression', 'Compression', 'badge'), col('rows', 'Rows', 'number'),
                col('bytes', 'Bytes', 'number'), col('row_groups', 'Row groups', 'number')],
        },
        {
            id: 'lake_queries', title: 'Recent lake queries', kind: 'table', path: 'lake.queries',
            tool: 'lake_gui', empty: 'No queries yet',
            columns: [col('sql', 'Query', 'code'), col('rows', 'Rows', 'number'),
                col('files_scanned', 'Files scanned', 'number'),
                col('files_pruned', 'Files pruned', 'number')],
        },
    ],
    fabric: [
        { id: 'clock', title: 'Environment', kind: 'stats', path: 'clock', tool: 'fabric_workspace_gui' },
        {
            id: 'capacities', title: 'Capacities', kind: 'table', path: 'capacities',
            tool: 'fabric_workspace_gui',
            columns: [col('name', 'Name'), col('sku', 'SKU', 'badge'),
                col('state', 'State', 'badge'), col('utilization', 'Utilisation %', 'number'),
                col('carryforward_minutes', 'Carryforward (min)', 'number'),
                col('throttling', 'Throttling', 'badge'),
                col('surge_limit', 'Surge limit %', 'number'),
                col('monthly_usd', 'Monthly cost ($)', 'number')],
        },
        {
            id: 'workspaces', title: 'Workspaces', kind: 'table', path: 'workspaces',
            tool: 'fabric_workspace_gui', empty: 'No workspaces yet',
            columns: [col('name', 'Name'), col('capacity', 'Capacity'),
                col('items', 'Items', 'number'), col('identity', 'Workspace identity', 'badge'),
                col('git', 'Git'), col('pool', 'Spark pool'),
                col('native_engine', 'Native engine', 'badge')],
        },
        {
            id: 'workspace_roles', title: 'Workspace roles', kind: 'table', path: 'workspace_roles',
            tool: 'fabric_workspace_gui', empty: 'No role assignments',
            columns: [col('workspace', 'Workspace'), col('principal', 'Principal'),
                col('kind', 'Kind', 'badge'), col('role', 'Role', 'badge')],
        },
        {
            id: 'items', title: 'Items', kind: 'table', path: 'items',
            tool: 'fabric_workspace_gui', empty: 'No items yet',
            columns: [col('name', 'Name'), col('type', 'Type', 'badge'),
                col('workspace', 'Workspace'), col('label', 'Sensitivity label', 'badge'),
                col('endorsement', 'Endorsement', 'badge')],
        },
        {
            id: 'shares', title: 'Item permissions', kind: 'table', path: 'shares',
            tool: 'fabric_workspace_gui', empty: 'No items shared directly',
            columns: [col('item', 'Item'), col('type', 'Type', 'badge'),
                col('principal', 'Principal'), col('permissions', 'Permissions', 'code')],
        },
        {
            id: 'connections', title: 'Connections', kind: 'table', path: 'connections',
            tool: 'fabric_workspace_gui', empty: 'No connections',
            columns: [col('name', 'Name'), col('type', 'Type'),
                col('auth', 'Authentication', 'badge'), col('secret', 'Secret'),
                col('expires', 'Expires')],
        },

        {
            id: 'tables', title: 'Delta tables', kind: 'table', path: 'tables',
            tool: 'fabric_lake_gui', empty: 'No tables yet',
            columns: [col('label', 'Table', 'code'), col('rows', 'Rows', 'number'),
                col('files', 'Files', 'number'), col('version', 'Version', 'number'),
                col('vorder', 'V-Order', 'badge'), col('last_operation', 'Last operation'),
                col('retained_versions', 'Retained versions', 'number'),
                col('read_cost_ms', 'Scan cost (ms)', 'number')],
        },
        {
            id: 'files', title: 'Files', kind: 'table', path: 'files',
            tool: 'fabric_lake_gui', empty: 'No files landed',
            columns: [col('item', 'Lakehouse'), col('path', 'Path', 'code'),
                col('rows', 'Rows', 'number'), col('format', 'Format', 'badge'),
                col('written', 'Written')],
        },
        {
            id: 'shortcuts', title: 'Shortcuts', kind: 'table', path: 'shortcuts',
            tool: 'fabric_lake_gui', empty: 'No shortcuts',
            columns: [col('item', 'Lakehouse'), col('name', 'Name'),
                col('target', 'Target', 'code'), col('type', 'Type', 'badge')],
        },
        {
            id: 'notebooks', title: 'Notebooks', kind: 'table', path: 'notebooks',
            tool: 'fabric_lake_gui', empty: 'No notebooks',
            columns: [col('name', 'Name'), col('workspace', 'Workspace'),
                col('lakehouse', 'Default lakehouse'), col('cells', 'Cells', 'number'),
                col('lint_errors', 'Lint errors', 'number')],
        },

        {
            id: 'runs', title: 'Runs', kind: 'table', path: 'runs',
            tool: 'fabric_monitor_gui', empty: 'Nothing has run yet',
            columns: [col('id', 'Run', 'code'), col('item', 'Item'),
                col('type', 'Type', 'badge'), col('status', 'Status', 'badge'),
                col('trigger', 'Trigger'), col('start', 'Start'),
                col('duration_s', 'Duration (s)', 'number'), col('cu_s', 'CU (s)', 'number'),
                col('rerun_of', 'Rerun of', 'code'), col('error', 'Error')],
        },
        {
            id: 'activity_runs', title: 'Activity runs', kind: 'table', path: 'activity_runs',
            tool: 'fabric_monitor_gui', empty: 'No pipeline activities yet',
            columns: [col('run', 'Run', 'code'), col('pipeline', 'Pipeline'),
                col('activity', 'Activity'), col('type', 'Type', 'badge'),
                col('status', 'Status', 'badge'), col('attempts', 'Attempts', 'number'),
                col('error', 'Error')],
        },
        {
            id: 'pipelines', title: 'Pipelines', kind: 'table', path: 'pipelines',
            tool: 'fabric_monitor_gui', empty: 'No pipelines',
            columns: [col('name', 'Name'), col('activities', 'Activities', 'number'),
                col('types', 'Activity types'), col('retry_policy', 'Retry policy', 'badge'),
                col('connections', 'Connections'), col('last_status', 'Last status', 'badge'),
                col('scheduled', 'Scheduled', 'badge')],
        },
        {
            id: 'schedules', title: 'Schedules', kind: 'table', path: 'schedules',
            tool: 'fabric_monitor_gui', empty: 'Nothing is scheduled',
            columns: [col('item', 'Item'), col('type', 'Type', 'badge'),
                col('every', 'Every'), col('enabled', 'Enabled', 'badge'),
                col('last_status', 'Last status', 'badge')],
        },
        {
            id: 'alerts', title: 'Alert rules', kind: 'table', path: 'alerts',
            tool: 'fabric_monitor_gui', empty: 'No alert rules',
            columns: [col('name', 'Name'), col('item', 'Item'), col('on', 'On', 'badge'),
                col('channel', 'Channel', 'badge'), col('to', 'To')],
        },
        {
            id: 'notifications', title: 'Notifications sent', kind: 'table', path: 'notifications',
            tool: 'fabric_monitor_gui', empty: 'No notifications sent',
            columns: [col('at', 'At'), col('channel', 'Channel', 'badge'), col('to', 'To'),
                col('subject', 'Subject'), col('body', 'Message')],
        },
        {
            id: 'top_items', title: 'Top items by CU', kind: 'table', path: 'top_items',
            tool: 'fabric_monitor_gui', empty: 'No consumption recorded',
            columns: [col('item', 'Item'), col('kind', 'Kind', 'badge'),
                col('cu_s', 'CU (s)', 'number'), col('capacity', 'Capacity')],
        },
        {
            id: 'signals', title: 'Events', kind: 'table', path: 'signals',
            tool: 'fabric_monitor_gui', empty: 'No events',
            columns: [col('at', 'At'), col('level', 'Level', 'badge'),
                col('message', 'Message'), col('source', 'Source')],
        },

        {
            id: 'models', title: 'Semantic models', kind: 'table', path: 'models',
            tool: 'fabric_model_gui', empty: 'No semantic models',
            columns: [col('name', 'Name'), col('source', 'Source'),
                col('modes', 'Storage mode', 'badge'), col('tables', 'Tables', 'number'),
                col('measures', 'Measures', 'number'), col('relationships', 'Relationships', 'number'),
                col('roles', 'Roles', 'number'), col('date_table', 'Date table', 'badge'),
                col('bpa_findings', 'Analyzer findings', 'number')],
        },
        {
            id: 'measures', title: 'Measures', kind: 'table', path: 'measures',
            tool: 'fabric_model_gui', empty: 'No measures evaluated yet',
            columns: [col('name', 'Name'), col('table', 'Table'),
                col('value', 'Value', 'number'), col('expected', 'Independent check', 'number'),
                col('matches_reference', 'Matches', 'badge'), col('error', 'Error')],
        },
        {
            id: 'relationships', title: 'Relationships', kind: 'table', path: 'relationships',
            tool: 'fabric_model_gui', empty: 'No relationships',
            columns: [col('name', 'Name'), col('from', 'From', 'code'), col('to', 'To', 'code'),
                col('both', 'Both directions', 'badge'), col('active', 'Active', 'badge')],
        },
        {
            id: 'model_roles', title: 'Row-level security roles', kind: 'table', path: 'model_roles',
            tool: 'fabric_model_gui', empty: 'No roles',
            columns: [col('name', 'Role'), col('filters', 'Filters', 'code'),
                col('members', 'Members')],
        },
        {
            id: 'bpa', title: 'Best Practice Analyzer', kind: 'table', path: 'bpa',
            tool: 'fabric_model_gui', empty: 'No findings',
            columns: [col('severity', 'Severity', 'badge'), col('rule', 'Rule'),
                col('object', 'Object', 'code'), col('advice', 'Advice')],
        },
        {
            id: 'dax_queries', title: 'DAX queries', kind: 'table', path: 'dax_queries',
            tool: 'fabric_model_gui', empty: 'No queries yet',
            columns: [col('query', 'Query', 'code'), col('user', 'User'),
                col('rls', 'RLS applied', 'badge'), col('rows', 'Rows', 'number'),
                col('duration_ms', 'Duration (ms)', 'number'), col('modes', 'Storage', 'list'),
                col('fallback', 'Fallback', 'badge')],
        },

        { id: 'gdpr', title: 'Erasure check', kind: 'stats', path: 'gdpr', tool: 'fabric_gov_gui' },
        {
            id: 'dq_runs', title: 'Data quality runs', kind: 'table', path: 'dq_runs',
            tool: 'fabric_gov_gui', empty: 'No data quality runs yet',
            columns: [col('at', 'At'), col('table', 'Table', 'code'),
                col('rules', 'Rules', 'number'), col('failed_rules', 'Failed rules', 'number'),
                col('critical_failed', 'Critical failures', 'number'),
                col('quarantined', 'Quarantined', 'number')],
        },
        {
            id: 'dq_results', title: 'Rule results', kind: 'table', path: 'dq_results',
            tool: 'fabric_gov_gui', empty: 'No rule results',
            columns: [col('rule', 'Rule'), col('type', 'Type', 'badge'),
                col('severity', 'Severity', 'badge'), col('failed', 'Failed rows', 'number'),
                col('passed', 'Passed', 'badge')],
        },
        {
            id: 'classifications', title: 'Classifications', kind: 'table', path: 'classifications',
            tool: 'fabric_gov_gui', empty: 'Nothing scanned yet',
            columns: [col('item', 'Item'), col('table', 'Table'), col('column', 'Column', 'code'),
                col('classification', 'Classification', 'badge')],
        },
        {
            id: 'lineage', title: 'Lineage', kind: 'table', path: 'lineage',
            tool: 'fabric_gov_gui', empty: 'No lineage recorded',
            columns: [col('from', 'From', 'code'), col('to', 'To', 'code'), col('via', 'Via')],
        },
        {
            id: 'grants', title: 'T-SQL grants', kind: 'table', path: 'grants',
            tool: 'fabric_gov_gui', empty: 'No grants',
            columns: [col('kind', 'Kind', 'badge'), col('permission', 'Permission', 'badge'),
                col('object', 'Object', 'code'), col('principal', 'Principal')],
        },
        {
            id: 'masks', title: 'Dynamic data masks', kind: 'table', path: 'masks',
            tool: 'fabric_gov_gui', empty: 'No masked columns',
            columns: [col('table', 'Table', 'code'), col('column', 'Column', 'code'),
                col('function', 'Function', 'code')],
        },
        {
            id: 'rls_policies', title: 'Security policies', kind: 'table', path: 'rls_policies',
            tool: 'fabric_gov_gui', empty: 'No security policies',
            columns: [col('name', 'Name'), col('table', 'Table', 'code'),
                col('function', 'Predicate', 'code'), col('on', 'On', 'badge')],
        },
        {
            id: 'onelake_roles', title: 'OneLake data access roles', kind: 'table', path: 'onelake_roles',
            tool: 'fabric_gov_gui', empty: 'No OneLake roles',
            columns: [col('item', 'Lakehouse'), col('role', 'Role'),
                col('paths', 'Paths', 'code'), col('members', 'Members')],
        },
        {
            id: 'access_checks', title: 'Access checks', kind: 'table', path: 'access_checks',
            tool: 'fabric_gov_gui', empty: 'No access checks',
            columns: [col('user', 'User'), col('item', 'Lakehouse'),
                col('path', 'Path', 'code'), col('allowed', 'Allowed', 'badge')],
        },
        { id: 'ai_eval', title: 'AI evaluation', kind: 'stats', path: 'ai_eval', tool: 'fabric_gov_gui' },
        {
            id: 'audit', title: 'Audit log', kind: 'table', path: 'audit',
            tool: 'fabric_gov_gui', empty: 'No audit events',
            columns: [col('at', 'At'), col('user', 'User'), col('operation', 'Operation', 'badge'),
                col('target', 'Target'), col('detail', 'Detail')],
        },

        {
            id: 'git_branches', title: 'Branches', kind: 'table', path: 'git_branches',
            tool: 'fabric_cicd_gui', empty: 'Not connected to Git',
            columns: [col('repo', 'Repository', 'code'), col('branch', 'Branch', 'code'),
                col('files', 'Files', 'number'), col('commits', 'Commits', 'number'),
                col('last_commit', 'Last commit')],
        },
        {
            id: 'pull_requests', title: 'Pull requests', kind: 'table', path: 'pull_requests',
            tool: 'fabric_cicd_gui', empty: 'No pull requests',
            columns: [col('id', 'PR', 'number'), col('title', 'Title'), col('from', 'From', 'code'),
                col('to', 'To', 'code'), col('status', 'Status', 'badge'),
                col('approvals', 'Approvals', 'number'), col('checks_passed', 'Checks', 'badge')],
        },
        {
            id: 'deployments', title: 'Deployments', kind: 'table', path: 'deployments',
            tool: 'fabric_cicd_gui', empty: 'Nothing deployed yet',
            columns: [col('pipeline', 'Pipeline'), col('from', 'From'), col('to', 'To'),
                col('items', 'Items', 'number'), col('warnings', 'Warnings', 'number'),
                col('by', 'By')],
        },
        {
            id: 'deploy_pipelines', title: 'Deployment pipelines', kind: 'table', path: 'deploy_pipelines',
            tool: 'fabric_cicd_gui', empty: 'No deployment pipelines',
            columns: [col('name', 'Name'), col('stages', 'Stages', 'code'),
                col('rules', 'Rules', 'number')],
        },
        {
            id: 'test_runs', title: 'Release tests', kind: 'table', path: 'test_runs',
            tool: 'fabric_cicd_gui', empty: 'No test runs',
            columns: [col('workspace', 'Workspace'), col('tests', 'Tests', 'number'),
                col('passed', 'Passed', 'number'), col('at', 'At')],
        },
        {
            id: 'lint', title: 'Notebook reviews', kind: 'table', path: 'lint',
            tool: 'fabric_cicd_gui', empty: 'No notebooks reviewed',
            columns: [col('notebook', 'Notebook', 'code'), col('errors', 'Errors', 'number'),
                col('warnings', 'Warnings', 'number'), col('findings', 'Findings', 'number')],
        },
        {
            id: 'documents', title: 'Documents', kind: 'table', path: 'documents',
            tool: 'fabric_cicd_gui', empty: 'No documents reviewed',
            columns: [col('path', 'Path', 'code'), col('kind', 'Kind', 'badge'),
                col('ok', 'Complete', 'badge'), col('words', 'Words', 'number'),
                col('problems', 'Problems', 'list')],
        },
    ],
    // Site reliability (app 11's `sim:sre`): the ShopFront estate behind five
    // dashboards. Every path is a key of `utils/sims/sre/__init__.py`'s
    // `view()`; the fixture in `tools/labs-check/check.ts` is dumped from it.
    sre: [
        { id: 'overview', title: 'Service overview', kind: 'stats', path: 'overview', tool: 'sre_grafana' },
        {
            id: 'instances', title: 'Instances', kind: 'table', path: 'services',
            tool: 'sre_grafana',
            columns: [col('instance', 'Instance'), col('version', 'Version'),
                col('state', 'State', 'badge'), col('share_pct', 'Traffic %', 'number'),
                col('error_pct', 'Errors %', 'number'),
                col('latency_add_ms', 'Extra latency (ms)', 'number')],
        },
        {
            id: 'panels', title: 'Dashboard panels', kind: 'table', path: 'dashboards',
            tool: 'sre_grafana', empty: 'No dashboard imported yet',
            columns: [col('dashboard', 'Dashboard'), col('title', 'Panel'),
                col('value', 'Value'), col('expr', 'Query', 'code')],
        },
        {
            id: 'queries', title: 'Your PromQL queries', kind: 'table', path: 'queries',
            tool: 'sre_grafana', empty: 'No queries yet',
            columns: [col('expr', 'Query', 'code'), col('ok', 'OK', 'badge'),
                col('rows', 'Series', 'number')],
        },
        {
            id: 'alerts', title: 'Alerts', kind: 'table', path: 'alerts',
            tool: 'sre_alerts', empty: 'No alerts pending or firing',
            columns: [col('name', 'Alert'), col('severity', 'Severity', 'badge'),
                col('state', 'State', 'badge'), col('since', 'Since'),
                col('summary', 'Summary'), col('silenced', 'Silenced', 'badge')],
        },
        {
            id: 'rules', title: 'Rules', kind: 'table', path: 'rules',
            tool: 'sre_alerts', empty: 'No rules loaded yet',
            columns: [col('group', 'Group'), col('name', 'Name'), col('type', 'Type', 'badge'),
                col('for', 'For'), col('severity', 'Severity', 'badge'),
                col('health', 'Health', 'badge'), col('expr', 'Expression', 'code')],
        },
        {
            id: 'silences', title: 'Silences', kind: 'table', path: 'silences',
            tool: 'sre_alerts', empty: 'No silences',
            columns: [col('id', 'Id', 'code'), col('matchers', 'Matchers', 'code'),
                col('comment', 'Comment'), col('active', 'Active', 'badge')],
        },
        {
            id: 'notifications', title: 'Notifications', kind: 'table', path: 'notifications',
            tool: 'sre_alerts', empty: 'Nothing has been sent',
            columns: [col('time', 'Time'), col('alert', 'Alert'),
                col('severity', 'Severity', 'badge'), col('receiver', 'Receiver', 'badge'),
                col('summary', 'Summary')],
        },
        {
            id: 'slos', title: 'Service level objectives', kind: 'table', path: 'slos',
            tool: 'sre_slo', empty: 'No SLO applied yet',
            columns: [col('service', 'Service'), col('name', 'SLO'),
                col('objective', 'Objective %', 'number'), col('window', 'Window'),
                col('sli_pct', 'SLI %', 'number'), col('budget_minutes', 'Budget (min)', 'number'),
                col('consumed_pct', 'Spent %', 'number'), col('remaining_pct', 'Remaining %', 'number'),
                col('burn_1h', 'Burn 1h', 'number'), col('burn_6h', 'Burn 6h', 'number'),
                col('status', 'Status', 'badge')],
        },
        {
            id: 'pages', title: 'Pages', kind: 'table', path: 'pages',
            tool: 'sre_incidents', empty: 'No pages',
            columns: [col('id', 'Page', 'code'), col('alert', 'Alert'), col('to', 'To'),
                col('status', 'Status', 'badge'), col('created', 'At'),
                col('ack_seconds', 'Ack after (s)', 'number')],
        },
        {
            id: 'incidents', title: 'Incidents', kind: 'table', path: 'incidents',
            tool: 'sre_incidents', empty: 'No incidents',
            columns: [col('id', 'Incident', 'code'), col('severity', 'Severity', 'badge'),
                col('status', 'Status', 'badge'), col('title', 'Title'),
                col('commander', 'Commander'), col('statuspage_updates', 'Status page', 'number'),
                col('ttm_min', 'Time to mitigate (min)', 'number'),
                col('review', 'Postmortem', 'badge')],
        },
        {
            id: 'timeline', title: 'Incident timeline', kind: 'log', path: 'timeline',
            tool: 'sre_incidents', empty: 'Nothing has happened yet',
        },
        {
            id: 'deploys', title: 'Deploys', kind: 'table', path: 'deploys',
            tool: 'sre_incidents',
            columns: [col('time', 'Time'), col('version', 'Version'),
                col('strategy', 'Strategy'), col('status', 'Status', 'badge'),
                col('note', 'Note')],
        },
        { id: 'rollout', title: 'Canary', kind: 'stats', path: 'rollout', tool: 'sre_incidents' },
        {
            id: 'experiments', title: 'Chaos experiments', kind: 'table', path: 'experiments',
            tool: 'sre_incidents', empty: 'No experiments yet',
            columns: [col('id', 'Id', 'code'), col('experiment', 'Experiment'),
                col('target', 'Target'), col('result', 'Result', 'badge'),
                col('error_pct', 'Errors %', 'number')],
        },
        {
            id: 'loadtests', title: 'Load tests', kind: 'table', path: 'loadtests',
            tool: 'sre_incidents', empty: 'No load tests yet',
            columns: [col('id', 'Id', 'code'), col('rps', 'Req/s', 'number'),
                col('replicas', 'Replicas', 'number'), col('util_pct', 'Utilisation %', 'number'),
                col('p99_ms', 'p99 (ms)', 'number'), col('error_pct', 'Errors %', 'number')],
        },
        {
            id: 'toil', title: 'Toil', kind: 'table', path: 'toil',
            tool: 'sre_incidents', empty: 'No toil logged yet',
            columns: [col('task', 'Task'), col('minutes', 'Minutes', 'number'),
                col('per_week', 'Per week', 'number'), col('hours_week', 'Hours / week', 'number'),
                col('automatable', 'Automatable', 'badge')],
        },
        {
            id: 'hosts', title: 'Hosts', kind: 'table', path: 'hosts',
            tool: 'sre_fleet',
            columns: [col('host', 'Host'), col('role', 'Role'), col('ip', 'IP', 'code'),
                col('status', 'Status', 'badge'), col('failed_units', 'Failed units', 'list'),
                col('issues', 'Issues', 'list'), col('disk_pct', 'Disk %', 'number'),
                col('mem_pct', 'Memory %', 'number'), col('version', 'Version')],
        },
        { id: 'health', title: 'Health checks', kind: 'stats', path: 'health', tool: 'sre_fleet' },
        {
            id: 'units', title: 'systemd units', kind: 'table', path: 'units',
            tool: 'sre_fleet',
            columns: [col('host', 'Host'), col('unit', 'Unit', 'code'),
                col('state', 'State', 'badge'), col('since', 'Since')],
        },
        {
            id: 'actions', title: 'Your actions on the hosts', kind: 'log', path: 'actions',
            tool: 'sre_fleet', empty: 'Nothing done on a host yet',
        },
    ],
};

/**
 * The panels to draw for a lab, given the tools it actually lists.
 *
 * Filtered by tool rather than by family, which is the point: a Big Data lab
 * that gives a student the HDFS shell and the NameNode UI but not Ambari gets
 * three panels and not ten. A lab that lists a GUI this build has no spec for
 * gets nothing for it - visibly thinner, never broken.
 */
export function panelsFor(family: string, tools: string[]): GuiPanel[] {
    const available = new Set(tools || []);
    return (GUI_PANELS[family] || []).filter(
        panel => !panel.tool || available.has(panel.tool));
}

/** Every panel title is a catalogue key, so `check:i18n` can prove coverage. */
export const PANEL_TITLE_KEYS = Object.values(GUI_PANELS)
    .flat()
    .map(panel => panel.title)
    .filter((title, index, all) => all.indexOf(title) === index);

/**
 * A dotted path into a view payload, tolerating everything a missing service
 * field can be.
 *
 * Returns `[]` for a path that is absent rather than throwing, because the lab
 * service deploys separately from this bundle: a replica a release behind simply
 * has no `spark.jobs` yet, and a panel that renders empty is a page while a
 * panel that throws is a blank screen.
 */
export function pick(payload: unknown, path: string): unknown {
    let current: unknown = payload;
    for (const part of String(path || '').split('.').filter(Boolean)) {
        if (current === null || current === undefined) return undefined;
        if (Array.isArray(current)) {
            const collected: unknown[] = [];
            for (const row of current) {
                const value = (row as Record<string, unknown>)?.[part];
                if (Array.isArray(value)) collected.push(...value);
                else if (value !== undefined) collected.push(value);
            }
            current = collected;
            continue;
        }
        if (typeof current !== 'object') return undefined;
        current = (current as Record<string, unknown>)[part];
    }
    return current;
}

export function rowsAt(payload: unknown, path: string): Array<Record<string, unknown>> {
    const value = pick(payload, path);
    if (Array.isArray(value)) {
        return value.filter(row => row && typeof row === 'object') as Array<Record<string, unknown>>;
    }
    if (value && typeof value === 'object') {
        // An object where a table was expected is rendered as name/value rows,
        // which is what `terraform.outputs` and `hive.databases` need.
        return Object.entries(value as Record<string, unknown>)
            .filter(([, item]) => typeof item !== 'object' || item === null)
            .map(([name, item]) => ({ name, value: item }));
    }
    return [];
}

export function statsAt(payload: unknown, path: string): Array<[string, unknown]> {
    const value = pick(payload, path);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    return Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item === null || typeof item !== 'object')
        .map(([key, item]) => [key, item] as [string, unknown]);
}

/** `used_percent` -> `Used percent`. Backend keys are snake_case. */
export function humanKey(key: string): string {
    const text = String(key || '').replace(/_/g, ' ').trim();
    return text ? text[0].toUpperCase() + text.slice(1) : '';
}

/* ─────────────────── the web playground ─────────────────── */

/**
 * One HTML document from the three panes.
 *
 * **The result is rendered in a sandboxed iframe and nowhere else.** That is not
 * a limitation of this platform, it is the correct architecture: the browser is
 * this language's runtime and already has a sandbox designed for exactly it,
 * while running a student's JavaScript server-side would be arbitrary code on a
 * replica holding the platform's data.
 *
 * Two things in here are load-bearing:
 *
 * **The console shim comes first.** A student's `console.log` has to reach the
 * parent page or the Console pane is always empty, and the shim has to be
 * installed before their code runs. It posts a message rather than touching
 * `window.parent` directly, because the frame is sandboxed without
 * `allow-same-origin` and a cross-origin property access would throw.
 *
 * **An uncaught error is reported, not swallowed.** Without the `onerror`
 * handler a syntax error in the student's script produces a blank pane and no
 * explanation, which reads as the tool being broken.
 */
/**
 * Put the console shim, the CSS pane and the JS pane into a FULL document the
 * student wrote, without rewrapping it - rewrapping would silently change the
 * thing they are learning to write.
 *
 * WHATEVER SHAPE IT IS IN. The first version replaced `</body>` and nothing
 * else, so a document with no closing body tag - which is every document while
 * it is being typed, and plenty that are finished, since the tag is optional -
 * never received the CSS or the JS pane at all. That was "I add a style and the
 * output does not change". Each piece now has a chain of places it can go:
 *
 *   shim   after `<head …>`, else in a new `<head>` after `<html …>`
 *   style  before `</head>`, else straight after the shim, so the pane's CSS
 *          comes after (and so wins over) any `<style>` the student wrote
 *   script before the LAST `</body>`, else before `</html>`, else at the end
 *
 * By INDEX, never `String.replace` with a string: a replacement string
 * interprets `$&`, `$'` and `` $` ``, and student JavaScript is exactly where
 * those appear (`'$' + price`, jQuery, template literals).
 */
function injectIntoDocument(body: string, shim: string, style: string,
                            script: string): string {
    const insertAt = (text: string, index: number, piece: string) =>
        text.slice(0, index) + piece + text.slice(index);
    let doc = body;

    const head = /<head(\s[^>]*)?>/i.exec(doc);
    let afterShim: number;
    if (head) {
        afterShim = head.index + head[0].length;
        doc = insertAt(doc, afterShim, shim);
        afterShim += shim.length;
    } else {
        const root = /<html(\s[^>]*)?>/i.exec(doc);
        const at = root ? root.index + root[0].length : 0;
        const block = `<head>${shim}`;
        doc = insertAt(doc, at, `${block}</head>`);
        afterShim = at + block.length;
    }

    const headClose = doc.toLowerCase().indexOf('</head>');
    doc = insertAt(doc, headClose >= 0 ? headClose : afterShim, style);

    const lower = doc.toLowerCase();
    const bodyClose = lower.lastIndexOf('</body>');
    const htmlClose = lower.lastIndexOf('</html>');
    const at = bodyClose >= 0 ? bodyClose : htmlClose >= 0 ? htmlClose : doc.length;
    return insertAt(doc, at, script);
}

export function buildPreview(html: string, css: string, js: string): string {
    const shim = `
<script>
(function () {
  var send = function (level, args) {
    try {
      parent.postMessage({ sfsLab: true, level: level, text: Array.prototype.map
        .call(args, function (value) {
          try {
            return typeof value === 'string' ? value : JSON.stringify(value);
          } catch (error) { return String(value); }
        }).join(' ') }, '*');
    } catch (error) { /* the parent went away */ }
  };
  ['log', 'info', 'warn', 'error', 'debug'].forEach(function (level) {
    var original = console[level];
    console[level] = function () {
      send(level, arguments);
      if (original) { try { original.apply(console, arguments); } catch (e) {} }
    };
  });
  window.onerror = function (message, source, line) {
    send('error', [message + ' (line ' + line + ')']);
    return false;
  };
  window.addEventListener('unhandledrejection', function (event) {
    send('error', ['Unhandled promise rejection: ' + event.reason]);
  });
}());
<\/script>`;
    const body = String(html || '');
    const style = `<style>\n${String(css || '')}\n</style>`;
    const script = `<script>\n${String(js || '')}\n<\/script>`;
    if (/<html[\s>]/i.test(body)) {
        return injectIntoDocument(body, shim, style, script);
    }
    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${shim}
${style}
</head>
<body>
${body}
${script}
</body>
</html>`;
}

/* ─────────────────── the AI tutor's prompt ─────────────────── */

/**
 * The question the "Ask the tutor" button fills in.
 *
 * **The button used to send a sentence built at the call site and it filled
 * nothing in**, so a student who pressed it either got an answer to a question
 * they had not read or — because the ref it went through was an array, not the
 * component — nothing at all. Both halves are fixed: the box is FILLED and left
 * for the student to read and send, and the sentence is built here where
 * `npm run check:labs` can drive it.

 * Filled rather than sent, deliberately. A tutor question is the one place in
 * this workbench where the student is about to spend somebody's model quota on
 * a sentence they did not write, and a question they can see is a question they
 * can correct — which is usually all the nudge they needed. It is also the only
 * way to add "I have already tried X" before asking.
 *
 * Five things go into it, and each is there because the answer is worse without
 * it:
 *
 * - **the lab and the track**, so the model does not answer about Docker when
 *   the task is Terraform;
 * - **which task, out of how many**, which is what tells a model whether this is
 *   a first step or the last one;
 * - **the lab's own wording** — the title AND the detail, because the detail is
 *   where the actual requirement is (`local.full_name = ...`) and the title is
 *   only a label;
 * - **what the checker just said**, which is the single most useful line
 *   available: "main.tf does not contain it yet" turns a general question about
 *   locals into a specific one about this file;
 * - **an explicit request for a NUDGE.** Without it the model writes the answer
 *   out in full, the student pastes it, the task goes green and they have
 *   learned nothing. That sentence is the whole difference between a tutor and
 *   a solution key.
 *
 * The hint is deliberately NOT included. It is already one click away behind the
 * Hint button, and putting it in the prompt asks the model to paraphrase
 * something the student can simply read.
 */
/**
 * A fragment as a sentence.
 *
 * The lab's own detail and the checker's note are both written as fragments -
 * "nothing at images.repository", "`docker pull nginx`. Then `docker images`" -
 * and joining them with a space produced "nothing at images.repository What
 * should I look at next?", which reads as one run-on sentence and is exactly
 * the kind of thing a model resolves by ignoring the second half.
 */
function sentence(text: string): string {
    const trimmed = String(text || '').trim();
    if (!trimmed) return '';
    return /[.!?:;]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

export function taskQuestion(lab: Lab | null, task: LabTask,
                             position = 0, total = 0, focus = ''): string {
    const parts: string[] = [];
    const where = [lab?.title, lab?.track].filter(Boolean).join(' — ');
    const which = position > 0 && total > 0 ? `task ${position} of ${total}` : 'a task';
    parts.push(where
        ? `I am working through the "${where}" lab, on ${which}: "${task.title}".`
        : `I am stuck on ${which}: "${task.title}".`);
    const plan = task.instructions;
    if (plan?.goal) parts.push(`The goal: ${sentence(plan.goal)}`);
    else if (task.detail) parts.push(`The lab asks: ${sentence(task.detail)}`);
    if (plan?.done_when) parts.push(`It counts as done when: ${sentence(plan.done_when)}`);
    if (task.status === 'passed') {
        parts.push('It is already marked as done, and I want to understand why '
            + 'it works rather than just move on.');
    } else if (task.status === 'unavailable') {
        parts.push('The lab says it cannot check this one here, so I cannot tell '
            + 'whether what I have done is right.');
    } else {
        parts.push('It is still to do.');
        if (task.note) parts.push(`The check says: ${sentence(task.note)}`);
        if (task.manual) {
            parts.push('I have to mark this one myself, so nothing will tell me '
                + 'whether I have got it right.');
        }
    }
    if (focus) {
        parts.push(sentence(focus));
    } else {
        parts.push('What should I look at next? Give me one nudge rather than the '
            + 'answer, and tell me why it works.');
    }
    return parts.join(' ');
}

/**
 * The system message for a lab's AI tutor.
 *
 * **It says which tools are simulated, by name.** Without that the model
 * confidently suggests `docker stats --no-stream --format` options this engine
 * does not implement and `terraform import`, and the student is told to run
 * something that cannot work - which is worse than no tutor, because they will
 * blame themselves. The backend's `context` block carries the live environment;
 * this is the standing instruction around it.
 */
/** One portal's real screens, as the tutor is allowed to describe them. */
export interface TutorScreens {
    product: string;
    nav: string[];
    recipes: { title: string; steps: { screen: string; target: string; action: string }[] }[];
}

export function tutorPrompt(lab: Lab | null, context: string,
                            screens: Record<string, TutorScreens> = {}): string {
    const tools = (lab?.tool_detail || []);
    const simulated = tools.filter(tool => tool.simulated);
    const real = tools.filter(tool => !tool.simulated);
    const lines = [
        'You are the lab instructor inside Self Study Labs - a browser workbench '
        + 'where a student practises by doing.',
        '',
        'How to answer:',
        '- Be concrete about THIS lab and THIS environment. Use the state below '
        + 'by name: the container, the pod, the bucket, the table.',
        '- Teach the WHY. "Run docker network create" is useless; "containers on '
        + 'the default bridge have no DNS, so the name does not resolve" is '
        + 'teaching.',
        '- Give the exact command in a fenced code block when a command is the '
        + 'answer.',
        '- Short direct answer first, then the reasoning, then the command.',
        '- If their environment is already wrong in a way that matters, say so.',
        '- Never invent a flag or a resource type the tools below do not have.',
        // A tutor that "knows" the answer teaches nothing and is usually wrong:
        // it once told a student the spray compromised an account that never
        // appears in the data, and showed result rows nobody could reproduce.
        '- You CANNOT see the lab data. Never state a value that is in the data '
        + '(an account, an IP, a host, a count, a time, a domain) and never show '
        + 'example result rows or a made-up output table. Give the query or the '
        + 'clicks that SHOW it, say which column to read, and let the student '
        + 'read the value themselves.',
        '- Use only tables, columns, indexes and fields that the brief, the task, '
        + 'the context below or an earlier result name. If unsure a column exists, '
        + 'tell the student to run `<Table> | take 5` (or `getschema`) first.',
        '- Every query you give must run exactly as written in this lab: one '
        + 'statement per `let`, ending with `;`, then the query.',
        '- GUI answers: name ONLY the screens, menus, tabs and buttons listed under '
        + '"PORTAL SCREENS" below, spelled exactly as listed. If what the student '
        + 'asks for has no screen there, say so and give the query or console '
        + 'command instead. Never invent a page (there is no page you have not '
        + 'been told about).',
        '',
        // THE SHAPE, said outright. The workspace renders exactly these
        // constructs - a numbered list as step cards, a fence as a code card
        // with a Copy button, `>` as a tip - and nothing else, so an answer in
        // this shape is one a student can follow and paste from.
        'How to format the answer (it is rendered for the student):',
        '- Open with one or two plain sentences that answer the question.',
        '- When there is something to DO, give it as a numbered list under a '
        + '"## Steps" heading: one action per step, in the order to do them.',
        '- Put every command, file or snippet in its OWN fenced code block with '
        + 'a language tag (```bash, ```yaml, ```hcl, ```python, ```sql), placed '
        + 'directly after the step that uses it. One command per block when they '
        + 'are run one at a time. Never put prose or a prompt like "$ " inside a '
        + 'code block - the student copies it as is.',
        '- Use `inline code` for names: files, resources, flags, commands.',
        '- Add "## Why" for the reasoning and, when useful, "## Check" with how '
        + 'to confirm it worked. Put one warning or tip in a line starting "> ".',
        '- No tables, no HTML, no emoji. Keep it short enough to read in a minute.',
    ];
    if (simulated.length) {
        lines.push('');
        lines.push('SIMULATED tools in this lab. The command grammar is real and '
            + 'the object model is real; there is no daemon, no kernel and no '
            + 'network behind them. Do not suggest anything that needs one:');
        for (const tool of simulated) {
            lines.push(`- ${tool.label}: ${tool.fidelity || tool.summary}`);
        }
    }
    if (real.length) {
        lines.push('');
        lines.push('REAL tools in this lab:');
        for (const tool of real) {
            lines.push(`- ${tool.label}: ${tool.fidelity || tool.summary}`);
        }
    }
    const portals = Object.values(screens);
    if (portals.length) {
        lines.push('');
        lines.push('PORTAL SCREENS (the only GUI that exists in this lab; each '
            + 'walkthrough is "screen > control" in the order a student clicks):');
        let budget = 5000;
        for (const portal of portals) {
            const head = `${portal.product} - navigation: ${portal.nav.join(' | ')}`;
            lines.push(head);
            budget -= head.length;
            for (const recipe of portal.recipes) {
                if (budget <= 0) break;
                const path = recipe.steps.map(step => `${step.screen} > ${step.target}`).join(' -> ');
                const row = `  - ${recipe.title}: ${path}`;
                lines.push(row);
                budget -= row.length;
            }
        }
    } else {
        lines.push('');
        lines.push('PORTAL SCREENS: none in this lab - answer with the console, '
            + 'query, file or web tools only; do not describe a GUI.');
    }
    if (lab?.brief) {
        lines.push('');
        lines.push('THE LAB BRIEF');
        lines.push(lab.brief.slice(0, 6000));
    }
    if (context) {
        lines.push('');
        lines.push(context.slice(0, 9000));
    }
    return lines.join('\n');
}


/**
 * The portal tools a task can be done in, in the lab's own tool order.
 *
 * Only ids the lab actually has: `gui` comes from the grader and the tools from
 * the catalogue, and a replica a release apart on either side must produce
 * "no GUI route" rather than a button that opens nothing.
 */
export function guiToolsFor(task: Pick<LabTask, 'gui'>, tools: LabTool[]): LabTool[] {
    const wanted = new Set((task.gui || []).map(String));
    return tools.filter(tool => tool.kind === 'portal' && wanted.has(tool.id));
}

/** Every portal in a lab - the "you can use the GUI" callout in the brief. */
export function portalTools(tools: LabTool[]): LabTool[] {
    return tools.filter(tool => tool.kind === 'portal');
}

/* ─────────────────── a verified task stays verified ─────────────────── */

/**
 * The grade with every task the student has ALREADY been credited for kept as
 * done.
 *
 * App 11 does this itself now (`tasks_verified` in the environment, unioned
 * with the replicated progress record). It is done here as well for the reason
 * the self-marked set is: a deploy is per replica, so for a while a grade can
 * come back from a replica that still reads only the CURRENT state - and that
 * is exactly the reported fault, task 2 turning back to "to do" the moment task
 * 3 went green. Whichever end answers, the tick a student has seen stays.
 *
 * `earlier` is the previous grade in this tab and `recorded` the progress
 * record's `tasks_done`. Only ids present in `next` are touched, so a task an
 * operator deleted from the lab does not come back as a phantom row, and the
 * totals are recomputed from the rows rather than adjusted, so they cannot
 * disagree with what is drawn.
 */
export function keepVerified(
    next: LabGrade,
    earlier: LabGrade | null = null,
    recorded: string[] = [],
): LabGrade {
    const kept = new Set<string>(recorded.map(String));
    for (const task of earlier?.tasks || []) {
        if (task.status === 'passed') kept.add(task.id);
    }
    if (!kept.size || !next?.tasks?.length) return next;
    let changed = false;
    const tasks = next.tasks.map(task => {
        if (task.status === 'passed' || !kept.has(task.id)) return task;
        changed = true;
        return { ...task, status: 'passed' as TaskStatus, kept: true,
                 note: 'verified earlier - it stays done' };
    });
    if (!changed) return next;
    const done = tasks.filter(task => task.status === 'passed').length;
    const earned = tasks.reduce((sum, task) =>
        sum + (task.status === 'passed' ? Number(task.points) || 0 : 0), 0);
    const possible = next.possible
        || tasks.reduce((sum, task) => sum + (Number(task.points) || 0), 0) || 1;
    const total = tasks.length;
    return {
        ...next,
        tasks,
        done,
        earned,
        percent: Math.round((100 * earned) / possible),
        status: total && done === total ? 'completed'
            : (done ? 'in_progress' : next.status),
        unavailable: tasks.filter(task => task.status === 'unavailable').map(task => task.id),
    };
}

/* ─────────────────── the task's information window ─────────────────── */

/** One line of the guide: a catalogue key, its parameters, and any literals. */
export interface GuideLine {
    key: string;
    params?: Record<string, string | number>;
    /** Commands, paths or table names, shown as code and never translated. */
    code?: string[];
}

export interface GuideView {
    where: LabTool[];
    steps: GuideLine[];
    checks: string[];
    tips: GuideLine[];
    mistakes: GuideLine[];
    commands: string[];
    hintCommands: string[];
    /** The task is green only because it was verified before. */
    kept: boolean;
    /** The task was already true at the start and has not been done yet. */
    baseline: boolean;
}

const G = {
    read: 'Read the requirement under the task title - that line says exactly what has to be true.',
    open: 'Open {v0} (the buttons under "Where to work" take you there).',
    all: 'Every part listed under "How it is checked" must be true at the same time.',
    any: 'Any one of the routes listed under "How it is checked" is enough.',
    fileCreate: 'Create the file with the Files tool (New File), or from the terminal - the path must match exactly:',
    fileEdit: 'Open the file and add what the task asks for. The checker reads the file itself:',
    fileSave: 'Save the file (the Save button, or Ctrl+S). Unsaved edits are not checked.',
    web: 'In the web playground, edit the {v0} part.',
    webRun: 'Press Run to see the result in the preview, then make sure it is saved.',
    sql: 'Write the query in the SQL editor. It works with these tables:',
    sqlNoTable: 'Write the query in the SQL editor.',
    sqlRun: 'Run it and read the result - check that it answers the question the task asks.',
    state: 'Use the console to change the {v0} environment the way the task describes.',
    stateCommands: 'From the task - the commands to type and the names to use. Type them yourself so you see what each one does:',
    stateVerify: 'Confirm the change with a command that lists or shows the current state before you check.',
    negative: 'This task asks for something to be gone or fixed - so the earlier steps must have created it first. Then remove or resolve it.',
    commandOk: 'Run the command in the console and make sure it finishes without an error.',
    commandRan: 'Run the command in the console. The checker looks for it in your command history.',
    refusal: 'Run it exactly as the brief has it. This task is about seeing it refused - read the error message, that is the lesson.',
    manual: 'Do the step, then press "I have done this". This lab cannot inspect it for you.',
    check: 'Press "Check my work". A task that has been verified stays done, even if a later task changes the environment.',
    tipCase: 'File names and paths are case-sensitive: {v0} is not the same as a differently capitalised name.',
    tipTool: 'Work in the tool this task names - a command typed into a different tool is not seen by this check.',
    tipTutor: 'Stuck? "Ask the tutor" writes a question about this task for you. It gives a nudge, not the answer.',
    tipReset: 'If the environment gets into a mess, "Reset environment" starts it again. Tasks you have completed stay completed.',
    tipBaseline: 'This was already true when you started, so it does not count yet. Do the step yourself - edit the file or run the command - and it will.',
    tipKept: 'Already verified. The environment has moved on since, which is fine - this task stays done.',
    mFileSave: 'Editing the file but not saving it.',
    mFilePlace: 'Creating the file in the wrong folder, or with a different name.',
    mCommand: 'A typo in the command - read the output, an error means nothing changed.',
    mWrongTool: 'Running the command in a different console from the one this task uses.',
    mSql: 'Querying the wrong table, or leaving out the JOIN, WHERE or GROUP BY the task asks for.',
    mWeb: 'Typing in the wrong part (HTML, CSS or JS) of the playground.',
    mNegative: 'Trying to remove something before the earlier steps have created it.',
} as const;

/** Every sentence `guideFor` can produce, so `check:i18n` sees them all. */
export const GUIDE_KEYS: string[] = Object.values(G);

function joinOr(items: string[]): string {
    return items.filter(Boolean).join(', ');
}

/**
 * The step-by-step guide for one task, composed from the grader's structure.
 *
 * Plain and total: a task from a replica a release behind has no `guide`, and
 * it still gets a useful window - the requirement, the tools, Check my work and
 * the tips - rather than an empty one.
 */
export function guideFor(task: LabTask, tools: LabTool[] = []): GuideView {
    const guide = task.guide;
    const byId = new Map(tools.map(tool => [tool.id, tool]));
    const where = (guide?.where || [])
        .map(id => byId.get(id))
        .filter((tool): tool is LabTool => Boolean(tool));
    const kinds = new Set(guide?.kinds || (task.manual ? ['manual'] : []));
    const steps: GuideLine[] = [];
    const tips: GuideLine[] = [];
    const mistakes: GuideLine[] = [];
    const files = guide?.files || [];
    const commands = guide?.commands || [];

    if (task.detail) steps.push({ key: G.read });
    if (where.length) steps.push({ key: G.open, params: { v0: joinOr(where.map(tool => tool.label)) } });
    if (guide?.combine === 'all' && (guide.steps || []).length > 1) steps.push({ key: G.all });
    if (guide?.combine === 'any') steps.push({ key: G.any });

    if (kinds.has('file_exists') && !kinds.has('file_contains')) {
        steps.push({ key: G.fileCreate, code: files });
        mistakes.push({ key: G.mFilePlace });
    }
    if (kinds.has('file_contains')) {
        steps.push({ key: G.fileEdit, code: files });
        steps.push({ key: G.fileSave });
        mistakes.push({ key: G.mFileSave }, { key: G.mFilePlace });
    }
    if (files.length) tips.push({ key: G.tipCase, params: { v0: files[0] } });
    if (kinds.has('web_contains')) {
        steps.push({ key: G.web, params: { v0: joinOr((guide?.parts || ['html']).map(p => p.toUpperCase())) } });
        steps.push({ key: G.webRun });
        mistakes.push({ key: G.mWeb });
    }
    if (kinds.has('sql_result')) {
        const tables = guide?.tables || [];
        steps.push(tables.length ? { key: G.sql, code: tables } : { key: G.sqlNoTable });
        steps.push({ key: G.sqlRun });
        mistakes.push({ key: G.mSql });
    }
    if (kinds.has('state')) {
        steps.push({ key: G.state, params: { v0: joinOr(guide?.families || []) || '-' } });
        if (commands.length) steps.push({ key: G.stateCommands, code: commands });
        if (guide?.negative) {
            steps.push({ key: G.negative });
            mistakes.push({ key: G.mNegative });
        }
        steps.push({ key: G.stateVerify });
    }
    if (kinds.has('command_refused')) steps.push({ key: G.refusal });
    else if (kinds.has('command_ok')) steps.push({ key: G.commandOk });
    else if (kinds.has('command_ran')) steps.push({ key: G.commandRan });
    if ((kinds.has('command_ok') || kinds.has('command_ran') || kinds.has('command_refused'))
        && commands.length && !kinds.has('state')) {
        steps.push({ key: G.stateCommands, code: commands });
    }
    if (kinds.has('state') || kinds.has('command_ok') || kinds.has('command_ran')) {
        mistakes.push({ key: G.mCommand }, { key: G.mWrongTool });
        tips.push({ key: G.tipTool });
    }
    if (kinds.has('manual')) steps.push({ key: G.manual });
    else steps.push({ key: G.check });

    const baseline = task.status === 'pending' && /^already true/i.test(task.note || '');
    if (baseline) tips.unshift({ key: G.tipBaseline });
    if (task.kept) tips.unshift({ key: G.tipKept });
    tips.push({ key: G.tipTutor }, { key: G.tipReset });

    const seen = new Set<string>();
    const unique = (lines: GuideLine[]) => lines.filter(line => {
        const id = line.key + JSON.stringify(line.params || {}) + (line.code || []).join('|');
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
    });
    return {
        where,
        steps: unique(steps),
        checks: (guide?.steps || []).filter(Boolean),
        tips: unique(tips),
        mistakes: unique(mistakes),
        commands,
        hintCommands: guide?.hint_commands || [],
        kept: Boolean(task.kept),
        baseline,
    };
}
