/**
 * The Connectors library: MCP servers ready to switch on.
 *
 * Two shelves. The first is curated here: reference servers and vendor
 * connectors people actually reach for across productivity, communication,
 * developer tools, databases, ops, CRM, marketing, finance, design, files,
 * and AI. Each is written as a template with the fields it needs (a folder,
 * a token, a URL) so switching one on is filling in one or two boxes rather
 * than reading a README.
 *
 * The second shelf is the official MCP registry at
 * registry.modelcontextprotocol.io, searched and browsed live into the same
 * template shape, so thousands more community and vendor connectors are one
 * search away.
 *
 * A template becomes a server record (the shape agents.js keeps) through
 * `instantiate`, which puts the values into the arguments, the environment
 * and the headers where the template says they go. Nothing here runs
 * anything; a template is a description, and the record it makes is what
 * the runtime launches.
 */

const REGISTRY = 'https://registry.modelcontextprotocol.io/v0/servers';
const REGISTRY_TIMEOUT = 15000;

/**
 * Legacy category aliases kept so older agent tool calls and bookmarks keep
 * landing on the right shelf.
 */
const CATEGORY_ALIASES = {
    code: 'developer',
    chat: 'communication',
    agent: 'ai',
};

const CATEGORIES = [
    'productivity',
    'communication',
    'developer',
    'web',
    'data',
    'ops',
    'sales',
    'marketing',
    'finance',
    'design',
    'files',
    'ai',
    'other',
];

/**
 * A field a template asks for: `{ key, label, help, kind, required, secret,
 * placeholder, default }`. `kind` says where the value goes:
 *   env      an environment variable named `key`
 *   arg      a `{{key}}` placeholder in the arguments
 *   header   an HTTP header named `key` (http transport)
 *   url      a `{{key}}` placeholder in the URL
 *   flag     a `{{key}}` placeholder that becomes `flag` when the answer is
 *            yes, and nothing otherwise
 *   option   a `{{key}}` placeholder that becomes `option=value` when a
 *            value is given, and nothing otherwise
 */
const CURATED = [
    /* -------------------------------------------------------------- *
     * Files & Storage
     * -------------------------------------------------------------- */
    {
        id: 'filesystem',
        name: 'Filesystem',
        category: 'files',
        popular: true,
        tags: ['local', 'folders', 'disk', 'read', 'write'],
        description: 'Read, write, search and move files under the folders you name. The reference server.',
        homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-filesystem', '{{root}}'],
        fields: [
            { key: 'root', label: 'Folder', kind: 'arg', required: true, placeholder: 'C:\\projects\\site', help: 'The connector sees this folder and nothing above it.' },
        ],
    },
    {
        id: 'google-drive',
        name: 'Google Drive',
        category: 'files',
        icon: 'googledrive',
        popular: true,
        tags: ['google', 'docs', 'sheets', 'storage', 'cloud'],
        description: 'Search, read and organize files and documents stored in Google Drive.',
        homepage: 'https://github.com/modelcontextprotocol/servers-archived/tree/main/src/gdrive',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-gdrive'],
        fields: [
            { key: 'GDRIVE_CREDENTIALS_PATH', label: 'Credentials JSON path', kind: 'env', required: true, placeholder: 'C:\\Users\\me\\gdrive-credentials.json' },
        ],
    },
    {
        id: 'dropbox',
        name: 'Dropbox',
        category: 'files',
        icon: 'dropbox',
        tags: ['cloud', 'storage', 'sync', 'files'],
        description: 'List, read, upload and share files in your Dropbox account.',
        homepage: 'https://www.dropbox.com/developers',
        transport: 'http',
        url: 'https://gateway.pipeworx.io/dropbox/mcp',
        fields: [
            { key: 'Authorization', label: 'Access token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'sl.…' },
        ],
    },
    {
        id: 'box',
        name: 'Box',
        category: 'files',
        icon: 'box',
        tags: ['cloud', 'enterprise', 'documents', 'storage'],
        description: 'Search, read and manage files and folders in Box. Needs uv (Python).',
        homepage: 'https://pypi.org/project/mcp-server-box/',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-server-box'],
        fields: [
            { key: 'BOX_DEVELOPER_TOKEN', label: 'Developer token', kind: 'env', required: true, secret: true, placeholder: 'Box token' },
        ],
    },
    {
        id: 'markitdown',
        name: 'MarkItDown',
        category: 'files',
        tags: ['pdf', 'docx', 'xlsx', 'pptx', 'convert', 'markdown', 'microsoft'],
        description: 'Convert PDF, Word, Excel, PowerPoint and HTML files into clean Markdown. Needs uv (Python).',
        homepage: 'https://github.com/microsoft/markitdown',
        transport: 'stdio',
        command: 'uvx',
        args: ['markitdown-mcp'],
        fields: [],
    },

    /* -------------------------------------------------------------- *
     * Productivity
     * -------------------------------------------------------------- */
    {
        id: 'notion',
        name: 'Notion',
        category: 'productivity',
        icon: 'notion',
        popular: true,
        tags: ['wiki', 'docs', 'notes', 'databases', 'pages'],
        description: 'Search, read, create and update Notion pages, blocks and databases.',
        homepage: 'https://github.com/makenotion/notion-mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@notionhq/notion-mcp-server'],
        fields: [
            { key: 'NOTION_TOKEN', label: 'Integration token', kind: 'env', required: true, secret: true, placeholder: 'ntn_…', help: 'Create an internal integration at notion.so/profile/integrations and share pages with it.' },
        ],
    },
    {
        id: 'linear',
        name: 'Linear',
        category: 'productivity',
        icon: 'linear',
        popular: true,
        tags: ['issues', 'tasks', 'projects', 'sprints', 'tracker'],
        description: 'Create, search and update issues, projects, cycles and comments on Linear.',
        homepage: 'https://linear.app/docs/mcp',
        transport: 'http',
        url: 'https://mcp.linear.app/mcp',
        fields: [
            { key: 'Authorization', label: 'API key', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'lin_api_…' },
        ],
    },
    {
        id: 'jira',
        name: 'Jira',
        category: 'productivity',
        icon: 'jira',
        popular: true,
        tags: ['atlassian', 'issues', 'sprints', 'tickets', 'agile'],
        description: 'Search issues, update transitions, add comments and inspect boards in Jira.',
        homepage: 'https://www.atlassian.com/platform/remote-mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-jira'],
        fields: [
            { key: 'JIRA_URL', label: 'Site URL', kind: 'env', required: true, placeholder: 'https://your-team.atlassian.net' },
            { key: 'JIRA_EMAIL', label: 'Account email', kind: 'env', required: true, placeholder: 'you@company.com' },
            { key: 'JIRA_API_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'ATATT…' },
        ],
    },
    {
        id: 'confluence',
        name: 'Confluence',
        category: 'productivity',
        icon: 'confluence',
        tags: ['atlassian', 'wiki', 'docs', 'knowledge'],
        description: 'Search spaces, read documentation pages and publish updates in Confluence.',
        homepage: 'https://www.atlassian.com/platform/remote-mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-confluence'],
        fields: [
            { key: 'CONFLUENCE_URL', label: 'Site URL', kind: 'env', required: true, placeholder: 'https://your-team.atlassian.net/wiki' },
            { key: 'CONFLUENCE_EMAIL', label: 'Account email', kind: 'env', required: true, placeholder: 'you@company.com' },
            { key: 'CONFLUENCE_API_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'ATATT…' },
        ],
    },
    {
        id: 'atlassian',
        name: 'Atlassian Cloud',
        category: 'productivity',
        icon: 'jira',
        tags: ['jira', 'confluence', 'compass', 'remote'],
        description: 'Atlassian\'s hosted remote server covering Jira and Confluence together.',
        homepage: 'https://www.atlassian.com/platform/remote-mcp-server',
        transport: 'http',
        url: 'https://mcp.atlassian.com/v2/mcp',
        fields: [
            { key: 'Authorization', label: 'Bearer token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'google-calendar',
        name: 'Google Calendar',
        category: 'productivity',
        icon: 'googlecalendar',
        popular: true,
        tags: ['schedule', 'events', 'meetings', 'google'],
        description: 'List events, check availability and create or update meetings on Google Calendar.',
        homepage: 'https://www.npmjs.com/package/mcp-server-google-calendar',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-google-calendar'],
        fields: [
            { key: 'GOOGLE_CREDENTIALS_PATH', label: 'Credentials JSON path', kind: 'env', required: true, placeholder: 'C:\\Users\\me\\gcal-credentials.json' },
        ],
    },
    {
        id: 'airtable',
        name: 'Airtable',
        category: 'productivity',
        icon: 'airtable',
        popular: true,
        tags: ['spreadsheet', 'database', 'tables', 'records'],
        description: 'Inspect bases, query tables and create or update records in Airtable.',
        homepage: 'https://github.com/domdomegg/airtable-mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'airtable-mcp-server'],
        fields: [
            { key: 'AIRTABLE_API_KEY', label: 'Personal access token', kind: 'env', required: true, secret: true, placeholder: 'pat…' },
        ],
    },
    {
        id: 'asana',
        name: 'Asana',
        category: 'productivity',
        icon: 'asana',
        tags: ['tasks', 'projects', 'workflows', 'teams'],
        description: 'Search tasks, inspect projects and update work items in Asana. Needs uv (Python).',
        homepage: 'https://developers.asana.com/',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcparmory-asana'],
        fields: [
            { key: 'ASANA_ACCESS_TOKEN', label: 'Personal access token', kind: 'env', required: true, secret: true, placeholder: '2/…' },
        ],
    },
    {
        id: 'clickup',
        name: 'ClickUp',
        category: 'productivity',
        icon: 'clickup',
        tags: ['tasks', 'lists', 'spaces', 'projects'],
        description: 'Browse workspaces, lists and tasks and update status or comments in ClickUp.',
        homepage: 'https://www.npmjs.com/package/mcp-server-clickup',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-clickup'],
        fields: [
            { key: 'CLICKUP_API_KEY', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'pk_…' },
        ],
    },
    {
        id: 'monday',
        name: 'monday.com',
        category: 'productivity',
        icon: 'mondaydotcom',
        tags: ['boards', 'tasks', 'projects', 'crm'],
        description: 'Read and update boards, items and columns on monday.com\'s hosted MCP server.',
        homepage: 'https://developer.monday.com/',
        transport: 'http',
        url: 'https://mcp.monday.com/mcp',
        fields: [
            { key: 'Authorization', label: 'API token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'eyJ…' },
        ],
    },
    {
        id: 'trello',
        name: 'Trello',
        category: 'productivity',
        icon: 'trello',
        tags: ['kanban', 'boards', 'cards', 'lists'],
        description: 'Read boards and lists, create cards and move tasks across columns in Trello.',
        homepage: 'https://www.npmjs.com/package/mcp-server-trello',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-trello'],
        fields: [
            { key: 'TRELLO_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'API key' },
            { key: 'TRELLO_TOKEN', label: 'Token', kind: 'env', required: true, secret: true, placeholder: 'ATTA…' },
        ],
    },
    {
        id: 'todoist',
        name: 'Todoist',
        category: 'productivity',
        icon: 'todoist',
        tags: ['tasks', 'todos', 'reminders', 'projects'],
        description: 'Create, complete, filter and organize tasks and projects on Todoist.',
        homepage: 'https://ai.todoist.net/mcp',
        transport: 'http',
        url: 'https://ai.todoist.net/mcp',
        fields: [
            { key: 'Authorization', label: 'API token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Todoist token' },
        ],
    },
    {
        id: 'obsidian',
        name: 'Obsidian',
        category: 'productivity',
        icon: 'obsidian',
        tags: ['notes', 'vault', 'markdown', 'knowledge', 'pkm'],
        description: 'Search, read and edit Markdown notes inside a local Obsidian vault.',
        homepage: 'https://www.npmjs.com/package/mcp-server-obsidian',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-obsidian', '{{vault}}'],
        fields: [
            { key: 'vault', label: 'Vault folder', kind: 'arg', required: true, placeholder: 'C:\\Users\\me\\Documents\\Obsidian' },
        ],
    },
    {
        id: 'calendly',
        name: 'Calendly',
        category: 'productivity',
        icon: 'calendly',
        tags: ['scheduling', 'meetings', 'bookings', 'calendar'],
        description: 'Check scheduled events, invitees and event types in Calendly. Needs uv (Python).',
        homepage: 'https://developer.calendly.com/',
        transport: 'stdio',
        command: 'uvx',
        args: ['calendly-mcp'],
        fields: [
            { key: 'CALENDLY_API_KEY', label: 'Personal access token', kind: 'env', required: true, secret: true, placeholder: 'eyJ…' },
        ],
    },
    {
        id: 'zoom',
        name: 'Zoom',
        category: 'productivity',
        icon: 'zoom',
        tags: ['meetings', 'video', 'recordings', 'webinars'],
        description: 'List meetings, schedule calls and inspect recordings in Zoom.',
        homepage: 'https://developers.zoom.us/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@wirecat/zoom-cli'],
        fields: [
            { key: 'ZOOM_ACCOUNT_ID', label: 'Account ID', kind: 'env', required: true, placeholder: 'Account ID' },
            { key: 'ZOOM_CLIENT_ID', label: 'Client ID', kind: 'env', required: true, placeholder: 'Client ID' },
            { key: 'ZOOM_CLIENT_SECRET', label: 'Client secret', kind: 'env', required: true, secret: true, placeholder: 'Client secret' },
        ],
    },
    {
        id: 'outlook-calendar',
        name: 'Outlook Calendar',
        category: 'productivity',
        icon: 'microsoftoutlook',
        tags: ['microsoft', 'office365', 'calendar', 'meetings'],
        description: 'Check availability, view events and schedule meetings in Microsoft Outlook.',
        homepage: 'https://learn.microsoft.com/graph/',
        transport: 'http',
        url: 'https://outlook-calendar.mintmcp.com/mcp',
        fields: [
            { key: 'Authorization', label: 'Access token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'google-docs',
        name: 'Google Docs',
        category: 'productivity',
        icon: 'googledocs',
        tags: ['google', 'documents', 'writing', 'workspace'],
        description: 'Read, draft and edit Google Docs documents via Google Drive credentials.',
        homepage: 'https://developers.google.com/docs/api',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-gdrive'],
        fields: [
            { key: 'GDRIVE_CREDENTIALS_PATH', label: 'Credentials JSON path', kind: 'env', required: true, placeholder: 'C:\\Users\\me\\google-credentials.json' },
        ],
    },
    {
        id: 'google-sheets',
        name: 'Google Sheets',
        category: 'productivity',
        icon: 'googlesheets',
        tags: ['google', 'spreadsheets', 'tables', 'csv'],
        description: 'Read ranges, update cells and inspect sheets in Google Spreadsheets.',
        homepage: 'https://developers.google.com/sheets/api',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-gsheets'],
        fields: [
            { key: 'GOOGLE_PROJECT_ID', label: 'Google Cloud project ID', kind: 'env', required: true, placeholder: 'my-project' },
            { key: 'GOOGLE_APPLICATION_CREDENTIALS', label: 'Service account JSON path', kind: 'env', required: true, placeholder: 'C:\\Users\\me\\service-account.json' },
        ],
    },

    /* -------------------------------------------------------------- *
     * Communication
     * -------------------------------------------------------------- */
    {
        id: 'slack',
        name: 'Slack',
        category: 'communication',
        icon: 'slack',
        popular: true,
        tags: ['chat', 'channels', 'messages', 'team'],
        description: 'Read channels, search threads and post messages with a Slack bot token.',
        homepage: 'https://github.com/modelcontextprotocol/servers-archived/tree/main/src/slack',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-slack'],
        fields: [
            { key: 'SLACK_BOT_TOKEN', label: 'Bot token', kind: 'env', required: true, secret: true, placeholder: 'xoxb-…' },
            { key: 'SLACK_TEAM_ID', label: 'Team id', kind: 'env', required: true, placeholder: 'T0…' },
        ],
    },
    {
        id: 'gmail',
        name: 'Gmail',
        category: 'communication',
        icon: 'gmail',
        popular: true,
        tags: ['email', 'google', 'inbox', 'mail'],
        description: 'Search messages, read threads, draft replies and organize labels in Gmail.',
        homepage: 'https://www.npmjs.com/package/mcp-server-gmail',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-gmail'],
        fields: [
            { key: 'GMAIL_CREDENTIALS_PATH', label: 'Credentials JSON path', kind: 'env', required: true, placeholder: 'C:\\Users\\me\\gmail-credentials.json' },
        ],
    },
    {
        id: 'discord',
        name: 'Discord',
        category: 'communication',
        icon: 'discord',
        popular: true,
        tags: ['chat', 'servers', 'channels', 'community'],
        description: 'Read channels, send messages and inspect servers through a Discord bot.',
        homepage: 'https://www.npmjs.com/package/mcp-server-discord',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-discord'],
        fields: [
            { key: 'DISCORD_TOKEN', label: 'Bot token', kind: 'env', required: true, secret: true, placeholder: 'Bot token' },
        ],
    },
    {
        id: 'outlook',
        name: 'Microsoft Outlook',
        category: 'communication',
        icon: 'microsoftoutlook',
        tags: ['email', 'microsoft', 'office365', 'mail'],
        description: 'Read, search, draft and send emails through Microsoft Outlook.',
        homepage: 'https://www.npmjs.com/package/microsoft-outlook-mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'microsoft-outlook-mcp'],
        fields: [
            { key: 'MS_CLIENT_ID', label: 'Azure App Client ID', kind: 'env', required: true, placeholder: '00000000-0000-…' },
            { key: 'MS_TENANT_ID', label: 'Tenant ID (optional)', kind: 'env', required: false, placeholder: 'common' },
        ],
    },
    {
        id: 'resend',
        name: 'Resend',
        category: 'communication',
        icon: 'resend',
        tags: ['email', 'transactional', 'smtp', 'api'],
        description: 'Send transactional emails, inspect delivery logs and manage domains on Resend.',
        homepage: 'https://resend.com/docs/mcp',
        transport: 'http',
        url: 'https://mcp.resend.com/mcp',
        fields: [
            { key: 'Authorization', label: 'API key', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 're_…' },
        ],
    },
    {
        id: 'twilio',
        name: 'Twilio',
        category: 'communication',
        icon: 'twilio',
        tags: ['sms', 'voice', 'phone', 'whatsapp', 'messaging'],
        description: 'Send SMS messages, look up phone numbers and manage Twilio communications.',
        homepage: 'https://github.com/twilio-labs/mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@twilio-alpha/mcp', '{{accountSid}}/{{apiKey}}:{{apiSecret}}'],
        fields: [
            { key: 'accountSid', label: 'Account SID', kind: 'arg', required: true, placeholder: 'AC…' },
            { key: 'apiKey', label: 'API key SID', kind: 'arg', required: true, placeholder: 'SK…' },
            { key: 'apiSecret', label: 'API key secret', kind: 'arg', required: true, secret: true, placeholder: 'Secret' },
        ],
    },
    {
        id: 'sendgrid',
        name: 'SendGrid',
        category: 'communication',
        icon: 'sendgrid',
        tags: ['email', 'transactional', 'campaigns', 'twilio'],
        description: 'Send emails, manage contact lists and check email stats on SendGrid. Needs uv (Python).',
        homepage: 'https://docs.sendgrid.com/',
        transport: 'stdio',
        command: 'uvx',
        args: ['sendgrid-mcp-secure'],
        fields: [
            { key: 'SENDGRID_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'SG.…' },
        ],
    },
    {
        id: 'mailgun',
        name: 'Mailgun',
        category: 'communication',
        icon: 'mailgun',
        tags: ['email', 'smtp', 'deliverability', 'logs'],
        description: 'Send email, inspect delivery events and manage domains on Mailgun.',
        homepage: 'https://documentation.mailgun.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mailgun-mcp'],
        fields: [
            { key: 'MAILGUN_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'key-…' },
            { key: 'MAILGUN_DOMAIN', label: 'Domain', kind: 'env', required: true, placeholder: 'mg.example.com' },
        ],
    },
    {
        id: 'postmark',
        name: 'Postmark',
        category: 'communication',
        icon: 'postmark',
        tags: ['email', 'transactional', 'bounces', 'templates'],
        description: 'Send transactional messages and check bounces and templates on Postmark.',
        homepage: 'https://postmarkapp.com/developer',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@mrfentmen/postmark-mcp'],
        fields: [
            { key: 'POSTMARK_SERVER_TOKEN', label: 'Server API token', kind: 'env', required: true, secret: true, placeholder: 'Server token' },
        ],
    },
    {
        id: 'intercom',
        name: 'Intercom',
        category: 'communication',
        icon: 'intercom',
        tags: ['support', 'chat', 'customers', 'helpdesk'],
        description: 'Search customer conversations, contacts and help articles in Intercom.',
        homepage: 'https://developers.intercom.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'claude-intercom'],
        fields: [
            { key: 'INTERCOM_ACCESS_TOKEN', label: 'Access token', kind: 'env', required: true, secret: true, placeholder: 'dG9r…' },
        ],
    },
    {
        id: 'zendesk',
        name: 'Zendesk',
        category: 'communication',
        icon: 'zendesk',
        tags: ['support', 'tickets', 'helpdesk', 'customers'],
        description: 'Read tickets, reply to customers and search your Zendesk help center.',
        homepage: 'https://developer.zendesk.com/',
        transport: 'http',
        url: 'https://mcp.swifteq.com/api/mcp/mcp',
        fields: [
            { key: 'Authorization', label: 'API token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'freshdesk',
        name: 'Freshdesk',
        category: 'communication',
        icon: 'freshdesk',
        tags: ['support', 'tickets', 'helpdesk'],
        description: 'View support tickets, add replies and look up contacts in Freshdesk.',
        homepage: 'https://developers.freshdesk.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@mrfentmen/freshdesk-mcp'],
        fields: [
            { key: 'FRESHDESK_DOMAIN', label: 'Subdomain', kind: 'env', required: true, placeholder: 'yourcompany.freshdesk.com' },
            { key: 'FRESHDESK_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'API key' },
        ],
    },
    {
        id: 'telegram',
        name: 'Telegram',
        category: 'communication',
        icon: 'telegram',
        tags: ['chat', 'bot', 'messaging', 'alerts'],
        description: 'Send updates and interact with chats through a Telegram MCP gateway.',
        homepage: 'https://core.telegram.org/bots/api',
        transport: 'http',
        url: 'https://awraiter.ai/mcp',
        fields: [
            { key: 'Authorization', label: 'Bot or API token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'whatsapp',
        name: 'WhatsApp',
        category: 'communication',
        icon: 'whatsapp',
        tags: ['chat', 'messaging', 'mobile'],
        description: 'Read and send WhatsApp messages through a hosted WhatsApp MCP bridge.',
        homepage: 'https://developers.facebook.com/docs/whatsapp',
        transport: 'http',
        url: 'https://api.izap.ai/mcp',
        fields: [
            { key: 'Authorization', label: 'API key', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'microsoft-teams',
        name: 'Microsoft Teams',
        category: 'communication',
        icon: 'microsoftteams',
        tags: ['chat', 'channels', 'microsoft', 'meetings'],
        description: 'Read channel discussions and post updates to Microsoft Teams.',
        homepage: 'https://learn.microsoft.com/microsoftteams/',
        transport: 'http',
        url: 'https://teams.mintmcp.com/mcp',
        fields: [
            { key: 'Authorization', label: 'Access token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },

    /* -------------------------------------------------------------- *
     * Developer
     * -------------------------------------------------------------- */
    {
        id: 'github',
        name: 'GitHub',
        category: 'developer',
        icon: 'github',
        popular: true,
        tags: ['code', 'git', 'repos', 'issues', 'pull requests', 'actions'],
        description: 'Repositories, issues, pull requests, code search and workflows on GitHub\'s hosted server.',
        homepage: 'https://github.com/github/github-mcp-server',
        transport: 'http',
        url: 'https://api.githubcopilot.com/mcp/',
        fields: [
            { key: 'Authorization', label: 'Personal access token', kind: 'header', required: true, secret: true, placeholder: 'github_pat_…', prefix: 'Bearer ', help: 'A fine-grained token with the repository scopes you want the agent to have.' },
        ],
    },
    {
        id: 'github-local',
        name: 'GitHub (local, Docker)',
        category: 'developer',
        icon: 'github',
        tags: ['code', 'git', 'docker', 'repos', 'self-hosted'],
        description: 'The same GitHub server run locally in Docker, for a token that must not leave this machine.',
        homepage: 'https://github.com/github/github-mcp-server',
        transport: 'stdio',
        command: 'docker',
        args: ['run', '-i', '--rm', '-e', 'GITHUB_PERSONAL_ACCESS_TOKEN', 'ghcr.io/github/github-mcp-server'],
        fields: [
            { key: 'GITHUB_PERSONAL_ACCESS_TOKEN', label: 'Personal access token', kind: 'env', required: true, secret: true, placeholder: 'github_pat_…' },
        ],
    },
    {
        id: 'git',
        name: 'Git',
        category: 'developer',
        icon: 'git',
        tags: ['code', 'repo', 'diff', 'commit', 'branch'],
        description: 'Status, log, diff, commit and branch operations on one repository. Needs uv (Python).',
        homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/git',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-server-git', '--repository', '{{repo}}'],
        fields: [
            { key: 'repo', label: 'Repository', kind: 'arg', required: true, placeholder: 'C:\\projects\\site' },
        ],
    },
    {
        id: 'context7',
        name: 'Context7',
        category: 'developer',
        popular: true,
        tags: ['code', 'docs', 'documentation', 'libraries', 'upstash'],
        description: 'Current documentation and code examples for any library, so the agent stops guessing at APIs.',
        homepage: 'https://github.com/upstash/context7',
        transport: 'http',
        url: 'https://mcp.context7.com/mcp',
        fields: [
            { key: 'Authorization', label: 'API key (optional)', kind: 'header', required: false, secret: true, placeholder: 'ctx7sk-…', prefix: 'Bearer ', help: 'Without one the free rate limit applies.' },
        ],
    },
    {
        id: 'gitlab',
        name: 'GitLab',
        category: 'developer',
        icon: 'gitlab',
        tags: ['code', 'repos', 'merge requests', 'ci', 'pipelines'],
        description: 'Projects, issues, merge requests and pipelines on GitLab.com or self-hosted GitLab.',
        homepage: 'https://docs.gitlab.com/user/gitlab_duo/model_context_protocol/',
        transport: 'http',
        url: 'https://gitlab.com/api/v4/mcp',
        fields: [
            { key: 'Authorization', label: 'Personal access token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'glpat-…' },
        ],
    },
    {
        id: 'bitbucket',
        name: 'Bitbucket',
        category: 'developer',
        icon: 'bitbucket',
        tags: ['code', 'repos', 'pull requests', 'atlassian'],
        description: 'Browse repositories, inspect pull requests and review commits on Bitbucket. Needs Docker.',
        homepage: 'https://github.com/FabianSchurig/bitbucket-mcp',
        transport: 'stdio',
        command: 'docker',
        args: ['run', '-i', '--rm', '-e', 'BITBUCKET_WORKSPACE', '-e', 'BITBUCKET_EMAIL', '-e', 'BITBUCKET_API_TOKEN', 'ghcr.io/fabianschurig/bitbucket-mcp:0.23.1'],
        fields: [
            { key: 'BITBUCKET_WORKSPACE', label: 'Workspace slug', kind: 'env', required: true, placeholder: 'my-workspace' },
            { key: 'BITBUCKET_EMAIL', label: 'Account email', kind: 'env', required: true, placeholder: 'you@company.com' },
            { key: 'BITBUCKET_API_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'Token' },
        ],
    },
    {
        id: 'sentry',
        name: 'Sentry',
        category: 'developer',
        icon: 'sentry',
        popular: true,
        tags: ['errors', 'monitoring', 'stacktrace', 'debugging', 'bugs'],
        description: 'Inspect issues, stack traces, releases and error trends in Sentry.',
        homepage: 'https://docs.sentry.io/product/sentry-mcp/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@sentry/mcp-server', '--access-token={{token}}'],
        fields: [
            { key: 'token', label: 'Auth token', kind: 'arg', required: true, secret: true, placeholder: 'sntrys_…' },
        ],
    },
    {
        id: 'cloudflare',
        name: 'Cloudflare',
        category: 'developer',
        icon: 'cloudflare',
        popular: true,
        tags: ['workers', 'dns', 'r2', 'kv', 'd1', 'cdn'],
        description: 'Manage Workers, KV, R2, D1 databases and DNS records on Cloudflare.',
        homepage: 'https://github.com/cloudflare/mcp-server-cloudflare',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@cloudflare/mcp-server-cloudflare'],
        fields: [
            { key: 'CLOUDFLARE_API_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'API token' },
            { key: 'CLOUDFLARE_ACCOUNT_ID', label: 'Account ID', kind: 'env', required: true, placeholder: 'Account ID' },
        ],
    },
    {
        id: 'cloudflare-docs',
        name: 'Cloudflare Docs',
        category: 'developer',
        icon: 'cloudflare',
        tags: ['documentation', 'workers', 'reference'],
        description: 'Search up-to-date Cloudflare developer documentation directly from Cloudflare\'s server.',
        homepage: 'https://developers.cloudflare.com/',
        transport: 'http',
        url: 'https://docs.mcp.cloudflare.com/mcp',
        fields: [],
    },
    {
        id: 'vercel',
        name: 'Vercel',
        category: 'developer',
        icon: 'vercel',
        popular: true,
        tags: ['deploy', 'deployments', 'hosting', 'nextjs', 'logs'],
        description: 'Inspect projects, deployments, domains and runtime logs on Vercel.',
        homepage: 'https://vercel.com/docs/mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-vercel'],
        fields: [
            { key: 'VERCEL_API_TOKEN', label: 'Access token', kind: 'env', required: true, secret: true, placeholder: 'Token' },
        ],
    },
    {
        id: 'netlify',
        name: 'Netlify',
        category: 'developer',
        icon: 'netlify',
        tags: ['deploy', 'sites', 'hosting', 'jamstack'],
        description: 'Create and deploy sites, manage environment variables and read build logs on Netlify.',
        homepage: 'https://docs.netlify.com/welcome/build-with-ai/netlify-mcp-server/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@netlify/mcp'],
        fields: [
            { key: 'NETLIFY_PERSONAL_ACCESS_TOKEN', label: 'Personal access token', kind: 'env', required: true, secret: true, placeholder: 'nfp_…' },
        ],
    },
    {
        id: 'render',
        name: 'Render',
        category: 'developer',
        icon: 'render',
        tags: ['hosting', 'deploy', 'services', 'cloud'],
        description: 'List services, trigger deploys and inspect logs and Postgres instances on Render.',
        homepage: 'https://render.com/docs/mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-render'],
        fields: [
            { key: 'RENDER_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'rnd_…' },
        ],
    },
    {
        id: 'railway',
        name: 'Railway',
        category: 'developer',
        icon: 'railway',
        tags: ['hosting', 'deploy', 'cloud', 'services'],
        description: 'Inspect projects, services, deployments and variables on Railway.',
        homepage: 'https://docs.railway.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@railway/mcp-server'],
        fields: [],
    },
    {
        id: 'heroku',
        name: 'Heroku',
        category: 'developer',
        icon: 'heroku',
        tags: ['deploy', 'dynos', 'apps', 'paas'],
        description: 'Manage Heroku apps, dynos, add-ons, config vars and logs.',
        homepage: 'https://github.com/heroku/heroku-mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@heroku/mcp-server'],
        fields: [
            { key: 'HEROKU_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'HRKU-…' },
        ],
    },
    {
        id: 'fly-io',
        name: 'Fly.io',
        category: 'developer',
        icon: 'flydotio',
        tags: ['machines', 'deploy', 'edge', 'hosting'],
        description: 'Manage Fly.io apps, machines, secrets and regions.',
        homepage: 'https://fly.io/docs/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-fly'],
        fields: [
            { key: 'FLY_API_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'FlyV1 …' },
        ],
    },
    {
        id: 'docker',
        name: 'Docker',
        category: 'developer',
        icon: 'docker',
        tags: ['containers', 'images', 'compose', 'devops'],
        description: 'List containers, inspect logs, manage images and run Compose stacks locally.',
        homepage: 'https://www.npmjs.com/package/mcp-server-docker',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-docker'],
        fields: [],
    },
    {
        id: 'terraform',
        name: 'Terraform',
        category: 'developer',
        icon: 'terraform',
        tags: ['hashicorp', 'iac', 'infrastructure', 'providers', 'modules'],
        description: 'Search Terraform Registry providers, modules and documentation in Docker.',
        homepage: 'https://github.com/hashicorp/terraform-mcp-server',
        transport: 'stdio',
        command: 'docker',
        args: ['run', '-i', '--rm', 'docker.io/hashicorp/terraform-mcp-server:1.4.1'],
        fields: [],
    },
    {
        id: 'pulumi',
        name: 'Pulumi',
        category: 'developer',
        icon: 'pulumi',
        tags: ['iac', 'infrastructure', 'cloud', 'stacks'],
        description: 'Inspect Pulumi stacks, previews, updates and registry resources.',
        homepage: 'https://github.com/pulumi/mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@pulumi/mcp-server', 'stdio'],
        fields: [
            { key: 'PULUMI_ACCESS_TOKEN', label: 'Access token (optional)', kind: 'env', required: false, secret: true, placeholder: 'pul-…' },
        ],
    },
    {
        id: 'circleci',
        name: 'CircleCI',
        category: 'developer',
        icon: 'circleci',
        tags: ['ci', 'cd', 'builds', 'pipelines', 'tests'],
        description: 'Check failing builds, read job logs and debug flaky tests on CircleCI.',
        homepage: 'https://github.com/CircleCI-Public/mcp-server-circleci',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@circleci/mcp-server-circleci'],
        fields: [
            { key: 'CIRCLECI_TOKEN', label: 'Personal API token', kind: 'env', required: true, secret: true, placeholder: 'CCIPAT_…' },
        ],
    },
    {
        id: 'chrome-devtools',
        name: 'Chrome DevTools',
        category: 'developer',
        icon: 'googlechrome',
        tags: ['browser', 'debug', 'network', 'console', 'performance'],
        description: 'Inspect live console logs, network requests, DOM and performance traces in Chrome.',
        homepage: 'https://github.com/ChromeDevTools/chrome-devtools-mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'chrome-devtools-mcp@latest'],
        fields: [],
    },
    {
        id: 'browserbase',
        name: 'Browserbase',
        category: 'developer',
        tags: ['browser', 'cloud', 'headless', 'automation', 'stagehand'],
        description: 'Run cloud browser sessions for scraping, testing and web workflows on Browserbase.',
        homepage: 'https://github.com/browserbase/mcp-server-browserbase',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@browserbasehq/mcp-server-browserbase'],
        fields: [
            { key: 'BROWSERBASE_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'bb_live_…' },
            { key: 'BROWSERBASE_PROJECT_ID', label: 'Project ID', kind: 'env', required: true, placeholder: 'Project ID' },
        ],
    },
    {
        id: 'e2b',
        name: 'E2B Sandbox',
        category: 'developer',
        tags: ['sandbox', 'code', 'python', 'javascript', 'execution'],
        description: 'Execute code safely inside isolated E2B cloud sandboxes.',
        homepage: 'https://github.com/e2b-dev/mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@e2b/mcp-server'],
        fields: [
            { key: 'E2B_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'e2b_…' },
        ],
    },
    {
        id: 'microsandbox',
        name: 'Microsandbox',
        category: 'developer',
        icon: 'microsandbox',
        tags: ['sandbox', 'microvm', 'code', 'python', 'node', 'execution', 'cloud', 'local'],
        description: 'Run code and commands in hardware-isolated local or Microsandbox Cloud microVMs via the official MCP server.',
        homepage: 'https://microsandbox.dev',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'microsandbox-mcp'],
        fields: [
            { key: 'MSB_BACKEND', label: 'Backend (local or remote)', kind: 'env', required: false, default: 'local', placeholder: 'local' },
            { key: 'MSB_API_KEY', label: 'Cloud API key (remote mode)', kind: 'env', required: false, secret: true, placeholder: 'msb_...' },
            { key: 'MSB_API_URL', label: 'Custom API URL (optional)', kind: 'env', required: false, placeholder: 'https://api.microsandbox.dev' },
        ],
    },
    {
        id: 'wasmer',
        name: 'Wasmer',
        category: 'developer',
        icon: 'wasmer',
        tags: ['sandbox', 'wasm', 'wasix', 'webassembly', 'edge', 'deploy', 'python', 'packages'],
        description: 'Inspect Wasmer Registry packages and deploy or manage apps on Wasmer Edge via the official MCP server.',
        homepage: 'https://wasmer.io',
        transport: 'http',
        url: 'https://mcp.wasmer.io/mcp',
        fields: [
            { key: 'Authorization', label: 'Personal access token (optional)', kind: 'header', required: false, secret: true, prefix: 'Bearer ', placeholder: 'wap_...' },
        ],
    },
    {
        id: 'postman',
        name: 'Postman',
        category: 'developer',
        icon: 'postman',
        tags: ['api', 'rest', 'collections', 'testing'],
        description: 'Browse workspaces, inspect API collections and run requests in Postman.',
        homepage: 'https://learning.postman.com/',
        transport: 'http',
        url: 'https://mcp.postman.com/mcp',
        fields: [
            { key: 'Authorization', label: 'API key', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'PMAK-…' },
        ],
    },
    {
        id: 'prisma',
        name: 'Prisma',
        category: 'developer',
        icon: 'prisma',
        tags: ['orm', 'database', 'postgres', 'migrations', 'schema'],
        description: 'Manage Prisma Postgres databases, inspect schemas and run migrations.',
        homepage: 'https://www.prisma.io/docs/orm/more/ai-tools/mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'prisma', 'mcp'],
        fields: [],
    },
    {
        id: 'convex',
        name: 'Convex',
        category: 'developer',
        tags: ['backend', 'realtime', 'database', 'functions'],
        description: 'Inspect tables, run queries and view function logs in a Convex deployment.',
        homepage: 'https://docs.convex.dev/ai/convex-mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'convex@latest', 'mcp', 'start'],
        fields: [],
    },
    {
        id: 'firebase',
        name: 'Firebase',
        category: 'developer',
        icon: 'firebase',
        tags: ['google', 'firestore', 'auth', 'hosting', 'functions'],
        description: 'Manage Firebase projects, Firestore data, Auth users and Cloud Functions.',
        homepage: 'https://firebase.google.com/docs/cli/mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'firebase-tools@latest', 'experimental:mcp'],
        fields: [],
    },
    {
        id: 'storybook',
        name: 'Storybook',
        category: 'developer',
        icon: 'storybook',
        tags: ['ui', 'components', 'frontend', 'design-system'],
        description: 'Discover UI components, props and stories from your Storybook setup.',
        homepage: 'https://storybook.js.org/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@storybook/mcp'],
        fields: [],
    },
    {
        id: 'jetbrains',
        name: 'JetBrains IDE',
        category: 'developer',
        icon: 'jetbrains',
        tags: ['intellij', 'webstorm', 'pycharm', 'ide', 'editor'],
        description: 'Connect to a running JetBrains IDE to read open files, symbols and run configurations.',
        homepage: 'https://github.com/JetBrains/mcp-jetbrains',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@jetbrains/mcp-proxy'],
        fields: [],
    },
    {
        id: 'snyk',
        name: 'Snyk',
        category: 'developer',
        icon: 'snyk',
        tags: ['security', 'vulnerabilities', 'dependencies', 'sca'],
        description: 'Scan code, dependencies and containers for security vulnerabilities with Snyk.',
        homepage: 'https://docs.snyk.io/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'snyk@latest', 'mcp', '-t', 'stdio'],
        fields: [
            { key: 'SNYK_TOKEN', label: 'API token (optional)', kind: 'env', required: false, secret: true, placeholder: 'Token' },
        ],
    },
    {
        id: 'semgrep',
        name: 'Semgrep',
        category: 'developer',
        icon: 'semgrep',
        tags: ['security', 'sast', 'lint', 'static-analysis'],
        description: 'Run static security analysis and custom code rules with Semgrep. Needs uv (Python).',
        homepage: 'https://github.com/semgrep/mcp',
        transport: 'stdio',
        command: 'uvx',
        args: ['semgrep-mcp'],
        fields: [
            { key: 'SEMGREP_APP_TOKEN', label: 'App token (optional)', kind: 'env', required: false, secret: true, placeholder: 'Token' },
        ],
    },

    /* -------------------------------------------------------------- *
     * Web & Search
     * -------------------------------------------------------------- */
    {
        id: 'playwright',
        name: 'Playwright',
        category: 'web',
        popular: true,
        tags: ['browser', 'automation', 'scraping', 'testing', 'screenshots'],
        description: 'Drive a real browser: open pages, click, type, fill forms, read the page and take screenshots.',
        homepage: 'https://github.com/microsoft/playwright-mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@playwright/mcp@latest', '{{browser}}', '{{headless}}', '{{profile}}', '{{proxy}}'],
        fields: [
            { key: 'browser', label: 'Browser', kind: 'option', option: '--browser', required: false, placeholder: 'chrome', help: 'chrome or msedge to use the one installed here; chromium, firefox or webkit download their own. Leave empty for Chrome.' },
            { key: 'headless', label: 'Hide the browser window', kind: 'flag', flag: '--headless', required: false, placeholder: 'no', help: 'Leave empty, or say no, to watch it work. Say yes for an unattended run.' },
            { key: 'profile', label: 'Profile folder', kind: 'option', option: '--user-data-dir', required: false, placeholder: 'C:\\Users\\me\\acestes-browser', help: 'Keep cookies and logins between runs in this folder.' },
            { key: 'proxy', label: 'Proxy', kind: 'option', option: '--proxy-server', required: false, placeholder: 'http://host:port or socks5://host:port', help: 'Send the browser through a proxy.' },
        ],
    },
    {
        id: 'fetch',
        name: 'Fetch',
        category: 'web',
        popular: true,
        tags: ['http', 'scrape', 'markdown', 'pages', 'curl'],
        description: 'Fetch a web page and hand it back as Markdown. The reference server.',
        homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/fetch',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-fetch'],
        fields: [],
    },
    {
        id: 'brave-search',
        name: 'Brave Search',
        category: 'web',
        icon: 'brave',
        tags: ['search', 'news', 'images', 'local'],
        description: 'Web, news, image and local search through the Brave Search API. Needs a key from brave.com/search/api.',
        homepage: 'https://github.com/brave/brave-search-mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@brave/brave-search-mcp-server', '--transport', 'stdio'],
        fields: [
            { key: 'BRAVE_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'BSA…' },
        ],
    },
    {
        id: 'firecrawl',
        name: 'Firecrawl',
        category: 'web',
        popular: true,
        tags: ['scrape', 'crawl', 'extract', 'markdown'],
        description: 'Scrape, crawl and extract structured data from any website cleanly for AI agents.',
        homepage: 'https://github.com/mendableai/firecrawl-mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'firecrawl-mcp'],
        fields: [
            { key: 'FIRECRAWL_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'fc-…' },
        ],
    },
    {
        id: 'exa',
        name: 'Exa Search',
        category: 'web',
        tags: ['search', 'research', 'semantic', 'web'],
        description: 'Neural web search, company research and live page content extraction via Exa.',
        homepage: 'https://docs.exa.ai/reference/exa-mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'exa-mcp-server'],
        fields: [
            { key: 'EXA_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'API key' },
        ],
    },
    {
        id: 'tavily',
        name: 'Tavily',
        category: 'web',
        tags: ['search', 'research', 'extract', 'news'],
        description: 'Real-time web search and page extraction built specifically for AI agents.',
        homepage: 'https://github.com/tavily-ai/tavily-mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'tavily-mcp@latest'],
        fields: [
            { key: 'TAVILY_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'tvly-…' },
        ],
    },
    {
        id: 'perplexity',
        name: 'Perplexity',
        category: 'web',
        icon: 'perplexity',
        tags: ['search', 'research', 'answers', 'citations'],
        description: 'Ask grounded web research questions with live citations using Perplexity Sonar.',
        homepage: 'https://github.com/perplexityai/modelcontextprotocol',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@perplexity-ai/mcp-server'],
        fields: [
            { key: 'PERPLEXITY_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'pplx-…' },
        ],
    },
    {
        id: 'apify',
        name: 'Apify',
        category: 'web',
        icon: 'apify',
        tags: ['actors', 'scraping', 'crawlers', 'automation'],
        description: 'Run thousands of Apify web scrapers and automation Actors on demand.',
        homepage: 'https://mcp.apify.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@apify/actors-mcp-server'],
        fields: [
            { key: 'APIFY_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'apify_api_…' },
        ],
    },
    {
        id: 'puppeteer',
        name: 'Puppeteer',
        category: 'web',
        icon: 'puppeteer',
        tags: ['browser', 'chrome', 'screenshots', 'automation'],
        description: 'Automate headless Chrome to navigate pages, click elements and take screenshots.',
        homepage: 'https://github.com/modelcontextprotocol/servers-archived/tree/main/src/puppeteer',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-puppeteer'],
        fields: [],
    },
    {
        id: 'duckduckgo',
        name: 'DuckDuckGo',
        category: 'web',
        icon: 'duckduckgo',
        tags: ['search', 'privacy', 'free', 'web'],
        description: 'Search the web with no API key required through DuckDuckGo. Needs uv (Python).',
        homepage: 'https://pypi.org/project/duckduckgo-mcp-server/',
        transport: 'stdio',
        command: 'uvx',
        args: ['duckduckgo-mcp-server'],
        fields: [],
    },
    {
        id: 'wikipedia',
        name: 'Wikipedia',
        category: 'web',
        icon: 'wikipedia',
        tags: ['encyclopedia', 'articles', 'research', 'knowledge'],
        description: 'Search and read Wikipedia articles and summaries with no API key. Needs uv (Python).',
        homepage: 'https://pypi.org/project/wikipedia-mcp/',
        transport: 'stdio',
        command: 'uvx',
        args: ['wikipedia-mcp'],
        fields: [],
    },
    {
        id: 'arxiv',
        name: 'arXiv',
        category: 'web',
        icon: 'arxiv',
        tags: ['papers', 'science', 'research', 'academic'],
        description: 'Search and read scientific preprints and papers from arXiv. Needs uv (Python).',
        homepage: 'https://pypi.org/project/arxiv-mcp-server/',
        transport: 'stdio',
        command: 'uvx',
        args: ['arxiv-mcp-server'],
        fields: [],
    },
    {
        id: 'google-maps',
        name: 'Google Maps',
        category: 'web',
        icon: 'googlemaps',
        tags: ['places', 'directions', 'geocoding', 'location'],
        description: 'Geocode addresses, search nearby places and compute routes via Google Maps.',
        homepage: 'https://github.com/modelcontextprotocol/servers-archived/tree/main/src/google-maps',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-google-maps'],
        fields: [
            { key: 'GOOGLE_MAPS_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'AIza…' },
        ],
    },
    {
        id: 'youtube',
        name: 'YouTube',
        category: 'web',
        icon: 'youtube',
        tags: ['video', 'transcripts', 'subtitles', 'search'],
        description: 'Fetch video metadata, transcripts and captions from YouTube. Needs uv (Python).',
        homepage: 'https://pypi.org/project/mcp-server-youtube/',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-server-youtube'],
        fields: [],
    },
    {
        id: 'reddit',
        name: 'Reddit',
        category: 'web',
        icon: 'reddit',
        tags: ['subreddits', 'posts', 'comments', 'social'],
        description: 'Read hot posts, comments and discussions across subreddits.',
        homepage: 'https://www.npmjs.com/package/mcp-server-reddit',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-reddit'],
        fields: [],
    },

    /* -------------------------------------------------------------- *
     * Data & Databases
     * -------------------------------------------------------------- */
    {
        id: 'postgres',
        name: 'PostgreSQL (read-only)',
        category: 'data',
        icon: 'postgresql',
        popular: true,
        tags: ['sql', 'database', 'db', 'schema', 'queries'],
        description: 'Inspect schemas and run read-only queries against one PostgreSQL database.',
        homepage: 'https://github.com/modelcontextprotocol/servers-archived/tree/main/src/postgres',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-postgres', '{{dsn}}'],
        fields: [
            { key: 'dsn', label: 'Connection string', kind: 'arg', required: true, secret: true, placeholder: 'postgresql://user:pass@host:5432/db' },
        ],
    },
    {
        id: 'sqlite',
        name: 'SQLite',
        category: 'data',
        icon: 'sqlite',
        tags: ['sql', 'database', 'local', 'file'],
        description: 'Query and change one SQLite database file. Needs uv (Python).',
        homepage: 'https://github.com/modelcontextprotocol/servers-archived/tree/main/src/sqlite',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-server-sqlite', '--db-path', '{{db}}'],
        fields: [
            { key: 'db', label: 'Database file', kind: 'arg', required: true, placeholder: 'C:\\data\\app.db' },
        ],
    },
    {
        id: 'supabase',
        name: 'Supabase',
        category: 'data',
        icon: 'supabase',
        popular: true,
        tags: ['postgres', 'database', 'auth', 'storage', 'edge-functions'],
        description: 'Manage Supabase projects, run SQL queries, apply migrations and inspect logs.',
        homepage: 'https://github.com/supabase-community/supabase-mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@supabase/mcp-server-supabase@latest', '--access-token', '{{token}}'],
        fields: [
            { key: 'token', label: 'Personal access token', kind: 'arg', required: true, secret: true, placeholder: 'sbp_…' },
        ],
    },
    {
        id: 'neon',
        name: 'Neon',
        category: 'data',
        tags: ['postgres', 'serverless', 'database', 'branches'],
        description: 'Manage Neon serverless Postgres projects, branches and SQL queries.',
        homepage: 'https://neon.tech/docs/ai/neon-mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@neondatabase/mcp-server-neon', 'start', '{{apiKey}}'],
        fields: [
            { key: 'apiKey', label: 'API key', kind: 'arg', required: true, secret: true, placeholder: 'napi_…' },
        ],
    },
    {
        id: 'mysql',
        name: 'MySQL',
        category: 'data',
        icon: 'mysql',
        tags: ['sql', 'database', 'mariadb', 'tables'],
        description: 'Inspect tables and run queries against a MySQL or MariaDB database.',
        homepage: 'https://www.npmjs.com/package/mcp-server-mysql',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-mysql'],
        fields: [
            { key: 'MYSQL_HOST', label: 'Host', kind: 'env', required: true, placeholder: '127.0.0.1' },
            { key: 'MYSQL_PORT', label: 'Port (optional)', kind: 'env', required: false, placeholder: '3306', default: '3306' },
            { key: 'MYSQL_USER', label: 'Username', kind: 'env', required: true, placeholder: 'root' },
            { key: 'MYSQL_PASS', label: 'Password', kind: 'env', required: false, secret: true, placeholder: 'Password' },
            { key: 'MYSQL_DB', label: 'Database', kind: 'env', required: true, placeholder: 'app' },
        ],
    },
    {
        id: 'mongodb',
        name: 'MongoDB',
        category: 'data',
        icon: 'mongodb',
        tags: ['nosql', 'documents', 'atlas', 'database'],
        description: 'Inspect collections, run aggregations and manage Atlas clusters with MongoDB\'s official server.',
        homepage: 'https://github.com/mongodb-js/mongodb-mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@mongodb-js/mongodb-mcp-server'],
        fields: [
            { key: 'MDB_MCP_CONNECTION_STRING', label: 'Connection string', kind: 'env', required: true, secret: true, placeholder: 'mongodb+srv://user:pass@cluster.mongodb.net/db' },
        ],
    },
    {
        id: 'redis',
        name: 'Redis',
        category: 'data',
        icon: 'redis',
        tags: ['cache', 'kv', 'memory', 'database'],
        description: 'Inspect keys, read values, check TTLs and query Redis structures.',
        homepage: 'https://www.npmjs.com/package/mcp-server-redis',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-redis', '--url', '{{url}}'],
        fields: [
            { key: 'url', label: 'Redis URL', kind: 'arg', required: true, secret: true, placeholder: 'redis://localhost:6379' },
        ],
    },
    {
        id: 'upstash',
        name: 'Upstash',
        category: 'data',
        icon: 'upstash',
        tags: ['redis', 'serverless', 'qstash', 'vector'],
        description: 'Manage Upstash Redis databases, run commands and inspect usage.',
        homepage: 'https://github.com/upstash/mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@upstash/mcp-server', 'run', '{{email}}', '{{apiKey}}'],
        fields: [
            { key: 'email', label: 'Account email', kind: 'arg', required: true, placeholder: 'you@company.com' },
            { key: 'apiKey', label: 'Management API key', kind: 'arg', required: true, secret: true, placeholder: 'API key' },
        ],
    },
    {
        id: 'turso',
        name: 'Turso',
        category: 'data',
        icon: 'turso',
        tags: ['sqlite', 'libsql', 'edge', 'database'],
        description: 'Manage Turso organizations, libSQL databases and queries.',
        homepage: 'https://github.com/spences10/mcp-turso-cloud',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-turso-cloud'],
        fields: [
            { key: 'TURSO_API_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'eyJ…' },
            { key: 'TURSO_ORGANIZATION', label: 'Organization slug', kind: 'env', required: true, placeholder: 'my-org' },
        ],
    },
    {
        id: 'planetscale',
        name: 'PlanetScale',
        category: 'data',
        icon: 'planetscale',
        tags: ['mysql', 'vitess', 'database', 'branches'],
        description: 'Inspect PlanetScale databases, branches, schemas and deploy requests.',
        homepage: 'https://planetscale.com/docs',
        transport: 'http',
        url: 'https://mcp.pscale.dev/mcp/planetscale',
        fields: [
            { key: 'Authorization', label: 'Service token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'pscale_tkn_…' },
        ],
    },
    {
        id: 'clickhouse',
        name: 'ClickHouse',
        category: 'data',
        icon: 'clickhouse',
        tags: ['analytics', 'olap', 'sql', 'warehouse'],
        description: 'Run analytical SQL queries and inspect tables in ClickHouse. Needs uv (Python).',
        homepage: 'https://github.com/ClickHouse/mcp-clickhouse',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-clickhouse'],
        fields: [
            { key: 'CLICKHOUSE_HOST', label: 'Host', kind: 'env', required: true, placeholder: 'localhost' },
            { key: 'CLICKHOUSE_USER', label: 'Username', kind: 'env', required: true, placeholder: 'default' },
            { key: 'CLICKHOUSE_PASSWORD', label: 'Password', kind: 'env', required: false, secret: true, placeholder: 'Password' },
        ],
    },
    {
        id: 'snowflake',
        name: 'Snowflake',
        category: 'data',
        icon: 'snowflake',
        tags: ['warehouse', 'sql', 'analytics', 'bi'],
        description: 'Query Snowflake warehouses, schemas and Cortex services. Needs uv (Python).',
        homepage: 'https://github.com/Snowflake-Labs/mcp',
        transport: 'stdio',
        command: 'uvx',
        args: ['snowflake-labs-mcp'],
        fields: [
            { key: 'SNOWFLAKE_ACCOUNT', label: 'Account identifier', kind: 'env', required: true, placeholder: 'xy12345.us-east-1' },
            { key: 'SNOWFLAKE_USER', label: 'Username', kind: 'env', required: true, placeholder: 'ANALYST' },
            { key: 'SNOWFLAKE_PASSWORD', label: 'Password', kind: 'env', required: true, secret: true, placeholder: 'Password' },
        ],
    },
    {
        id: 'bigquery',
        name: 'Google BigQuery',
        category: 'data',
        icon: 'googlebigquery',
        tags: ['google', 'warehouse', 'sql', 'analytics'],
        description: 'Explore datasets, inspect schemas and run SQL on Google BigQuery. Needs uv (Python).',
        homepage: 'https://pypi.org/project/mcp-server-bigquery/',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-server-bigquery', '--project', '{{project}}'],
        fields: [
            { key: 'project', label: 'GCP Project ID', kind: 'arg', required: true, placeholder: 'my-gcp-project' },
            { key: 'GOOGLE_APPLICATION_CREDENTIALS', label: 'Service account JSON (optional)', kind: 'env', required: false, placeholder: 'C:\\Users\\me\\gcp-key.json' },
        ],
    },
    {
        id: 'duckdb',
        name: 'DuckDB',
        category: 'data',
        icon: 'duckdb',
        tags: ['parquet', 'csv', 'sql', 'analytics', 'local'],
        description: 'Query local DuckDB databases, Parquet files and CSVs directly. Needs uv (Python).',
        homepage: 'https://pypi.org/project/mcp-server-duckdb/',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-server-duckdb', '--db-path', '{{db}}'],
        fields: [
            { key: 'db', label: 'Database path', kind: 'arg', required: true, placeholder: 'C:\\data\\analytics.duckdb' },
        ],
    },
    {
        id: 'motherduck',
        name: 'MotherDuck',
        category: 'data',
        icon: 'duckdb',
        tags: ['duckdb', 'cloud', 'warehouse', 'sql'],
        description: 'Query cloud MotherDuck and local DuckDB databases with SQL. Needs uv (Python).',
        homepage: 'https://github.com/motherduckdb/mcp-server-motherduck',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-server-motherduck', '--db-path', 'md:'],
        fields: [
            { key: 'motherduck_token', label: 'MotherDuck token', kind: 'env', required: true, secret: true, placeholder: 'eyJ…' },
        ],
    },
    {
        id: 'elasticsearch',
        name: 'Elasticsearch',
        category: 'data',
        icon: 'elasticsearch',
        tags: ['search', 'logs', 'kibana', 'indices'],
        description: 'Search indices, inspect mappings and run ES|QL queries against Elasticsearch.',
        homepage: 'https://github.com/elastic/mcp-server-elasticsearch',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@elastic/mcp-server-elasticsearch'],
        fields: [
            { key: 'ES_URL', label: 'Elasticsearch URL', kind: 'env', required: true, placeholder: 'https://my-cluster.es.io:9243' },
            { key: 'ES_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'API key' },
        ],
    },
    {
        id: 'qdrant',
        name: 'Qdrant',
        category: 'data',
        tags: ['vector', 'embeddings', 'semantic', 'rag'],
        description: 'Store and search semantic memories and embeddings in Qdrant. Needs uv (Python).',
        homepage: 'https://github.com/qdrant/mcp-server-qdrant',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-server-qdrant'],
        fields: [
            { key: 'QDRANT_URL', label: 'Qdrant URL', kind: 'env', required: true, placeholder: 'http://localhost:6333' },
            { key: 'QDRANT_API_KEY', label: 'API key (optional)', kind: 'env', required: false, secret: true, placeholder: 'API key' },
            { key: 'COLLECTION_NAME', label: 'Collection name', kind: 'env', required: true, placeholder: 'memories' },
        ],
    },
    {
        id: 'pinecone',
        name: 'Pinecone',
        category: 'data',
        tags: ['vector', 'embeddings', 'rag', 'search'],
        description: 'Search indexes, upsert vectors and query Pinecone Assistant knowledge bases.',
        homepage: 'https://docs.pinecone.io/guides/assistant/mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@pinecone-database/mcp'],
        fields: [
            { key: 'PINECONE_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'pcsk_…' },
        ],
    },
    {
        id: 'chroma',
        name: 'Chroma',
        category: 'data',
        tags: ['vector', 'embeddings', 'rag', 'local'],
        description: 'Create collections and query vector documents in Chroma. Needs uv (Python).',
        homepage: 'https://github.com/chroma-core/chroma-mcp',
        transport: 'stdio',
        command: 'uvx',
        args: ['chroma-mcp', '--client-type', 'persistent', '--data-dir', '{{dataDir}}'],
        fields: [
            { key: 'dataDir', label: 'Data folder', kind: 'arg', required: true, placeholder: 'C:\\data\\chroma' },
        ],
    },
    {
        id: 'milvus',
        name: 'Milvus',
        category: 'data',
        icon: 'milvus',
        tags: ['vector', 'embeddings', 'zilliz', 'search'],
        description: 'Search collections and manage vector data in Milvus or Zilliz Cloud. Needs uv (Python).',
        homepage: 'https://pypi.org/project/mcp-server-milvus/',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-server-milvus', '--milvus-uri', '{{uri}}'],
        fields: [
            { key: 'uri', label: 'Milvus URI', kind: 'arg', required: true, placeholder: 'http://localhost:19530' },
        ],
    },
    {
        id: 'neo4j',
        name: 'Neo4j',
        category: 'data',
        icon: 'neo4j',
        tags: ['graph', 'cypher', 'database', 'knowledge-graph'],
        description: 'Inspect graph schemas and run Cypher queries against Neo4j. Needs uv (Python).',
        homepage: 'https://github.com/neo4j-contrib/mcp-neo4j',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-neo4j-cypher'],
        fields: [
            { key: 'NEO4J_URI', label: 'Bolt URI', kind: 'env', required: true, placeholder: 'bolt://localhost:7687' },
            { key: 'NEO4J_USERNAME', label: 'Username', kind: 'env', required: true, placeholder: 'neo4j' },
            { key: 'NEO4J_PASSWORD', label: 'Password', kind: 'env', required: true, secret: true, placeholder: 'Password' },
        ],
    },
    {
        id: 'posthog',
        name: 'PostHog',
        category: 'data',
        icon: 'posthog',
        tags: ['analytics', 'product', 'flags', 'events', 'experiments'],
        description: 'Query analytics insights, feature flags, errors and experiments in PostHog.',
        homepage: 'https://posthog.com/docs/model-context-protocol',
        transport: 'http',
        url: 'https://mcp.posthog.com/mcp',
        fields: [
            { key: 'Authorization', label: 'Personal API key', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'phx_…' },
        ],
    },
    {
        id: 'amplitude',
        name: 'Amplitude',
        category: 'data',
        tags: ['analytics', 'product', 'funnels', 'retention'],
        description: 'Explore product analytics charts, cohorts and user journeys on Amplitude.',
        homepage: 'https://amplitude.com/',
        transport: 'http',
        url: 'https://mcp.amplitude.com/mcp',
        fields: [
            { key: 'Authorization', label: 'API token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'mixpanel',
        name: 'Mixpanel',
        category: 'data',
        icon: 'mixpanel',
        tags: ['analytics', 'events', 'funnels', 'product'],
        description: 'Query events, funnels and retention metrics from Mixpanel.',
        homepage: 'https://developer.mixpanel.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@mrfentmen/mixpanel-mcp'],
        fields: [
            { key: 'MIXPANEL_PROJECT_ID', label: 'Project ID', kind: 'env', required: true, placeholder: '123456' },
            { key: 'MIXPANEL_SERVICE_ACCOUNT_USER', label: 'Service account user', kind: 'env', required: true, placeholder: 'user.12345' },
            { key: 'MIXPANEL_SERVICE_ACCOUNT_SECRET', label: 'Service account secret', kind: 'env', required: true, secret: true, placeholder: 'Secret' },
        ],
    },
    {
        id: 'dbt',
        name: 'dbt',
        category: 'data',
        icon: 'dbt',
        tags: ['warehouse', 'models', 'sql', 'lineage', 'analytics'],
        description: 'Inspect dbt models, lineage, semantic layer metrics and runs. Needs uv (Python).',
        homepage: 'https://github.com/dbt-labs/dbt-mcp',
        transport: 'stdio',
        command: 'uvx',
        args: ['dbt-mcp'],
        fields: [
            { key: 'DBT_HOST', label: 'dbt Cloud host', kind: 'env', required: true, placeholder: 'cloud.getdbt.com' },
            { key: 'DBT_TOKEN', label: 'Service token', kind: 'env', required: true, secret: true, placeholder: 'dbtc_…' },
        ],
    },
    {
        id: 'tinybird',
        name: 'Tinybird',
        category: 'data',
        tags: ['clickhouse', 'realtime', 'analytics', 'pipes'],
        description: 'Query data sources, endpoints and real-time analytics pipes on Tinybird. Needs uv (Python).',
        homepage: 'https://github.com/tinybirdco/mcp-tinybird',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-tinybird'],
        fields: [
            { key: 'TB_API_URL', label: 'API URL', kind: 'env', required: true, placeholder: 'https://api.tinybird.co' },
            { key: 'TB_ADMIN_TOKEN', label: 'Token', kind: 'env', required: true, secret: true, placeholder: 'p.ey…' },
        ],
    },
    {
        id: 'algolia',
        name: 'Algolia',
        category: 'data',
        icon: 'algolia',
        tags: ['search', 'indices', 'records', 'instantsearch'],
        description: 'Search Algolia indices, inspect settings and manage records.',
        homepage: 'https://www.algolia.com/doc/',
        transport: 'http',
        url: 'https://mcp.algolia.com/mcp',
        fields: [
            { key: 'Authorization', label: 'API token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'meilisearch',
        name: 'Meilisearch',
        category: 'data',
        icon: 'meilisearch',
        tags: ['search', 'indices', 'self-hosted'],
        description: 'Search indexes, manage documents and inspect tasks on Meilisearch.',
        homepage: 'https://www.meilisearch.com/docs',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@mrfentmen/meilisearch-mcp'],
        fields: [
            { key: 'MEILISEARCH_HOST', label: 'Host URL', kind: 'env', required: true, placeholder: 'http://localhost:7700' },
            { key: 'MEILISEARCH_API_KEY', label: 'API key (optional)', kind: 'env', required: false, secret: true, placeholder: 'Master key' },
        ],
    },

    /* -------------------------------------------------------------- *
     * Security & Ops
     * -------------------------------------------------------------- */
    {
        id: 'kubernetes',
        name: 'Kubernetes',
        category: 'ops',
        icon: 'kubernetes',
        popular: true,
        tags: ['k8s', 'pods', 'deployments', 'logs', 'clusters'],
        description: 'Pods, deployments, services, logs and events through your kubeconfig.',
        homepage: 'https://github.com/Flux159/mcp-server-kubernetes',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-kubernetes'],
        fields: [
            { key: 'KUBECONFIG', label: 'Kubeconfig (optional)', kind: 'env', required: false, placeholder: 'C:\\Users\\me\\.kube\\config' },
        ],
    },
    {
        id: 'grafana',
        name: 'Grafana',
        category: 'ops',
        icon: 'grafana',
        popular: true,
        tags: ['dashboards', 'prometheus', 'loki', 'alerts', 'observability'],
        description: 'Dashboards, datasources, Prometheus and Loki queries, alerts and incidents, in Docker.',
        homepage: 'https://github.com/grafana/mcp-grafana',
        transport: 'stdio',
        command: 'docker',
        args: ['run', '-i', '--rm', '-e', 'GRAFANA_URL', '-e', 'GRAFANA_API_KEY', 'mcp/grafana', '-t', 'stdio'],
        fields: [
            { key: 'GRAFANA_URL', label: 'Grafana URL', kind: 'env', required: true, placeholder: 'https://grafana.example.com' },
            { key: 'GRAFANA_API_KEY', label: 'Service account token', kind: 'env', required: true, secret: true, placeholder: 'glsa_…' },
        ],
    },
    {
        id: 'datadog',
        name: 'Datadog',
        category: 'ops',
        icon: 'datadog',
        popular: true,
        tags: ['monitoring', 'logs', 'metrics', 'apm', 'monitors'],
        description: 'Query metrics, search logs, check monitors and inspect incidents in Datadog. Needs uv (Python).',
        homepage: 'https://pypi.org/project/datadog-mcp/',
        transport: 'stdio',
        command: 'uvx',
        args: ['datadog-mcp'],
        fields: [
            { key: 'DD_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'API key' },
            { key: 'DD_APP_KEY', label: 'Application key', kind: 'env', required: true, secret: true, placeholder: 'App key' },
            { key: 'DD_SITE', label: 'Site (optional)', kind: 'env', required: false, placeholder: 'datadoghq.com' },
        ],
    },
    {
        id: 'pagerduty',
        name: 'PagerDuty',
        category: 'ops',
        icon: 'pagerduty',
        tags: ['incidents', 'on-call', 'alerts', 'schedules'],
        description: 'Inspect active incidents, on-call schedules and services on PagerDuty.',
        homepage: 'https://developer.pagerduty.com/',
        transport: 'http',
        url: 'https://mcp.pagerduty.com/mcp',
        fields: [
            { key: 'Authorization', label: 'API token', kind: 'header', required: true, secret: true, prefix: 'Token token=', placeholder: 'u+…' },
        ],
    },
    {
        id: 'prometheus',
        name: 'Prometheus',
        category: 'ops',
        icon: 'prometheus',
        tags: ['metrics', 'promql', 'monitoring', 'alerts'],
        description: 'Run PromQL queries, inspect targets and list metrics from Prometheus. Needs uv (Python).',
        homepage: 'https://pypi.org/project/prometheus-mcp-server/',
        transport: 'stdio',
        command: 'uvx',
        args: ['prometheus-mcp-server'],
        fields: [
            { key: 'PROMETHEUS_URL', label: 'Prometheus URL', kind: 'env', required: true, placeholder: 'http://localhost:9090' },
        ],
    },
    {
        id: 'aws',
        name: 'AWS',
        category: 'ops',
        tags: ['amazon', 'ec2', 's3', 'lambda', 'cloud'],
        description: 'Inspect and operate AWS resources using your configured AWS credentials.',
        homepage: 'https://www.npmjs.com/package/mcp-server-aws',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-aws'],
        fields: [
            { key: 'AWS_PROFILE', label: 'AWS profile (optional)', kind: 'env', required: false, placeholder: 'default' },
            { key: 'AWS_REGION', label: 'Region (optional)', kind: 'env', required: false, placeholder: 'us-east-1' },
        ],
    },
    {
        id: 'aws-docs',
        name: 'AWS Documentation',
        category: 'ops',
        tags: ['amazon', 'docs', 'cloud', 'reference'],
        description: 'Search and read official AWS service documentation with no credentials needed. Needs uv (Python).',
        homepage: 'https://github.com/awslabs/mcp',
        transport: 'stdio',
        command: 'uvx',
        args: ['awslabs.aws-documentation-mcp-server@latest'],
        fields: [],
    },
    {
        id: 'google-cloud',
        name: 'Google Cloud',
        category: 'ops',
        icon: 'googlecloud',
        tags: ['gcp', 'gcloud', 'compute', 'cloud'],
        description: 'Run gcloud inspections and manage Google Cloud projects via Google\'s official server.',
        homepage: 'https://github.com/googleapis/gcloud-mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@google-cloud/gcloud-mcp'],
        fields: [],
    },
    {
        id: 'azure',
        name: 'Microsoft Azure',
        category: 'ops',
        tags: ['microsoft', 'cloud', 'resources', 'aks', 'storage'],
        description: 'Manage Azure resources, storage, Cosmos DB, Monitor logs and AKS through Microsoft\'s official server.',
        homepage: 'https://github.com/Azure/azure-mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@azure/mcp@latest', 'server', 'start'],
        fields: [],
    },
    {
        id: 'digitalocean',
        name: 'DigitalOcean',
        category: 'ops',
        icon: 'digitalocean',
        tags: ['droplets', 'apps', 'databases', 'cloud'],
        description: 'Manage Droplets, App Platform deployments, domains and databases on DigitalOcean.',
        homepage: 'https://github.com/digitalocean/mcp-digitalocean',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@digitalocean/mcp'],
        fields: [
            { key: 'DIGITALOCEAN_API_TOKEN', label: 'Personal access token', kind: 'env', required: true, secret: true, placeholder: 'dop_v1_…' },
        ],
    },
    {
        id: 'hetzner',
        name: 'Hetzner Cloud',
        category: 'ops',
        icon: 'hetzner',
        tags: ['vps', 'servers', 'cloud', 'firewalls', 'volumes'],
        description: 'Manage Hetzner Cloud servers, firewalls, volumes and networks.',
        homepage: 'https://docs.hetzner.cloud/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@lazyants/hetzner-mcp-server'],
        fields: [
            { key: 'HETZNER_API_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'Token' },
        ],
    },
    {
        id: 'vultr',
        name: 'Vultr',
        category: 'ops',
        icon: 'vultr',
        tags: ['vps', 'cloud', 'instances', 'dns'],
        description: 'Inspect instances, regions, firewalls and DNS zones on Vultr.',
        homepage: 'https://www.vultr.com/api/',
        transport: 'http',
        url: 'https://vultr.usefulapi.io/mcp',
        fields: [
            { key: 'Authorization', label: 'API key', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'API key' },
        ],
    },
    {
        id: 'tailscale',
        name: 'Tailscale',
        category: 'ops',
        icon: 'tailscale',
        tags: ['vpn', 'wireguard', 'tailnet', 'devices', 'acl'],
        description: 'Inspect devices, keys, DNS settings and ACL policies on your Tailscale tailnet.',
        homepage: 'https://tailscale.com/api',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@tmhs/tailscale-mcp'],
        fields: [
            { key: 'TAILSCALE_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'tskey-api-…' },
            { key: 'TAILSCALE_TAILNET', label: 'Tailnet name', kind: 'env', required: true, placeholder: 'example.com' },
        ],
    },
    {
        id: '1password',
        name: '1Password',
        category: 'ops',
        icon: '1password',
        tags: ['passwords', 'vault', 'secrets', 'security'],
        description: 'Look up vaults and items through the 1Password CLI or Connect server.',
        homepage: 'https://developer.1password.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@takescake/1password-mcp'],
        fields: [
            { key: 'OP_SERVICE_ACCOUNT_TOKEN', label: 'Service account token', kind: 'env', required: true, secret: true, placeholder: 'ops_…' },
        ],
    },
    {
        id: 'vault',
        name: 'HashiCorp Vault',
        category: 'ops',
        icon: 'vault',
        tags: ['secrets', 'pki', 'security', 'hashicorp'],
        description: 'Read secret paths, policies and mounts in HashiCorp Vault.',
        homepage: 'https://www.npmjs.com/package/mcp-server-vault',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-vault'],
        fields: [
            { key: 'VAULT_ADDR', label: 'Vault address', kind: 'env', required: true, placeholder: 'https://vault.example.com:8200' },
            { key: 'VAULT_TOKEN', label: 'Vault token', kind: 'env', required: true, secret: true, placeholder: 'hvs.…' },
        ],
    },
    {
        id: 'auth0',
        name: 'Auth0',
        category: 'ops',
        icon: 'auth0',
        tags: ['identity', 'oauth', 'users', 'security'],
        description: 'Manage applications, actions, logs and resource servers in Auth0.',
        homepage: 'https://github.com/auth0/auth0-mcp-server',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@auth0/auth0-mcp-server', 'run'],
        fields: [],
    },
    {
        id: 'newrelic',
        name: 'New Relic',
        category: 'ops',
        icon: 'newrelic',
        tags: ['apm', 'nrql', 'monitoring', 'alerts', 'observability'],
        description: 'Run NRQL queries, inspect entities and review alerts in New Relic.',
        homepage: 'https://docs.newrelic.com/',
        transport: 'http',
        url: 'https://mcp.newrelic.com/mcp',
        fields: [
            { key: 'API-Key', label: 'User API key', kind: 'header', required: true, secret: true, placeholder: 'NRAK-…' },
        ],
    },
    {
        id: 'honeycomb',
        name: 'Honeycomb',
        category: 'ops',
        icon: 'honeycomb',
        tags: ['tracing', 'observability', 'opentelemetry', 'slo'],
        description: 'Query distributed traces, datasets, triggers and SLOs on Honeycomb.',
        homepage: 'https://docs.honeycomb.io/',
        transport: 'http',
        url: 'https://mcp.honeycomb.io/mcp',
        fields: [
            { key: 'Authorization', label: 'API key', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'API key' },
        ],
    },
    {
        id: 'betterstack',
        name: 'Better Stack',
        category: 'ops',
        tags: ['uptime', 'logs', 'incidents', 'monitoring'],
        description: 'Check uptime monitors, incidents and status pages on Better Stack.',
        homepage: 'https://betterstack.com/docs/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'betterstack-mcp'],
        fields: [
            { key: 'BETTERSTACK_API_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'Token' },
        ],
    },
    {
        id: 'checkly',
        name: 'Checkly',
        category: 'ops',
        tags: ['synthetic', 'monitoring', 'uptime', 'playwright'],
        description: 'Inspect API and browser checks, alerts and failure traces on Checkly.',
        homepage: 'https://www.checklyhq.com/docs/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'checkly-mcp'],
        fields: [
            { key: 'CHECKLY_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'cu_…' },
            { key: 'CHECKLY_ACCOUNT_ID', label: 'Account ID', kind: 'env', required: true, placeholder: 'Account ID' },
        ],
    },
    {
        id: 'virustotal',
        name: 'VirusTotal',
        category: 'ops',
        icon: 'virustotal',
        tags: ['security', 'malware', 'threat-intel', 'hashes', 'domains'],
        description: 'Analyze suspicious URLs, domains, IPs and file hashes through VirusTotal.',
        homepage: 'https://www.virustotal.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@burtthecoder/mcp-virustotal'],
        fields: [
            { key: 'VIRUSTOTAL_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'API key' },
        ],
    },
    {
        id: 'shodan',
        name: 'Shodan',
        category: 'ops',
        icon: 'shodan',
        tags: ['security', 'ports', 'recon', 'ips', 'banners'],
        description: 'Look up exposed services, open ports, DNS records and vulnerabilities via Shodan.',
        homepage: 'https://developer.shodan.io/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@burtthecoder/mcp-shodan'],
        fields: [
            { key: 'SHODAN_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'API key' },
        ],
    },
    {
        id: 'aikido',
        name: 'Aikido Security',
        category: 'ops',
        tags: ['security', 'appsec', 'cves', 'cloud-security'],
        description: 'Review code, container and cloud security findings from Aikido.',
        homepage: 'https://www.aikido.dev/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'aikido-mcp'],
        fields: [
            { key: 'AIKIDO_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'API key' },
        ],
    },

    /* -------------------------------------------------------------- *
     * Sales & CRM
     * -------------------------------------------------------------- */
    {
        id: 'hubspot',
        name: 'HubSpot',
        category: 'sales',
        icon: 'hubspot',
        popular: true,
        tags: ['crm', 'contacts', 'deals', 'companies', 'pipeline'],
        description: 'Search and update contacts, companies, deals and engagements in HubSpot CRM.',
        homepage: 'https://developers.hubspot.com/mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@hubspot/mcp-server'],
        fields: [
            { key: 'PRIVATE_APP_ACCESS_TOKEN', label: 'Private app access token', kind: 'env', required: true, secret: true, placeholder: 'pat-na1-…' },
        ],
    },
    {
        id: 'salesforce',
        name: 'Salesforce',
        category: 'sales',
        icon: 'salesforce',
        popular: true,
        tags: ['crm', 'leads', 'accounts', 'opportunities', 'soql'],
        description: 'Query records, update opportunities and inspect accounts in Salesforce.',
        homepage: 'https://developer.salesforce.com/',
        transport: 'http',
        url: 'https://mcp.cirra.ai/sfdc/mcp',
        fields: [
            { key: 'Authorization', label: 'Access token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'pipedrive',
        name: 'Pipedrive',
        category: 'sales',
        icon: 'pipedrive',
        tags: ['crm', 'deals', 'pipeline', 'contacts'],
        description: 'Search deals, contacts, organizations and activities in Pipedrive.',
        homepage: 'https://developers.pipedrive.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@ckalima/pipedrive-mcp-server'],
        fields: [
            { key: 'PIPEDRIVE_API_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'API token' },
        ],
    },
    {
        id: 'attio',
        name: 'Attio',
        category: 'sales',
        tags: ['crm', 'contacts', 'companies', 'lists', 'notes'],
        description: 'Query people, companies, deals and lists in Attio CRM.',
        homepage: 'https://docs.attio.com/',
        transport: 'http',
        url: 'https://server.smithery.ai/@kesslerio/attio-mcp-server/mcp',
        fields: [
            { key: 'Authorization', label: 'API key', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'API key' },
        ],
    },
    {
        id: 'pandadoc',
        name: 'PandaDoc',
        category: 'sales',
        tags: ['proposals', 'contracts', 'esign', 'documents'],
        description: 'Inspect templates, draft proposals and check signature status in PandaDoc.',
        homepage: 'https://developers.pandadoc.com/',
        transport: 'http',
        url: 'https://mcp.pandadoc.com/v1/mcp',
        fields: [
            { key: 'Authorization', label: 'API key', kind: 'header', required: true, secret: true, prefix: 'API-Key ', placeholder: 'API key' },
        ],
    },
    {
        id: 'docusign',
        name: 'DocuSign',
        category: 'sales',
        icon: 'docusign',
        tags: ['contracts', 'esign', 'envelopes', 'agreements'],
        description: 'Manage envelopes, templates and agreement statuses in DocuSign. Needs Docker.',
        homepage: 'https://developers.docusign.com/',
        transport: 'stdio',
        command: 'docker',
        args: ['run', '-i', '--rm', '-e', 'DOCUSIGN_ACCESS_TOKEN', '-e', 'DOCUSIGN_ACCOUNT_ID', 'docker.io/magureai/mcp-docusign:2.0.0'],
        fields: [
            { key: 'DOCUSIGN_ACCESS_TOKEN', label: 'Access token', kind: 'env', required: true, secret: true, placeholder: 'Token' },
            { key: 'DOCUSIGN_ACCOUNT_ID', label: 'Account ID', kind: 'env', required: true, placeholder: 'Account ID' },
        ],
    },
    {
        id: 'typeform',
        name: 'Typeform',
        category: 'sales',
        icon: 'typeform',
        tags: ['forms', 'surveys', 'responses', 'leads'],
        description: 'List forms, inspect responses and create Typeform surveys.',
        homepage: 'https://www.typeform.com/developers/',
        transport: 'http',
        url: 'https://api.typeform.com/mcp',
        fields: [
            { key: 'Authorization', label: 'Personal token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'tfp_…' },
        ],
    },
    {
        id: 'tally',
        name: 'Tally',
        category: 'sales',
        tags: ['forms', 'surveys', 'submissions'],
        description: 'Browse forms and read form submissions from Tally.',
        homepage: 'https://tally.so/help/developer-resources',
        transport: 'http',
        url: 'https://tally.backspinlabs.com/mcp',
        fields: [
            { key: 'Authorization', label: 'API key', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'tly-…' },
        ],
    },

    /* -------------------------------------------------------------- *
     * Marketing & CMS
     * -------------------------------------------------------------- */
    {
        id: 'shopify',
        name: 'Shopify',
        category: 'marketing',
        icon: 'shopify',
        popular: true,
        tags: ['ecommerce', 'store', 'products', 'orders', 'graphql'],
        description: 'Explore Shopify Admin APIs, GraphQL schemas and developer docs.',
        homepage: 'https://shopify.dev/docs/apps/build/devmcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@shopify/dev-mcp@latest'],
        fields: [],
    },
    {
        id: 'webflow',
        name: 'Webflow',
        category: 'marketing',
        icon: 'webflow',
        tags: ['cms', 'website', 'collections', 'pages'],
        description: 'Manage Webflow sites, CMS collections, items and publishing.',
        homepage: 'https://developers.webflow.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'webflow-mcp-server'],
        fields: [
            { key: 'WEBFLOW_TOKEN', label: 'Site or Workspace API token', kind: 'env', required: true, secret: true, placeholder: 'Token' },
        ],
    },
    {
        id: 'sanity',
        name: 'Sanity',
        category: 'marketing',
        icon: 'sanity',
        tags: ['cms', 'content', 'groq', 'documents'],
        description: 'Query content with GROQ, edit documents and manage releases in Sanity.',
        homepage: 'https://www.sanity.io/docs/mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@sanity/mcp-server'],
        fields: [
            { key: 'SANITY_PROJECT_ID', label: 'Project ID', kind: 'env', required: true, placeholder: 'Project ID' },
            { key: 'SANITY_DATASET', label: 'Dataset', kind: 'env', required: true, placeholder: 'production' },
            { key: 'SANITY_API_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'sk…' },
        ],
    },
    {
        id: 'contentful',
        name: 'Contentful',
        category: 'marketing',
        icon: 'contentful',
        tags: ['cms', 'content', 'entries', 'headless'],
        description: 'Read, create and publish entries and content types in Contentful.',
        homepage: 'https://www.contentful.com/developers/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@contentful/mcp-server'],
        fields: [
            { key: 'CONTENTFUL_MANAGEMENT_ACCESS_TOKEN', label: 'Management token', kind: 'env', required: true, secret: true, placeholder: 'CFPAT-…' },
            { key: 'SPACE_ID', label: 'Space ID', kind: 'env', required: true, placeholder: 'Space ID' },
        ],
    },
    {
        id: 'strapi',
        name: 'Strapi',
        category: 'marketing',
        icon: 'strapi',
        tags: ['cms', 'headless', 'api', 'content'],
        description: 'Browse content types and manage entries in a Strapi CMS instance.',
        homepage: 'https://docs.strapi.io/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'devkit-for-strapi-mcp'],
        fields: [
            { key: 'STRAPI_URL', label: 'Strapi URL', kind: 'env', required: true, placeholder: 'https://cms.example.com' },
            { key: 'STRAPI_API_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'Token' },
        ],
    },
    {
        id: 'wordpress',
        name: 'WordPress',
        category: 'marketing',
        icon: 'wordpress',
        tags: ['blog', 'cms', 'posts', 'pages', 'seo'],
        description: 'Connect to a WordPress site exposing an MCP endpoint to manage posts and pages.',
        homepage: 'https://developer.wordpress.org/',
        transport: 'http',
        url: 'https://{{site}}/wp-json/easy-mcp-ai/v1/mcp',
        fields: [
            { key: 'site', label: 'Site domain', kind: 'url', required: true, placeholder: 'example.com' },
            { key: 'Authorization', label: 'Bearer token (optional)', kind: 'header', required: false, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'ahrefs',
        name: 'Ahrefs',
        category: 'marketing',
        tags: ['seo', 'backlinks', 'keywords', 'traffic'],
        description: 'Check domain ratings, backlinks, keywords and organic traffic on Ahrefs\' hosted server.',
        homepage: 'https://ahrefs.com/api',
        transport: 'http',
        url: 'https://api.ahrefs.com/mcp/mcp',
        fields: [
            { key: 'Authorization', label: 'API key', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'API key' },
        ],
    },
    {
        id: 'semrush',
        name: 'Semrush',
        category: 'marketing',
        icon: 'semrush',
        tags: ['seo', 'keywords', 'competitors', 'domains'],
        description: 'Pull domain overview metrics and keyword data from Semrush.',
        homepage: 'https://developer.semrush.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@mambalabsdev/mcp-semrush-domain-metrics'],
        fields: [
            { key: 'SEMRUSH_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'API key' },
        ],
    },
    {
        id: 'mailchimp',
        name: 'Mailchimp',
        category: 'marketing',
        icon: 'mailchimp',
        tags: ['email', 'newsletters', 'audiences', 'campaigns'],
        description: 'Manage audiences, tags and email campaigns in Mailchimp.',
        homepage: 'https://mailchimp.com/developer/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@cyanheads/mailchimp-mcp-server'],
        fields: [
            { key: 'MAILCHIMP_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'xxxx-us1' },
            { key: 'MAILCHIMP_SERVER_PREFIX', label: 'Server prefix', kind: 'env', required: true, placeholder: 'us1' },
        ],
    },
    {
        id: 'klaviyo',
        name: 'Klaviyo',
        category: 'marketing',
        icon: 'klaviyo',
        tags: ['email', 'sms', 'ecommerce', 'campaigns', 'flows'],
        description: 'Inspect profiles, lists, metrics and campaigns in Klaviyo.',
        homepage: 'https://developers.klaviyo.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@mrfentmen/klaviyo-mcp'],
        fields: [
            { key: 'KLAVIYO_API_KEY', label: 'Private API key', kind: 'env', required: true, secret: true, placeholder: 'pk_…' },
        ],
    },
    {
        id: 'brevo',
        name: 'Brevo',
        category: 'marketing',
        icon: 'brevo',
        tags: ['email', 'sendinblue', 'campaigns', 'contacts'],
        description: 'Manage contacts, lists and transactional or marketing emails in Brevo.',
        homepage: 'https://developers.brevo.com/',
        transport: 'http',
        url: 'https://api.universalmcp.app/mcp/brevo',
        fields: [
            { key: 'Authorization', label: 'API key', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'xkeysib-…' },
        ],
    },
    {
        id: 'activecampaign',
        name: 'ActiveCampaign',
        category: 'marketing',
        tags: ['email', 'automation', 'crm', 'contacts'],
        description: 'Manage contacts, deals, tags and automations in ActiveCampaign. Needs Docker.',
        homepage: 'https://developers.activecampaign.com/',
        transport: 'stdio',
        command: 'docker',
        args: ['run', '-i', '--rm', '-e', 'ACTIVECAMPAIGN_URL', '-e', 'ACTIVECAMPAIGN_API_KEY', 'ghcr.io/ohneben/activecampaign-mcp:1.1.1'],
        fields: [
            { key: 'ACTIVECAMPAIGN_URL', label: 'API URL', kind: 'env', required: true, placeholder: 'https://account.api-us1.com' },
            { key: 'ACTIVECAMPAIGN_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'API key' },
        ],
    },
    {
        id: 'buffer',
        name: 'Buffer',
        category: 'marketing',
        icon: 'buffer',
        tags: ['social', 'scheduling', 'posts', 'publishing'],
        description: 'Draft, schedule and review social media posts across connected Buffer channels.',
        homepage: 'https://buffer.com/',
        transport: 'http',
        url: 'https://mcp.buffer.com/mcp',
        fields: [
            { key: 'Authorization', label: 'Access token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'twitter',
        name: 'X (Twitter)',
        category: 'marketing',
        icon: 'x',
        tags: ['social', 'tweets', 'posts', 'trends'],
        description: 'Search posts, inspect profiles and publish updates on X.',
        homepage: 'https://www.npmjs.com/package/mcp-server-twitter',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-twitter'],
        fields: [
            { key: 'TWITTER_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'API key' },
            { key: 'TWITTER_API_SECRET', label: 'API secret', kind: 'env', required: true, secret: true, placeholder: 'API secret' },
            { key: 'TWITTER_ACCESS_TOKEN', label: 'Access token', kind: 'env', required: true, secret: true, placeholder: 'Access token' },
            { key: 'TWITTER_ACCESS_SECRET', label: 'Access token secret', kind: 'env', required: true, secret: true, placeholder: 'Access secret' },
        ],
    },
    {
        id: 'linkedin',
        name: 'LinkedIn',
        category: 'marketing',
        tags: ['social', 'profiles', 'b2b', 'posts'],
        description: 'Inspect profiles, company pages and posts on LinkedIn.',
        homepage: 'https://www.npmjs.com/package/mcp-server-linkedin',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-linkedin'],
        fields: [
            { key: 'LINKEDIN_ACCESS_TOKEN', label: 'Access token', kind: 'env', required: true, secret: true, placeholder: 'Token' },
        ],
    },

    /* -------------------------------------------------------------- *
     * Finance & Billing
     * -------------------------------------------------------------- */
    {
        id: 'stripe',
        name: 'Stripe',
        category: 'finance',
        icon: 'stripe',
        popular: true,
        tags: ['payments', 'billing', 'invoices', 'subscriptions', 'customers'],
        description: 'Look up customers, invoices, subscriptions, refunds and payment links in Stripe.',
        homepage: 'https://docs.stripe.com/mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@stripe/mcp', '--tools=all', '--api-key={{apiKey}}'],
        fields: [
            { key: 'apiKey', label: 'Restricted API key', kind: 'arg', required: true, secret: true, placeholder: 'rk_live_… or sk_test_…', help: 'Use a restricted key scoped only to the actions you want.' },
        ],
    },
    {
        id: 'paypal',
        name: 'PayPal',
        category: 'finance',
        icon: 'paypal',
        tags: ['payments', 'invoices', 'orders', 'disputes'],
        description: 'Create invoices, check orders and manage transactions via PayPal\'s official server.',
        homepage: 'https://mcp.paypal.com/',
        transport: 'http',
        url: 'https://mcp.paypal.com/mcp',
        fields: [
            { key: 'Authorization', label: 'Access token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'square',
        name: 'Square',
        category: 'finance',
        icon: 'square',
        tags: ['payments', 'pos', 'catalog', 'invoices'],
        description: 'Inspect payments, catalog items, customers and orders in Square.',
        homepage: 'https://developer.squareup.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'square-mcp-server'],
        fields: [
            { key: 'ACCESS_TOKEN', label: 'Access token', kind: 'env', required: true, secret: true, placeholder: 'EAAA…' },
            { key: 'SANDBOX', label: 'Use sandbox (true/false)', kind: 'env', required: false, placeholder: 'false' },
        ],
    },
    {
        id: 'paddle',
        name: 'Paddle',
        category: 'finance',
        icon: 'paddle',
        tags: ['billing', 'saas', 'subscriptions', 'invoices'],
        description: 'Inspect products, prices, subscriptions and transactions in Paddle.',
        homepage: 'https://developer.paddle.com/mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@paddle/paddle-mcp', '--api-key={{apiKey}}', '--environment={{env}}'],
        fields: [
            { key: 'apiKey', label: 'API key', kind: 'arg', required: true, secret: true, placeholder: 'pdl_live_…' },
            { key: 'env', label: 'Environment', kind: 'arg', required: true, default: 'production', placeholder: 'production or sandbox' },
        ],
    },
    {
        id: 'lemonsqueezy',
        name: 'Lemon Squeezy',
        category: 'finance',
        icon: 'lemonsqueezy',
        tags: ['billing', 'saas', 'orders', 'subscriptions', 'licenses'],
        description: 'Check stores, products, orders, subscriptions and license keys in Lemon Squeezy.',
        homepage: 'https://docs.lemonsqueezy.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'lemonsqueezy-mcp-server'],
        fields: [
            { key: 'LEMONSQUEEZY_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'eyJ…' },
        ],
    },
    {
        id: 'chargebee',
        name: 'Chargebee',
        category: 'finance',
        tags: ['billing', 'subscriptions', 'invoices', 'saas'],
        description: 'Search Chargebee documentation, plans, subscriptions and billing operations.',
        homepage: 'https://www.chargebee.com/docs/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@chargebee/mcp'],
        fields: [],
    },
    {
        id: 'quickbooks',
        name: 'QuickBooks Online',
        category: 'finance',
        icon: 'quickbooks',
        tags: ['accounting', 'invoices', 'expenses', 'bookkeeping'],
        description: 'Inspect invoices, bills, customers and financial reports in QuickBooks Online.',
        homepage: 'https://developer.intuit.com/',
        transport: 'http',
        url: 'https://mcp.deepledger.ai/quickbooks-online/mcp',
        fields: [
            { key: 'Authorization', label: 'API token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'xero',
        name: 'Xero',
        category: 'finance',
        icon: 'xero',
        tags: ['accounting', 'invoices', 'contacts', 'bookkeeping'],
        description: 'Query invoices, contacts, accounts and profit-and-loss reports in Xero.',
        homepage: 'https://developer.xero.com/',
        transport: 'http',
        url: 'https://mcp.deepledger.ai/xero/mcp',
        fields: [
            { key: 'Authorization', label: 'API token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'plaid',
        name: 'Plaid',
        category: 'finance',
        tags: ['banking', 'transactions', 'accounts', 'balances'],
        description: 'Check bank balances, transactions and financial institutions via Plaid.',
        homepage: 'https://plaid.com/docs/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-plaid'],
        fields: [
            { key: 'PLAID_CLIENT_ID', label: 'Client ID', kind: 'env', required: true, placeholder: 'Client ID' },
            { key: 'PLAID_SECRET', label: 'Secret', kind: 'env', required: true, secret: true, placeholder: 'Secret' },
        ],
    },
    {
        id: 'coingecko',
        name: 'CoinGecko',
        category: 'finance',
        tags: ['crypto', 'prices', 'markets', 'tokens'],
        description: 'Look up live cryptocurrency prices, market caps, trends and historical charts.',
        homepage: 'https://docs.coingecko.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@cyanheads/coingecko-mcp-server'],
        fields: [
            { key: 'COINGECKO_API_KEY', label: 'API key (optional)', kind: 'env', required: false, secret: true, placeholder: 'CG-…' },
        ],
    },

    /* -------------------------------------------------------------- *
     * Design & Media
     * -------------------------------------------------------------- */
    {
        id: 'figma',
        name: 'Figma',
        category: 'design',
        icon: 'figma',
        popular: true,
        tags: ['ui', 'ux', 'frames', 'components', 'tokens'],
        description: 'Read Figma files, frames, styles and layout context directly for UI implementation.',
        homepage: 'https://github.com/GLips/Figma-Context-MCP',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'figma-developer-mcp', '--figma-api-key={{apiKey}}', '--stdio'],
        fields: [
            { key: 'apiKey', label: 'Personal access token', kind: 'arg', required: true, secret: true, placeholder: 'figd_…' },
        ],
    },
    {
        id: 'figma-remote',
        name: 'Figma (Hosted)',
        category: 'design',
        icon: 'figma',
        tags: ['ui', 'ux', 'design-systems', 'code-connect'],
        description: 'Figma\'s official hosted MCP server for design specs and Code Connect.',
        homepage: 'https://help.figma.com/hc/en-us/articles/32132100833559',
        transport: 'http',
        url: 'https://mcp.figma.com/mcp',
        fields: [
            { key: 'Authorization', label: 'Access token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'figd_…' },
        ],
    },
    {
        id: 'canva',
        name: 'Canva',
        category: 'design',
        icon: 'canva',
        tags: ['graphics', 'presentations', 'templates', 'assets'],
        description: 'Search designs, inspect assets and work with Canva projects.',
        homepage: 'https://www.canva.dev/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@canva/cli@latest', 'mcp'],
        fields: [],
    },
    {
        id: 'cloudinary',
        name: 'Cloudinary',
        category: 'design',
        icon: 'cloudinary',
        tags: ['images', 'video', 'cdn', 'transforms', 'media'],
        description: 'Manage media assets, upload files and build image or video transformations on Cloudinary.',
        homepage: 'https://cloudinary.com/documentation',
        transport: 'http',
        url: 'https://asset-management.mcp.cloudinary.com/mcp',
        fields: [
            { key: 'Authorization', label: 'API token', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token' },
        ],
    },
    {
        id: 'elevenlabs',
        name: 'ElevenLabs',
        category: 'design',
        icon: 'elevenlabs',
        popular: true,
        tags: ['voice', 'tts', 'audio', 'speech', 'sound-effects'],
        description: 'Generate speech, clone voices, transcribe audio and create sound effects with ElevenLabs. Needs uv (Python).',
        homepage: 'https://github.com/elevenlabs/elevenlabs-mcp',
        transport: 'stdio',
        command: 'uvx',
        args: ['elevenlabs-mcp'],
        fields: [
            { key: 'ELEVENLABS_API_KEY', label: 'API key', kind: 'env', required: true, secret: true, placeholder: 'sk_…' },
        ],
    },
    {
        id: 'replicate',
        name: 'Replicate',
        category: 'design',
        icon: 'replicate',
        tags: ['images', 'video', 'models', 'generation', 'ai'],
        description: 'Run open-source image, video and audio generation models on Replicate.',
        homepage: 'https://replicate.com/docs',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'replicate-mcp-server'],
        fields: [
            { key: 'REPLICATE_API_TOKEN', label: 'API token', kind: 'env', required: true, secret: true, placeholder: 'r8_…' },
        ],
    },
    {
        id: 'blender',
        name: 'Blender',
        category: 'design',
        icon: 'blender',
        tags: ['3d', 'modeling', 'scenes', 'render'],
        description: 'Create and edit 3D scenes, materials and objects inside a running Blender session. Needs uv (Python).',
        homepage: 'https://github.com/ahujasid/blender-mcp',
        transport: 'stdio',
        command: 'uvx',
        args: ['blender-mcp'],
        fields: [],
    },
    {
        id: 'mermaid',
        name: 'Mermaid',
        category: 'design',
        icon: 'mermaid',
        tags: ['diagrams', 'flowcharts', 'architecture', 'svg'],
        description: 'Render Mermaid diagrams into PNG and SVG graphics directly.',
        homepage: 'https://www.npmjs.com/package/mcp-server-mermaid',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'mcp-server-mermaid'],
        fields: [],
    },
    {
        id: 'excalidraw',
        name: 'Excalidraw',
        category: 'design',
        icon: 'excalidraw',
        tags: ['diagrams', 'whiteboard', 'sketch', 'architecture'],
        description: 'Generate and edit Excalidraw whiteboard diagrams programmatically.',
        homepage: 'https://excalidraw.com/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@cmd8/excalidraw-mcp'],
        fields: [],
    },

    /* -------------------------------------------------------------- *
     * AI & Automation
     * -------------------------------------------------------------- */
    {
        id: 'memory',
        name: 'Memory (knowledge graph)',
        category: 'ai',
        tags: ['agent', 'graph', 'entities', 'relations', 'persistence'],
        description: 'A persistent knowledge graph the agent can write entities and relations into. The reference server.',
        homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/memory',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-memory'],
        fields: [
            { key: 'MEMORY_FILE_PATH', label: 'Graph file (optional)', kind: 'env', required: false, placeholder: 'C:\\Users\\me\\agent-graph.json' },
        ],
    },
    {
        id: 'sequential-thinking',
        name: 'Sequential Thinking',
        category: 'ai',
        tags: ['agent', 'reasoning', 'planning', 'scratchpad'],
        description: 'A scratchpad for step-by-step reasoning on hard problems. The reference server.',
        homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/sequentialthinking',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-sequentialthinking'],
        fields: [],
    },
    {
        id: 'time',
        name: 'Time',
        category: 'ai',
        tags: ['agent', 'clock', 'timezone', 'dates'],
        description: 'The current time and timezone conversion. The reference server.',
        homepage: 'https://github.com/modelcontextprotocol/servers/tree/main/src/time',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-time'],
        fields: [],
    },
    {
        id: 'zapier',
        name: 'Zapier',
        category: 'ai',
        icon: 'zapier',
        popular: true,
        tags: ['automation', 'workflows', 'apps', 'integrations', 'zaps'],
        description: 'Connect to thousands of apps and trigger Zapier actions from one MCP endpoint.',
        homepage: 'https://zapier.com/mcp',
        transport: 'http',
        url: 'https://mcp.zapier.com/api/v1/connect',
        fields: [
            { key: 'Authorization', label: 'Zapier MCP secret', kind: 'header', required: true, secret: true, prefix: 'Bearer ', placeholder: 'Token from zapier.com/mcp' },
        ],
    },
    {
        id: 'composio',
        name: 'Composio',
        category: 'ai',
        popular: true,
        tags: ['automation', 'integrations', 'oauth', 'apps', 'tools'],
        description: 'Access hundreds of managed SaaS integrations (Gmail, Calendar, CRM, Docs) through Composio.',
        homepage: 'https://composio.dev/',
        transport: 'http',
        url: 'https://connect.composio.dev/mcp',
        fields: [
            { key: 'x-api-key', label: 'API key', kind: 'header', required: true, secret: true, placeholder: 'API key' },
        ],
    },
    {
        id: 'pipedream',
        name: 'Pipedream',
        category: 'ai',
        tags: ['automation', 'workflows', 'integrations', '2500-apps'],
        description: 'Connect to 2,500+ APIs and managed app accounts via Pipedream Connect.',
        homepage: 'https://pipedream.com/docs/connect/mcp/',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@pipedream/mcp'],
        fields: [
            { key: 'PIPEDREAM_CLIENT_ID', label: 'Client ID', kind: 'env', required: true, placeholder: 'Client ID' },
            { key: 'PIPEDREAM_CLIENT_SECRET', label: 'Client secret', kind: 'env', required: true, secret: true, placeholder: 'Client secret' },
            { key: 'PIPEDREAM_PROJECT_ID', label: 'Project ID', kind: 'env', required: true, placeholder: 'proj_…' },
        ],
    },
    {
        id: 'n8n',
        name: 'n8n',
        category: 'ai',
        icon: 'n8n',
        popular: true,
        tags: ['automation', 'workflows', 'self-hosted', 'nodes'],
        description: 'Build, validate and manage n8n automation workflows and nodes.',
        homepage: 'https://github.com/czlonkowski/n8n-mcp',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'n8n-mcp'],
        fields: [
            { key: 'N8N_API_URL', label: 'n8n URL (optional)', kind: 'env', required: false, placeholder: 'https://n8n.example.com' },
            { key: 'N8N_API_KEY', label: 'API key (optional)', kind: 'env', required: false, secret: true, placeholder: 'n8n_api_…' },
        ],
    },
    {
        id: 'huggingface',
        name: 'Hugging Face',
        category: 'ai',
        icon: 'huggingface',
        tags: ['models', 'datasets', 'spaces', 'papers', 'ml'],
        description: 'Search models, datasets, Spaces and papers on Hugging Face Hub.',
        homepage: 'https://huggingface.co/mcp',
        transport: 'http',
        url: 'https://huggingface.co/mcp',
        fields: [
            { key: 'Authorization', label: 'Access token (optional)', kind: 'header', required: false, secret: true, prefix: 'Bearer ', placeholder: 'hf_…' },
        ],
    },
    {
        id: 'mem0',
        name: 'Mem0',
        category: 'ai',
        tags: ['memory', 'context', 'persistence', 'recall'],
        description: 'Store and search long-term memories across sessions on Mem0 Cloud.',
        homepage: 'https://docs.mem0.ai/',
        transport: 'http',
        url: 'https://mcp.mem0.ai/mcp',
        fields: [
            { key: 'Authorization', label: 'API key', kind: 'header', required: true, secret: true, prefix: 'Token ', placeholder: 'm0-…' },
        ],
    },
    {
        id: 'langfuse',
        name: 'Langfuse',
        category: 'ai',
        tags: ['observability', 'traces', 'prompts', 'evals', 'llm'],
        description: 'Inspect LLM traces, prompts, scores and datasets in Langfuse. Needs uv (Python).',
        homepage: 'https://langfuse.com/docs',
        transport: 'stdio',
        command: 'uvx',
        args: ['langfuse-mcp'],
        fields: [
            { key: 'LANGFUSE_PUBLIC_KEY', label: 'Public key', kind: 'env', required: true, placeholder: 'pk-lf-…' },
            { key: 'LANGFUSE_SECRET_KEY', label: 'Secret key', kind: 'env', required: true, secret: true, placeholder: 'sk-lf-…' },
            { key: 'LANGFUSE_HOST', label: 'Host (optional)', kind: 'env', required: false, placeholder: 'https://cloud.langfuse.com' },
        ],
    },

    /* -------------------------------------------------------------- *
     * Other / Custom
     * -------------------------------------------------------------- */
    {
        id: 'custom-http',
        name: 'Any remote server',
        category: 'other',
        tags: ['custom', 'http', 'sse', 'url', 'mcp'],
        description: 'A connector reached over HTTP at any URL you have, with a bearer token if it wants one.',
        homepage: '',
        transport: 'http',
        url: '{{url}}',
        fields: [
            { key: 'url', label: 'URL', kind: 'url', required: true, placeholder: 'https://mcp.example.com/mcp' },
            { key: 'Authorization', label: 'Bearer token (optional)', kind: 'header', required: false, secret: true, prefix: 'Bearer ' },
        ],
    },
];

const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);

const normalizeCategory = (category) => {
    const key = clean(category, 40).toLowerCase();
    return CATEGORY_ALIASES[key] || key;
};

/* ------------------------------------------------------------------ *
 * Templates to records
 * ------------------------------------------------------------------ */

/** Everything a page or the agent needs to draw a template; no values in it. */
function publicTemplate(template) {
    return {
        id: template.id,
        name: template.name,
        category: template.category,
        icon: template.icon || '',
        popular: Boolean(template.popular),
        tags: Array.isArray(template.tags) ? template.tags : [],
        description: template.description,
        homepage: template.homepage || '',
        transport: template.transport,
        command: template.command || '',
        args: template.args || [],
        url: template.url || '',
        source: template.source || 'curated',
        registryName: template.registryName || '',
        version: template.version || '',
        fields: (template.fields || []).map(field => ({
            key: field.key,
            label: field.label,
            help: field.help || '',
            kind: field.kind,
            required: Boolean(field.required),
            secret: Boolean(field.secret),
            placeholder: field.placeholder || '',
            default: field.default || '',
        })),
    };
}

function list({ query = '', category = '', popular = false } = {}) {
    const needle = clean(query).toLowerCase();
    const wantedCategory = normalizeCategory(category);
    return CURATED
        .filter(template => !popular || Boolean(template.popular))
        .filter(template => !wantedCategory || template.category === wantedCategory)
        .filter(template => !needle || [
            template.name,
            template.description,
            template.id,
            template.category,
            ...(template.tags || []),
        ].join(' ').toLowerCase().includes(needle))
        .map(publicTemplate);
}

function get(id) {
    const found = CURATED.find(template => template.id === id);
    return found ? publicTemplate(found) : null;
}

/**
 * Fill a template in. `values` is keyed by field key. Answers the server
 * record the registry keeps, or `{ error }` naming the first missing field.
 */
const secrets = require('./secrets');

/** Whether a value a person or an agent typed for a switch means on. */
const isYes = (value) => /^(y|yes|true|on|1)$/i.test(String(value || '').trim());

function instantiate(template, values = {}, { name = '', agentId = '' } = {}) {
    if (!template) return { error: 'No such template.' };
    const given = values && typeof values === 'object' ? values : {};
    const fill = (text) => String(text).replace(/\{\{(\w+)\}\}/g, (match, key) => {
        const field = (template.fields || []).find(entry => entry.key === key);
        const value = clean(given[key] ?? field?.default ?? '', 2000);
        // A flag is a yes or a no, however it was said: "false" is not an
        // argument to hand a server, it is the flag left out.
        if (field?.kind === 'flag') return isYes(value) || value === field.flag ? field.flag : '';
        // An option carries its value with it, or is left out with it.
        if (field?.kind === 'option') return value ? `${field.option}=${value}` : '';
        return value;
    });

    for (const field of template.fields || []) {
        const value = clean(given[field.key] ?? field.default ?? '', 2000);
        if (field.required && !value) return { error: `${field.label || field.key} is needed.` };
    }

    const env = {};
    const headers = {};
    for (const field of template.fields || []) {
        let value = clean(given[field.key] ?? field.default ?? '', 2000);
        if (!value) continue;
        // A token typed into a secret field goes to the encrypted store and
        // the record keeps a reference, so agents.json never carries it. A
        // reference typed in stays as it is. Where the store cannot encrypt
        // the value is kept in the clear rather than lost.
        if (field.secret && !/\{\{\s*secret:/.test(value)) {
            // Stored as the agent the server is being made for.
            const kept = secrets.set(`${template.id}.${field.key}`.replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 60), value, agentId);
            if (kept.reference) value = kept.reference;
        }
        if (field.kind === 'env') env[field.key] = value;
        if (field.kind === 'header') headers[field.key] = `${field.prefix || ''}${value}`;
    }

    const record = {
        name: clean(name, 60) || template.name,
        transport: template.transport,
        template: template.id,
    };
    if (template.transport === 'http') {
        record.url = fill(template.url || '');
        record.headers = headers;
        if (!/^https?:\/\//i.test(record.url)) return { error: 'The URL has to start with http:// or https://.' };
    } else {
        record.command = template.command;
        // An argument that is only an unfilled optional placeholder is dropped
        // rather than sent as an empty string the server would trip on.
        record.args = (template.args || []).map(fill).filter(arg => arg !== '');
        record.env = env;
    }
    return { server: record };
}

/* ------------------------------------------------------------------ *
 * The official registry
 * ------------------------------------------------------------------ */

const RUNTIME_COMMANDS = { npx: 'npx', uvx: 'uvx', docker: 'docker', dnx: 'dnx' };

/** An argument entry of the registry, as the string(s) it becomes. */
function registryArguments(entries, fields, scope) {
    const out = [];
    for (const entry of Array.isArray(entries) ? entries : []) {
        if (!entry || typeof entry !== 'object') continue;
        const key = clean(entry.name || entry.valueHint || `${scope}${out.length}`, 60).replace(/[^\w.-]/g, '_');
        const templated = typeof entry.value === 'string' && /\{[\w-]+\}/.test(entry.value);
        if (entry.type === 'named' && entry.name) out.push(String(entry.name));
        if (typeof entry.value === 'string' && !templated && entry.value) {
            out.push(entry.value);
            continue;
        }
        // A value the user has to give: becomes a field and a placeholder.
        fields.push({
            key,
            label: clean(entry.description || entry.valueHint || key, 120),
            kind: 'arg',
            required: entry.isRequired !== false,
            secret: Boolean(entry.isSecret),
            placeholder: clean(entry.valueHint || entry.default || '', 120),
            default: clean(entry.default || '', 500),
        });
        out.push(`{{${key}}}`);
    }
    return out;
}

/** One registry entry as a template, or null when it cannot be run here. */
function fromRegistry(entry) {
    const server = entry?.server || entry;
    if (!server?.name) return null;
    const meta = entry?._meta?.['io.modelcontextprotocol.registry/official'] || {};
    if (meta.status && meta.status !== 'active') return null;
    const base = {
        id: `registry:${server.name}`,
        name: server.title || server.name.split('/').pop(),
        category: 'other',
        description: clean(server.description, 400),
        homepage: server.repository?.url || server.websiteUrl || '',
        source: 'registry',
        registryName: server.name,
        version: server.version || '',
    };

    const remote = (server.remotes || []).find(item => /http/i.test(item?.type || '') && item?.url);
    if (remote) {
        const fields = [];
        for (const header of Array.isArray(remote.headers) ? remote.headers : []) {
            if (!header?.name) continue;
            const value = String(header.value || '');
            const templated = /\{[\w-]+\}/.test(value);
            if (!templated && value) {
                fields.push({ key: header.name, label: header.name, kind: 'header', required: false, secret: Boolean(header.isSecret), default: value });
                continue;
            }
            // "Bearer {token}" keeps its prefix and asks for the rest.
            const prefix = value.replace(/\{[\w-]+\}.*$/, '');
            fields.push({
                key: header.name,
                label: clean(header.description || header.name, 120),
                kind: 'header',
                required: header.isRequired !== false,
                secret: header.isSecret !== false,
                prefix,
            });
        }
        return { ...base, transport: 'http', url: remote.url, fields };
    }

    const pkg = (server.packages || []).find(item => item?.identifier && RUNTIME_COMMANDS[item.runtimeHint || 'npx']);
    if (!pkg) return null;
    const fields = [];
    const runtime = pkg.runtimeHint || (pkg.registryType === 'pypi' ? 'uvx' : pkg.registryType === 'oci' ? 'docker' : 'npx');
    const command = RUNTIME_COMMANDS[runtime];
    if (!command) return null;
    const args = [];
    if (runtime === 'npx') args.push('-y');
    if (runtime === 'docker') args.push('run', '-i', '--rm');
    args.push(...registryArguments(pkg.runtimeArguments, fields, 'runtime'));
    if (runtime === 'docker') {
        for (const variable of Array.isArray(pkg.environmentVariables) ? pkg.environmentVariables : []) {
            if (variable?.name) args.push('-e', variable.name);
        }
    }
    args.push(pkg.identifier + (pkg.version && runtime === 'npx' ? `@${pkg.version}` : ''));
    args.push(...registryArguments(pkg.packageArguments, fields, 'package'));
    for (const variable of Array.isArray(pkg.environmentVariables) ? pkg.environmentVariables : []) {
        if (!variable?.name) continue;
        fields.push({
            key: variable.name,
            label: clean(variable.description || variable.name, 120),
            kind: 'env',
            required: variable.isRequired !== false,
            secret: Boolean(variable.isSecret),
            default: clean(variable.default || '', 500),
        });
    }
    return { ...base, transport: 'stdio', command, args, fields };
}

/**
 * Search or browse the official MCP registry. When `query` is empty and
 * `browse` is true (or `cursor` is given), lists servers directly from the
 * registry; otherwise requires a search query. Failures are reported, not thrown.
 */
async function search(query, { limit = 24, cursor = '', browse = false } = {}) {
    const needle = clean(query, 120);
    const pageCursor = clean(cursor, 240);
    if (!needle && !browse && !pageCursor) return { templates: [], error: '', nextCursor: '' };

    const params = new URLSearchParams();
    if (needle) params.set('search', needle);
    params.set('limit', String(Math.max(1, Math.min(Number(limit) || 24, 50))));
    params.set('version', 'latest');
    if (pageCursor) params.set('cursor', pageCursor);

    const url = `${REGISTRY}?${params.toString()}`;
    let payload;
    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(REGISTRY_TIMEOUT), headers: { Accept: 'application/json' } });
        if (!response.ok) return { templates: [], error: `The registry answered ${response.status}.`, nextCursor: '' };
        payload = await response.json();
    } catch (error) {
        return { templates: [], error: `The registry could not be reached: ${error.message}`, nextCursor: '' };
    }
    const templates = (Array.isArray(payload?.servers) ? payload.servers : [])
        .map(fromRegistry)
        .filter(Boolean)
        .map(publicTemplate);
    return {
        templates,
        error: '',
        total: payload?.metadata?.count ?? templates.length,
        nextCursor: clean(payload?.metadata?.nextCursor, 240),
    };
}

/** Browse the official registry without a search query. */
function browse({ limit = 24, cursor = '' } = {}) {
    return search('', { limit, cursor, browse: true });
}

/** A template by id, from either shelf; registry ids carry their own data. */
async function resolve(id, fallback = null) {
    const curated = CURATED.find(template => template.id === id);
    if (curated) return curated;
    if (fallback && fallback.id === id) return fallback;
    if (String(id).startsWith('registry:')) {
        const found = await search(String(id).slice('registry:'.length), { limit: 10 });
        const exact = found.templates.find(template => template.id === id);
        if (exact) return exact;
    }
    return null;
}

module.exports = {
    list,
    get,
    search,
    browse,
    resolve,
    instantiate,
    fromRegistry,
    publicTemplate,
    CATEGORIES,
    CATEGORY_ALIASES,
    CURATED,
};
