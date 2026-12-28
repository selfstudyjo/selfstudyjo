/**
 * WHICH PRODUCT a text is about, and where a listing belongs. `toolFor(text)` names the
 * product and the self-study PLAYGROUND that runs it (`/playground/play-*`), so the player
 * can offer "Try it in the playground" afterwards. The drawings live in slides.ts and
 * codeStage.ts. Plain module.
 */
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
