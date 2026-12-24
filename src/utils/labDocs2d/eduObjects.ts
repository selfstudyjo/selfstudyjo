/**
 * THE TEACHING OBJECTS: over 500 named things an explanation on this platform can
 * show - a Kubernetes pod, an S3 bucket, a Terraform state file, a Jenkins pipeline,
 * a router, a SQL table, a CPU, a phishing email, an LLM - each drawn as a
 * recognisable base shape (a server rack, a database cylinder, a container, a
 * cloud, a laptop...) in its own colour with a short badge, so two objects of the
 * same shape are never confused ("S3" on an orange bucket, "EC2" on an orange rack).
 *
 * Plain module, like explainers.ts: no Vue and no DOM beyond the canvas context
 * handed to `drawObject`, so `check:labdocs` can count and match in node.
 *
 * The catalogue is a set of compact tables (one per subject), parsed once:
 *   "Name|shape|badge|colour|extra keywords"
 * Matching (`findObjects`) scores every object's name and keywords against the
 * text being explained, whole words only, so "pod" never matches "podcast".
 */
import { Gfx, withAlpha, shade, fit } from './explainers';

export type Shape =
    | 'server' | 'database' | 'cloud' | 'container' | 'laptop' | 'person' | 'gear' | 'lock' | 'shield' | 'key'
    | 'router' | 'folder' | 'doc' | 'envelope' | 'network' | 'car'
    | 'phone' | 'chip' | 'bucket' | 'queue' | 'chart' | 'terminal' | 'globe' | 'pipeline' | 'branch' | 'func'
    | 'robot' | 'gauge' | 'cube' | 'book' | 'bulb' | 'api' | 'firewall' | 'switch' | 'disk' | 'monitor' | 'table'
    | 'cluster' | 'clock' | 'bug' | 'flag' | 'chat' | 'camera' | 'brain' | 'box' | 'card';

export interface EduObject {
    id: string;
    name: string;
    shape: Shape;
    badge: string;
    color: string;
    words: string[];
    domain: string;
}

const DOMAINS: Record<string, { color: string; rows: string }> = {
    aws: { color: '#ff9900', rows: `
EC2 instance|server|EC2||virtual machine vm instance compute
S3 bucket|bucket|S3||object storage bucket objects
Lambda function|func|λ||serverless lambda function
RDS database|database|RDS||relational managed database mysql postgres
DynamoDB table|table|DDB||nosql key value table dynamodb
VPC|network|VPC||virtual private cloud vpc network
Subnet|network|SN||subnet cidr
Security group|firewall|SG||security group inbound outbound rules
IAM user|person|IAM||iam user identity access
IAM role|key|ROLE||iam role assume
IAM policy|doc|POL||policy permissions json
CloudWatch|chart|CW||cloudwatch metrics alarms logs
CloudFormation stack|doc|CFN||cloudformation template stack
Route 53|globe|R53||dns route53 domain records
CloudFront|globe|CDN||cdn cloudfront edge cache
Elastic Load Balancer|switch|ELB||load balancer alb nlb elb
Auto Scaling group|cluster|ASG||auto scaling scale out
EKS cluster|cluster|EKS||eks kubernetes managed
ECS service|container|ECS||ecs fargate task
ECR registry|box|ECR||container registry ecr images
SNS topic|chat|SNS||sns notifications publish subscribe
SQS queue|queue|SQS||sqs queue messages
API Gateway|api|APIG||api gateway rest http
Kinesis stream|pipeline|KIN||kinesis streaming records
Glue job|gear|GLUE||glue etl crawler catalog
Athena query|terminal|ATH||athena sql query s3
Redshift|database|RS||redshift warehouse
EBS volume|disk|EBS||ebs volume block storage
EFS file system|folder|EFS||efs nfs shared files
KMS key|key|KMS||kms encryption key
Secrets Manager|lock|SEC||secrets manager credentials
CloudTrail|book|CT||cloudtrail audit api calls
Systems Manager|gear|SSM||ssm parameter store session
Bedrock|brain|BR||bedrock foundation model claude
SageMaker|robot|SM||sagemaker training notebook
Step Functions|pipeline|SFN||step functions state machine workflow
EventBridge|clock|EB||eventbridge events rules schedule
CodePipeline|pipeline|CP||codepipeline ci cd
CodeBuild|gear|CB||codebuild build
Elastic Beanstalk|cube|EB||beanstalk platform app
NAT gateway|router|NAT||nat gateway outbound
Internet gateway|globe|IGW||internet gateway igw
AWS account|card|AWS||aws account organization
AWS region|globe|REG||region availability zone az
Cognito|person|COG||cognito user pool sign in
Lightsail|server|LS||lightsail vps
Organizations|cluster|ORG||organizations scp accounts
Cost Explorer|chart|$||cost billing budget spend
WAF|shield|WAF||web application firewall waf
GuardDuty|shield|GD||guardduty threat detection` },
    azure: { color: '#0078d4', rows: `
Azure VM|server|VM||azure virtual machine vm
Resource group|folder|RG||resource group rg
Storage account|bucket|SA||storage account blob
Blob container|box|BLOB||blob container
Azure Functions|func|FN||azure functions serverless
App Service|cube|APP||app service web app
Azure SQL|database|SQL||azure sql database
Cosmos DB|database|COS||cosmos db nosql
Virtual network|network|VNET||vnet virtual network
Network security group|firewall|NSG||nsg network security group
Entra ID|person|ID||entra azure ad active directory identity
Key Vault|lock|KV||key vault secrets keys
AKS cluster|cluster|AKS||aks kubernetes
Azure Monitor|chart|MON||azure monitor metrics log analytics
Microsoft Sentinel|shield|SNT||sentinel siem soc kql
Defender XDR|shield|XDR||defender xdr endpoint
Azure DevOps|pipeline|ADO||azure devops pipelines boards repos
Bicep template|doc|BCP||bicep arm template
Logic App|pipeline|LA||logic apps workflow
Event Hubs|queue|EH||event hubs streaming
Service Bus|queue|SB||service bus queue topic
Azure Load Balancer|switch|ALB||azure load balancer
Application Gateway|api|AGW||application gateway
Front Door|globe|AFD||front door cdn
Azure Policy|doc|POL||azure policy compliance
Managed identity|key|MI||managed identity
Microsoft Fabric|cube|FAB||fabric onelake lakehouse
Power BI report|chart|PBI||power bi report dashboard
Data Factory|pipeline|ADF||data factory pipeline copy
Synapse|database|SYN||synapse analytics
Subscription|card|SUB||azure subscription
Azure Firewall|firewall|AFW||azure firewall
VPN gateway|router|VPN||vpn gateway site to site
Microsoft 365|cloud|365||microsoft 365 office exchange teams
Exchange Online|envelope|EXO||exchange online mailbox` },
    gcp: { color: '#34a853', rows: `
Compute Engine|server|GCE||compute engine vm
Cloud Storage|bucket|GCS||cloud storage gcs bucket
Cloud Functions|func|GCF||cloud functions
Cloud Run|container|RUN||cloud run container
GKE cluster|cluster|GKE||gke kubernetes engine
BigQuery|database|BQ||bigquery warehouse sql
Pub/Sub|queue|PS||pubsub pub sub messaging
Cloud SQL|database|CSQL||cloud sql
Vertex AI|brain|VTX||vertex ai gemini claude model garden
Cloud IAM|key|IAM||gcp iam roles
VPC network|network|VPC||gcp vpc
Cloud Load Balancing|switch|LB||gcp load balancing
Cloud DNS|globe|DNS||cloud dns
Artifact Registry|box|AR||artifact registry
Cloud Build|gear|CB||cloud build
Dataflow|pipeline|DF||dataflow beam
Dataproc|cluster|DP||dataproc spark hadoop
Firestore|table|FS||firestore document database
Cloud Monitoring|chart|MON||cloud monitoring stackdriver
GCP project|card|PRJ||gcp project` },
    k8s: { color: '#326ce5', rows: `
Pod|container|POD||pod pods
Deployment|cluster|DEP||deployment replicas rollout
ReplicaSet|cluster|RS||replicaset
Service|switch|SVC||service clusterip nodeport
Ingress|api|ING||ingress controller routing
Node|server|NODE||node worker kubelet
Control plane|gear|CP||control plane master api server scheduler
Namespace|folder|NS||namespace
ConfigMap|doc|CM||configmap config
Secret|lock|SEC||kubernetes secret
PersistentVolume|disk|PV||persistent volume pv storage
PersistentVolumeClaim|doc|PVC||pvc claim
StatefulSet|database|STS||statefulset
DaemonSet|cluster|DS||daemonset
Job|clock|JOB||job batch
CronJob|clock|CRON||cronjob schedule
Helm chart|box|HELM||helm chart package
kubectl|terminal|KCTL||kubectl command line
etcd|database|ETCD||etcd key value store
Horizontal Pod Autoscaler|gauge|HPA||hpa autoscaler scale
Kubernetes cluster|cluster|K8S||kubernetes k8s cluster
Docker image|box|IMG||docker image layers
Docker container|container|CTR||docker container run
Dockerfile|doc|DF||dockerfile build instructions
Container registry|box|REG||registry docker hub push pull
Docker Compose|doc|DC||docker compose yaml services
Docker volume|disk|VOL||docker volume mount
Docker network|network|NET||docker network bridge
Docker daemon|gear|DKR||docker daemon engine
Container port|api|PORT||port mapping expose
Image layer|box|LYR||layer cache
Liveness probe|gauge|PRB||probe health check readiness
Service mesh|network|MESH||istio service mesh sidecar
Container runtime|gear|CRI||containerd runtime
Kubernetes manifest|doc|YAML||manifest yaml spec` },
    devops: { color: '#e44d26', rows: `
Jenkins pipeline|pipeline|JNK|#d33833|jenkins pipeline jenkinsfile
Jenkins agent|server|AGT|#d33833|jenkins agent node executor
Build stage|gear|STG|#d33833|stage step build
GitHub Actions workflow|pipeline|GHA|#24292e|github actions workflow yaml runner
GitLab CI pipeline|pipeline|GL|#fc6d26|gitlab ci pipeline
Terraform configuration|doc|TF|#7b42bc|terraform hcl main tf configuration
Terraform state|database|TFS|#7b42bc|terraform state tfstate
Terraform plan|doc|PLAN|#7b42bc|terraform plan diff
Terraform provider|cube|PRV|#7b42bc|provider aws azurerm
Terraform module|box|MOD|#7b42bc|module reusable
Ansible playbook|doc|PB|#ee0000|ansible playbook yaml tasks
Ansible inventory|folder|INV|#ee0000|inventory hosts
Ansible role|box|ROLE|#ee0000|role
Managed host|server|HOST|#ee0000|managed node host target
Puppet manifest|doc|PP|#ffae1a|puppet manifest
Chef cookbook|book|CHEF|#f09820|chef cookbook recipe
Argo CD|gear|ARGO|#ef7b4d|argo gitops sync
Artifact|box|ART||artifact binary package jar
Build server|server|CI||continuous integration build server
Deployment target|server|PROD||production deployment environment
Staging environment|server|STG||staging environment test
Release|flag|REL||release version tag
Blue-green deployment|switch|B/G||blue green deployment cutover
Canary release|bulb|CAN||canary release rollout
Rollback|clock|RB||rollback revert
Feature flag|flag|FF||feature flag toggle
Infrastructure as code|doc|IaC||infrastructure as code iac
Configuration drift|gauge|DRFT||drift
Webhook|api|HOOK||webhook trigger
Secret store|lock|VLT||vault secret store
Prometheus|chart|PROM|#e6522c|prometheus metrics scrape promql
Grafana dashboard|chart|GRF|#f46800|grafana dashboard panel
Alertmanager|bulb|AM|#e6522c|alertmanager alert routing
ELK stack|database|ELK|#005571|elasticsearch logstash kibana elk
Log aggregator|doc|LOG||log aggregation
Nginx|switch|NGX|#009639|nginx reverse proxy
Apache web server|server|HTTPD|#d22128|apache httpd web server
SonarQube|gauge|SQ|#4e9bcd|sonarqube code quality
Maven build|gear|MVN|#c71a36|maven pom build
npm package|box|NPM|#cb3837|npm package node modules` },
    git: { color: '#f05032', rows: `
Git repository|folder|REPO||git repository repo
Commit|check|C1||commit snapshot
Branch|branch|BR||branch feature branch
Merge|branch|MRG||merge
Pull request|doc|PR||pull request merge request review
Tag|flag|TAG||git tag version
Remote|cloud|ORG||remote origin github gitlab
Clone|folder|CLN||clone copy
Push|api|PUSH||git push upload
Pull|api|PULL||git pull fetch
Merge conflict|cross|CNF||conflict
Stash|box|STSH||stash
Rebase|branch|RBS||rebase
Fork|branch|FRK||fork
HEAD|flag|HEAD||head pointer
Staging area|box|IDX||staging area index git add
Working directory|folder|WD||working directory working tree
.gitignore|doc|IGN||gitignore ignore` },
    net: { color: '#00a3a3', rows: `
Router|router|RTR||router routing table
Switch|switch|SW||switch ethernet layer 2
Firewall|firewall|FW||firewall rules block allow
Load balancer|switch|LB||load balancer
DNS server|globe|DNS||dns domain name resolve
DHCP server|server|DHCP||dhcp address lease
IP address|card|IP||ip address ipv4 ipv6
Subnet mask|card|/24||subnet mask cidr
VLAN|network|VLAN||vlan trunk access port
VPN tunnel|lock|VPN||vpn tunnel ipsec
NAT|router|NAT||nat translation
Packet|envelope|PKT||packet frame
TCP connection|api|TCP||tcp handshake
UDP datagram|envelope|UDP||udp datagram
HTTP request|envelope|HTTP||http request get post
HTTPS|lock|TLS||https tls ssl
Port|api|:80||port number
Default gateway|router|GW||gateway default route
Proxy server|server|PRX||proxy forward
CDN edge|globe|CDN||cdn edge cache
Wireless access point|router|AP||wifi wireless access point
Network cable|network|CAB||cable ethernet cat6 fibre
OSPF|network|OSPF||ospf routing protocol
BGP|globe|BGP||bgp autonomous system
ARP table|table|ARP||arp mac resolution
MAC address|card|MAC||mac address hardware address
Ping|bulb|PING||ping icmp echo
Traceroute|network|TRC||traceroute hops
Spanning tree|network|STP||spanning tree stp loop
Network interface|chip|NIC||network interface card nic eth0
Bandwidth|gauge|BW||bandwidth throughput
Latency|clock|MS||latency delay round trip
Website|globe|WWW||website web site
Internet|globe|NET||internet
LAN|network|LAN||local area network lan
WAN|globe|WAN||wide area network wan
SSH connection|terminal|SSH||ssh secure shell
FTP|folder|FTP||ftp file transfer
Email server|envelope|SMTP||smtp mail server email
Modem|router|MDM||modem isp
Network topology|network|TOPO||topology
Packet capture|doc|PCAP||wireshark pcap capture tcpdump
IDS sensor|shield|IDS||intrusion detection ids ips
Socket|api|SKT||socket connection
Web server|server|WEB||web server http` },
    data: { color: '#8e44ad', rows: `
Table|table|TBL||table rows columns
Row|table|ROW||row record
Column|table|COL||column field
SQL query|terminal|SQL||sql select query
Index|book|IDX||index lookup
Primary key|key|PK||primary key
Foreign key|key|FK||foreign key relationship join
Join|branch|JOIN||join inner left
View|doc|VIEW||view
Stored procedure|func|SP||stored procedure
Transaction|check|TX||transaction commit rollback acid
Data warehouse|database|DWH||data warehouse
Data lake|bucket|LAKE||data lake raw
Lakehouse|database|LH||lakehouse delta iceberg
ETL job|pipeline|ETL||etl extract transform load elt
Apache Spark|gear|SPK|#e25a1c|spark dataframe rdd
Hadoop HDFS|disk|HDFS|#66ccff|hdfs hadoop blocks namenode
Hive table|table|HIVE|#fdee21|hive hql
Kafka topic|queue|KFK|#231f20|kafka topic stream
Kafka partition|queue|PRT|#231f20|partition offset
Producer|api|PRD||producer publish
Consumer|api|CNS||consumer subscribe
Airflow DAG|pipeline|DAG|#017cee|airflow dag task schedule
dbt model|doc|DBT|#ff694b|dbt model transformation
Snowflake warehouse|database|SNF|#29b5e8|snowflake
Parquet file|doc|PQ||parquet columnar
CSV file|doc|CSV||csv comma separated
JSON document|doc|JSON||json document
Schema|doc|SCH||schema structure
Star schema|network|STAR||star schema
Fact table|table|FACT||fact table measures
Dimension table|table|DIM||dimension
Data pipeline|pipeline|PIPE||data pipeline
Batch job|clock|BAT||batch
Stream processing|pipeline|STR||streaming real time flink
Data catalog|book|CAT||data catalog metadata lineage
Data quality check|check|DQ||data quality validation expectations
Dashboard|chart|BI||dashboard bi report
PostgreSQL|database|PG|#336791|postgresql postgres
MySQL|database|MY|#00758f|mysql
MongoDB|database|MDB|#47a248|mongodb document
Redis cache|database|RDS|#dc382d|redis cache
SQLite|database|LITE||sqlite
Backup|disk|BAK||backup restore snapshot
Replication|cluster|REP||replication replica
Partition|table|PART||partitioning sharding
CDC stream|pipeline|CDC||change data capture debezium
Feature store|database|FEAT||feature store feast` },
    sec: { color: '#c0392b', rows: `
User account|person|USR||user account
Password|key|***||password
Multi-factor authentication|phone|MFA||mfa 2fa multi factor
Access token|key|JWT||token jwt bearer
Certificate|card|CERT||certificate x509
Encryption key|key|KEY||encryption key aes
Encrypted data|lock|ENC||encryption encrypted cipher
Hash|card|#||hash sha256 checksum
SIEM|chart|SIEM||siem security events correlation
Security alert|bulb|ALRT||alert detection
Incident|flag|INC||incident ticket response
Malware|bug|MAL||malware virus ransomware trojan
Phishing email|envelope|PHI||phishing email
Vulnerability|bug|CVE||vulnerability cve exploit
Patch|check|FIX||patch update
Audit log|book|LOG||audit log
SOC analyst|person|SOC||soc analyst security operations
Threat actor|person|APT||attacker threat actor hacker
Endpoint|laptop|EDR||endpoint edr device
Access control list|doc|ACL||acl access control
Least privilege|key|LP||least privilege
Zero trust|shield|ZT||zero trust
Backup vault|lock|BKP||backup vault
Penetration test|bug|PEN||penetration test pentest
Security policy|doc|POL||security policy compliance iso 27001
Antivirus|shield|AV||antivirus
Sandbox|box|SBX||sandbox isolation
Single sign-on|key|SSO||single sign on sso saml oauth
OAuth|key|OAUTH||oauth authorization
Session cookie|card|SID||session cookie
MITRE ATT&CK|book|ATT||mitre att&ck tactic technique
Sigma rule|doc|SIG||sigma rule detection
Playbook|book|PLB||soar playbook response
Quarantine|lock|QRN||quarantine isolate
DDoS attack|bug|DDOS||ddos denial of service` },
    code: { color: '#3776ab', rows: `
Python script|doc|PY|#3776ab|python script py
JavaScript|doc|JS|#f7df1e|javascript js
TypeScript|doc|TS|#3178c6|typescript ts
Java class|doc|JAVA|#b07219|java class jvm
C# program|doc|C#|#68217a|csharp c# dotnet
Go program|doc|GO|#00add8|golang go
Rust program|doc|RS|#dea584|rust cargo
Bash script|terminal|SH|#4eaa25|bash shell script sh
HTML page|doc|HTML|#e34c26|html markup page
CSS stylesheet|doc|CSS|#264de4|css style stylesheet
Function|func|f()||function method call return
Variable|box|x||variable value assign
Loop|clock|FOR||loop for while iterate
Condition|branch|IF||if condition else branch
Class|cube|CLS||class object oop
Object|cube|OBJ||object instance
Array|table|[ ]||array list
Dictionary|table|{ }||dictionary map hash
String|card|"a"||string text
Integer|card|42||integer number int
Boolean|check|T/F||boolean true false
API endpoint|api|API||api endpoint rest
REST API|api|REST||rest api http json
GraphQL|api|GQL|#e10098|graphql
Library|book|LIB||library import
Package manager|box|PKG||package manager pip npm
Compiler|gear|CC||compiler compile build
Interpreter|gear|INT||interpreter runtime
Bug|bug|BUG||bug error defect
Exception|cross|ERR||exception error traceback
Unit test|check|TEST||unit test pytest assert
Debugger|bug|DBG||debugger breakpoint
Django app|cube|DJ|#092e20|django model view template
Flask app|cube|FLK|#000000|flask route
Vue component|cube|VUE|#42b883|vue component
React component|cube|RCT|#61dafb|react component jsx
Node.js server|server|NODE|#339933|node nodejs express
Virtual environment|folder|VENV||virtualenv venv
Source code|doc|</>||source code
IDE editor|monitor|IDE||ide editor vscode
Terminal|terminal|>_||terminal console command line shell
Command|terminal|$||command
Environment variable|card|ENV||environment variable env
Configuration file|doc|CFG||config file yaml json ini
Log file|doc|LOG||log file
Database model|table|ORM||orm model migration
Migration|clock|MIG||migration schema change
Template|doc|TPL||template jinja
Ionic app|phone|ION|#3880ff|ionic mobile app
Mobile app|phone|APP||mobile app android ios
Algorithm|gear|ALG||algorithm sort search
Recursion|branch|REC||recursion recursive` },
    hw: { color: '#607d8b', rows: `
CPU|chip|CPU||cpu processor cores
RAM|chip|RAM||ram memory
SSD|disk|SSD||ssd solid state drive
Hard disk|disk|HDD||hard disk hdd
Motherboard|chip|MB||motherboard board
GPU|chip|GPU||gpu graphics card
Power supply|box|PSU||power supply psu
Keyboard|box|KBD||keyboard
Mouse|box|MSE||mouse
Monitor|monitor|LCD||monitor screen display
Printer|box|PRN||printer
USB drive|disk|USB||usb flash drive
BIOS|chip|BIOS||bios uefi firmware
Cooling fan|gear|FAN||fan cooling
Laptop computer|laptop|PC||laptop computer
Desktop computer|monitor|PC||desktop computer pc
Smartphone|phone|PH||smartphone phone
Tablet|phone|TAB||tablet ipad
Server rack|server|RACK||rack datacenter
Data center|cluster|DC||data center datacenter
Network card|chip|NIC||network card
RAID array|disk|RAID||raid array
Operating system|monitor|OS||operating system os linux windows
Linux|terminal|TUX|#fcc624|linux ubuntu kernel
Windows|monitor|WIN|#0078d4|windows
macOS|laptop|MAC|#999999|macos mac
File|doc|FILE||file
Folder|folder|DIR||folder directory
Process|gear|PID||process pid
Thread|branch|THR||thread
Kernel|chip|KRN||kernel
Device driver|chip|DRV||driver
Virtual machine|server|VM||virtual machine hypervisor
Hypervisor|cluster|HV||hypervisor vmware hyper-v vsphere
IoT sensor|chip|IOT||iot sensor device` },
    ai: { color: '#d97757', rows: `
AI model|brain|AI||ai model artificial intelligence
Neural network|network|NN||neural network layers
Dataset|table|DATA||dataset data
Training|gear|TRN||training train epochs
Inference|bulb|INF||inference predict
Prompt|chat|PRM||prompt instruction
Large language model|brain|LLM||llm language model gpt
Claude|brain|C|#d97757|claude anthropic
Embedding|chart|EMB||embedding vector
Vector database|database|VEC||vector database search
Token|card|TOK||token tokens context window
AI agent|robot|AGT||agent tool use autonomous
Context window|doc|CTX||context window
System prompt|doc|SYS||system prompt
Tool call|api|TOOL||tool use function calling
RAG|book|RAG||retrieval augmented generation rag
Fine-tuning|gear|FT||fine tuning
Classifier|check|CLS||classifier classification
GPU cluster|cluster|GPU||gpu cluster
MLflow experiment|chart|MLF|#0194e2|mlflow experiment run
Model registry|box|REG||model registry versions
Feature|card|FEAT||feature engineering
Evaluation|gauge|EVAL||evaluation eval accuracy metric
Hallucination|bug|HAL||hallucination
Chatbot|chat|BOT||chatbot assistant` },
    web: { color: '#1e88e5', rows: `
Browser|globe|WEB||browser chrome firefox
Web page|doc|PAGE||web page
URL|card|URL||url address link
Cookie|card|CK||cookie
Session|clock|SES||session
Form|doc|FORM||form input submit
Button|card|BTN||button click
Server response|envelope|200||response status
Status 404|cross|404||404 not found
Status 500|cross|500||500 server error
Front end|monitor|FE||frontend front end client
Back end|server|BE||backend back end
Static files|folder|STA||static files assets
CORS|shield|CORS||cors cross origin
Cache|database|CACHE||cache caching
WebSocket|api|WS||websocket real time
JSON response|doc|JSON||json response payload
Authentication|lock|AUTH||authentication login sign in
Authorization|key|AUTHZ||authorization permission
Hosting|cloud|HOST||hosting deploy` },
    ops: { color: '#00897b', rows: `
Metric|chart|MET||metric measurement
Log line|doc|LOG||log line logging
Trace|network|TRC||trace span tracing
Alert|bulb|ALRT||alert alarm
Pager|phone|PAGE||pager on call oncall pagerduty
SLO|gauge|SLO||slo service level objective
SLI|gauge|SLI||sli indicator
Error budget|gauge|EB||error budget
Runbook|book|RUN||runbook procedure
Incident ticket|doc|TKT||ticket servicenow jira
Postmortem|doc|PM||postmortem rca root cause
Uptime|clock|UP||uptime availability
Capacity|gauge|CAP||capacity planning
Health check|check|HC||health check
Toil|gear|TOIL||toil automation
Change request|doc|CR||change request change management
Backup job|clock|BKP||backup job
Disaster recovery|shield|DR||disaster recovery failover
Load test|gauge|LT||load test stress
Chaos experiment|bug|CHS||chaos engineering` },
    people: { color: '#7e57c2', rows: `
Student|person|STU||student learner
Teacher|person|TCH||teacher instructor
Developer|person|DEV||developer programmer engineer
Tester|person|QA||tester qa
Administrator|person|ADM||administrator admin sysadmin
Customer|person|CUS||customer client user
Team|cluster|TEAM||team
Manager|person|MGR||manager
Meeting|chat|MTG||meeting standup
Email|envelope|MAIL||email message
Calendar|clock|CAL||calendar schedule
Document|doc|DOC||document
Spreadsheet|table|XLS||spreadsheet excel
Presentation|chart|PPT||presentation slides
Chat message|chat|MSG||chat message
Project plan|doc|PLAN||project plan roadmap
Kanban board|table|KBN||kanban board backlog sprint
Requirement|doc|REQ||requirement user story
Approval|check|OK||approval sign off
Feedback|chat|FB||feedback review` },
    qa: { color: '#43a047', rows: `
Test case|check|TC||test case
Test suite|folder|TS||test suite
Bug report|bug|BR||bug report defect
Test plan|doc|TP||test plan
Automated test|robot|AUTO||automated test selenium playwright
Regression test|clock|REG||regression
Test environment|server|ENV||test environment
Assertion|check|ASRT||assertion assert expect
Mock|box|MOCK||mock stub
Coverage report|chart|COV||coverage
Postman collection|api|PM|#ff6c37|postman api test
Selenium script|robot|SEL|#43b02a|selenium webdriver
Performance test|gauge|PERF||performance test
Acceptance test|check|UAT||acceptance uat
Test result|chart|RES||test result pass fail` },
    drive: { color: '#ff7043', rows: `
Self-driving car|car|AV||self driving autonomous car vehicle
Lidar sensor|camera|LDR||lidar point cloud
Camera sensor|camera|CAM||camera image
Radar sensor|gauge|RAD||radar
GPS receiver|globe|GPS||gps gnss location
Traffic light|bulb|TL||traffic light signal
Pedestrian|person|PED||pedestrian walker
Lane|network|LANE||lane marking
Waypoint|flag|WP||waypoint route
PID controller|gauge|PID||pid controller
Steering|gear|STR||steering wheel
Throttle|gauge|THR||throttle brake
Map|globe|MAP||map town
Simulator|monitor|SIM||simulator carla
Collision|cross|HIT||collision crash` },
};

const lower = (s: string) => s.toLowerCase();

function parse(): EduObject[] {
    const out: EduObject[] = [];
    const seen = new Set<string>();
    for (const [domain, { color, rows }] of Object.entries(DOMAINS)) {
        for (const line of rows.split('\n')) {
            const t = line.trim();
            if (!t) continue;
            const [name = '', shape = 'box', badge = '', col = '', extra = ''] = t.split('|');
            let id = `${domain}:${lower(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
            while (seen.has(id)) id += '-2';
            seen.add(id);
            const words = Array.from(new Set([lower(name), ...lower(extra || '').split(/\s+/).filter(Boolean)]));
            out.push({ id, name, shape: shape as Shape, badge: badge || name.slice(0, 3).toUpperCase(), color: col || color, words, domain });
        }
    }
    return out;
}

export const EDU_OBJECTS: EduObject[] = parse();
export const EDU_BY_ID: Record<string, EduObject> = Object.fromEntries(EDU_OBJECTS.map((o) => [o.id, o]));

/* ------------------------------------------------------------------ *
 * Matching: which objects does a piece of text talk about?
 * ------------------------------------------------------------------ */
function phraseRe(p: string) {
    const esc = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${esc}(es|s)?([^a-z0-9]|$)`);
}
const reCache = new Map<string, RegExp>();
function has(text: string, p: string) {
    let r = reCache.get(p);
    if (!r) { r = phraseRe(p); reCache.set(p, r); }
    return r.test(text);
}

/** Score every object against the text; the best `max`, distinct names, best first. A two-word
 *  phrase counts more than a single word, the object's own name more than a keyword. */
export function findObjects(text: string, max = 4): EduObject[] {
    const t = ` ${lower(text)} `;
    const scored: Array<[number, EduObject]> = [];
    for (const o of EDU_OBJECTS) {
        let s = 0;
        for (const w of o.words) {
            if (w.length < 2 || !has(t, w)) continue;
            s += (w === lower(o.name) ? 3 : 1) * (w.includes(' ') ? 2 : 1);
        }
        if (s > 0) scored.push([s, o]);
    }
    scored.sort((a, b) => b[0] - a[0] || a[1].id.localeCompare(b[1].id));
    const out: EduObject[] = [];
    const shapes = new Set<string>();
    for (const [, o] of scored) {
        if (out.some((x) => lower(x.name) === lower(o.name))) continue;
        if (out.length >= 2 && shapes.has(`${o.shape}:${o.color}`)) continue;   // variety in the picture
        out.push(o); shapes.add(`${o.shape}:${o.color}`);
        if (out.length >= max) break;
    }
    return out;
}

/** Which of these objects a sentence mentions (index into `objs`), or -1. */
export function mentioned(sentence: string, objs: EduObject[]): number {
    const t = ` ${lower(sentence)} `;
    let best = -1, score = 0;
    objs.forEach((o, i) => {
        const s = o.words.reduce((n, w) => n + (w.length > 1 && has(t, w) ? (w.includes(' ') ? 2 : 1) : 0), 0);
        if (s > score) { score = s; best = i; }
    });
    return best;
}

/* ------------------------------------------------------------------ *
 * Drawing: every object fits a ~130 x 130 box centred on (0,0)
 * ------------------------------------------------------------------ */
const FIT: Partial<Record<Shape, number>> = { laptop: 0.8, server: 0.85, database: 0.82, cloud: 0.9, router: 0.9, network: 0.8, car: 0.85 };

export function drawObject(g: Gfx, o: EduObject, t: number, active = 0) {
    const { ctx, c } = g;
    const col = o.color;
    const s = FIT[o.shape] ?? 1;
    ctx.save();
    ctx.scale(s, s);
    switch (o.shape) {
        case 'server': g.server(t, 0.2 + active * 0.7, col); break;
        case 'database': g.database(col); break;
        case 'cloud': g.cloud(col); break;
        case 'container': g.container(col, ''); break;
        case 'laptop': g.laptop((gg) => { gg.rr(-40, -60, 80, 8, 3); gg.fillStroke(withAlpha(col, 0.8), ''); }); break;
        case 'person': g.person(col); break;
        case 'gear': g.gear(col, t * (0.6 + active * 2)); break;
        case 'lock': g.lock(col, 0); break;
        case 'shield': g.shield(col); break;
        case 'key': g.key(col); break;
        case 'router': g.router(col, t); break;
        case 'folder': g.folder(col, active * 0.4); break;
        case 'doc': g.doc(col, 4); break;
        case 'envelope': g.envelope(col, ''); break;
        case 'network': g.network(col, t, 0.3 + active); break;
        case 'car': g.car(col); break;
        default: extraShape(g, o.shape, col, t, active);
    }
    ctx.restore();
    // the badge: what tells two objects of one shape apart
    const label = fit(o.badge, 6);
    ctx.font = '800 15px system-ui, -apple-system, "Segoe UI", sans-serif';
    const w = Math.max(30, ctx.measureText(label).width + 14);
    g.rr(-w / 2, -86, w, 24, 12);
    g.fillStroke(col, shade(col, -0.25), 1.5);
    g.text(label, 0, -73.5, { size: 15, weight: 800, color: readable(col) });
    void c;
}

function readable(hex: string): string {
    const m = hex.replace('#', '');
    if (m.length < 6) return '#ffffff';
    const [r = 0, g = 0, b = 0] = [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16) / 255);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 0.6 ? '#111827' : '#ffffff';
}

function extraShape(g: Gfx, shape: Shape, col: string, t: number, active: number) {
    const { ctx, c } = g;
    const body = (x: number, y: number, w: number, h: number, r = 10, fill = c.body) => { g.shadow(true); g.rr(x, y, w, h, r); g.fillStroke(fill); g.shadow(false); };
    switch (shape) {
        case 'phone':
            body(-34, -58, 68, 116, 12);
            g.rr(-27, -48, 54, 90, 6); g.fillStroke(c.screen, '');
            g.rr(-20, -38, 40, 10, 4); g.fillStroke(withAlpha(col, 0.9), '');
            g.rr(-20, -22, 30, 6, 3); g.fillStroke(withAlpha(col, 0.5), '');
            ctx.fillStyle = c.bodyEdge; ctx.beginPath(); ctx.arc(0, 50, 3.5, 0, Math.PI * 2); ctx.fill();
            break;
        case 'chip':
            body(-46, -46, 92, 92, 8, shade(col, -0.3));
            g.rr(-28, -28, 56, 56, 4); g.fillStroke(col, '');
            for (let i = 0; i < 5; i += 1) {
                const p = -36 + i * 18;
                for (const [x, y, w, h] of [[p - 3, -58, 6, 12], [p - 3, 46, 6, 12], [-58, p - 3, 12, 6], [46, p - 3, 12, 6]] as Array<[number, number, number, number]>) {
                    g.rr(x, y, w, h, 1); g.fillStroke(c.bodyEdge, '');
                }
            }
            break;
        case 'bucket':
            g.shadow(true);
            ctx.beginPath(); ctx.moveTo(-52, -40); ctx.lineTo(52, -40); ctx.lineTo(38, 50); ctx.lineTo(-38, 50); ctx.closePath();
            g.fillStroke(col); g.shadow(false);
            ctx.beginPath(); ctx.ellipse(0, -40, 52, 12, 0, 0, Math.PI * 2); g.fillStroke(shade(col, 0.2));
            for (let i = 0; i < 3; i += 1) { g.rr(-22 + i * 16, -50 - (Math.sin(t * 2 + i) + 1) * 3, 12, 12, 2); g.fillStroke(c.paper, c.bodyEdge, 1); }
            break;
        case 'queue':
            body(-62, -26, 124, 52, 26);
            for (let i = 0; i < 4; i += 1) {
                const x = -44 + ((i * 30 + t * 30 * (0.3 + active)) % 120);
                g.rr(x, -14, 22, 28, 5); g.fillStroke(col, '');
            }
            break;
        case 'chart':
            body(-60, -52, 120, 104, 10, c.paper);
            [0.4, 0.7, 0.55, 0.9].forEach((v, i) => { const h = 70 * v * (0.85 + 0.15 * Math.sin(t * 2 + i)); g.rr(-44 + i * 24, 40 - h, 16, h, 3); g.fillStroke(i === 3 ? col : withAlpha(col, 0.55), ''); });
            break;
        case 'terminal':
            body(-64, -48, 128, 96, 10, '#111827');
            g.text('$ _', -38, -22, { size: 16, weight: 700, color: col, mono: true, align: 'left' });
            for (let i = 0; i < 3; i += 1) { g.rr(-48, -4 + i * 14, 70 - i * 16, 6, 3); g.fillStroke(withAlpha('#e5e7eb', 0.5), ''); }
            if (Math.sin(t * 6) > 0) { g.rr(10, -30, 8, 14, 1); g.fillStroke(col, ''); }
            break;
        case 'globe':
            g.shadow(true); ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); g.fillStroke(col); g.shadow(false);
            ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.ellipse(0, 0, 22 + 6 * Math.sin(t), 52, 0, 0, Math.PI * 2); ctx.stroke();
            for (const y of [-26, 0, 26]) { ctx.beginPath(); ctx.moveTo(-Math.sqrt(52 * 52 - y * y), y); ctx.lineTo(Math.sqrt(52 * 52 - y * y), y); ctx.stroke(); }
            break;
        case 'pipeline':
            for (let i = 0; i < 3; i += 1) {
                const x = -52 + i * 52;
                g.rr(x - 20, -20, 40, 40, 8); g.fillStroke(i <= Math.floor((t * (0.6 + active)) % 3) ? col : c.body);
                if (i < 2) g.arrow(x + 22, 0, x + 32, 0, c.soft, 1, undefined, 3);
            }
            break;
        case 'branch': {
            ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(-50, 40); ctx.lineTo(-50, -40); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(-50, 20); ctx.bezierCurveTo(-50, -10, 40, 10, 40, -30); ctx.stroke();
            for (const [x, y] of [[-50, 40], [-50, -40], [40, -30], [-50, 0]] as Array<[number, number]>) { ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); g.fillStroke(c.paper, col, 4); }
            break;
        }
        case 'func':
            body(-48, -48, 96, 96, 20, col);
            g.text('ƒ', 0, 4, { size: 58, weight: 800, color: '#ffffff' });
            break;
        case 'robot':
            body(-40, -36, 80, 64, 14);
            ctx.fillStyle = col;
            for (const x of [-16, 16]) { ctx.beginPath(); ctx.arc(x, -8, 8 + Math.sin(t * 3) * 1.5 * active, 0, Math.PI * 2); ctx.fill(); }
            g.rr(-16, 10, 32, 6, 3); g.fillStroke(c.bodyEdge, '');
            g.line(0, -36, 0, -52, c.bodyEdge, 3); ctx.beginPath(); ctx.arc(0, -55, 5, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
            g.rr(-30, 30, 60, 24, 8); g.fillStroke(c.body);
            break;
        case 'gauge': {
            g.shadow(true); ctx.beginPath(); ctx.arc(0, 10, 54, Math.PI, 0); ctx.closePath(); g.fillStroke(c.body); g.shadow(false);
            ctx.lineWidth = 10; ctx.lineCap = 'round';
            ctx.strokeStyle = withAlpha(col, 0.3); ctx.beginPath(); ctx.arc(0, 10, 40, Math.PI, 0); ctx.stroke();
            const v = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * (0.8 + active)));
            ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(0, 10, 40, Math.PI, Math.PI + v * Math.PI); ctx.stroke();
            const a = Math.PI + v * Math.PI;
            g.line(0, 10, Math.cos(a) * 30, 10 + Math.sin(a) * 30, c.ink, 4);
            break;
        }
        case 'cube':
            ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(48, -26); ctx.lineTo(0, 0); ctx.lineTo(-48, -26); ctx.closePath(); g.fillStroke(shade(col, 0.25));
            ctx.beginPath(); ctx.moveTo(-48, -26); ctx.lineTo(0, 0); ctx.lineTo(0, 54); ctx.lineTo(-48, 28); ctx.closePath(); g.fillStroke(col);
            ctx.beginPath(); ctx.moveTo(48, -26); ctx.lineTo(0, 0); ctx.lineTo(0, 54); ctx.lineTo(48, 28); ctx.closePath(); g.fillStroke(shade(col, -0.2));
            break;
        case 'book':
            body(-46, -54, 92, 108, 6, col);
            g.rr(-38, -46, 8, 92, 2); g.fillStroke(shade(col, -0.3), '');
            g.rr(-20, -30, 52, 8, 3); g.fillStroke('rgba(255,255,255,0.8)', '');
            g.rr(-20, -14, 40, 6, 3); g.fillStroke('rgba(255,255,255,0.55)', '');
            break;
        case 'bulb': {
            const on = 0.5 + 0.5 * Math.sin(t * 3);
            g.glow(0, -12, 60, col, 0.25 + active * 0.35 * on);
            ctx.beginPath(); ctx.arc(0, -14, 36, 0, Math.PI * 2); g.fillStroke(col);
            g.rr(-18, 20, 36, 28, 5); g.fillStroke(c.bodyEdge);
            break;
        }
        case 'api':
            body(-56, -40, 112, 80, 14, col);
            g.text('{ }', 0, 2, { size: 34, weight: 800, color: '#ffffff', mono: true });
            for (const y of [-20, 0, 20]) { g.line(-70, y, -58, y, c.soft, 3); g.line(58, y, 70, y, c.soft, 3); }
            break;
        case 'firewall':
            body(-60, -46, 120, 92, 8, shade(col, -0.15));
            for (let r = 0; r < 4; r += 1) for (let k = 0; k < 3; k += 1) {
                g.rr(-56 + k * 38 + (r % 2 ? 18 : 0) - (r % 2 && k === 2 ? 18 : 0), -42 + r * 22, 34, 18, 2); g.fillStroke(col, shade(col, -0.35), 1);
            }
            break;
        case 'switch':
            body(-66, -24, 132, 48, 8);
            for (let i = 0; i < 6; i += 1) {
                g.rr(-56 + i * 19, -8, 14, 14, 2); g.fillStroke('#111827', '');
                ctx.fillStyle = Math.sin(t * 5 + i * 1.3) > 0.2 - active ? col : c.bodyEdge;
                ctx.beginPath(); ctx.arc(-49 + i * 19, -15, 2.5, 0, Math.PI * 2); ctx.fill();
            }
            break;
        case 'disk':
            body(-50, -38, 100, 76, 10);
            ctx.beginPath(); ctx.arc(-6, 0, 26, 0, Math.PI * 2); g.fillStroke(withAlpha(col, 0.9));
            ctx.beginPath(); ctx.arc(-6, 0, 6, 0, Math.PI * 2); g.fillStroke(c.paper, '');
            ctx.fillStyle = Math.sin(t * 8) > 0 ? c.good : c.bodyEdge; ctx.beginPath(); ctx.arc(36, 26, 4, 0, Math.PI * 2); ctx.fill();
            break;
        case 'monitor':
            body(-66, -54, 132, 86, 8);
            g.rr(-58, -46, 116, 70, 4); g.fillStroke(c.screen, '');
            g.rr(-46, -34, 60, 8, 3); g.fillStroke(col, '');
            g.rr(-46, -18, 80, 6, 3); g.fillStroke(withAlpha(col, 0.5), '');
            g.rr(-10, 32, 20, 14, 2); g.fillStroke(c.bodyEdge, '');
            g.rr(-34, 46, 68, 8, 4); g.fillStroke(c.body);
            break;
        case 'table':
            body(-62, -46, 124, 92, 6, c.paper);
            g.rr(-62, -46, 124, 20, 6); g.fillStroke(col, '');
            for (let r = 0; r < 3; r += 1) g.line(-62, -4 + r * 18, 62, -4 + r * 18, c.line, 1.5);
            for (const x of [-20, 22]) g.line(x, -26, x, 46, c.line, 1.5);
            if (active > 0) { g.rr(-60, -26 + ((Math.floor(t * 2)) % 4) * 18, 120, 18, 2); g.fillStroke(withAlpha(col, 0.22), ''); }
            break;
        case 'cluster':
            for (const [x, y] of [[-32, -24], [32, -24], [0, 26]] as Array<[number, number]>) {
                g.shadow(true); g.rr(x - 26, y - 22, 52, 44, 8); g.fillStroke(c.body); g.shadow(false);
                g.rr(x - 18, y - 14, 36, 10, 3); g.fillStroke(col, '');
                ctx.fillStyle = Math.sin(t * 4 + x) > 0 ? c.good : c.bodyEdge; ctx.beginPath(); ctx.arc(x + 14, y + 10, 3, 0, Math.PI * 2); ctx.fill();
            }
            g.line(-32, -2, 0, 4, col, 2); g.line(32, -2, 0, 4, col, 2);
            break;
        case 'clock': {
            g.shadow(true); ctx.beginPath(); ctx.arc(0, 0, 50, 0, Math.PI * 2); g.fillStroke(c.paper, col, 5); g.shadow(false);
            const a = t * (0.6 + active * 2);
            g.line(0, 0, Math.cos(a - Math.PI / 2) * 36, Math.sin(a - Math.PI / 2) * 36, col, 4);
            g.line(0, 0, Math.cos(a / 12 - Math.PI / 2) * 24, Math.sin(a / 12 - Math.PI / 2) * 24, c.ink, 5);
            break;
        }
        case 'bug':
            ctx.fillStyle = col;
            ctx.beginPath(); ctx.ellipse(0, 6, 30, 40, 0, 0, Math.PI * 2); g.fillStroke(col, shade(col, -0.35));
            ctx.beginPath(); ctx.arc(0, -40, 16, 0, Math.PI * 2); g.fillStroke(shade(col, -0.25), '');
            for (const y of [-12, 6, 24]) for (const sx of [-1, 1]) g.line(sx * 28, y, sx * (48 + Math.sin(t * 8 + y) * 3), y - 8, c.ink, 3);
            g.line(0, -30, 0, 44, shade(col, -0.4), 2);
            break;
        case 'flag':
            g.line(-36, 56, -36, -56, c.bodyEdge, 5);
            ctx.beginPath(); ctx.moveTo(-34, -54);
            for (let i = 0; i <= 10; i += 1) ctx.lineTo(-34 + i * 8, -54 + Math.sin(t * 4 + i * 0.7) * 4);
            for (let i = 10; i >= 0; i -= 1) ctx.lineTo(-34 + i * 8, -14 + Math.sin(t * 4 + i * 0.7) * 4);
            ctx.closePath(); g.fillStroke(col, '');
            break;
        case 'chat':
            body(-60, -46, 120, 72, 18, col);
            ctx.beginPath(); ctx.moveTo(-30, 24); ctx.lineTo(-40, 48); ctx.lineTo(-8, 26); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
            for (let i = 0; i < 3; i += 1) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-24 + i * 24, -10 - (active ? Math.max(0, Math.sin(t * 6 - i)) * 5 : 0), 6, 0, Math.PI * 2); ctx.fill(); }
            break;
        case 'camera':
            body(-56, -34, 112, 72, 12);
            ctx.beginPath(); ctx.arc(0, 2, 26, 0, Math.PI * 2); g.fillStroke(col, shade(col, -0.35), 3);
            ctx.beginPath(); ctx.arc(0, 2, 11, 0, Math.PI * 2); g.fillStroke('#111827', '');
            g.rr(-40, -46, 30, 14, 4); g.fillStroke(c.body);
            break;
        case 'brain': {
            g.glow(0, 0, 70, col, 0.2 + active * 0.3);
            for (const [x, y, r] of [[-22, -16, 30], [22, -16, 30], [-26, 16, 26], [26, 16, 26], [0, -30, 24], [0, 20, 24]] as Array<[number, number, number]>) {
                ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
            }
            ctx.strokeStyle = shade(col, -0.35); ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(0, -50); ctx.bezierCurveTo(-8, -20, 8, 10, 0, 44); ctx.stroke();
            for (let i = 0; i < 5; i += 1) { const a = t * 2 + i * 1.25; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(Math.cos(a) * 30, Math.sin(a) * 22, 3, 0, Math.PI * 2); ctx.fill(); }
            break;
        }
        case 'box':
            ctx.beginPath(); ctx.moveTo(-50, -20); ctx.lineTo(0, -44); ctx.lineTo(50, -20); ctx.lineTo(0, 4); ctx.closePath(); g.fillStroke(shade(col, 0.2));
            ctx.beginPath(); ctx.moveTo(-50, -20); ctx.lineTo(0, 4); ctx.lineTo(0, 52); ctx.lineTo(-50, 28); ctx.closePath(); g.fillStroke(col);
            ctx.beginPath(); ctx.moveTo(50, -20); ctx.lineTo(0, 4); ctx.lineTo(0, 52); ctx.lineTo(50, 28); ctx.closePath(); g.fillStroke(shade(col, -0.2));
            break;
        case 'card':
            body(-58, -36, 116, 72, 10, col);
            g.rr(-46, -20, 30, 22, 4); g.fillStroke('rgba(255,255,255,0.85)', '');
            g.rr(-8, -16, 52, 6, 3); g.fillStroke('rgba(255,255,255,0.7)', '');
            g.rr(-8, -2, 38, 6, 3); g.fillStroke('rgba(255,255,255,0.5)', '');
            break;
        default:
            body(-40, -40, 80, 80, 14, col);
    }
}
