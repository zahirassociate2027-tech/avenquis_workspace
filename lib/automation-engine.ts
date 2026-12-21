import { fetchLiveWhatsAppItems } from '@/lib/automation-wa-live';

import {
  reviewDownloadsEnabled,
  downloadGmailReviewFiles,
  downloadDriveReviewFile
} from '@/lib/automation-download';

import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  AutomationChannel,
  AutomationConfig,
  AutomationLockStatus,
  AutomationLogEntry,
  AutomationStatusSnapshot,
  CollectedAutomationItem,
  DEFAULT_AUTOMATION_CONFIG,
  DEFAULT_AUTOMATION_EXTENSIONS,
  DEFAULT_AUTOMATION_KEYWORDS,
  DEFAULT_TEMPLATE_REPLY,
  IncomingWhatsAppItem,
  LOCK_INTERVAL_MS,
} from '@/lib/automation-types';
import { validateSafeExternalHttpsUrl } from '@/lib/url-safety';

const DATA_DIR = path.join(process.cwd(), '.avenquis-automation');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const PROCESSED_FILE = path.join(DATA_DIR, 'processed-ids.json');
const LOGS_FILE = path.join(DATA_DIR, 'logs.json');
const COLLECTED_FILE = path.join(DATA_DIR, 'collected.json');

const MAX_LOGS = 250;
const MAX_COLLECTED = 250;

interface WhatsAppRuntimeConfig {
  mode: 'webhook' | 'cloud-api';
  webhookUrl: string;
  phoneNumberId: string;
  accessToken: string; // In-memory only, never written to disk
}

interface AutomationRuntime {
  timer: ReturnType<typeof setInterval> | null;
  isCycleRunning: boolean;
  lastCycleAt: string | null;
  nextCycleAt: string | null;
  lastSkippedOverlapAt: string | null;
  overlapBadgeUntil: number;
  skippedOverlapCount: number;
  googleAccessToken: string | null; // In-memory only, never written to disk
  whatsappRuntime: WhatsAppRuntimeConfig;
  whatsappQueue: IncomingWhatsAppItem[];
  initialized: boolean;
}

declare global {
  var __avenquisAutomationRuntime: AutomationRuntime | undefined;
}

function getRuntime(): AutomationRuntime {
  if (!globalThis.__avenquisAutomationRuntime) {
    globalThis.__avenquisAutomationRuntime = {
      timer: null,
      isCycleRunning: false,
      lastCycleAt: null,
      nextCycleAt: null,
      lastSkippedOverlapAt: null,
      overlapBadgeUntil: 0,
      skippedOverlapCount: 0,
      googleAccessToken: null,
      whatsappRuntime: {
        mode: 'webhook',
        webhookUrl: '',
        phoneNumberId: '',
        accessToken: '',
      },
      whatsappQueue: [],
      initialized: false,
    };
  }
  return globalThis.__avenquisAutomationRuntime;
}

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

async function readJsonSafe<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  await ensureDataDir();
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tempPath, filePath);
}

function normalizeStringList(
  value: unknown,
  fallback: string[],
  lowercase: boolean = true
): string[] {
  if (!Array.isArray(value)) return fallback;
  const cleaned = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => (lowercase ? item.trim().toLowerCase() : item.trim()))
    .filter(Boolean);
  return Array.from(new Set(cleaned));
}

function normalizeExtensionList(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  const cleaned = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .map((ext) => (ext.startsWith('.') ? ext : `.${ext}`));
  return Array.from(new Set(cleaned));
}

export function sanitizeConfig(
  raw: Partial<AutomationConfig> | null | undefined
): AutomationConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_AUTOMATION_CONFIG,
      updatedAt: new Date().toISOString(),
    };
  }
  const rawPerms = raw.permissions;
  const rawChannels = rawPerms?.channels;
  const rawRules = raw.rules;

  return {
    schedulerEnabled: Boolean(raw.schedulerEnabled),
    permissions: {
      channels: {
        gmail:
          typeof rawChannels?.gmail === 'boolean'
            ? rawChannels.gmail
            : DEFAULT_AUTOMATION_CONFIG.permissions.channels.gmail,
        whatsapp:
          typeof rawChannels?.whatsapp === 'boolean'
            ? rawChannels.whatsapp
            : DEFAULT_AUTOMATION_CONFIG.permissions.channels.whatsapp,
        drive:
          typeof rawChannels?.drive === 'boolean'
            ? rawChannels.drive
            : DEFAULT_AUTOMATION_CONFIG.permissions.channels.drive,
      },
      actionMode: 'collect_only',
      whitelist: normalizeStringList(rawPerms?.whitelist, [], true),
    },
    rules: {
      keywords: normalizeStringList(
        rawRules?.keywords,
        DEFAULT_AUTOMATION_KEYWORDS,
        true
      ),
      extensions: normalizeExtensionList(
        rawRules?.extensions,
        DEFAULT_AUTOMATION_EXTENSIONS
      ),
      templateReply:
        typeof rawRules?.templateReply === 'string' &&
        rawRules.templateReply.trim()
          ? rawRules.templateReply.trim().slice(0, 2000)
          : DEFAULT_TEMPLATE_REPLY,
    },
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt
        ? raw.updatedAt
        : new Date().toISOString(),
  };
}

export async function loadAutomationConfig(): Promise<AutomationConfig> {
  const raw = await readJsonSafe<Partial<AutomationConfig> | null>(
    CONFIG_FILE,
    null
  );
  const cfg = sanitizeConfig(raw);
  if (!raw) {
    await writeJsonAtomic(CONFIG_FILE, cfg);
  }
  return cfg;
}

export async function saveAutomationConfig(
  patch: Partial<{
    schedulerEnabled: boolean;
    permissions: {
      channels?: Partial<AutomationConfig['permissions']['channels']>;
      actionMode?: AutomationConfig['permissions']['actionMode'];
      whitelist?: AutomationConfig['permissions']['whitelist'];
    };
    rules: Partial<AutomationConfig['rules']>;
  }>
): Promise<AutomationConfig> {
  const current = await loadAutomationConfig();
  const merged = sanitizeConfig({
    schedulerEnabled:
      typeof patch.schedulerEnabled === 'boolean'
        ? patch.schedulerEnabled
        : current.schedulerEnabled,
    permissions: {
      channels: {
        gmail:
          typeof patch.permissions?.channels?.gmail === 'boolean'
            ? patch.permissions.channels.gmail
            : current.permissions.channels.gmail,
        whatsapp:
          typeof patch.permissions?.channels?.whatsapp === 'boolean'
            ? patch.permissions.channels.whatsapp
            : current.permissions.channels.whatsapp,
        drive:
          typeof patch.permissions?.channels?.drive === 'boolean'
            ? patch.permissions.channels.drive
            : current.permissions.channels.drive,
      },
      actionMode:
        patch.permissions?.actionMode ?? current.permissions.actionMode,
      whitelist:
        patch.permissions?.whitelist !== undefined
          ? patch.permissions.whitelist
          : current.permissions.whitelist,
    },
    rules: {
      keywords:
        patch.rules?.keywords !== undefined
          ? patch.rules.keywords
          : current.rules.keywords,
      extensions:
        patch.rules?.extensions !== undefined
          ? patch.rules.extensions
          : current.rules.extensions,
      templateReply:
        patch.rules?.templateReply !== undefined
          ? patch.rules.templateReply
          : current.rules.templateReply,
    },
    updatedAt: new Date().toISOString(),
  });
  await writeJsonAtomic(CONFIG_FILE, merged);
  return merged;
}

async function loadProcessedIds(): Promise<Set<string>> {
  const data = await readJsonSafe<{ ids?: string[] }>(PROCESSED_FILE, {
    ids: [],
  });
  const ids = Array.isArray(data.ids)
    ? data.ids.filter((id): id is string => typeof id === 'string')
    : [];
  return new Set(ids);
}

async function saveProcessedIds(ids: Set<string>): Promise<void> {
  await writeJsonAtomic(PROCESSED_FILE, {
    ids: Array.from(ids),
    updatedAt: new Date().toISOString(),
  });
}

async function loadLogs(): Promise<AutomationLogEntry[]> {
  const data = await readJsonSafe<AutomationLogEntry[]>(LOGS_FILE, []);
  return Array.isArray(data) ? data : [];
}

async function appendLogs(entries: AutomationLogEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const existing = await loadLogs();
  const next = [...entries, ...existing].slice(0, MAX_LOGS);
  await writeJsonAtomic(LOGS_FILE, next);
}

export async function clearAutomationLogs(): Promise<void> {
  await writeJsonAtomic(LOGS_FILE, []);
}

async function loadCollectedItems(): Promise<CollectedAutomationItem[]> {
  const data = await readJsonSafe<CollectedAutomationItem[]>(
    COLLECTED_FILE,
    []
  );
  return Array.isArray(data) ? data : [];
}

async function appendCollectedItems(
  items: CollectedAutomationItem[]
): Promise<void> {
  if (items.length === 0) return;
  const existing = await loadCollectedItems();
  const next = [...items, ...existing].slice(0, MAX_COLLECTED);
  await writeJsonAtomic(COLLECTED_FILE, next);
}

function makeLog(
  partial: Omit<AutomationLogEntry, 'id' | 'timestamp'> & {
    timestamp?: string;
  }
): AutomationLogEntry {
  return {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: partial.timestamp ?? new Date().toISOString(),
    channel: partial.channel,
    itemTitle: partial.itemTitle,
    senderOrOwner: partial.senderOrOwner,
    matchedRule: partial.matchedRule,
    permissionDecision: partial.permissionDecision,
    lockEvent: partial.lockEvent,
    actionTaken: partial.actionTaken,
    severity: partial.severity,
  };
}

export function setRuntimeCredentials(opts: {
  googleAccessToken?: string | null;
  whatsappWebhookUrl?: string;
  whatsappMode?: 'webhook' | 'cloud-api';
  whatsappPhoneNumberId?: string;
  whatsappToken?: string;
}): void {
  const runtime = getRuntime();
  if (opts.googleAccessToken !== undefined) {
    runtime.googleAccessToken = opts.googleAccessToken || null;
  }
  if (opts.whatsappMode) {
    runtime.whatsappRuntime.mode =
      opts.whatsappMode === 'cloud-api' ? 'cloud-api' : 'webhook';
  }
  if (typeof opts.whatsappWebhookUrl === 'string') {
    runtime.whatsappRuntime.webhookUrl = opts.whatsappWebhookUrl.trim();
  }
  if (typeof opts.whatsappPhoneNumberId === 'string') {
    runtime.whatsappRuntime.phoneNumberId = opts.whatsappPhoneNumberId.trim();
  }
  if (typeof opts.whatsappToken === 'string') {
    runtime.whatsappRuntime.accessToken = opts.whatsappToken.trim();
  }
}

export function enqueueWhatsAppItem(item: {
  id?: string;
  sender: string;
  text: string;
  attachmentName?: string;
}): IncomingWhatsAppItem {
  const runtime = getRuntime();
  const cleanItem: IncomingWhatsAppItem = {
    id:
      item.id?.trim() ||
      `wa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sender: item.sender.trim(),
    text: item.text.trim(),
    attachmentName: item.attachmentName?.trim() || undefined,
    receivedAt: new Date().toISOString(),
  };
  runtime.whatsappQueue.push(cleanItem);
  return cleanItem;
}

function getLockStatus(runtime: AutomationRuntime): AutomationLockStatus {
  if (runtime.isCycleRunning) return '15m Lock Active';
  if (Date.now() < runtime.overlapBadgeUntil) return 'Skipped Overlap';
  return 'Idle';
}

function matchKeywords(text: string, keywords: string[]): string[] {
  if (!text || keywords.length === 0) return [];
  const lower = text.toLowerCase();
  return keywords.filter((kw) => lower.includes(kw.toLowerCase()));
}

function matchExtensions(filenames: string[], extensions: string[]): string[] {
  if (filenames.length === 0 || extensions.length === 0) return [];
  const matched = new Set<string>();
  for (const name of filenames) {
    const lowerName = name.trim().toLowerCase();
    for (const ext of extensions) {
      const normalized = ext.startsWith('.')
        ? ext.toLowerCase()
        : `.${ext.toLowerCase()}`;
      if (lowerName.endsWith(normalized)) {
        matched.add(normalized);
      }
    }
  }
  return Array.from(matched);
}


function passesWhitelist(
  senderOrOwner: string,
  whitelist: string[]
): boolean {
  if (whitelist.length === 0) return false;

  const candidate = senderOrOwner.trim().toLowerCase();

  return whitelist.some(entry => {
    const allowed = entry.trim().toLowerCase();

    if (allowed.includes('@')) {
      return candidate === allowed;
    }

    if (!/^\+?[\d\s()-]+$/.test(allowed)) {
      return false;
    }

    if (!/^\+?[\d\s()-]+$/.test(candidate)) {
      return false;
    }

    const expected = allowed.replace(/\D/g, '');
    const actual = candidate.replace(/\D/g, '');

    return expected.length >= 10 && actual === expected;
  });
}

function extractEmailAddress(fromHeader: string): string {
  const angleMatch = fromHeader.match(/<([^>]+)>/);
  const raw = angleMatch ? angleMatch[1] : fromHeader;
  return raw.trim();
}

interface GmailPart {
  filename?: string;
  parts?: GmailPart[];
}

function collectGmailFilenames(part?: GmailPart): string[] {
  if (!part) return [];
  const names: string[] = [];
  if (typeof part.filename === 'string' && part.filename.trim()) {
    names.push(part.filename.trim());
  }
  if (Array.isArray(part.parts)) {
    for (const sub of part.parts) {
      names.push(...collectGmailFilenames(sub));
    }
  }
  return names;
}

async function sendGmailTemplateReply(
  accessToken: string,
  toEmail: string,
  subject: string,
  templateBody: string,
  threadId?: string
): Promise<{ ok: boolean; detail: string }> {
  const replySubject = subject.toLowerCase().startsWith('re:')
    ? subject
    : `Re: ${subject || 'Document Received'}`;
  const mime = [
    `To: ${toEmail}`,
    `Subject: ${replySubject}`,
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    templateBody,
  ].join('\r\n');

  const raw = Buffer.from(mime, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const res = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(threadId ? { raw, threadId } : { raw }),
    }
  );
  if (!res.ok) {
    return { ok: false, detail: `Gmail reply HTTP ${res.status}` };
  }
  return { ok: true, detail: `Template email sent to ${toEmail}` };
}

async function sendWhatsAppTemplateReply(
  waRuntime: WhatsAppRuntimeConfig,
  recipient: string,
  templateBody: string
): Promise<{ ok: boolean; detail: string }> {
  if (waRuntime.mode === 'cloud-api' && waRuntime.phoneNumberId) {
    const token = waRuntime.accessToken || '';
    if (!token) {
      return {
        ok: false,
        detail: 'Saved locally (WhatsApp Cloud API token not loaded)',
      };
    }
    const rawDigits = recipient.replace(/[^\d]/g, '');
    const normalizedDigits =
      rawDigits.startsWith('01') && rawDigits.length === 11
        ? `88${rawDigits}`
        : rawDigits;
    if (!normalizedDigits) {
      return { ok: false, detail: 'Saved locally (no numeric recipient)' };
    }
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${waRuntime.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: normalizedDigits,
          type: 'text',
          text: { body: templateBody },
        }),
      }
    );
    return res.ok
      ? { ok: true, detail: `WhatsApp Cloud reply sent to ${recipient}` }
      : { ok: false, detail: `WhatsApp Cloud reply HTTP ${res.status}` };
  }

  if (waRuntime.webhookUrl) {
    const validation = validateSafeExternalHttpsUrl(waRuntime.webhookUrl);
    if (!validation.ok) {
      return { ok: false, detail: `Saved locally (${validation.reason})` };
    }
    const res = await fetch(validation.url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: 'whatsapp',
        to: recipient,
        message: templateBody,
        source: 'AVENQUIS-Rule-Automation',
        sent_at: new Date().toISOString(),
      }),
      redirect: 'manual',
    });
    return res.ok
      ? { ok: true, detail: `WhatsApp webhook reply sent to ${recipient}` }
      : { ok: false, detail: `WhatsApp webhook HTTP ${res.status}` };
  }

  return {
    ok: false,
    detail: 'Saved locally (no WhatsApp outbound webhook/token configured)',
  };
}


function assertAutomationReady(config: AutomationConfig): void {
  if (config.permissions.actionMode !== 'collect_only') {
    throw new Error('Only Collect Mode is permitted.');
  }

  const whitelist = config.permissions.whitelist;

  if (whitelist.length === 0) {
    throw new Error('Configure sender whitelist first.');
  }

  const valid = whitelist.every(entry =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry) ||
    /^\+?\d{10,15}$/.test(entry)
  );

  if (!valid) {
    throw new Error('Use exact email addresses or full phone numbers.');
  }

  const channels = config.permissions.channels;

  if (!Object.values(channels).some(Boolean)) {
    throw new Error('Enable at least one channel.');
  }

  if (
    (channels.gmail || channels.drive) &&
    !getRuntime().googleAccessToken
  ) {
    throw new Error('Connect Google account first.');
  }
}

export async function runAutomationCycle(
  triggerSource: 'Manual Run Once' | '15m Lock Loop'
): Promise<{
  ok: boolean;
  skippedOverlap: boolean;
  snapshot: AutomationStatusSnapshot;
}> {
  const runtime = getRuntime();
  const config = await loadAutomationConfig();
  assertAutomationReady(config);

  // STRICT 15m LOCK MUTEX CHECK — never allow overlapping cycles
  if (runtime.isCycleRunning) {
    const nowIso = new Date().toISOString();
    runtime.lastSkippedOverlapAt = nowIso;
    runtime.skippedOverlapCount += 1;
    runtime.overlapBadgeUntil = Date.now() + 10_000;

    await appendLogs([
      makeLog({
        timestamp: nowIso,
        channel: 'System',
        itemTitle: `${triggerSource} Blocked`,
        senderOrOwner: '15m Lock Mutex',
        matchedRule: 'Overlap Guard (isCycleRunning = true)',
        permissionDecision: 'Rejected',
        lockEvent: 'Skipped Overlap',
        actionTaken: 'Skipped Overlapping Cycle',
        severity: 'warning',
      }),
    ]);

    return {
      ok: false,
      skippedOverlap: true,
      snapshot: await getAutomationStatusSnapshot(),
    };
  }

  runtime.isCycleRunning = true;
  const cycleLogs: AutomationLogEntry[] = [];
  const newlyCollected: CollectedAutomationItem[] = [];

  try {
    const processedIds = await loadProcessedIds();
    let processedModified = false;

    cycleLogs.push(
      makeLog({
        channel: 'System',
        itemTitle: `${triggerSource} Started`,
        senderOrOwner: '15m Lock Engine',
        matchedRule: `${config.rules.keywords.length} keywords · ${config.rules.extensions.length} extensions`,
        permissionDecision: `Gmail:${config.permissions.channels.gmail ? 'ON' : 'OFF'} · WA:${config.permissions.channels.whatsapp ? 'ON' : 'OFF'} · Drive:${config.permissions.channels.drive ? 'ON' : 'OFF'}`,
        lockEvent: '15m Lock Active',
        actionTaken:
          config.permissions.actionMode === 'collect_and_reply'
            ? 'Mode: Collect + Template Auto-Reply'
            : 'Mode: Collect & Notify Only',
        severity: 'info',
      })
    );

    // 1. GMAIL COLLECTOR (Only touched if gmail permission switch is ON)
    if (!config.permissions.channels.gmail) {
      cycleLogs.push(
        makeLog({
          channel: 'Gmail',
          itemTitle: 'Gmail Collector',
          senderOrOwner: 'Permission Gate',
          matchedRule: 'Channel Switch = OFF',
          permissionDecision: 'Denied (Channel Disabled)',
          lockEvent: 'Permission Check',
          actionTaken: 'Not Touched',
          severity: 'info',
        })
      );
    } else if (!runtime.googleAccessToken) {
      cycleLogs.push(
        makeLog({
          channel: 'Gmail',
          itemTitle: 'Gmail Collector',
          senderOrOwner: 'Google OAuth',
          matchedRule: 'Channel Switch = ON',
          permissionDecision: 'Waiting for Google Sign-In',
          lockEvent: 'Permission Check',
          actionTaken: 'No Access Token in Session',
          severity: 'warning',
        })
      );
    } else {
      try {
        const listRes = await fetch(
          'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=10&q=in:inbox',
          {
            headers: {
              Authorization: `Bearer ${runtime.googleAccessToken}`,
            },
          }
        );

        if (!listRes.ok) {
          cycleLogs.push(
            makeLog({
              channel: 'Gmail',
              itemTitle: 'Inbox Fetch',
              senderOrOwner: 'Gmail API',
              matchedRule: 'Inbox Query',
              permissionDecision: 'Allowed',
              lockEvent: '15m Lock Active',
              actionTaken: `Gmail API HTTP ${listRes.status}`,
              severity: 'error',
            })
          );
        } else {
          const listData = (await listRes.json()) as {
            messages?: { id: string; threadId?: string }[];
          };
          const msgs = Array.isArray(listData.messages)
            ? listData.messages
            : [];

          let matchedCount = 0;
          for (const m of msgs) {
            const dedupeKey = reviewDownloadsEnabled() ? `gmail-file-v1:${m.id}` : `gmail:${m.id}`;
            if (processedIds.has(dedupeKey)) {
              continue;
            }

            const msgRes = await fetch(
              `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(m.id)}?format=full`,
              {
                headers: {
                  Authorization: `Bearer ${runtime.googleAccessToken}`,
                },
              }
            );
            if (!msgRes.ok) continue;

            const msgData = (await msgRes.json()) as {
              id: string;
              threadId?: string;
              snippet?: string;
              payload?: {
                headers?: { name?: string; value?: string }[];
                filename?: string;
                parts?: GmailPart[];
              };
            };

            const headers = msgData.payload?.headers ?? [];
            const subject =
              headers.find((h) => h.name?.toLowerCase() === 'subject')?.value ??
              '(No Subject)';
            const fromHeader =
              headers.find((h) => h.name?.toLowerCase() === 'from')?.value ??
              '';
            const fromEmail = extractEmailAddress(fromHeader);
            const attachments = collectGmailFilenames(msgData.payload);

            if (
              !passesWhitelist(
                `${fromEmail}`,
                config.permissions.whitelist
              )
            ) {
              cycleLogs.push(
                makeLog({
                  channel: 'Gmail',
                  itemTitle: subject,
                  senderOrOwner: fromEmail || fromHeader || 'Unknown',
                  matchedRule: 'Sender Whitelist',
                  permissionDecision: 'Blocked (Not Whitelisted)',
                  lockEvent: 'Permission Check',
                  actionTaken: 'Skipped',
                  severity: 'warning',
                })
              );
              continue;
            }

            const searchable = `${subject} ${msgData.snippet ?? ''} ${fromHeader}`;
            const kwMatches = matchKeywords(
              searchable,
              config.rules.keywords
            );
            const extMatches = matchExtensions(
              attachments,
              config.rules.extensions
            );

            if (kwMatches.length === 0 && extMatches.length === 0) {
              continue;
            }

            matchedCount += 1;
            const ruleSummary = [
              ...kwMatches.map((k) => `kw:${k}`),
              ...extMatches.map((e) => `ext:${e}`),
            ].join(', ');

            let actionLabel: CollectedAutomationItem['actionTaken'] =
              'Saved Locally';
            
let localFiles: string[] = [];

try {
  localFiles = await downloadGmailReviewFiles(
    runtime.googleAccessToken,
    m.id,
    msgData.payload,
    config.rules.extensions
  );
} catch (err) {
  cycleLogs.push(makeLog({
    channel: 'Gmail',
    itemTitle: subject,
    senderOrOwner: fromEmail,
    matchedRule: 'Attachment Download',
    permissionDecision: 'Review Only',
    lockEvent: '15m Lock Active',
    actionTaken: err instanceof Error ? err.message : 'Download failed',
    severity: 'error'
  }));
  continue;
}

let actionDetail = localFiles.length
  ? localFiles.length + ' attachment(s) saved to review inbox'
  : 'Metadata only';


            if (
              config.permissions.actionMode === 'collect_and_reply' &&
              fromEmail.includes('@')
            ) {
              const replyOutcome = await sendGmailTemplateReply(
                runtime.googleAccessToken,
                fromEmail,
                subject,
                config.rules.templateReply,
                msgData.threadId
              );
              if (replyOutcome.ok) {
                actionLabel = 'Saved Locally + Template Replied';
                actionDetail = `Saved Locally · ${replyOutcome.detail}`;
              } else {
                actionDetail = `Saved Locally · Reply Failed (${replyOutcome.detail})`;
              }
            }

            processedIds.add(dedupeKey);
            processedModified = true;

            newlyCollected.push({
              id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              dedupeKey,
              channel: 'Gmail',
              localFiles,
              title: subject,
              senderOrOwner: fromEmail || fromHeader,
              matchedKeywords: kwMatches,
              matchedExtensions: extMatches,
              actionTaken: actionLabel,
              collectedAt: new Date().toISOString(),
            } as unknown as CollectedAutomationItem);

            // Fix channel casing to 'gmail' cleanly
            newlyCollected[newlyCollected.length - 1].channel = 'gmail';

            cycleLogs.push(
              makeLog({
                channel: 'Gmail',
                itemTitle: subject,
                senderOrOwner: fromEmail || fromHeader || 'Unknown',
                matchedRule: ruleSummary,
                permissionDecision: 'Allowed + Matched',
                lockEvent: '15m Lock Active',
                actionTaken: actionDetail,
                severity: 'success',
              })
            );
          }

          if (matchedCount === 0) {
            cycleLogs.push(
              makeLog({
                channel: 'Gmail',
                itemTitle: `Scanned ${msgs.length} Inbox Message(s)`,
                senderOrOwner: 'Gmail Inbox',
                matchedRule: 'Deterministic Rule Scan',
                permissionDecision: 'Allowed',
                lockEvent: '15m Lock Active',
                actionTaken: 'No New Rule Matches',
                severity: 'info',
              })
            );
          }
        }
      } catch (err) {
        cycleLogs.push(
          makeLog({
            channel: 'Gmail',
            itemTitle: 'Gmail Collector Error',
            senderOrOwner: 'Gmail API',
            matchedRule: 'Inbox Fetch',
            permissionDecision: 'Allowed',
            lockEvent: '15m Lock Active',
            actionTaken:
              err instanceof Error ? err.message : 'Gmail request failed',
            severity: 'error',
          })
        );
      }
    }

    // 2. WHATSAPP COLLECTOR (Only touched if whatsapp permission switch is ON)
    if (!config.permissions.channels.whatsapp) {
      cycleLogs.push(
        makeLog({
          channel: 'WhatsApp',
          itemTitle: 'WhatsApp Collector',
          senderOrOwner: 'Permission Gate',
          matchedRule: 'Channel Switch = OFF',
          permissionDecision: 'Denied (Channel Disabled)',
          lockEvent: 'Permission Check',
          actionTaken: 'Not Touched',
          severity: 'info',
        })
      );
    } else {
      try {
        const incoming = await fetchLiveWhatsAppItems(config.permissions.whitelist);
        for (const item of incoming) {
          if (!processedIds.has('whatsapp:'+item.id) && !runtime.whatsappQueue.some(q=>q.id===item.id)) {
            enqueueWhatsAppItem(item);
          }
        }
      } catch {
        cycleLogs.push(makeLog({channel:'WhatsApp',itemTitle:'Live collector',senderOrOwner:'System',matchedRule:'Signed webhook/store',permissionDecision:'Blocked',lockEvent:'Permission Check',actionTaken:'Live source unavailable; check configuration',severity:'warning'}));
      }
      const queued = runtime.whatsappQueue.splice(
        0,
        runtime.whatsappQueue.length
      );
      if (queued.length === 0) {
        cycleLogs.push(
          makeLog({
            channel: 'WhatsApp',
            itemTitle: 'WhatsApp Queue Scan',
            senderOrOwner: 'WhatsApp Channel',
            matchedRule: 'Channel Switch = ON',
            permissionDecision: 'Allowed',
            lockEvent: '15m Lock Active',
            actionTaken: '0 Pending Incoming Messages',
            severity: 'info',
          })
        );
      } else {
        for (const waItem of queued) {
          const dedupeKey = `whatsapp:${waItem.id}`;
          if (processedIds.has(dedupeKey)) {
            cycleLogs.push(
              makeLog({
                channel: 'WhatsApp',
                itemTitle: waItem.attachmentName || waItem.text.slice(0, 60),
                senderOrOwner: waItem.sender,
                matchedRule: 'Deduplication Store',
                permissionDecision: 'Already Processed',
                lockEvent: '15m Lock Active',
                actionTaken: 'Skipped (Duplicate)',
                severity: 'info',
              })
            );
            continue;
          }

          if (!passesWhitelist(waItem.sender, config.permissions.whitelist)) {
            cycleLogs.push(
              makeLog({
                channel: 'WhatsApp',
                itemTitle: waItem.attachmentName || waItem.text.slice(0, 60),
                senderOrOwner: waItem.sender,
                matchedRule: 'Sender Whitelist',
                permissionDecision: 'Blocked (Not Whitelisted)',
                lockEvent: 'Permission Check',
                actionTaken: 'Skipped',
                severity: 'warning',
              })
            );
            continue;
          }

          const kwMatches = matchKeywords(
            `${waItem.text} ${waItem.attachmentName ?? ''}`,
            config.rules.keywords
          );
          const extMatches = matchExtensions(
            waItem.attachmentName ? [waItem.attachmentName] : [],
            config.rules.extensions
          );

          if (kwMatches.length === 0 && extMatches.length === 0) {
            cycleLogs.push(
              makeLog({
                channel: 'WhatsApp',
                itemTitle: waItem.attachmentName || waItem.text.slice(0, 60),
                senderOrOwner: waItem.sender,
                matchedRule: 'No Keyword/Extension Match',
                permissionDecision: 'Allowed',
                lockEvent: '15m Lock Active',
                actionTaken: 'Ignored (No Rule Match)',
                severity: 'info',
              })
            );
            continue;
          }

          const ruleSummary = [
            ...kwMatches.map((k) => `kw:${k}`),
            ...extMatches.map((e) => `ext:${e}`),
          ].join(', ');

          let actionLabel: CollectedAutomationItem['actionTaken'] =
            'Saved Locally';
          let actionDetail = 'Saved Locally + Dedupe Recorded';

          if (config.permissions.actionMode === 'collect_and_reply') {
            const replyRes = await sendWhatsAppTemplateReply(
              runtime.whatsappRuntime,
              waItem.sender,
              config.rules.templateReply
            );
            if (replyRes.ok) {
              actionLabel = 'Saved Locally + Template Replied';
              actionDetail = `Saved Locally · ${replyRes.detail}`;
            } else {
              actionDetail = replyRes.detail;
            }
          }

          processedIds.add(dedupeKey);
          processedModified = true;

          newlyCollected.push({
            id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            dedupeKey,
            channel: 'whatsapp',
            title: waItem.attachmentName || waItem.text.slice(0, 80),
            senderOrOwner: waItem.sender,
            matchedKeywords: kwMatches,
            matchedExtensions: extMatches,
            actionTaken: actionLabel,
            collectedAt: new Date().toISOString(),
          });

          cycleLogs.push(
            makeLog({
              channel: 'WhatsApp',
              itemTitle: waItem.attachmentName || waItem.text.slice(0, 60),
              senderOrOwner: waItem.sender,
              matchedRule: ruleSummary,
              permissionDecision: 'Allowed + Matched',
              lockEvent: '15m Lock Active',
              actionTaken: actionDetail,
              severity: 'success',
            })
          );
        }
      }
    }

    // 3. GOOGLE DRIVE COLLECTOR (Only touched if drive permission switch is ON)
    if (!config.permissions.channels.drive) {
      cycleLogs.push(
        makeLog({
          channel: 'Drive',
          itemTitle: 'Google Drive Collector',
          senderOrOwner: 'Permission Gate',
          matchedRule: 'Channel Switch = OFF',
          permissionDecision: 'Denied (Channel Disabled)',
          lockEvent: 'Permission Check',
          actionTaken: 'Not Touched',
          severity: 'info',
        })
      );
    } else if (!runtime.googleAccessToken) {
      cycleLogs.push(
        makeLog({
          channel: 'Drive',
          itemTitle: 'Google Drive Collector',
          senderOrOwner: 'Google OAuth',
          matchedRule: 'Channel Switch = ON',
          permissionDecision: 'Waiting for Google Sign-In',
          lockEvent: 'Permission Check',
          actionTaken: 'No Access Token in Session',
          severity: 'warning',
        })
      );
    } else {
      try {
        const driveRes = await fetch(
          'https://www.googleapis.com/drive/v3/files?pageSize=15&q=trashed=false&fields=files(id,name,mimeType,modifiedTime,owners(emailAddress,displayName),webViewLink,fileExtension)',
          {
            headers: {
              Authorization: `Bearer ${runtime.googleAccessToken}`,
            },
          }
        );

        if (!driveRes.ok) {
          cycleLogs.push(
            makeLog({
              channel: 'Drive',
              itemTitle: 'Drive Files Scan',
              senderOrOwner: 'Drive API',
              matchedRule: 'Drive Query',
              permissionDecision: 'Allowed',
              lockEvent: '15m Lock Active',
              actionTaken: `Drive API HTTP ${driveRes.status}`,
              severity: 'error',
            })
          );
        } else {
          const driveData = (await driveRes.json()) as {
            files?: {
              id: string;
              name?: string;
              fileExtension?: string;
              modifiedTime?: string;
              webViewLink?: string;
              owners?: { emailAddress?: string; displayName?: string }[];
            }[];
          };
          const files = Array.isArray(driveData.files) ? driveData.files : [];
          let matchedDriveCount = 0;

          for (const file of files) {
            const dedupeKey = reviewDownloadsEnabled() ? `drive-file-v1:${file.id}:${file.modifiedTime ?? "unknown"}` : `drive:${file.id}`;
            if (processedIds.has(dedupeKey)) {
              continue;
            }

            const fileName = file.name ?? 'Untitled';
            const ownerEmail = file.owners?.[0]?.emailAddress ?? '';
            const ownerName =
              ownerEmail || file.owners?.[0]?.displayName || 'Drive Owner';

            if (
              !passesWhitelist(
                `${ownerEmail}`,
                config.permissions.whitelist
              )
            ) {
              cycleLogs.push(
                makeLog({
                  channel: 'Drive',
                  itemTitle: fileName,
                  senderOrOwner: ownerName,
                  matchedRule: 'Owner Whitelist',
                  permissionDecision: 'Blocked (Not Whitelisted)',
                  lockEvent: 'Permission Check',
                  actionTaken: 'Skipped',
                  severity: 'warning',
                })
              );
              continue;
            }

            const candidateNames = [fileName];
            if (file.fileExtension) {
              candidateNames.push(`.${file.fileExtension}`);
            }

            const kwMatches = matchKeywords(fileName, config.rules.keywords);
            const extMatches = matchExtensions(
              candidateNames,
              config.rules.extensions
            );

            if (kwMatches.length === 0 && extMatches.length === 0) {
              continue;
            }

            
let driveLocalFiles: string[] = [];

try {
  driveLocalFiles = await downloadDriveReviewFile(
    runtime.googleAccessToken,
    file.id,
    fileName,
    config.rules.extensions
  );
} catch (err) {
  cycleLogs.push(makeLog({
    channel: 'Drive',
    itemTitle: fileName,
    senderOrOwner: ownerName,
    matchedRule: 'Document Download',
    permissionDecision: 'Review Only',
    lockEvent: '15m Lock Active',
    actionTaken: err instanceof Error ? err.message : 'Download failed',
    severity: 'error'
  }));
  continue;
}

matchedDriveCount += 1;

            const ruleSummary = [
              ...kwMatches.map((k) => `kw:${k}`),
              ...extMatches.map((e) => `ext:${e}`),
            ].join(', ');

            processedIds.add(dedupeKey);
            processedModified = true;

            newlyCollected.push({
              id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              dedupeKey,
              channel: 'drive',
              title: fileName,
              senderOrOwner: ownerName,
              matchedKeywords: kwMatches,
              matchedExtensions: extMatches,
              actionTaken: 'Saved Locally',
              collectedAt: new Date().toISOString(),
              sourceUrl: file.webViewLink,
              localFiles: driveLocalFiles,
            });

            cycleLogs.push(
              makeLog({
                channel: 'Drive',
                itemTitle: fileName,
                senderOrOwner: ownerName,
                matchedRule: ruleSummary,
                permissionDecision: 'Allowed + Matched',
                lockEvent: '15m Lock Active',
                actionTaken: driveLocalFiles.length ? 'File saved to review inbox' : 'Metadata only',
                severity: 'success',
              })
            );
          }

          if (matchedDriveCount === 0) {
            cycleLogs.push(
              makeLog({
                channel: 'Drive',
                itemTitle: `Scanned ${files.length} Drive File(s)`,
                senderOrOwner: 'Google Drive',
                matchedRule: 'Deterministic Rule Scan',
                permissionDecision: 'Allowed',
                lockEvent: '15m Lock Active',
                actionTaken: 'No New Rule Matches',
                severity: 'info',
              })
            );
          }
        }
      } catch (err) {
        cycleLogs.push(
          makeLog({
            channel: 'Drive',
            itemTitle: 'Drive Collector Error',
            senderOrOwner: 'Drive API',
            matchedRule: 'Drive Query',
            permissionDecision: 'Allowed',
            lockEvent: '15m Lock Active',
            actionTaken:
              err instanceof Error ? err.message : 'Drive request failed',
            severity: 'error',
          })
        );
      }
    }

    if (processedModified) {
      await saveProcessedIds(processedIds);
    }
    if (newlyCollected.length > 0) {
      await appendCollectedItems(newlyCollected);
    }

    cycleLogs.push(
      makeLog({
        channel: 'System',
        itemTitle: `${triggerSource} Completed`,
        senderOrOwner: '15m Lock Engine',
        matchedRule: `${newlyCollected.length} new item(s) matched`,
        permissionDecision: 'Mutex Released',
        lockEvent: 'Cycle Completed',
        actionTaken: 'Lock Released Cleanly',
        severity: 'info',
      })
    );

    await appendLogs(cycleLogs);

    return {
      ok: true,
      skippedOverlap: false,
      snapshot: await getAutomationStatusSnapshot(),
    };
  } finally {
    runtime.isCycleRunning = false;
    runtime.lastCycleAt = new Date().toISOString();
    const latestConfig = await loadAutomationConfig();
    if (latestConfig.schedulerEnabled) {
      runtime.nextCycleAt = new Date(
        Date.now() + LOCK_INTERVAL_MS
      ).toISOString();
    } else {
      runtime.nextCycleAt = null;
    }
  }
}

export async function startAutomationScheduler(): Promise<AutomationStatusSnapshot> {
  const config = await loadAutomationConfig();
  assertAutomationReady(config);

  const runtime = getRuntime();
  runtime.initialized = true;

  if (runtime.isCycleRunning) {
    throw new Error('An automation cycle is already running.');
  }
  if (runtime.timer) {
    clearInterval(runtime.timer);
    runtime.timer = null;
  }

  await saveAutomationConfig({ schedulerEnabled: true });
  runtime.nextCycleAt = new Date(Date.now() + LOCK_INTERVAL_MS).toISOString();

  runtime.timer = setInterval(() => {
    void runAutomationCycle('15m Lock Loop').catch(async err => {
      console.error('[Automation]', err.message);

      try {
        await stopAutomationScheduler();
      } catch (stopError) {
        console.error('[Automation Stop]', stopError);
      }
    });
  }, LOCK_INTERVAL_MS);

  await appendLogs([
    makeLog({
      channel: 'System',
      itemTitle: '15m Lock Loop Started',
      senderOrOwner: 'Scheduler',
      matchedRule: `Interval Locked at ${LOCK_INTERVAL_MS} ms (15m)`,
      permissionDecision: 'Enabled',
      lockEvent: '15m Lock Active',
      actionTaken: 'Running Immediate Initial Cycle',
      severity: 'info',
    }),
  ]);

  // Run first deterministic pass right away (protected by mutex)
  await runAutomationCycle('15m Lock Loop');
  return getAutomationStatusSnapshot();
}

export async function stopAutomationScheduler(): Promise<AutomationStatusSnapshot> {
  const runtime = getRuntime();
  if (runtime.timer) {
    clearInterval(runtime.timer);
    runtime.timer = null;
  }
  runtime.nextCycleAt = null;
  await saveAutomationConfig({ schedulerEnabled: false });

  await appendLogs([
    makeLog({
      channel: 'System',
      itemTitle: '15m Lock Loop Stopped',
      senderOrOwner: 'Scheduler',
      matchedRule: 'Interval Cleared',
      permissionDecision: 'Paused by User',
      lockEvent: 'Cycle Completed',
      actionTaken: 'Scheduler Idle',
      severity: 'info',
    }),
  ]);

  return getAutomationStatusSnapshot();
}


export async function ensureSchedulerRestored(): Promise<void> {
  const runtime = getRuntime();

  if (runtime.initialized) return;
  runtime.initialized = true;

  const config = await loadAutomationConfig();

  if (config.schedulerEnabled && !runtime.timer) {
    await saveAutomationConfig({
      schedulerEnabled: false
    });
  }

  runtime.nextCycleAt = null;
}

export async function getAutomationStatusSnapshot(): Promise<AutomationStatusSnapshot> {
  await ensureSchedulerRestored();
  const runtime = getRuntime();
  const [config, processedIds, logs, collectedItems] = await Promise.all([
    loadAutomationConfig(),
    loadProcessedIds(),
    loadLogs(),
    loadCollectedItems(),
  ]);

  return {
    config,
    lockStatus: getLockStatus(runtime),
    isCycleRunning: runtime.isCycleRunning,
    intervalMs: LOCK_INTERVAL_MS,
    lastCycleAt: runtime.lastCycleAt,
    nextCycleAt: runtime.nextCycleAt,
    lastSkippedOverlapAt: runtime.lastSkippedOverlapAt,
    skippedOverlapCount: runtime.skippedOverlapCount,
    dedupeCount: processedIds.size,
    collectedCount: collectedItems.length,
    queuedWhatsappCount: runtime.whatsappQueue.length,
    logs,
    collectedItems,
  };
}

export function getEnabledChannelCount(cfg: AutomationConfig): number {
  const ch: AutomationChannel[] = ['gmail', 'whatsapp', 'drive'];
  return ch.filter((k) => cfg.permissions.channels[k]).length;
}
