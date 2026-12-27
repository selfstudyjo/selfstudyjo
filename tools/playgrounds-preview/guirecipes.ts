/**
 * The tasks students ask for most, done by clicks. Played by guiverify.ts on the real
 * portals like every other path; one that does not work is reported and never shipped.
 * `expect` = the commands the portal must have sent for the task to count as done.
 */
import type { DriveStep } from '@/utils/realDemos';

export interface GuiRecipe { title: string; keys: string; tool: string; steps: DriveStep[]; expect: string[] }
const g = 'main';
const click = (text: string, say?: string, optional?: boolean): DriveStep => ({ do: 'click', text, say, in: g, optional });
const type = (field: string, text: string, say?: string): DriveStep => ({ do: 'type', field, text, say, in: g });
const pick = (field: string, text: string, say?: string): DriveStep => ({ do: 'select', field, text, say, in: g });
const tick = (text: string, say?: string): DriveStep => ({ do: 'check', text, say, in: g });
const look = (text: string, say?: string): DriveStep => ({ do: 'look', text, say, in: g });

/* Azure: find the service, press Create, put it in a new resource group. */
const az = (service: string, why: string): DriveStep[] => [
    { do: 'type', field: 'Search resources, services', text: service, say: `${why} I search for ${service} at the top and open it.`, in: 'top' },
    { do: 'open', text: service, in: 'top' },
];
const azNew = (service: string, why: string): DriveStep[] => [...az(service, why),
    click('Create', 'Then I press Create.'),
    click('Create new', 'Every resource lives in a resource group, so I create one here.'),
    type('New resource group name', 'rg-demo-gui'), click('OK')];
const azEnd = (what: string): DriveStep[] => [
    click('Review + create', 'Review and create checks the form for mistakes.'),
    click('Create', `The validation passed, so I press Create, and Azure deploys the ${what}.`),
    look('Your deployment is complete', 'The deployment is complete.')];

/** SQL and code are written in the product's own editor, then run with its button. */
const sql = (text: string, say?: string): DriveStep => ({ do: 'write', text, say, in: g });
const nav = (text: string, say?: string): DriveStep => ({ do: 'click', text, say, in: 'nav' });
/* AWS: the search box at the top, the service, then a page of its left menu. */
const aws = (service: string, page: string, why: string): DriveStep[] => [
    { do: 'type', field: 'Search', text: service, say: `${why} I type ${service} in the search box at the top and open it.`, in: 'top' },
    { do: 'open', text: service, in: 'top' },
    ...(page ? [click(page, `I choose ${page} in the menu on the left.`)] : [])];

export const GUI_RECIPES: Record<string, GuiRecipe[]> = {
    'play-azure': [
        { title: 'Create a virtual machine', keys: 'virtual machine vm server compute linux windows launch', tool: 'azure_portal', expect: ['az vm create'],
          steps: [...azNew('Virtual machines', 'A virtual machine is a computer that runs in Azure.'),
              type('Virtual machine name', 'vm-demo-gui', 'The machine needs a name.'),
              pick('Image', 'Ubuntu2204', 'The image is its operating system. This is Ubuntu Linux.'),
              pick('Size', 'Standard_B1s', 'The size sets the processors, the memory and the price. This is a small one.'), ...azEnd('virtual machine')] },
        { title: 'Create a storage account', keys: 'storage account blob files data', tool: 'azure_portal', expect: ['az storage account create'],
          steps: [...azNew('Storage accounts', 'A storage account keeps files, blobs and queues.'),
              type('Storage account name', 'noordemogui', 'The name must be unique in the whole of Azure, with lowercase letters and numbers only.'),
              pick('Redundancy', 'Locally-redundant storage (LRS)', 'Locally redundant keeps three copies in one data center. It is the cheapest.'), ...azEnd('storage account')] },
        { title: 'Create a virtual network', keys: 'virtual network vnet subnet networking address', tool: 'azure_portal', expect: ['az network vnet create'],
          steps: [...azNew('Virtual networks', 'A virtual network is your own private network in Azure.'),
              type('Virtual network name', 'vnet-demo-gui', 'I give it a name.'),
              click('IP addresses', 'On this tab I check the addresses.'), look('IPv4 address space', 'This is the address range of the network, with one subnet inside it.'), ...azEnd('network')] },
        { title: 'Create a network security group', keys: 'network security group nsg firewall rules traffic', tool: 'azure_portal', expect: ['az network nsg create'],
          steps: [...azNew('Network security groups', 'A network security group is a list of rules that allow or block traffic.'),
              type('Name', 'nsg-demo-gui', 'I give it a name.'), ...azEnd('security group')] },
        { title: 'Create a public IP address', keys: 'public ip address internet', tool: 'azure_portal', expect: ['az network public-ip create'],
          steps: [...azNew('Public IP addresses', 'A public IP address makes a resource reachable from the internet.'), type('Name', 'pip-demo-gui', 'I give it a name.'), ...azEnd('address')] },
    ],
    'play-aws': [
        { title: 'Create an S3 bucket', keys: 's3 bucket storage create files object', tool: 'aws_console', expect: ['aws s3 mb'],
          steps: [...aws('S3', 'General purpose buckets', 'S3 stores files, called objects, in buckets.'), click('Create bucket', 'I press Create bucket.'),
              type('Bucket name', 'noor-demo-bucket-gui', 'A bucket name must be unique in the whole of AWS.'),
              click('Create bucket', 'The safe defaults are fine: public access is blocked and encryption is on. I press Create bucket.'), look('noor-demo-bucket-gui', 'And here it is in the list.')] },
        { title: 'Create a security group and allow web traffic', keys: 'security group firewall port http inbound rule traffic', tool: 'aws_console', expect: ['aws ec2 create-security-group'],
          steps: [...aws('EC2', 'Security Groups', 'A security group is the firewall of an instance.'), click('Create security group', 'I press Create security group.'),
              type('Security group name', 'demo-web-gui', 'It needs a name'), type('Description', 'Web traffic', 'and a description.'),
              click('Create security group', 'And I create it.')] },
        { title: 'Create an IAM user', keys: 'iam user account access permissions identity', tool: 'aws_console', expect: ['aws iam create-user'],
          steps: [...aws('IAM', 'Users', 'IAM decides who may do what in your account.'), click('Create user', 'I press Create user.'),
              type('User name', 'demo-dev-gui', 'This is the name the person signs in with.'), click('Next', 'Next, the permissions.'), click('Next', 'I leave them empty for now: a new user may do nothing until you allow it.'),
              click('Create user', 'And I create the user.')] },
        { title: 'Create a role for a service', keys: 'iam role service trust policy assume lambda', tool: 'aws_console', expect: ['aws iam create-role'],
          steps: [...aws('IAM', 'Roles', 'A role gives permissions to a service instead of a person.'), click('Create role', 'I press Create role.'),
              pick('Service or use case', 'Lambda', 'This role is for Lambda functions.'), click('Next', 'Next, the permissions.'), click('Next', 'And the name.'),
              type('Role name', 'demo-lambda-role-gui'), click('Create role', 'I create the role.')] },
        { title: 'Create a Lambda function', keys: 'lambda function serverless code run', tool: 'aws_console', expect: ['aws lambda create-function'],
          steps: [...aws('Lambda', '', 'Lambda runs your code without a server to manage.'), click('Create function', 'I press Create function.'),
              type('Function name', 'demo-hello-gui', 'I name the function.'), pick('Runtime', 'Python 3.12', 'The runtime is the language it is written in.'),
              click('Create function', 'AWS makes a basic role for it, and I press Create function.')] },
        { title: 'Create a database (RDS)', keys: 'rds database sql postgres relational', tool: 'aws_console', expect: ['aws rds create-db-instance'],
          steps: [...aws('RDS', 'Databases', 'RDS runs a relational database for you.'), click('Create database', 'I press Create database.'),
              click('PostgreSQL', 'I choose the engine, PostgreSQL.'), type('DB instance identifier', 'demo-db-gui', 'I name the database server.'),
              type('Master password', 'Demo-pass-2026', 'And I set the password of its administrator'), type('Confirm master password', 'Demo-pass-2026', 'twice.'),
              click('Create database', 'And I create it.')] },
        { title: 'Create a DynamoDB table', keys: 'dynamodb table nosql key', tool: 'aws_console', expect: ['aws dynamodb create-table'],
          steps: [...aws('DynamoDB', 'Tables', 'DynamoDB is a database without a fixed structure.'), click('Create table', 'I press Create table.'), type('Table name', 'DemoNotesGui', 'I name the table.'),
              type('Partition key', 'id', 'Every item needs a key that identifies it.'), click('Create table', 'And I create it.')] },
        { title: 'Create a VPC', keys: 'vpc network private cidr cloud', tool: 'aws_console', expect: ['aws ec2 create-vpc'],
          steps: [...aws('VPC', 'Your VPCs', 'A VPC is your own private network in AWS.'), click('Create VPC', 'I press Create VPC.'),
              type('Name tag', 'demo-vpc-gui', 'I name it.'), type('IPv4 CIDR', '10.20.0.0/16', 'This is its range of addresses.'), click('Create VPC', 'And I create it.')] },
    ],
    'play-docker': [
        { title: 'Run a web server in a container', keys: 'container run nginx web server port start image how works', tool: 'docker_desktop', expect: ['docker run'],
          steps: [nav('Images', 'An image is a packaged application. These are the images on this computer.'), type('Search images', 'nginx', 'I look for nginx, a web server.'),
              click('Run', 'I press Run, to start a container from it.'), click('Optional settings', 'Here are its settings.'), type('Container name', 'web-gui', 'I name the container'),
              click('Add port'), type('Container port', '80'), type('Host port', '8088', 'and publish it on port 8088 of this computer.'), { do: 'click', text: 'Run', say: 'And I run it.', in: 'dialog' }] },
    ],
    'play-kubernetes': [
        { title: 'Deploy an application', keys: 'deploy deployment application pod pods create run how works', tool: 'k8s_dashboard', expect: ['kubectl create deployment'],
          steps: [{ do: 'click', text: 'Create new resource', say: 'The plus button creates something new in the cluster.', in: 'top' }, click('Create from form', 'I choose the form, so no file is needed.'),
              type('App name', 'web-gui', 'The name of the application,'), type('Container image', 'nginx', 'the image it runs,'), type('Number of pods', '2', 'and how many copies of it.'),
              click('Deploy', 'I press Deploy, and Kubernetes starts the pods.')] },
    ],
    'play-jenkins': [
        { title: 'Create a pipeline job', keys: 'job pipeline create new item build', tool: 'jenkins_ui', expect: ['jenkins-cli create-job'],
          steps: [nav('New Item', 'Everything Jenkins runs is a job. I press New Item.'), type('Enter an item name', 'demo-gui', 'I name the job'),
              click('Pipeline', 'and choose Pipeline.'), click('OK', 'I press OK.'), click('Save', 'And I save it.')] },
    ],
    'play-git': [
        { title: 'Create a repository and make a commit', keys: 'git github repository commit create init save changes how works', tool: 'github_desktop', expect: ['git init'],
          steps: [click('create a repository', 'This folder is not a repository yet, so I create one.'), click('Create repository', 'I press Create repository.'),
              { do: 'click', text: 'Changes', say: 'Changes lists every file that is new or different.', in: 'tab' }, type('Summary', 'First commit', 'A commit needs a short summary of what changed.'),
              tick('Include all changes', 'I tick the files to save,'), click('Commit', 'And I press Commit. The files are now saved in the history.')] },
        { title: 'Create a branch', keys: 'git branch create switch new feature', tool: 'github_desktop', expect: ['git init'],
          steps: [click('create a repository', 'First a repository.'), click('Create repository'), type('Summary', 'First commit', 'And a first commit.'), tick('Include all changes'), click('Commit'),
              { do: 'click', text: 'Branch > New branch', say: 'Now I open the Branch menu and choose New branch.', in: 'top' }, type('Name', 'feature-gui', 'I name the branch,'), click('Create branch', 'and create it. Work here does not touch the main branch.')] },
    ],
    'play-bigdata': [
        { title: 'Create a folder in HDFS', keys: 'hdfs folder directory create files hadoop storage', tool: 'ambari', expect: ['hdfs dfs -mkdir'],
          steps: [{ do: 'click', text: 'Ambari Views > Files View', say: 'Ambari has a view for the files of the cluster. I open Files View.', in: 'top' }, click('New Folder', 'I press New Folder.'), type('Folder name', 'demo-gui', 'I name it,'), click('Add', 'and add it.')] },
        { title: 'Check the health of the cluster', keys: 'cluster health services status hdfs yarn hosts dashboard hadoop how works', tool: 'ambari', expect: [],
          steps: [nav('Dashboard', 'The dashboard shows the whole cluster at a glance.'), nav('HDFS', 'HDFS is the storage service. Here are its parts and whether they run.'), nav('YARN', 'YARN shares the processors and the memory between jobs.'), nav('Hosts', 'And these are the machines of the cluster.')] },
        { title: 'Run a Spark SQL query', keys: 'spark sql query run analyze data job', tool: 'spark_ui', expect: ['spark-sql'],
          steps: [look('Submit an application to the cluster', 'Here I send work to Spark.'), tick('Spark SQL query', 'I choose a Spark SQL query.'), click('Run', 'The query counts the orders of each country. I press Run.'), look('App ID', 'Every run is an application, listed here.')] },
    ],
    'play-dataquality': [
        { title: 'Find a dataset and its owner', keys: 'dataset search catalog find owner metadata datahub how works', tool: 'datahub_ui', expect: [],
          steps: [type('Search', 'customers', 'DataHub is a search engine for data. I look for customers.'), { do: 'open', text: 'customers', in: 'top' }, look('Schema', 'Here are its columns, its owners and where the data comes from.')] },
        { title: 'Check the data quality incidents', keys: 'incident quality monitor alert observe freshness', tool: 'datahub_ui', expect: [],
          steps: [nav('Monitors', 'A monitor watches a table: is it fresh, is it complete?'), nav('Incidents', 'When a monitor fails, it opens an incident here.')] },
        { title: 'Find personal data that is not masked', keys: 'pii personal data privacy mask audit gdpr compliance', tool: 'datahub_ui', expect: [],
          steps: [nav('PII Audit', 'This page finds columns that hold personal data.'), look('Unmasked', 'Any column listed as unmasked can be read by everyone with access.')] },
    ],
    'play-roblox': [
        { title: 'Add a part to the game', keys: 'part block add create build insert workspace how works', tool: 'roblox_studio', expect: [],
          steps: [{ do: 'click', text: 'HOME', say: 'The Home tab has the tools you use most.', in: 'tab' }, click('Part', 'I press Part, and a block appears in the game.'), look('Workspace', 'In the Explorer it is inside Workspace, where everything visible lives.')] },
        { title: 'Add a script and test the game', keys: 'script code lua test play run program', tool: 'roblox_studio', expect: [],
          steps: [click('Script', 'I press Script: a script holds the rules of the game.'), click('Play', 'And I press Play, to test the game.'), look('Output', 'The Output window shows messages and errors.')] },
    ],
    'play-mlops': [
        { title: 'Create an experiment', keys: 'experiment create mlflow tracking runs how works', tool: 'mlflow', expect: ['mlflow experiments create'],
          steps: [click('New Experiment', 'An experiment groups the training runs of one idea. I press New Experiment.'), type('Experiment Name', 'demo-gui', 'I name it,'), click('Create', 'and create it.')] },
        { title: 'Register a model', keys: 'model register registry create version', tool: 'mlflow', expect: [],
          steps: [{ do: 'click', text: 'Models', say: 'The model registry keeps the versions of every model.', in: 'top' }, click('Create Model', 'I press Create Model.'), type('Model name', 'demo-gui', 'I name it,'), click('Create', 'and create it.')] },
    ],
    'play-postgres': [
        { title: 'Run a query in the Query Tool', keys: 'query sql select run table rows how works', tool: 'pgadmin', expect: [],
          steps: [nav('shop', 'I choose the shop database on the left.'), { do: 'click', text: 'Tools > Query Tool', say: 'In the Tools menu I open the Query Tool.', in: 'top' }, sql('SELECT city, COUNT(*) AS customers FROM customers GROUP BY city ORDER BY customers DESC LIMIT 5;', 'I write a query that counts the customers of each city.'),
              click('Execute script (F5)', 'I press Execute.'), look('Data Output', 'And here are the rows.')] },
        { title: 'See why a query is slow', keys: 'explain analyze slow plan performance index', tool: 'pgadmin', expect: [],
          steps: [nav('shop', 'I choose the shop database.'), { do: 'click', text: 'Tools > Query Tool', say: 'I open the Query Tool.', in: 'top' }, sql('SELECT * FROM orders WHERE customer_id = 42;', 'This query reads the orders of one customer.'), click('Explain Analyze (Shift+F7)', 'Explain Analyze runs it and shows how the database worked.')] },
    ],
    'play-snowflake': [
        { title: 'Run a query in a worksheet', keys: 'query sql worksheet select run table how works', tool: 'snowsight', expect: [],
          steps: [nav('Worksheets', 'In Snowflake you write SQL in a worksheet.'), click('ShopFlow - getting started', 'I open this one.'), sql('SELECT CURRENT_WAREHOUSE(), CURRENT_ROLE(), CURRENT_DATE();', 'This query asks which warehouse and which role I am using.'), click('Run', 'I press Run.'), look('Results', 'And the result is below.')] },
        { title: 'Create a warehouse', keys: 'warehouse compute create size suspend', tool: 'snowsight', expect: [],
          steps: [nav('Warehouses', 'A warehouse is the computing power that runs your queries.'), click('Warehouse', 'I press the plus button.'), type('Name', 'DEMO_GUI', 'I name it,'), click('Create', 'and create it. It suspends itself when nobody uses it.')] },
    ],
    'play-streaming': [
        { title: 'Create a Kafka topic', keys: 'kafka topic create partitions messages how works', tool: 'control_center', expect: ['kafka-topics'],
          steps: [nav('Topics', 'A topic is a named stream of messages.'), click('Add a topic', 'I press Add a topic.'), type('Topic name', 'demo-gui', 'I name it'), type('Number of partitions', '3', 'and give it 3 partitions, so 3 readers can share the work.'), click('Create with defaults', 'The other settings can stay. I create it.')] },
        { title: 'See the running Flink jobs', keys: 'flink job running stream status', tool: 'flink_ui', expect: [],
          steps: [nav('Overview', 'This is the state of the Flink cluster.'), nav('Running Jobs', 'These are the jobs that run now.'), nav('Task Managers', 'And these are the workers that run them.')] },
    ],
    'play-fabric': [
        { title: 'Create a workspace', keys: 'workspace create fabric how works', tool: 'fabric_portal', expect: ['fab mkdir'],
          steps: [nav('Workspaces', 'Everything in Fabric lives in a workspace.'), click('New workspace', 'I press New workspace.'), type('Name', 'ws-demo-gui', 'I name it,'), click('Apply', 'and press Apply.')] },
        { title: 'Create a lakehouse', keys: 'lakehouse create storage tables data', tool: 'fabric_portal', expect: ['fab mkdir'],
          steps: [nav('Workspaces', 'I start with a workspace.'), click('New workspace'), type('Name', 'ws-demo-gui'), pick('Capacity', 'cap-ops-f8', 'A capacity gives it computing power.'), click('Apply', 'I create it.'), click('New item', 'Now I press New item.'), click('Lakehouse', 'A lakehouse keeps files and tables together.'), type('Name', 'lh_demo_gui', 'I name it,'), click('Create', 'and create it.')] },
    ],
    'play-qa': [
        { title: 'Send an API request in Postman', keys: 'api request postman send get test rest how works', tool: 'postman', expect: [],
          steps: [look('GET', 'GET asks the server for data.'), click('Send', 'The address is ready. I press Send.'), look('200', 'Status 200 means it worked, and the answer is below.')] },
        { title: 'Run the automated tests', keys: 'playwright automated test run browser', tool: 'qa_runner', expect: [],
          steps: [click('Run all', 'I press Run all, and every test opens the shop and checks it.'), look('passed', 'Here is what passed and what failed.')] },
    ],
    'play-terraform': [
        { title: 'Plan and apply with HCP Terraform', keys: 'terraform plan apply run infrastructure create how works', tool: 'hcp_terraform', expect: [],
          steps: [click('default', 'A workspace holds one set of infrastructure. I open it.'), click('New run', 'I press New run.'), click('Start', 'And start it. First Terraform makes a plan: what it would create, change or delete.'), look('Plan', 'The plan is here to be read before anything changes.')] },
        { title: 'Create a workspace', keys: 'workspace create environment state', tool: 'hcp_terraform', expect: ['terraform workspace new'],
          steps: [click('New', 'I press New.'), click('Workspace', 'And choose Workspace.', true), click('CLI-Driven Workflow', 'I choose the command line workflow.'), type('Workspace Name', 'demo-gui', 'I name it,'), click('Create', 'and create it.')] },
    ],
    'play-cloudops': [
        { title: 'Create an incident in ServiceNow', keys: 'incident create servicenow ticket itsm report', tool: 'servicenow', expect: ['snow incident create'],
          steps: [{ do: 'click', text: 'All', say: 'All opens the menu of ServiceNow.', in: 'top' }, click('Create New', 'I choose Create New.'), type('Short description', 'Website is slow', 'One line that says what is wrong.'), click('Submit', 'And I submit it.')] },
        { title: 'See the running servers', keys: 'ec2 instance server running monitor aws', tool: 'aws_ops_console', expect: [],
          steps: [...aws('EC2', 'Instances', 'I look at the servers of this account.'), look('Instance state', 'Each row is one server, with its state and its health checks.')] },
    ],
    'play-hardware': [
        { title: 'Find a part and read its specification', keys: 'part specification cpu gpu memory motherboard search install how works', tool: 'hw_bench', expect: [],
          steps: [type('Search parts', 'Ryzen', 'The parts room has more than two hundred parts. I look for a processor.'), click('Ryzen', 'I choose this one.'), click('Spec', 'I open its specification: the socket, the cores and the power it needs.')] },
        { title: 'Check a computer for problems', keys: 'diagnostic check compatibility computer problem power on fix', tool: 'hw_bench', expect: [],
          steps: [click('Check compatibility', 'First, do the parts fit together?'), click('Full diagnostic', 'Then a full diagnostic.'), click('Power on', 'And I power it on.')] },
    ],
    'play-sre': [
        { title: 'Create a service level objective', keys: 'slo service level objective error budget create reliability', tool: 'sre_slo', expect: [],
          steps: [click('Create SLO', 'An objective says how reliable the service must be. I press Create SLO.')] },
        { title: 'Read the service dashboard in Grafana', keys: 'grafana dashboard metrics latency traffic errors monitor how works', tool: 'sre_grafana', expect: [],
          steps: [look('Service overview', 'This dashboard shows the four things that matter: traffic, errors, latency and load.'), nav('Alerting', 'Under Alerting are the rules that wake somebody up.'), nav('Dashboards', 'And here are all the dashboards.')] },
        { title: 'Open an incident', keys: 'incident open pagerduty on-call page respond', tool: 'sre_incidents', expect: [],
          steps: [click('New Incident', 'I press New Incident.')] },
        { title: 'Query a metric in Prometheus', keys: 'prometheus query metric promql graph targets', tool: 'sre_alerts', expect: [],
          steps: [type('Expression', 'up', 'I ask for the metric up: 1 means the server answers.'), click('Execute', 'I press Execute.'), click('Targets', 'Targets lists every server Prometheus watches.')] },
    ],
};
