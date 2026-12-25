export type NavItemId =
  | 'new-chat'
  | 'scheduled-tasks'
  | 'workstation'
  | 'integrations'
  | 'automation';

export type ContextSource = 'computer' | 'project';

export type ApprovalMode = 'Approve for me' | 'Ask before edits' | 'Read-only';

export type ModelOption = {
  id: string;
  name: string;
  tier: string;
  description: string;
};

export type LaunchpadToolId =
  | 'review-preview'
  | 'open-file'
  | 'terminal'
  | 'browser';

export type IntegrationId =
  | 'gmail'
  | 'google-drive'
  | 'google-sheets'
  | 'google-docs'
  | 'google-calendar'
  | 'google-contacts'
  | 'telegram'
  | 'whatsapp'
  | 'custom-webhook';

export interface IntegrationConfig {
  id: IntegrationId;
  name: string;
  category: 'google' | 'messaging' | 'automation';
  description: string;
}

export interface TelegramConfig {
  mode: 'bot-api' | 'webhook';
  webhookUrl: string;
  chatLabel: string;
  masterSheetUrl?: string;
}

export interface WhatsAppConfig {
  mode: 'webhook' | 'cloud-api';
  webhookUrl: string;
  phoneNumberId: string;
  recipientPhone: string;
}

export interface CustomWebhookConfig {
  label: string;
  endpointUrl: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH';
  samplePayload: string;
}

export interface ClientContact {
  id: string;
  name: string;
  organization: string;
  email: string;
  phone: string;
  telegramId?: string;
}

export interface SplitTab {
  id: string;
  title: string;
  type: 'new-tab' | LaunchpadToolId | 'file';
  urlOrPath?: string;
}

export interface ChatActionPayload {
  id: string;
  channel: 'email' | 'telegram' | 'whatsapp' | 'browser';
  status: 'pending_approval' | 'sent' | 'manual_link' | 'failed' | 'discarded';
  to: string;
  subject?: string;
  body: string;
  linkUrl?: string;
  detail?: string;
}

export interface ChatMessage {
  convertedFiles?: { name: string; url: string }[];
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  modelLabel?: string;
  contextLabel?: string;
  attachments?: string[];
  feedback?: 'up' | 'down' | null;
  actionCard?: ChatActionPayload;
  codeSnippet?: {
    filename: string;
    language: string;
    code: string;
  };
}

export interface SidebarEntry {
  id: string;
  title: string;
  section: 'pinned' | 'projects' | 'recents';
  meta: string;
  initialMessages?: ChatMessage[];
}

export interface WorkspaceProject {
  id: string;
  name: string;
  path: string;
  branch: string;
}

export interface ExecutionResult {
  status: string;
  message?: string;
  runId?: string;
  auditFindings?: number | string | null;
  formatGate?: number | null;
}

export interface QuickFileEntry {
  id: string;
  name: string;
  path: string;
  kind: 'file' | 'url';
  previewCode?: string;
}

export interface CardTaskItem {
  id: string;
  title: string;
  assignee: string;
  due: string;
  done: boolean;
}

export interface WorkspaceCardItem {
  id: string;
  section: 'scheduled-tasks' | 'workstation';
  head: string;
  title: string;
  subtitle: string;
  badgeType?: 'doc' | 'pdf' | 'icon' | 'sheet';
  docHeading: string;
  docSubheading: string;
  docReference: string;
  docFields: { label: string; value: string }[];
  docBody: string[];
  signatureLines?: string[];
  tasks: CardTaskItem[];
  scheduleMeta?: string;
  pinned?: boolean;
}

export const INTEGRATIONS_LIST: IntegrationConfig[] = [
  {
    id: 'gmail',
    name: 'Gmail',
    category: 'google',
    description: 'Read and manage Gmail',
  },
  {
    id: 'google-drive',
    name: 'Google Drive',
    category: 'google',
    description: 'Drive files, folders & docs',
  },
  {
    id: 'google-sheets',
    name: 'Google Sheets',
    category: 'google',
    description: 'Inspect ranges and append rows',
  },
  {
    id: 'google-docs',
    name: 'Google Docs',
    category: 'google',
    description: 'Read documents and append notes',
  },
  {
    id: 'google-calendar',
    name: 'Google Calendar',
    category: 'google',
    description: 'View events and schedule meetings',
  },
  {
    id: 'google-contacts',
    name: 'Client Contacts',
    category: 'google',
    description: 'Save client Gmail, phone & sync Google Contacts',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    category: 'messaging',
    description: 'Webhook relay and sandbox alerts',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    category: 'messaging',
    description: 'Client document & VAT reminders',
  },
  {
    id: 'custom-webhook',
    name: 'Custom Webhook / REST API',
    category: 'automation',
    description: 'Connect firm portals & trackers',
  },
];

export const SCHEDULED_HEADS = [
  'Suggested',
  'All',
  'Tasks',
  'News & Regulatory Updates',
  'Audit Opportunities',
  'Apps & Skills',
] as const;

export const WORKSTATION_HEADS = [
  'Suggested',
  'All',
  'FAMES & R Audit',
  'Tax & VAT',
  'RJSC',
  'Personal',
  'To-Do List',
  'Skills',
] as const;

export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: 'ceo',
    name: 'CoS',
    tier: '',
    description: 'Chief of Staff — executive reasoning for audits, tax, RJSC, and daily workflows',
  },
  {
    id: 'ceo-pro',
    name: 'CoS',
    tier: 'Pro',
    description: 'Chief of Staff Pro — deep analysis for statutory filings, compliance, and code',
  },
  {
    id: 'ceo-max',
    name: 'CoS',
    tier: 'Max',
    description: 'Chief of Staff Max — maximum depth for multi-step engagements and architecture',
  },
];

export const WORKSPACE_PROJECTS: WorkspaceProject[] = [
  {
    id: 'avenquis-audit-2026',
    name: 'avenquis-audit-2026',
    path: '~/workstation/avenquis-audit-2026',
    branch: 'main',
  },
  {
    id: 'rjsc-filing-portal',
    name: 'rjsc-filing-portal',
    path: '~/workstation/rjsc-filing-portal',
    branch: 'feat/annual-return',
  },
  {
    id: 'tax-vat-ledger',
    name: 'tax-vat-ledger',
    path: '~/workstation/tax-vat-ledger',
    branch: 'fy-2026-q4',
  },
];

export const SIDEBAR_ENTRIES: SidebarEntry[] = [
  {
    id: 'pin-1',
    title: 'External Audit sampling checklist',
    section: 'pinned',
    meta: 'External Audit · 2h ago',
    initialMessages: [
      {
        id: 'm-pin-1',
        role: 'user',
        content:
          'Review the External Audit sampling checklist and verify working paper references.',
        timestamp: '14:12',
        contextLabel: 'This computer',
      },
      {
        id: 'm-pin-2',
        role: 'assistant',
        content:
          'Reviewed the materiality threshold and sample selection schedule. All 4 ledger workpapers map cleanly to the FY 2026 audit trail with zero unlinked exceptions.',
        timestamp: '14:12',
        modelLabel: 'CEO',
        codeSnippet: {
          filename: 'audit/sampling-schedule.json',
          language: 'json',
          code: `{\n  "engagement": "External Audit FY26",\n  "materiality": 125000,\n  "samplesVerified": 42,\n  "status": "Ready for Review"\n}`,
        },
      },
    ],
  },
  {
    id: 'pin-2',
    title: 'RJSC Form VI office change draft',
    section: 'pinned',
    meta: 'RJSC · Yesterday',
  },
  {
    id: 'proj-1',
    title: 'avenquis-audit-2026',
    section: 'projects',
    meta: 'main · External Audit',
  },
  {
    id: 'proj-2',
    title: 'rjsc-filing-portal',
    section: 'projects',
    meta: 'feat/annual-return · RJSC',
  },
  {
    id: 'proj-3',
    title: 'tax-vat-ledger',
    section: 'projects',
    meta: 'fy-2026-q4 · Tax & VAT',
  },
  {
    id: 'rec-1',
    title: 'BFCL_Form_VI_Office_Change.docx',
    section: 'recents',
    meta: 'Today · 11:40',
  },
  {
    id: 'rec-2',
    title: 'Monitor_Bangladesh_Audit_Opportunities.task',
    section: 'recents',
    meta: 'Yesterday · 18:05',
  },
  {
    id: 'rec-3',
    title: 'Q4_Office_Finance_Budget.xlsx',
    section: 'recents',
    meta: 'Dec 12',
  },
];

export const QUICK_FILES: QuickFileEntry[] = [
  {
    id: 'f-1',
    name: 'audit/external-audit-plan.md',
    path: 'workstation/audit/external-audit-plan.md',
    kind: 'file',
    previewCode: `# External Audit Plan FY26\n\n- Scope: Statutory Financial Statements\n- Materiality: 1.5% of Revenue\n- Sign-off: Partner Review Pending`,
  },
  {
    id: 'f-2',
    name: 'rjsc/form-vi-office-change.json',
    path: 'workstation/rjsc/form-vi-office-change.json',
    kind: 'file',
    previewCode: `{\n  "company": "Bangladesh Film Club Limited",\n  "regNo": "C-38186(144)/99",\n  "form": "Form VI",\n  "verified": true\n}`,
  },
  {
    id: 'f-3',
    name: 'tax/mushak-9-1-summary.ts',
    path: 'workstation/tax/mushak-9-1-summary.ts',
    kind: 'file',
    previewCode: `export const vatSummary = {\n  period: 'Nov 2026',\n  outputVat: 482500,\n  inputCredit: 319400,\n  netPayable: 163100,\n};`,
  },
  {
    id: 'f-4',
    name: 'https://app.rjsc.gov.bd',
    path: 'https://app.rjsc.gov.bd',
    kind: 'url',
  },
];

export const WORKSTATION_CARDS: WorkspaceCardItem[] = [
  {
    id: 'ws-1',
    section: 'workstation',
    head: 'RJSC',
    title: 'BFCL_Form_VI_Office_Change.docx',
    subtitle: 'RJSC · Companies Act 1994',
    badgeType: 'doc',
    pinned: true,
    docHeading: 'FORM VI',
    docSubheading:
      'Notice of Situation of Registered Office and of Any Change Therein\nThe Companies Act, 1994 (Section 77)\nEDITABLE DRAFT — COMPLETE AND VERIFY BEFORE SIGNING',
    docReference: 'RJSC Form VI template',
    docFields: [
      { label: 'Company registration no.', value: 'C-38186(144)/99' },
      { label: 'Company name', value: 'Bangladesh Film Club Limited' },
      { label: 'Presented for filing by', value: '[Name of presenter]' },
    ],
    docBody: [
      'To\nThe Registrar of Joint Stock Companies and Firms\nDhaka',
      'Notice is hereby given that the registered office of the company was moved as follows:',
      'Previous registered office\nSaiham Skyview Tower, [confirm floor], 45 Bijoynagar, Dhaka.',
      'New registered office\nHouse 87/89, Road 4, Block B, Niketan, Gulshan-1, Dhaka.',
      'Effective date of change: [Actual date]',
    ],
    signatureLines: [
      'Signature: ___________________________',
      'Name: [Authorized signatory]',
      'Designation: [Director, Manager or Secretary, as applicable]',
      'Date of signing: [Actual date]',
    ],
    tasks: [
      {
        id: 't-ws1-1',
        title: 'Confirm floor number of Saiham Skyview Tower',
        assignee: 'Md zahirul islam',
        due: 'Today',
        done: false,
      },
      {
        id: 't-ws1-2',
        title: 'Obtain EC resolution signature on Form VI',
        assignee: 'Company Secretary',
        due: 'Tomorrow',
        done: true,
      },
      {
        id: 't-ws1-3',
        title: 'Submit certified Form VI on RJSC portal within 28 days',
        assignee: 'RJSC Filing Desk',
        due: 'Dec 18',
        done: false,
      },
    ],
  },
  {
    id: 'ws-rjsc-pack',
    section: 'workstation',
    head: 'RJSC',
    title: 'RJSC_Company_Filings_Pack.docx',
    subtitle: 'RJSC · Python-First Generator (Annual Return, Form 117, Form VIII, Portal)',
    badgeType: 'doc',
    docHeading: 'RJSC COMPANY FILINGS — PYTHON GENERATOR',
    docSubheading:
      'POST /api/audit/skills { skill: "rjsc", action: "annual-return", companyName, regNo, financialYear }',
    docReference: 'RJSC-PY-01',
    docFields: [
      { label: 'Engine', value: 'python-scripts/skills/rjsc_generator.py (Zero API Cost)' },
      { label: 'Topics', value: 'annual-return | share-transfer | office-change | portal-access' },
    ],
    docBody: [
      'Generates Century Gothic A4 .docx packs with [PLACEHOLDER] fields and [verify] markers for roc.gov.bd / eBRS.',
    ],
    tasks: [],
  },
  {
    id: 'ws-personal-tax',
    section: 'workstation',
    head: 'Tax & VAT',
    title: 'Personal_Tax_Return_V3_1_Engine.xlsx',
    subtitle: 'Tax & VAT · Python-First Engine (Requisition, Work Log, IT-11GA)',
    badgeType: 'sheet',
    docHeading: 'BANGLADESH PERSONAL TAX RETURN (V3.1) — PYTHON ENGINE',
    docSubheading:
      'POST /api/audit/skills { skill: "tax", action: "generate", clientName, etin, incomeYear, assessmentYear, incomeHeads }',
    docReference: 'PTR-V31-01',
    docFields: [
      { label: 'Engine', value: 'python-scripts/skills/personal_tax_engine.py (Zero API Cost)' },
      { label: 'Outputs', value: 'Tax_Requisition.docx, Checklist_and_Work_Log.docx, Tax_Computation.xlsx' },
    ],
    docBody: [
      'Generates separate Requisition Letter, Part A/B Checklist & Work Log (PTR-01 to PTR-13), and Master Tax Computation workbook.',
    ],
    tasks: [],
  },
  {
    id: 'ws-2',
    section: 'workstation',
    head: 'External Audit',
    title: 'ICAB_DVS_Circular_2020.pdf',
    subtitle: 'External Audit · Regulatory Reference',
    badgeType: 'pdf',
    docHeading: 'ICAB DOCUMENT VERIFICATION SYSTEM (DVS)',
    docSubheading:
      'Circular No. 1/1/ICAB-2020 · Mandatory DVC Generation for Audited Financials',
    docReference: 'ICAB-DVS-2020',
    docFields: [
      {
        label: 'Issuing body',
        value: 'Institute of Chartered Accountants of Bangladesh',
      },
      { label: 'Effective mandate', value: 'All Statutory Audit Reports' },
    ],
    docBody: [
      'Every practicing member must generate a Document Verification Code (DVC) via the ICAB portal prior to issuing signed financial statements.',
    ],
    tasks: [
      {
        id: 't-ws2-1',
        title: 'Validate DVC QR code before binding audit report',
        assignee: 'Audit Manager',
        due: 'Ongoing',
        done: true,
      },
    ],
  },
  {
    id: 'ws-3',
    section: 'workstation',
    head: 'Tax & VAT',
    title: 'Mushak_9_1_VAT_Return_Nov2026.xlsx',
    subtitle: 'Tax & VAT · Monthly Return',
    badgeType: 'sheet',
    docHeading: 'MUSHAK 9.1 — MONTHLY VAT RETURN',
    docSubheading: 'Tax Period: November 2026 · Electronic Filing Draft',
    docReference: 'BIN-004192831-0101',
    docFields: [
      { label: 'Output VAT', value: 'BDT 482,500' },
      { label: 'Input VAT credit', value: 'BDT 319,400' },
      { label: 'Net VAT payable', value: 'BDT 163,100' },
    ],
    docBody: [
      'Reconciled sales register (Mushak 6.2) and purchase register (Mushak 6.1) with bank treasury challan codes.',
    ],
    tasks: [
      {
        id: 't-ws3-1',
        title: 'Deposit BDT 163,100 via A-Challan before Dec 15',
        assignee: 'Tax & VAT Lead',
        due: 'Tomorrow',
        done: false,
      },
    ],
  },
  {
    id: 'ws-4',
    section: 'workstation',
    head: 'Office Finance',
    title: 'Q4_Office_Finance_Budget.xlsx',
    subtitle: 'Office Finance · Cashflow',
    badgeType: 'sheet',
    docHeading: 'Q4 OFFICE FINANCE & CASHFLOW',
    docSubheading: 'Operating Expenses, Payroll & Retainer Collections',
    docReference: 'FIN-Q4-2026',
    docFields: [
      { label: 'Projected inflow', value: 'BDT 1,450,000' },
      { label: 'Operating burn', value: 'BDT 980,000' },
      { label: 'Net surplus', value: 'BDT 470,000' },
    ],
    docBody: [
      'Monthly variance report tracking partner retainers, audit staff allowances, and office lease obligations.',
    ],
    tasks: [
      {
        id: 't-ws4-1',
        title: 'Approve December payroll transfer batch',
        assignee: 'Md zahirul islam',
        due: 'Dec 25',
        done: false,
      },
    ],
  },
  {
    id: 'ws-5',
    section: 'workstation',
    head: 'RJSC',
    title: 'BFCL_RJSC_Application_Print_Ready.docx',
    subtitle: 'RJSC · Cover Application',
    badgeType: 'icon',
    docHeading: 'APPLICATION FOR CERTIFIED COPY',
    docSubheading: 'Registrar of Joint Stock Companies and Firms, Kawran Bazar',
    docReference: 'RJSC-APP-2026',
    docFields: [
      { label: 'Applicant', value: 'Zahir & Associates' },
      { label: 'Filing type', value: 'Section 77 Office Address Update' },
    ],
    docBody: [
      'Formal cover letter requesting expedited processing of Form VI and issuance of updated certified register extract.',
    ],
    tasks: [
      {
        id: 't-ws5-1',
        title: 'Print on firm letterhead and affix seal',
        assignee: 'Filing Clerk',
        due: 'Dec 17',
        done: false,
      },
    ],
  },
  {
    id: 'ws-todo-1',
    section: 'workstation',
    head: 'To-Do List',
    title: 'Daily_Work_List_Tracker.todo',
    subtitle: 'To-Do · Active Tasks',
    badgeType: 'doc',
    pinned: true,
    docHeading: 'DAILY WORK LIST & PENDING TRACKER',
    docSubheading: 'FAMES & R · Tax · RJSC · Personal Task Queue',
    docReference: 'TODO-DAILY-01',
    docFields: [
      { label: 'Owner', value: 'Md. Zahirul Islam (Mia bhai)' },
      { label: 'Scope', value: 'FAMES & R, Tax & VAT, RJSC, Personal' },
    ],
    docBody: [
      'Track daily pending items, client follow-ups, and carry-forward tasks. Unfinished items roll over to the next day.',
    ],
    tasks: [
      {
        id: 't-todo-1',
        title: 'Review 13-task FS-REV-001 & Audit Requisition',
        assignee: 'Mia bhai',
        due: 'Today',
        done: false,
      },
      {
        id: 't-todo-2',
        title: 'Check pending bank balance confirmations (ISA 505)',
        assignee: 'Audit Team',
        due: 'Today',
        done: false,
      },
    ],
  },
  {
    id: 'ws-skill-1',
    section: 'workstation',
    head: 'Skills',
    title: 'FAMES_R_FS_Analysis_Requisition.skill',
    subtitle: 'Skill · Connected',
    badgeType: 'icon',
    pinned: true,
    docHeading: 'FAMES & R FS ANALYSIS & REQUISITION (FS-REV-001)',
    docSubheading: '13-Task Draft FS Review & 5-Column Pad-Ready PBC Requisition',
    docReference: 'SKILL-FS-01',
    docFields: [
      { label: 'Status', value: 'Connected in /api/agent' },
      { label: 'Standard', value: 'ICAB IFRS/IAS, ISA 520, Companies Act 1994' },
    ],
    docBody: [
      'Triggers automatically in chat when asking for FS-REV-001, 13-task review, PBC requisition, or Draft FS analysis.',
    ],
    tasks: [
      {
        id: 't-skill-1',
        title: 'Run 13-task review on uploaded client Draft FS',
        assignee: 'AVENQUIS CoS',
        due: 'On Demand',
        done: false,
      },
    ],
  },
];

export const SCHEDULED_TASK_CARDS: WorkspaceCardItem[] = [
  {
    id: 'st-1',
    section: 'scheduled-tasks',
    head: 'Audit Opportunities',
    title: 'Monitor_Bangladesh_Audit_Opportunities.task',
    subtitle: 'Daily · 09:00 AM',
    badgeType: 'doc',
    scheduleMeta: 'Runs Daily at 09:00 BST · Active',
    docHeading: 'MONITOR BANGLADESH AUDIT OPPORTUNITIES',
    docSubheading:
      'Automated Daily Tender & NGO/Corporate Audit RFP Tracker\nSources: e-GP, BDTenders, UNGM, World Bank Notices',
    docReference: 'SCHED-AUD-01',
    docFields: [
      { label: 'Cadence', value: 'Every day at 09:00 AM' },
      { label: 'Last run', value: 'Today · 3 new RFPs matched' },
      {
        label: 'Filter criteria',
        value: 'Statutory Audit, Internal Audit, NGO Grants',
      },
    ],
    docBody: [
      'Scans public procurement portals and donor agency notices for statutory audit, forensic review, and tax advisory RFPs in Bangladesh.',
    ],
    tasks: [
      {
        id: 't-st1-1',
        title: 'Download RFP terms for Rural Microfinance Foundation',
        assignee: 'Audit Partner',
        due: 'Today',
        done: false,
      },
    ],
  },
  {
    id: 'st-2',
    section: 'scheduled-tasks',
    head: 'News & Regulatory Updates',
    title: 'NBR_ICAB_Regulatory_Circular_Digest.task',
    subtitle: 'Daily · 08:30 AM',
    badgeType: 'pdf',
    scheduleMeta: 'Runs Daily at 08:30 BST · Active',
    docHeading: 'REGULATORY & TAX CIRCULAR DIGEST',
    docSubheading:
      'Automated Monitor: NBR SROs, ICAB Circulars, Bangladesh Bank FE Notifications & RJSC Gazettes',
    docReference: 'SCHED-REG-02',
    docFields: [
      { label: 'Cadence', value: 'Weekdays at 08:30 AM' },
      {
        label: 'Sources monitored',
        value: 'NBR, ICAB, FRC, Bangladesh Bank, RJSC',
      },
    ],
    docBody: [
      'Summarizes newly published statutory notifications and highlights client impact across Tax, VAT, and Statutory Audit engagements.',
    ],
    tasks: [
      {
        id: 't-st2-1',
        title: 'Review NBR SRO on electronic Mushak submission extension',
        assignee: 'Tax Lead',
        due: 'Today',
        done: true,
      },
    ],
  },
  {
    id: 'st-3',
    section: 'scheduled-tasks',
    head: 'Tasks',
    title: 'RJSC_28_Day_Filing_Deadline_Guard.task',
    subtitle: 'Weekly · Monday',
    badgeType: 'doc',
    scheduleMeta: 'Runs Every Monday · Active',
    docHeading: 'RJSC STATUTORY DEADLINE WATCH',
    docSubheading: 'Form VI, Form XII, Schedule X & Annual Return Tracking',
    docReference: 'SCHED-TSK-03',
    docFields: [
      { label: 'Active clients tracked', value: '14 Entities' },
      { label: 'Upcoming alerts', value: '2 filings due within 10 days' },
    ],
    docBody: [
      'Tracks statutory 14-day, 21-day, and 28-day windows from resolution dates for all corporate secretarial retainers.',
    ],
    tasks: [
      {
        id: 't-st3-1',
        title: 'Verify BFCL Form VI submission before 28-day cutoff',
        assignee: 'RJSC Desk',
        due: 'Dec 18',
        done: false,
      },
    ],
  },
  {
    id: 'st-4',
    section: 'scheduled-tasks',
    head: 'Apps & Skills',
    title: 'Mushak_6_3_Reconciliation_Skill.skill',
    subtitle: 'Skill · On Trigger',
    badgeType: 'icon',
    scheduleMeta: 'Automated Workflow Skill · Ready',
    docHeading: 'MUSHAK 6.3 & LEDGER RECONCILIATION SKILL',
    docSubheading: 'Automated Cross-Check Between Sales Invoices & VAT Return',
    docReference: 'SKILL-VAT-04',
    docFields: [
      { label: 'Input format', value: 'CSV / XLSX Sales Ledger + Mushak PDF' },
      { label: 'Accuracy check', value: 'Zero-tolerance BIN & invoice match' },
    ],
    docBody: [
      'Parses monthly Mushak 6.3 tax invoices, verifies supplier BIN numbers, and flags missing VDS challans prior to Mushak 9.1 filing.',
    ],
    tasks: [
      {
        id: 't-st4-1',
        title: 'Run reconciliation batch for November 2026 invoices',
        assignee: 'Tax Associate',
        due: 'Today',
        done: false,
      },
    ],
  },
];

export const NAV_LABELS: Record<NavItemId, string> = {
  'new-chat': 'New Chat',
  'scheduled-tasks': 'Scheduled Tasks',
  workstation: 'Workstation',
  integrations: 'Integrations',
  automation: 'Automation',
};
