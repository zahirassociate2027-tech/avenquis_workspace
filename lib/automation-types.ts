export const LOCK_INTERVAL_MS = 15 * 60 * 1000; // Strictly locked 15 minutes (900,000 ms)

export type AutomationLockStatus = 'Idle' | '15m Lock Active' | 'Skipped Overlap';

export type AutomationActionMode = 'collect_only' | 'collect_and_reply';

export type AutomationChannel = 'gmail' | 'whatsapp' | 'drive';

export type AutomationNodeId =
  | 'trigger'
  | 'permission-gate'
  | 'collectors'
  | 'rule-matcher'
  | 'output';

export interface AutomationPermissions {
  channels: {
    gmail: boolean;
    whatsapp: boolean;
    drive: boolean;
  };
  actionMode: AutomationActionMode;
  whitelist: string[];
}

export interface AutomationRules {
  keywords: string[];
  extensions: string[];
  templateReply: string;
}

export interface AutomationConfig {
  schedulerEnabled: boolean;
  permissions: AutomationPermissions;
  rules: AutomationRules;
  updatedAt: string;
}

export interface AutomationLogEntry {
  id: string;
  timestamp: string;
  channel: 'System' | 'Gmail' | 'WhatsApp' | 'Drive';
  itemTitle: string;
  senderOrOwner: string;
  matchedRule: string;
  permissionDecision: string;
  lockEvent: AutomationLockStatus | 'Cycle Completed' | 'Permission Check';
  actionTaken: string;
  severity: 'info' | 'success' | 'warning' | 'error';
}

export interface CollectedAutomationItem {
  id: string;
  dedupeKey: string;
  channel: AutomationChannel;
  title: string;
  senderOrOwner: string;
  matchedKeywords: string[];
  matchedExtensions: string[];
  actionTaken: 'Saved Locally' | 'Saved Locally + Template Replied';
  collectedAt: string;
  sourceUrl?: string;
  localFiles?: string[];
}

export interface IncomingWhatsAppItem {
  id: string;
  sender: string;
  text: string;
  attachmentName?: string;
  receivedAt: string;
}

export interface AutomationStatusSnapshot {
  config: AutomationConfig;
  lockStatus: AutomationLockStatus;
  isCycleRunning: boolean;
  intervalMs: number;
  lastCycleAt: string | null;
  nextCycleAt: string | null;
  lastSkippedOverlapAt: string | null;
  skippedOverlapCount: number;
  dedupeCount: number;
  collectedCount: number;
  queuedWhatsappCount: number;
  logs: AutomationLogEntry[];
  collectedItems: CollectedAutomationItem[];
}

export const DEFAULT_AUTOMATION_KEYWORDS = [
  'audit',
  'tax',
  'vat',
  'rjsc',
  'return',
  'balance sheet',
];

export const DEFAULT_AUTOMATION_EXTENSIONS = ['.xlsx', '.docx', '.pdf'];

export const DEFAULT_TEMPLATE_REPLY =
  'Thank you. Your document/request has been received and logged by our compliance desk for processing. We will follow up shortly.';

export const DEFAULT_AUTOMATION_CONFIG: AutomationConfig = {
  schedulerEnabled: false,
  permissions: {
    channels: {
      gmail: true,
      whatsapp: true,
      drive: true,
    },
    actionMode: 'collect_only',
    whitelist: [],
  },
  rules: {
    keywords: DEFAULT_AUTOMATION_KEYWORDS,
    extensions: DEFAULT_AUTOMATION_EXTENSIONS,
    templateReply: DEFAULT_TEMPLATE_REPLY,
  },
  updatedAt: new Date(0).toISOString(),
};
