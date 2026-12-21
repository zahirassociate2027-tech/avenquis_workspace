'use client';

import React, { useState, useSyncExternalStore } from 'react';
import {
  X,
  Send,
  RefreshCw,
  Plus,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  MessageSquarePlus,
  ExternalLink,
  Search,
  Globe,
  FolderOpen,
  Sparkles,
  Trash2,
  Mail,
  MessageCircle,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  ClientContact,
  CustomWebhookConfig,
  IntegrationId,
  INTEGRATIONS_LIST,
  TelegramConfig,
  WhatsAppConfig,
} from '@/lib/workspace-data';
import { buildWhatsAppQuickLink, getDesktopBridge } from '@/lib/desktop-bridge';
import { openGoogleDrivePicker, PickerFilterMode } from '@/lib/google-picker';
import { IntegrationBrandLogo } from './IntegrationLogos';

function subscribeNoop() {
  return () => {};
}

interface IntegrationModalProps {
  integrationId: IntegrationId;
  onClose: () => void;
  onSelectIntegration: (id: IntegrationId) => void;
  googleUser: User | null;
  googleAccessToken: string | null;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  authLoading: boolean;
  authError: string | null;
  telegramConfig: TelegramConfig;
  onSaveTelegramConfig: (cfg: TelegramConfig) => void;
  telegramSessionToken: string;
  onChangeTelegramSessionToken: (token: string) => void;
  whatsappConfig: WhatsAppConfig;
  onSaveWhatsAppConfig: (cfg: WhatsAppConfig) => void;
  whatsappSessionToken: string;
  onChangeWhatsappSessionToken: (token: string) => void;
  customWebhookConfig: CustomWebhookConfig;
  onSaveCustomWebhookConfig: (cfg: CustomWebhookConfig) => void;
  clients: ClientContact[];
  onSaveClients: (
    updater: ClientContact[] | ((prev: ClientContact[]) => ClientContact[])
  ) => void;
  onSyncContactToChecklist?: (contactName: string, detail: string) => void;
  onOpenBuiltInBrowser?: (url: string) => void;
  onInsertToChat: (title: string, summary: string, snippet?: string) => void;
}

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

interface GmailRow {
  id: string;
  from: string;
  subject: string;
  snippet: string;
  date: string;
}

interface DriveRow {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  webViewLink?: string;
}

interface CalendarRow {
  id: string;
  summary: string;
  start: string;
  location?: string;
}

const SANDBOX_GMAIL: GmailRow[] = [
  {
    id: 'sb-gm-1',
    from: 'ICAB DVS Portal <noreply@icab.org.bd>',
    subject: 'DVC Verification Confirmed — Capital Recreation Club FY26',
    snippet: 'Document Verification Code DVC-261214-CRC-01 has been logged successfully.',
    date: '10:24',
  },
  {
    id: 'sb-gm-2',
    from: 'RJSC Desk <filings@zahirassociates.example>',
    subject: 'BFCL Form VI Registered Office Change — Floor Confirmation',
    snippet: 'Please confirm floor number at Saiham Skyview Tower before final submission.',
    date: 'Yesterday',
  },
  {
    id: 'sb-gm-3',
    from: 'Tax & VAT Team <vat@zahirassociates.example>',
    subject: 'Mushak 9.1 November 2026 Challan Summary',
    snippet: 'Net VAT payable stands at BDT 163,100 ahead of the Dec 15 statutory cutoff.',
    date: 'Dec 12',
  },
];

const SANDBOX_DRIVE: DriveRow[] = [
  {
    id: 'sb-dr-1',
    name: 'BFCL_Form_VI_Office_Change.docx',
    mimeType: 'application/vnd.google-apps.document',
    modifiedTime: 'Today, 11:40',
  },
  {
    id: 'sb-dr-2',
    name: 'Mushak_9_1_VAT_Return_Nov2026.xlsx',
    mimeType: 'application/vnd.google-apps.spreadsheet',
    modifiedTime: 'Yesterday, 17:15',
  },
  {
    id: 'sb-dr-3',
    name: 'External Audit Working Papers FY26',
    mimeType: 'application/vnd.google-apps.folder',
    modifiedTime: 'Dec 12, 2026',
  },
];

const SANDBOX_SHEET_ROWS: string[][] = [
  ['Client', 'Return Type', 'Period', 'Net Payable (BDT)', 'Status'],
  ['Bangladesh Film Club Ltd', 'Mushak 9.1', 'Nov 2026', '163,100', 'Ready'],
  ['Capital Recreation Club', 'Audit DVC', 'FY 2026', '0', 'Verified'],
  ['Dhaka Logistics Hub', 'TDS Schedule', 'Nov 2026', '48,500', 'Pending'],
];

const SANDBOX_DOC_TEXT = `BFCL REGISTERED OFFICE CHANGE — WORKSPACE NOTES

1. Confirm floor number of previous office at Saiham Skyview Tower, 45 Bijoynagar, Dhaka.
2. Verify Executive Committee resolution signature before uploading Form VI.
3. Archive certified copy and e-challan receipt inside Workstation.`;

const SANDBOX_CALENDAR: CalendarRow[] = [
  {
    id: 'sb-cal-1',
    summary: 'Mushak 9.1 VAT Return & A-Challan Cutoff',
    start: 'Dec 15, 2026 · 10:00',
    location: 'NBR Portal',
  },
  {
    id: 'sb-cal-2',
    summary: 'Club Audit Completion Sign-Off Review',
    start: 'Dec 16, 2026 · 15:00',
    location: 'Conference Room B',
  },
  {
    id: 'sb-cal-3',
    summary: 'RJSC Form VI 28-Day Filing Deadline',
    start: 'Dec 18, 2026 · 11:30',
    location: 'RJSC Kawran Bazar',
  },
];

function encodeBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export default function IntegrationModal({
  integrationId,
  onClose,
  onSelectIntegration,
  googleUser,
  googleAccessToken,
  onGoogleSignIn,
  onGoogleSignOut,
  authLoading,
  authError,
  telegramConfig,
  onSaveTelegramConfig,
  telegramSessionToken,
  onChangeTelegramSessionToken,
  whatsappConfig,
  onSaveWhatsAppConfig,
  whatsappSessionToken,
  onChangeWhatsappSessionToken,
  customWebhookConfig,
  onSaveCustomWebhookConfig,
  clients,
  onSaveClients,
  onSyncContactToChecklist,
  onOpenBuiltInBrowser,
  onInsertToChat,
}: IntegrationModalProps) {
  const isDesktopRuntime = useSyncExternalStore(
    subscribeNoop,
    () => Boolean(getDesktopBridge()),
    () => false
  );
  const currentMeta =
    INTEGRATIONS_LIST.find((item) => item.id === integrationId) ??
    INTEGRATIONS_LIST[0];
  const isGoogleConnected = Boolean(googleUser && googleAccessToken);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(
    null
  );

  // Gmail State
  const [gmailRows, setGmailRows] = useState<GmailRow[]>(SANDBOX_GMAIL);
  const [gmailQuery, setGmailQuery] = useState('');
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');

  // Drive State
  const [driveRows, setDriveRows] = useState<DriveRow[]>(SANDBOX_DRIVE);
  const [driveQuery, setDriveQuery] = useState('');
  const [newDriveFolder, setNewDriveFolder] = useState('');

  // Sheets State
  const [sheetId, setSheetId] = useState('');
  const [sheetTitle, setSheetTitle] = useState('Workstation VAT & Audit Ledger');
  const [sheetTabName, setSheetTabName] = useState('Sheet1');
  const [sheetRows, setSheetRows] = useState<string[][]>(SANDBOX_SHEET_ROWS);
  const [rowCol1, setRowCol1] = useState('');
  const [rowCol2, setRowCol2] = useState('');
  const [rowCol3, setRowCol3] = useState('');

  // Docs State
  const [docId, setDocId] = useState('');
  const [docTitle, setDocTitle] = useState('AVENQUIS Engagement Notes');
  const [docBodyText, setDocBodyText] = useState(SANDBOX_DOC_TEXT);
  const [docAppendText, setDocAppendText] = useState('');

  // Calendar State
  const [calendarEvents, setCalendarEvents] =
    useState<CalendarRow[]>(SANDBOX_CALENDAR);
  const [eventSummary, setEventSummary] = useState('');
  const [eventStart, setEventStart] = useState('2026-12-19T10:00');

  // Telegram State
  const [tgMode, setTgMode] = useState<'bot-api' | 'webhook'>(
    telegramConfig.mode || 'bot-api'
  );
  const [tgWebhook, setTgWebhook] = useState(telegramConfig.webhookUrl);
  const [tgChatLabel, setTgChatLabel] = useState(telegramConfig.chatLabel);
  const [tgMasterSheetUrl, setTgMasterSheetUrl] = useState(
    telegramConfig.masterSheetUrl ?? ''
  );
  const [tgMessage, setTgMessage] = useState(
    'AVENQUIS update: Mushak 9.1 VAT Return and RJSC Form VI drafts are ready for review.'
  );
  const [tgLogs, setTgLogs] = useState<
    { id: string; mode: string; text: string; time: string }[]
  >([
    {
      id: 'tg-init-1',
      mode: 'Sandbox',
      text: 'Delivered daily audit digest to #avenquis-ops',
      time: '09:00',
    },
  ]);

  // Client Contacts State (persisted via parent clients prop)
  const [contactQuery, setContactQuery] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactOrg, setContactOrg] = useState('');
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [bulkClientsText, setBulkClientsText] = useState('');

  // WhatsApp State (session bearer token stays strictly in memory)
  const [waMode, setWaMode] = useState<'webhook' | 'cloud-api'>(
    whatsappConfig.mode
  );
  const [waWebhookUrl, setWaWebhookUrl] = useState(whatsappConfig.webhookUrl);
  const [waPhoneNumberId, setWaPhoneNumberId] = useState(
    whatsappConfig.phoneNumberId
  );
  const [waRecipientPhone, setWaRecipientPhone] = useState(
    whatsappConfig.recipientPhone
  );
  const [waQuickSendLink, setWaQuickSendLink] = useState<string | null>(null);
  const [waMessage, setWaMessage] = useState(
    'Reminder: Please share signed Mushak 6.3 invoices & bank statement for VAT filing before Dec 15.'
  );
  const [waLogs, setWaLogs] = useState<
    { id: string; mode: string; text: string; linkUrl?: string; time: string }[]
  >([
    {
      id: 'wa-init-1',
      mode: 'Ready',
      text: 'Pick a saved client or enter a Bangladesh/international number to send via WhatsApp Web or Cloud API.',
      time: '10:15',
    },
  ]);

  // Custom Webhook / REST API State (optional session Authorization stays strictly in memory)
  const [cwLabel, setCwLabel] = useState(customWebhookConfig.label);
  const [cwEndpointUrl, setCwEndpointUrl] = useState(
    customWebhookConfig.endpointUrl
  );
  const [cwMethod, setCwMethod] = useState<'GET' | 'POST' | 'PUT' | 'PATCH'>(
    customWebhookConfig.method
  );
  const [cwPayload, setCwPayload] = useState(customWebhookConfig.samplePayload);
  const [cwSessionAuth, setCwSessionAuth] = useState('');
  const [cwResponse, setCwResponse] = useState<{
    mode: string;
    status: number;
    durationMs: number;
    body: string;
  } | null>(null);

  const clearFeedback = () => {
    setStatusMessage(null);
    setErrorMessage(null);
    setWaQuickSendLink(null);
  };

  const handleAiAutoDraft = async (
    channelHint: 'email' | 'telegram' | 'whatsapp'
  ) => {
    clearFeedback();
    const seedPrompt =
      channelHint === 'email'
        ? `Draft a professional email${mailTo ? ` to ${mailTo}` : ''}${mailSubject ? ` about "${mailSubject}"` : ''}${mailBody ? `. Context/notes: ${mailBody}` : ' about pending audit documents & VAT Mushak 9.1 compliance'}`
        : channelHint === 'telegram'
        ? `Draft a concise Telegram update for ${tgChatLabel || '#avenquis-ops'}${tgMessage ? `. Notes: ${tgMessage}` : ' covering Mushak 9.1 VAT Return and RJSC Form VI status'}`
        : `Draft a polite client WhatsApp reminder to ${waRecipientPhone || 'client'}${waMessage ? `. Notes: ${waMessage}` : ' regarding signed VAT Mushak 6.3 invoices and audit documents'}`;

    setBusy(true);
    try {
      const res = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: seedPrompt,
          channelHint,
          contextLabel: 'Integrations Auto-Draft',
          clients: clients.map((c) => ({
            name: c.name,
            organization: c.organization,
            email: c.email,
            phone: c.phone,
            telegramId: c.telegramId,
          })),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        result?: { to?: string; subject?: string; body?: string };
      };
      if (!res.ok || !data.ok || !data.result) {
        throw new Error(data.error || 'AI draft failed.');
      }
      if (channelHint === 'email') {
        if (data.result.to && !mailTo.trim()) setMailTo(data.result.to);
        if (data.result.subject) setMailSubject(data.result.subject);
        if (data.result.body) setMailBody(data.result.body);
      } else if (channelHint === 'telegram') {
        if (data.result.body) setTgMessage(data.result.body);
      } else {
        if (data.result.body) setWaMessage(data.result.body);
      }
      setStatusMessage('AI drafted your message. Review and click Send.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to generate AI draft.'
      );
    } finally {
      setBusy(false);
    }
  };

  // ---------------- LIVE GMAIL HANDLERS ----------------
  const fetchGmailMessages = async () => {
    clearFeedback();
    if (!isGoogleConnected || !googleAccessToken) {
      setGmailRows(SANDBOX_GMAIL);
      setStatusMessage('Loaded sandbox inbox (connect Google for live Gmail).');
      return;
    }
    setBusy(true);
    try {
      const qParam = gmailQuery.trim()
        ? `&q=${encodeURIComponent(gmailQuery.trim())}`
        : '';
      const listRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=6${qParam}`,
        { headers: { Authorization: `Bearer ${googleAccessToken}` } }
      );
      if (!listRes.ok) {
        throw new Error(`Gmail API returned ${listRes.status}`);
      }
      const listData = (await listRes.json()) as {
        messages?: { id: string }[];
      };
      const ids = (listData.messages ?? []).slice(0, 6);
      if (ids.length === 0) {
        setGmailRows([]);
        setStatusMessage('No messages matched in your Gmail inbox.');
        return;
      }

      const details = await Promise.all(
        ids.map(async (m) => {
          const r = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
            { headers: { Authorization: `Bearer ${googleAccessToken}` } }
          );
          const d = (await r.json()) as {
            id: string;
            snippet?: string;
            payload?: { headers?: { name: string; value: string }[] };
          };
          const headers = d.payload?.headers ?? [];
          const getH = (name: string) =>
            headers.find((h) => h.name.toLowerCase() === name.toLowerCase())
              ?.value ?? '';
          return {
            id: d.id,
            from: getH('From') || 'Unknown sender',
            subject: getH('Subject') || '(No subject)',
            snippet: d.snippet ?? '',
            date: getH('Date').slice(0, 16) || 'Recent',
          };
        })
      );
      setGmailRows(details);
      setStatusMessage(`Synced ${details.length} message(s) from Gmail.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to fetch Gmail messages.'
      );
    } finally {
      setBusy(false);
    }
  };

  const requestSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!mailTo.trim() || !mailSubject.trim()) return;

    if (!isGoogleConnected || !googleAccessToken) {
      setGmailRows((prev) => [
        {
          id: `sb-sent-${Date.now()}`,
          from: `To: ${mailTo.trim()}`,
          subject: mailSubject.trim(),
          snippet: mailBody.trim() || 'Sent via AVENQUIS Sandbox',
          date: 'Just now',
        },
        ...prev,
      ]);
      setStatusMessage(`Sandbox email queued to ${mailTo.trim()}.`);
      setMailTo('');
      setMailSubject('');
      setMailBody('');
      return;
    }

    setPendingConfirm({
      title: 'Send Email via Gmail?',
      description: `Send email to "${mailTo.trim()}" with subject "${mailSubject.trim()}" from ${googleUser?.email ?? 'your Google account'}?`,
      confirmLabel: 'Confirm & Send',
      onConfirm: async () => {
        setBusy(true);
        try {
          const mime = [
            `To: ${mailTo.trim()}`,
            `Subject: ${mailSubject.trim()}`,
            'Content-Type: text/plain; charset="UTF-8"',
            '',
            mailBody.trim() || '(Sent from AVENQUIS)',
          ].join('\r\n');
          const res = await fetch(
            'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${googleAccessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ raw: encodeBase64Url(mime) }),
            }
          );
          if (!res.ok) throw new Error(`Gmail send returned ${res.status}`);
          setStatusMessage(`Email sent to ${mailTo.trim()}.`);
          setMailTo('');
          setMailSubject('');
          setMailBody('');
        } catch (err) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Failed to send Gmail message.'
          );
        } finally {
          setBusy(false);
        }
      },
    });
  };

  // ---------------- LIVE DRIVE HANDLERS ----------------
  const fetchDriveFiles = async () => {
    clearFeedback();
    if (!isGoogleConnected || !googleAccessToken) {
      setDriveRows(SANDBOX_DRIVE);
      setStatusMessage('Loaded sandbox Drive files (connect Google for live Drive).');
      return;
    }
    setBusy(true);
    try {
      const qPart = driveQuery.trim()
        ? `&q=${encodeURIComponent(`name contains '${driveQuery.trim().replace(/'/g, "\\'")}' and trashed = false`)}`
        : '&q=trashed%20%3D%20false';
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files?pageSize=10&fields=files(id,name,mimeType,modifiedTime,webViewLink)${qPart}`,
        { headers: { Authorization: `Bearer ${googleAccessToken}` } }
      );
      if (!res.ok) throw new Error(`Drive API returned ${res.status}`);
      const data = (await res.json()) as { files?: DriveRow[] };
      const files = data.files ?? [];
      setDriveRows(files);
      setStatusMessage(`Loaded ${files.length} file(s) from Google Drive.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load Drive files.'
      );
    } finally {
      setBusy(false);
    }
  };

  const requestCreateDriveFolder = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const name = newDriveFolder.trim();
    if (!name) return;

    if (!isGoogleConnected || !googleAccessToken) {
      setDriveRows((prev) => [
        {
          id: `sb-drv-${Date.now()}`,
          name,
          mimeType: 'application/vnd.google-apps.folder',
          modifiedTime: 'Just now',
        },
        ...prev,
      ]);
      setStatusMessage(`Sandbox folder "${name}" created.`);
      setNewDriveFolder('');
      return;
    }

    setPendingConfirm({
      title: 'Create Google Drive Folder?',
      description: `Create a new folder named "${name}" in your Google Drive?`,
      confirmLabel: 'Confirm & Create',
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await fetch('https://www.googleapis.com/drive/v3/files', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${googleAccessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              name,
              mimeType: 'application/vnd.google-apps.folder',
            }),
          });
          if (!res.ok) throw new Error(`Drive create returned ${res.status}`);
          const created = (await res.json()) as DriveRow;
          setDriveRows((prev) => [
            { ...created, modifiedTime: 'Just now' },
            ...prev,
          ]);
          setStatusMessage(`Created Drive folder "${name}".`);
          setNewDriveFolder('');
        } catch (err) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Failed to create folder.'
          );
        } finally {
          setBusy(false);
        }
      },
    });
  };

  // ---------------- LIVE SHEETS HANDLERS ----------------
  const fetchSheetRange = async (overrideId?: string) => {
    clearFeedback();
    const targetId = (overrideId ?? sheetId).trim();
    if (!isGoogleConnected || !googleAccessToken || !targetId) {
      setSheetRows(SANDBOX_SHEET_ROWS);
      setStatusMessage(
        isGoogleConnected
          ? 'Pick a sheet with Google Picker or enter a Spreadsheet ID (showing sandbox sheet).'
          : 'Loaded sandbox spreadsheet (connect Google for live Sheets).'
      );
      return;
    }
    setBusy(true);
    try {
      const metaRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(targetId)}?fields=properties.title,sheets.properties.title`,
        { headers: { Authorization: `Bearer ${googleAccessToken}` } }
      );
      if (!metaRes.ok) throw new Error(`Sheets metadata returned ${metaRes.status}`);
      const meta = (await metaRes.json()) as {
        properties?: { title?: string };
        sheets?: { properties?: { title?: string } }[];
      };
      const resolvedTitle = meta.properties?.title ?? 'Spreadsheet';
      const firstTab = meta.sheets?.[0]?.properties?.title ?? 'Sheet1';
      setSheetTitle(resolvedTitle);
      setSheetTabName(firstTab);

      const valRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(targetId)}/values/${encodeURIComponent(`${firstTab}!A1:E12`)}`,
        { headers: { Authorization: `Bearer ${googleAccessToken}` } }
      );
      if (!valRes.ok) throw new Error(`Sheets values returned ${valRes.status}`);
      const valData = (await valRes.json()) as { values?: string[][] };
      setSheetRows(valData.values ?? []);
      setStatusMessage(`Loaded "${resolvedTitle}" (${firstTab}).`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to read spreadsheet.'
      );
    } finally {
      setBusy(false);
    }
  };

  const requestAppendSheetRow = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!rowCol1.trim() && !rowCol2.trim()) return;
    const newRow = [
      rowCol1.trim() || 'Entry',
      rowCol2.trim() || 'Task',
      rowCol3.trim() || 'Active',
    ];

    if (!isGoogleConnected || !googleAccessToken || !sheetId.trim()) {
      setSheetRows((prev) => [...prev, newRow]);
      setStatusMessage('Appended row to sandbox spreadsheet.');
      setRowCol1('');
      setRowCol2('');
      setRowCol3('');
      return;
    }

    setPendingConfirm({
      title: 'Append Row to Google Sheet?',
      description: `Append [${newRow.join(', ')}] to "${sheetTitle}" (${sheetTabName})?`,
      confirmLabel: 'Confirm & Append',
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId.trim())}/values/${encodeURIComponent(`${sheetTabName}!A:C`)}:append?valueInputOption=USER_ENTERED`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${googleAccessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ values: [newRow] }),
            }
          );
          if (!res.ok) throw new Error(`Sheets append returned ${res.status}`);
          setSheetRows((prev) => [...prev, newRow]);
          setStatusMessage(`Appended row to "${sheetTitle}".`);
          setRowCol1('');
          setRowCol2('');
          setRowCol3('');
        } catch (err) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Failed to append row.'
          );
        } finally {
          setBusy(false);
        }
      },
    });
  };

  // ---------------- LIVE DOCS HANDLERS ----------------
  const fetchGoogleDoc = async (overrideId?: string) => {
    clearFeedback();
    const targetId = (overrideId ?? docId).trim();
    if (!isGoogleConnected || !googleAccessToken || !targetId) {
      setDocBodyText(SANDBOX_DOC_TEXT);
      setStatusMessage(
        isGoogleConnected
          ? 'Pick a document with Google Picker or enter a Document ID (showing sandbox doc).'
          : 'Loaded sandbox document (connect Google for live Docs).'
      );
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        `https://docs.googleapis.com/v1/documents/${encodeURIComponent(targetId)}`,
        { headers: { Authorization: `Bearer ${googleAccessToken}` } }
      );
      if (!res.ok) throw new Error(`Docs API returned ${res.status}`);
      const doc = (await res.json()) as {
        title?: string;
        body?: {
          content?: {
            paragraph?: { elements?: { textRun?: { content?: string } }[] };
          }[];
        };
      };
      setDocTitle(doc.title ?? 'Untitled Doc');
      const extracted = (doc.body?.content ?? [])
        .map((c) =>
          (c.paragraph?.elements ?? [])
            .map((el) => el.textRun?.content ?? '')
            .join('')
        )
        .join('')
        .trim();
      setDocBodyText(extracted || '(Document is empty)');
      setStatusMessage(`Loaded Google Doc "${doc.title ?? targetId}".`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to read Google Doc.'
      );
    } finally {
      setBusy(false);
    }
  };

  // ---------------- GOOGLE PICKER HANDLER ----------------
  const handleLaunchGooglePicker = async (mode: PickerFilterMode) => {
    clearFeedback();
    if (!isGoogleConnected || !googleAccessToken) {
      setErrorMessage(
        'Please click "Sign in with Google" above first to open Google Picker.'
      );
      return;
    }
    setBusy(true);
    try {
      const picked = await openGoogleDrivePicker(googleAccessToken, mode);
      if (!picked || picked.length === 0) {
        setBusy(false);
        return;
      }

      if (mode === 'sheets') {
        const chosen = picked[0];
        setSheetId(chosen.id);
        setBusy(false);
        await fetchSheetRange(chosen.id);
        return;
      }

      if (mode === 'docs') {
        const chosen = picked[0];
        setDocId(chosen.id);
        setBusy(false);
        await fetchGoogleDoc(chosen.id);
        return;
      }

      const mapped: DriveRow[] = picked.map((item) => ({
        id: item.id,
        name: item.name,
        mimeType: item.mimeType,
        modifiedTime: item.lastEditedUtc
          ? new Date(item.lastEditedUtc).toLocaleDateString()
          : 'Picked from Drive',
        webViewLink: item.url,
      }));
      setDriveRows((prev) => {
        const existingIds = new Set(mapped.map((m) => m.id));
        return [...mapped, ...prev.filter((r) => !existingIds.has(r.id))];
      });
      setStatusMessage(
        `Selected ${mapped.length} file(s) using Google Picker.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to open Google Picker.'
      );
    } finally {
      setBusy(false);
    }
  };

  const requestAppendDocText = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const text = docAppendText.trim();
    if (!text) return;

    if (!isGoogleConnected || !googleAccessToken || !docId.trim()) {
      setDocBodyText((prev) => `${prev}\n\n${text}`);
      setStatusMessage('Appended paragraph to sandbox document.');
      setDocAppendText('');
      return;
    }

    setPendingConfirm({
      title: 'Update Google Doc?',
      description: `Append "${text.slice(0, 80)}${text.length > 80 ? '...' : ''}" to "${docTitle}"?`,
      confirmLabel: 'Confirm & Update',
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await fetch(
            `https://docs.googleapis.com/v1/documents/${encodeURIComponent(docId.trim())}:batchUpdate`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${googleAccessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                requests: [
                  {
                    insertText: {
                      endOfSegmentLocation: { segmentId: '' },
                      text: `\n${text}\n`,
                    },
                  },
                ],
              }),
            }
          );
          if (!res.ok) throw new Error(`Docs update returned ${res.status}`);
          setDocBodyText((prev) => `${prev}\n${text}`);
          setStatusMessage(`Updated Google Doc "${docTitle}".`);
          setDocAppendText('');
        } catch (err) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Failed to update Google Doc.'
          );
        } finally {
          setBusy(false);
        }
      },
    });
  };

  // ---------------- LIVE CALENDAR HANDLERS ----------------
  const fetchCalendarEvents = async () => {
    clearFeedback();
    if (!isGoogleConnected || !googleAccessToken) {
      setCalendarEvents(SANDBOX_CALENDAR);
      setStatusMessage(
        'Loaded sandbox schedule (connect Google for live Calendar).'
      );
      return;
    }
    setBusy(true);
    try {
      const timeMin = encodeURIComponent(new Date().toISOString());
      const res = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=8&singleEvents=true&orderBy=startTime&timeMin=${timeMin}`,
        { headers: { Authorization: `Bearer ${googleAccessToken}` } }
      );
      if (!res.ok) throw new Error(`Calendar API returned ${res.status}`);
      const data = (await res.json()) as {
        items?: {
          id: string;
          summary?: string;
          location?: string;
          start?: { dateTime?: string; date?: string };
        }[];
      };
      const rows = (data.items ?? []).map((ev) => ({
        id: ev.id,
        summary: ev.summary ?? '(Untitled event)',
        start: ev.start?.dateTime ?? ev.start?.date ?? 'Upcoming',
        location: ev.location,
      }));
      setCalendarEvents(rows);
      setStatusMessage(`Synced ${rows.length} upcoming Calendar event(s).`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load Calendar events.'
      );
    } finally {
      setBusy(false);
    }
  };

  const requestCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const summary = eventSummary.trim();
    if (!summary) return;

    if (!isGoogleConnected || !googleAccessToken) {
      setCalendarEvents((prev) => [
        {
          id: `sb-ev-${Date.now()}`,
          summary,
          start: eventStart.replace('T', ' · '),
          location: 'AVENQUIS Sandbox',
        },
        ...prev,
      ]);
      setStatusMessage(`Sandbox event "${summary}" added.`);
      setEventSummary('');
      return;
    }

    setPendingConfirm({
      title: 'Create Google Calendar Event?',
      description: `Schedule "${summary}" at ${eventStart.replace('T', ' ')} on your primary Google Calendar?`,
      confirmLabel: 'Confirm & Schedule',
      onConfirm: async () => {
        setBusy(true);
        try {
          const startDate = new Date(eventStart);
          const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
          const res = await fetch(
            'https://www.googleapis.com/calendar/v3/calendars/primary/events',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${googleAccessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                summary,
                start: { dateTime: startDate.toISOString() },
                end: { dateTime: endDate.toISOString() },
              }),
            }
          );
          if (!res.ok) throw new Error(`Calendar create returned ${res.status}`);
          const created = (await res.json()) as { id: string };
          setCalendarEvents((prev) => [
            {
              id: created.id,
              summary,
              start: eventStart.replace('T', ' · '),
            },
            ...prev,
          ]);
          setStatusMessage(`Scheduled "${summary}" in Google Calendar.`);
          setEventSummary('');
        } catch (err) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Failed to create event.'
          );
        } finally {
          setBusy(false);
        }
      },
    });
  };

  // ---------------- TELEGRAM BOT API / WEBHOOK HANDLERS ----------------
  const handleSaveTgConfig = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    onSaveTelegramConfig({
      mode: tgMode,
      webhookUrl: tgWebhook.trim(),
      chatLabel: tgChatLabel.trim() || '#avenquis-ops',
      masterSheetUrl: tgMasterSheetUrl.trim(),
    });
    const isLive =
      (tgMode === 'bot-api' && Boolean(telegramSessionToken.trim())) ||
      (tgMode === 'webhook' && Boolean(tgWebhook.trim()));
    setStatusMessage(
      isLive
        ? 'Saved Telegram configuration (session bot token stays in memory only).'
        : 'Saved Telegram settings. Add a Bot Token or Webhook URL for live dispatch.'
    );
  };

  const handleSendTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const text = tgMessage.trim();
    if (!text) return;
    const now = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    const isSandbox =
      (tgMode === 'webhook' && !tgWebhook.trim()) ||
      (tgMode === 'bot-api' && !telegramSessionToken.trim());

    if (isSandbox && tgMode === 'webhook') {
      setTgLogs((prev) => [
        {
          id: `tg-${Date.now()}`,
          mode: 'Sandbox',
          text: `Sent to ${tgChatLabel || '#avenquis-ops'}: ${text}`,
          time: now,
        },
        ...prev,
      ]);
      setStatusMessage('Delivered in Telegram Sandbox mode.');
      return;
    }

    setBusy(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (tgMode === 'bot-api' && telegramSessionToken.trim()) {
        headers.Authorization = `Bearer ${telegramSessionToken.trim()}`;
      }
      const res = await fetch('/api/integrations/telegram', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode: tgMode,
          webhookUrl: tgMode === 'webhook' ? tgWebhook.trim() : '',
          chatId: tgChatLabel.trim(),
          message: text,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        detail?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || data.detail || 'Telegram delivery failed.');
      }
      setTgLogs((prev) => [
        {
          id: `tg-${Date.now()}`,
          mode: tgMode === 'bot-api' ? 'Bot API' : 'Webhook',
          text: `Dispatched to ${tgChatLabel || 'Telegram'}: ${text}`,
          time: now,
        },
        ...prev,
      ]);
      setStatusMessage(
        data.detail || 'Telegram message delivered successfully.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Telegram delivery failed.'
      );
    } finally {
      setBusy(false);
    }
  };

  // ---------------- CLIENT CONTACTS & GOOGLE CONTACTS HANDLERS ----------------
  const fetchContacts = async () => {
    clearFeedback();
    if (!isGoogleConnected || !googleAccessToken) {
      setStatusMessage(
        `Showing ${clients.length} saved client contact(s). Connect Google to also import Google Contacts.`
      );
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations&pageSize=25',
        { headers: { Authorization: `Bearer ${googleAccessToken}` } }
      );
      if (!res.ok) {
        throw new Error(`People API returned ${res.status}`);
      }
      const data = (await res.json()) as {
        connections?: {
          resourceName?: string;
          names?: { displayName?: string }[];
          emailAddresses?: { value?: string }[];
          phoneNumbers?: { value?: string }[];
          organizations?: { name?: string }[];
        }[];
      };
      const mapped: ClientContact[] = (data.connections ?? [])
        .map((p, i) => ({
          id: p.resourceName ?? `google-person-${Date.now()}-${i}`,
          name: p.names?.[0]?.displayName || 'Unnamed Contact',
          email: p.emailAddresses?.[0]?.value || '',
          phone: p.phoneNumbers?.[0]?.value || '',
          organization: p.organizations?.[0]?.name || '',
        }))
        .filter((c) => c.email || c.phone || c.name !== 'Unnamed Contact');

      let addedCount = 0;
      if (mapped.length > 0) {
        onSaveClients((prev) => {
          const existingKeys = new Set(
            prev.flatMap((c) =>
              [
                c.email.trim().toLowerCase(),
                c.phone.replace(/\s+/g, ''),
              ].filter(Boolean)
            )
          );
          const fresh = mapped.filter((c) => {
            const emailKey = c.email.trim().toLowerCase();
            const phoneKey = c.phone.replace(/\s+/g, '');
            if (emailKey && existingKeys.has(emailKey)) return false;
            if (phoneKey && existingKeys.has(phoneKey)) return false;
            return true;
          });
          addedCount = fresh.length;
          return fresh.length > 0 ? [...fresh, ...prev] : prev;
        });
      }
      setStatusMessage(
        mapped.length > 0
          ? `Synced Google Contacts (${addedCount} new client(s) added).`
          : 'No new Google Contacts found — keeping your saved client list.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load Google Contacts.'
      );
    } finally {
      setBusy(false);
    }
  };

  const requestCreateContact = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const name = contactName.trim();
    const email = contactEmail.trim();
    const phone = contactPhone.trim();
    const org = contactOrg.trim();
    if (!name && !email && !phone) return;

    const resolvedName =
      name || email.split('@')[0] || phone || 'Saved Client';
    const newClient: ClientContact = {
      id: `client-${Date.now()}`,
      name: resolvedName,
      organization: org,
      email,
      phone,
    };

    onSaveClients((prev) => [newClient, ...prev]);
    setContactName('');
    setContactEmail('');
    setContactPhone('');
    setContactOrg('');

    if (!isGoogleConnected || !googleAccessToken) {
      setStatusMessage(
        `Saved "${resolvedName}" to Client Contacts. AI Chat, Gmail & WhatsApp can now use it.`
      );
      return;
    }

    setStatusMessage(`Saved "${resolvedName}" locally.`);
    setPendingConfirm({
      title: 'Also Sync to Google Contacts?',
      description: `"${resolvedName}" is saved in AVENQUIS. Do you also want to add this client to your Google Contacts directory?`,
      confirmLabel: 'Sync to Google',
      onConfirm: async () => {
        setBusy(true);
        try {
          const payload: Record<string, unknown> = {
            names: [{ givenName: resolvedName }],
          };
          if (email) payload.emailAddresses = [{ value: email }];
          if (phone) payload.phoneNumbers = [{ value: phone }];
          if (org) payload.organizations = [{ name: org }];

          const res = await fetch(
            'https://people.googleapis.com/v1/people:createContact',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${googleAccessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(payload),
            }
          );
          if (!res.ok) {
            throw new Error(`Create contact failed (${res.status})`);
          }
          setStatusMessage(
            `Saved "${resolvedName}" in AVENQUIS & Google Contacts.`
          );
        } catch (err) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Saved locally, but Google Contacts sync failed.'
          );
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleBulkImportContacts = () => {
    clearFeedback();
    const lines = bulkClientsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setErrorMessage('Paste at least one line with client name, email, or phone.');
      return;
    }

    const parsed: ClientContact[] = [];
    lines.forEach((line, idx) => {
      const emailMatch = line.match(/[^\s,;<>|]+@[^\s,;<>|]+\.[^\s,;<>|]+/);
      const email = emailMatch ? emailMatch[0].trim() : '';

      const withoutEmail = email ? line.replace(email, ' ') : line;
      const phoneMatch = withoutEmail.match(/\+?\d[\d\s\-()]{6,}\d/);
      const phone = phoneMatch ? phoneMatch[0].replace(/\s+/g, '').trim() : '';

      const remainder = (phoneMatch
        ? withoutEmail.replace(phoneMatch[0], ' ')
        : withoutEmail
      )
        .split(/[,;|\t]+/)
        .map((part) => part.trim())
        .filter(Boolean);

      const name =
        remainder[0] || (email ? email.split('@')[0] : '') || phone || `Client ${idx + 1}`;
      const organization = remainder[1] || '';

      if (email || phone || remainder[0]) {
        parsed.push({
          id: `client-bulk-${Date.now()}-${idx}`,
          name,
          organization,
          email,
          phone,
        });
      }
    });

    if (parsed.length === 0) {
      setErrorMessage('Could not parse any valid client entries.');
      return;
    }

    onSaveClients((prev) => [...parsed, ...prev]);
    setBulkClientsText('');
    setShowBulkImport(false);
    setStatusMessage(
      `Imported ${parsed.length} client(s). AI Chat, Gmail & WhatsApp can now find them automatically.`
    );
  };

  const handleDeleteClient = (client: ClientContact) => {
    clearFeedback();
    onSaveClients((prev) => prev.filter((c) => c.id !== client.id));
    setStatusMessage(`Removed "${client.name}" from Client Contacts.`);
  };

  const handleSyncContactToAudit = (contact: ClientContact) => {
    clearFeedback();
    const detail = [
      contact.organization,
      contact.phone,
      contact.email,
    ]
      .filter(Boolean)
      .join(' · ');
    if (onSyncContactToChecklist) {
      onSyncContactToChecklist(contact.name, detail);
      setStatusMessage(
        `Added audit follow-up task for "${contact.name}" to Workstation checklist.`
      );
    } else {
      onInsertToChat(
        `Client Contact Sync: ${contact.name}`,
        `Synced ${contact.name} to audit follow-up checklist.`,
        detail
      );
    }
  };

  // ---------------- WHATSAPP HANDLERS ----------------
  const handleSaveWaConfig = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    onSaveWhatsAppConfig({
      mode: waMode,
      webhookUrl: waWebhookUrl.trim(),
      phoneNumberId: waPhoneNumberId.trim(),
      recipientPhone: waRecipientPhone.trim(),
    });
    const isLive =
      (waMode === 'webhook' && Boolean(waWebhookUrl.trim())) ||
      (waMode === 'cloud-api' && Boolean(waPhoneNumberId.trim()));
    setStatusMessage(
      isLive
        ? 'Saved WhatsApp configuration (session tokens stay in memory only).'
        : isDesktopRuntime
        ? 'Saved WhatsApp settings — using AVENQUIS Desktop built-in WhatsApp Web.'
        : 'Saved WhatsApp settings — ready for 1-click WhatsApp Web sending (or add Cloud API / Webhook).'
    );
  };

  const handleSendWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const text = waMessage.trim();
    if (!text) return;
    const now = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    const isSandbox =
      (waMode === 'webhook' && !waWebhookUrl.trim()) ||
      (waMode === 'cloud-api' && !waPhoneNumberId.trim());

    const desktopBridge = getDesktopBridge();
    if (isSandbox && desktopBridge) {
      setBusy(true);
      try {
        const res = await desktopBridge.sendWhatsAppCommand({
          phone: waRecipientPhone.trim(),
          message: text,
        });
        if (!res.ok) {
          throw new Error(res.error || 'Desktop WhatsApp Web send failed.');
        }
        setWaLogs((prev) => [
          {
            id: `wa-${Date.now()}`,
            mode: 'Desktop Browser',
            text: `Sent via built-in WhatsApp Web to ${waRecipientPhone.trim()}: ${text}`,
            time: now,
          },
          ...prev,
        ]);
        setStatusMessage('Sent via AVENQUIS built-in WhatsApp Web browser.');
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Desktop WhatsApp Web send failed.'
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (isSandbox) {
      const digits = waRecipientPhone.replace(/\D/g, '');
      if (digits.length < 7) {
        setErrorMessage(
          'Enter a valid recipient WhatsApp number first (e.g. 01711002233 or +8801711002233).'
        );
        return;
      }
      const link = buildWhatsAppQuickLink(waRecipientPhone, text);
      setWaQuickSendLink(link);
      setWaLogs((prev) => [
        {
          id: `wa-${Date.now()}`,
          mode: 'WhatsApp Web Link',
          text: `Prepared for ${waRecipientPhone.trim()}: ${text}`,
          linkUrl: link,
          time: now,
        },
        ...prev,
      ]);
      setStatusMessage(
        'WhatsApp message prepared! Click "Open & Send in WhatsApp Web" below.'
      );
      return;
    }

    setBusy(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (waMode === 'cloud-api' && whatsappSessionToken.trim()) {
        headers.Authorization = `Bearer ${whatsappSessionToken.trim()}`;
      }
      const res = await fetch('/api/integrations/whatsapp', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode: waMode,
          webhookUrl: waWebhookUrl.trim(),
          phoneNumberId: waPhoneNumberId.trim(),
          recipientPhone: waRecipientPhone.trim(),
          message: text,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        detail?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || data.detail || 'WhatsApp delivery failed.');
      }
      setWaLogs((prev) => [
        {
          id: `wa-${Date.now()}`,
          mode: waMode === 'cloud-api' ? 'Cloud API' : 'Webhook',
          text: `Sent to ${waRecipientPhone.trim() || 'webhook relay'}: ${text}`,
          time: now,
        },
        ...prev,
      ]);
      setStatusMessage('WhatsApp reminder delivered successfully.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'WhatsApp delivery failed.'
      );
    } finally {
      setBusy(false);
    }
  };

  // ---------------- CUSTOM WEBHOOK / REST API HANDLERS ----------------
  const handleSaveCustomWebhook = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    onSaveCustomWebhookConfig({
      label: cwLabel.trim() || 'Firm Portal Sync',
      endpointUrl: cwEndpointUrl.trim(),
      method: cwMethod,
      samplePayload: cwPayload,
    });
    setStatusMessage(
      cwEndpointUrl.trim()
        ? 'Saved Custom REST / Webhook settings (auth header stays in memory only).'
        : 'Cleared endpoint URL — running in Sandbox mode.'
    );
  };

  const handleSendCustomWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (!cwEndpointUrl.trim()) {
      setCwResponse({
        mode: 'Sandbox',
        status: 200,
        durationMs: 18,
        body: JSON.stringify(
          {
            ok: true,
            portal: cwLabel || 'Firm Portal Sync',
            method: cwMethod,
            syncedAt: new Date().toISOString(),
            note: 'Simulated response in Sandbox mode. Add an HTTPS endpoint URL for live requests.',
          },
          null,
          2
        ),
      });
      setStatusMessage('Executed in Custom Webhook Sandbox mode.');
      return;
    }

    setBusy(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (cwSessionAuth.trim()) {
        headers.Authorization = cwSessionAuth.trim().startsWith('Bearer ')
          ? cwSessionAuth.trim()
          : `Bearer ${cwSessionAuth.trim()}`;
      }
      const res = await fetch('/api/integrations/custom-webhook', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          endpointUrl: cwEndpointUrl.trim(),
          method: cwMethod,
          payload: cwPayload,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        status?: number;
        durationMs?: number;
        body?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      setCwResponse({
        mode: 'Live HTTPS',
        status: data.status ?? res.status,
        durationMs: data.durationMs ?? 0,
        body: data.body || '(empty response body)',
      });
      setStatusMessage(
        data.ok
          ? `Endpoint responded with HTTP ${data.status}.`
          : `Endpoint returned HTTP ${data.status}.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Custom REST call failed.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleInsertSummary = () => {
    if (integrationId === 'gmail') {
      onInsertToChat(
        'Gmail Summary',
        `Loaded ${gmailRows.length} inbox message(s) (${isGoogleConnected ? 'Live Gmail' : 'Sandbox'}).`,
        JSON.stringify(gmailRows.slice(0, 3), null, 2)
      );
    } else if (integrationId === 'google-drive') {
      onInsertToChat(
        'Google Drive Summary',
        `Listed ${driveRows.length} Drive item(s) (${isGoogleConnected ? 'Live Drive' : 'Sandbox'}).`,
        JSON.stringify(driveRows.slice(0, 4), null, 2)
      );
    } else if (integrationId === 'google-sheets') {
      onInsertToChat(
        `Google Sheets: ${sheetTitle}`,
        `Read ${sheetRows.length} row(s) from "${sheetTabName}".`,
        sheetRows.map((r) => r.join(' | ')).join('\n')
      );
    } else if (integrationId === 'google-docs') {
      onInsertToChat(
        `Google Docs: ${docTitle}`,
        `Synced document "${docTitle}" into workspace context.`,
        docBodyText
      );
    } else if (integrationId === 'google-calendar') {
      onInsertToChat(
        'Google Calendar Schedule',
        `Fetched ${calendarEvents.length} upcoming event(s).`,
        JSON.stringify(calendarEvents.slice(0, 4), null, 2)
      );
    } else if (integrationId === 'google-contacts') {
      onInsertToChat(
        'Saved Client Directory',
        `Loaded ${clients.length} saved client contact(s).`,
        JSON.stringify(clients.slice(0, 6), null, 2)
      );
    } else if (integrationId === 'whatsapp') {
      onInsertToChat(
        'WhatsApp Reminder Log',
        `Recent WhatsApp notifications (${waLogs.length} item(s)).`,
        JSON.stringify(waLogs.slice(0, 3), null, 2)
      );
    } else if (integrationId === 'custom-webhook') {
      onInsertToChat(
        `Custom API: ${cwLabel || 'Firm Portal'}`,
        `Target ${cwMethod} ${cwEndpointUrl || 'Sandbox'}`,
        cwResponse ? cwResponse.body : cwPayload
      );
    } else {
      onInsertToChat(
        'Telegram Dispatch Log',
        `Recent Telegram activity (${tgLogs.length} message(s)).`,
        JSON.stringify(tgLogs.slice(0, 3), null, 2)
      );
    }
    onClose();
  };

  const statusBadgeText = (() => {
    if (integrationId === 'telegram') {
      if (tgMode === 'bot-api') {
        return telegramSessionToken.trim() ? 'Bot API Active' : 'Bot Token Needed';
      }
      return tgWebhook.trim() ? 'Webhook Active' : 'Sandbox Mode';
    }
    if (integrationId === 'whatsapp') {
      const configured =
        (waMode === 'webhook' && Boolean(waWebhookUrl.trim())) ||
        (waMode === 'cloud-api' && Boolean(waPhoneNumberId.trim()));
      return configured
        ? waMode === 'cloud-api'
          ? 'Cloud API Configured'
          : 'Webhook Active'
        : isDesktopRuntime
        ? 'Desktop Browser Ready'
        : 'Sandbox Mode';
    }
    if (integrationId === 'custom-webhook') {
      return cwEndpointUrl.trim() ? 'Endpoint Active' : 'Sandbox Mode';
    }
    return isGoogleConnected
      ? `Connected (${googleUser?.email ?? 'Google'})`
      : 'Sandbox Mode';
  })();

  const filteredContacts = clients.filter((c) => {
    const q = contactQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.organization.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q)
    );
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${currentMeta.name} integration`}
      className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-6"
    >
      <div className="w-full max-w-4xl max-h-[88dvh] bg-[#161618] border border-[#2c2c32] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-[#242429] flex items-center justify-between gap-4 bg-[#19191c]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#242429] border border-[#323238] flex items-center justify-center shrink-0">
              <IntegrationBrandLogo id={integrationId} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-white truncate">
                  {currentMeta.name}
                </h2>
                <span className="text-[11px] text-neutral-400">
                  · {statusBadgeText}
                </span>
              </div>
              <p className="text-xs text-neutral-400 truncate">
                {currentMeta.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleInsertSummary}
              className="h-8 px-3 rounded-lg bg-[#24242a] hover:bg-[#2e2e36] border border-[#33333c] text-xs text-neutral-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Insert to Chat</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close integration modal"
              className="w-8 h-8 rounded-lg bg-[#24242a] hover:bg-[#2e2e36] text-neutral-300 hover:text-white flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Integration Switcher Tabs */}
        <div className="px-5 py-2 border-b border-[#222227] bg-[#141416] flex items-center gap-1.5 overflow-x-auto">
          {INTEGRATIONS_LIST.map((item) => {
            const active = item.id === integrationId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  clearFeedback();
                  onSelectIntegration(item.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#26262c] text-white font-medium'
                    : 'text-neutral-400 hover:text-neutral-200 hover:bg-[#1e1e22]'
                }`}
              >
                <IntegrationBrandLogo id={item.id} className="w-3.5 h-3.5" />
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>

        {/* Google Auth Bar for Google Workspace Integrations */}
        {currentMeta.category === 'google' && (
          <div className="px-5 py-2.5 bg-[#131316] border-b border-[#222227] flex flex-wrap items-center justify-between gap-3">
            {isGoogleConnected ? (
              <>
                <div className="flex items-center gap-2 text-xs text-neutral-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Signed in as{' '}
                    <span className="font-medium text-white">
                      {googleUser?.email ?? googleUser?.displayName}
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void onGoogleSignOut()}
                  className="h-8 px-3 rounded-lg bg-[#222227] hover:bg-[#2c2c33] text-xs text-neutral-200 flex items-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Disconnect</span>
                </button>
              </>
            ) : (
              <>
                <p className="text-xs text-neutral-400">
                  Using realistic sandbox responses. Connect your Google account
                  for live {currentMeta.name} data.
                </p>
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => void onGoogleSignIn()}
                  className="h-9 px-3.5 rounded-lg bg-white hover:bg-neutral-100 text-neutral-900 text-xs font-medium flex items-center gap-2.5 shadow-sm transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <svg className="w-4 h-4" viewBox="0 0 48 48" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>
                    {authLoading ? 'Connecting...' : 'Sign in with Google'}
                  </span>
                </button>
              </>
            )}
          </div>
        )}

        {/* Status / Error Banner */}
        {(statusMessage || errorMessage || authError) && (
          <div className="px-5 pt-3 space-y-2">
            {errorMessage || authError ? (
              <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-3.5 py-2 text-xs text-red-200 space-y-1">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{errorMessage || authError}</span>
                </div>
                {authError && (
                  <p className="text-[11px] text-neutral-300 pl-6">
                    {authError.includes('unauthorized-domain')
                      ? `Domain tip: Add "${
                          typeof window !== 'undefined'
                            ? window.location.hostname
                            : 'this preview domain'
                        }" to Firebase Console → Authentication → Settings → Authorized domains (note: localhost works locally).`
                      : 'Testing mode tip: Sign in using the approved Google Cloud tester email (e.g. zahirul.ca24@gmail.com), or add your other Gmail under Google Cloud Console → OAuth consent screen → Test users.'}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2 text-xs text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{statusMessage}</span>
              </div>
            )}
          </div>
        )}

        {/* Modal Main Interactive Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          {integrationId === 'gmail' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Inbox Column */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center gap-2 bg-[#111113] border border-[#2a2a30] rounded-lg px-3 py-1.5">
                    <Search className="w-3.5 h-3.5 text-neutral-500" />
                    <input
                      type="text"
                      value={gmailQuery}
                      onChange={(e) => setGmailQuery(e.target.value)}
                      placeholder="Filter Gmail messages..."
                      className="w-full bg-transparent text-xs text-white placeholder:text-neutral-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void fetchGmailMessages()}
                    className="h-8 px-3 rounded-lg bg-[#24242a] hover:bg-[#2f2f37] text-xs text-white flex items-center gap-1.5"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`}
                    />
                    <span>Sync</span>
                  </button>
                </div>

                <div className="border border-[#26262c] rounded-xl divide-y divide-[#212126] overflow-hidden">
                  {gmailRows.map((msg) => (
                    <div
                      key={msg.id}
                      className="p-3.5 bg-[#121215] hover:bg-[#18181c] space-y-1 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400">
                        <span className="truncate font-medium text-neutral-300">
                          {msg.from}
                        </span>
                        <span className="tabular-nums shrink-0">{msg.date}</span>
                      </div>
                      <p className="text-xs font-medium text-white truncate">
                        {msg.subject}
                      </p>
                      <p className="text-xs text-neutral-400 line-clamp-2">
                        {msg.snippet}
                      </p>
                    </div>
                  ))}
                  {gmailRows.length === 0 && (
                    <div className="p-6 text-center text-xs text-neutral-500">
                      No messages found.
                    </div>
                  )}
                </div>
              </div>

              {/* Compose Column */}
              <form
                onSubmit={requestSendEmail}
                className="bg-[#121215] border border-[#26262c] rounded-xl p-4 space-y-3 h-fit"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-white">
                    Compose Email
                  </h3>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAiAutoDraft('email')}
                    className="px-2.5 py-1 rounded-md bg-[#1f2436] hover:bg-[#293047] border border-[#323a56] text-[11px] text-[#9ec0ff] flex items-center gap-1 transition-colors"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>AI Auto-Draft</span>
                  </button>
                </div>
                {clients.some((c) => c.email.trim()) && (
                  <select
                    aria-label="Pick saved client email"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setMailTo(e.target.value);
                    }}
                    className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-neutral-300 focus:outline-none"
                  >
                    <option value="">Pick saved client Gmail...</option>
                    {clients
                      .filter((c) => c.email.trim())
                      .map((c) => (
                        <option key={c.id} value={c.email}>
                          {c.name}
                          {c.organization ? ` (${c.organization})` : ''} —{' '}
                          {c.email}
                        </option>
                      ))}
                  </select>
                )}
                <input
                  type="email"
                  required
                  value={mailTo}
                  onChange={(e) => setMailTo(e.target.value)}
                  placeholder="Recipient (e.g. partner@firm.com)"
                  className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none"
                />
                <input
                  type="text"
                  required
                  value={mailSubject}
                  onChange={(e) => setMailSubject(e.target.value)}
                  placeholder="Subject"
                  className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none"
                />
                <textarea
                  rows={4}
                  value={mailBody}
                  onChange={(e) => setMailBody(e.target.value)}
                  placeholder="Message body..."
                  className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none resize-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-9 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {isGoogleConnected ? 'Send via Gmail' : 'Send (Sandbox)'}
                  </span>
                </button>
              </form>
            </div>
          )}

          {integrationId === 'google-drive' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                  <div className="flex-1 flex items-center gap-2 bg-[#111113] border border-[#2a2a30] rounded-lg px-3 py-1.5">
                    <Search className="w-3.5 h-3.5 text-neutral-500" />
                    <input
                      type="text"
                      value={driveQuery}
                      onChange={(e) => setDriveQuery(e.target.value)}
                      placeholder="Search Drive files..."
                      className="w-full bg-transparent text-xs text-white placeholder:text-neutral-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void fetchDriveFiles()}
                    className="h-8 px-3 rounded-lg bg-[#24242a] hover:bg-[#2f2f37] text-xs text-white flex items-center gap-1.5"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`}
                    />
                    <span>List Files</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleLaunchGooglePicker('all')}
                    className="h-8 px-3 rounded-lg bg-[#1d2b44] hover:bg-[#253758] border border-[#344d7a] text-xs text-[#9dc1ff] font-medium flex items-center gap-1.5"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Google Picker</span>
                  </button>
                </div>

                <form
                  onSubmit={requestCreateDriveFolder}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={newDriveFolder}
                    onChange={(e) => setNewDriveFolder(e.target.value)}
                    placeholder="New folder name..."
                    className="bg-[#111113] border border-[#2a2a30] rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-neutral-500 focus:outline-none w-44"
                  />
                  <button
                    type="submit"
                    className="h-8 px-3 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Folder</span>
                  </button>
                </form>
              </div>

              <div className="border border-[#26262c] rounded-xl divide-y divide-[#212126] overflow-hidden">
                {driveRows.map((file) => (
                  <div
                    key={file.id}
                    className="px-4 py-3 bg-[#121215] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">
                        {file.name}
                      </p>
                      <p className="text-[11px] text-neutral-500 truncate">
                        {file.mimeType.split('.').pop()} · {file.modifiedTime}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onInsertToChat(
                            `Google Drive: ${file.name}`,
                            `Attached Drive file (${file.mimeType.split('.').pop()})`,
                            file.webViewLink || file.id
                          )
                        }
                        className="px-2.5 py-1 rounded-md bg-[#1e1e24] hover:bg-[#2a2a33] border border-[#30303a] text-[11px] text-neutral-200 transition-colors"
                      >
                        Send to Chat
                      </button>
                      {file.webViewLink && (
                        <a
                          href={file.webViewLink}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-[#5b8cff] hover:underline flex items-center gap-1"
                        >
                          <span>Open</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {integrationId === 'google-sheets' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={sheetId}
                  onChange={(e) => setSheetId(e.target.value)}
                  placeholder="Optional Google Spreadsheet ID (or use Google Picker)"
                  className="flex-1 min-w-[220px] bg-[#111113] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs font-mono text-white placeholder:text-neutral-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleLaunchGooglePicker('sheets')}
                  className="h-9 px-3.5 rounded-lg bg-[#1d2b44] hover:bg-[#253758] border border-[#344d7a] text-xs text-[#9dc1ff] font-medium flex items-center gap-1.5"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Pick Sheet</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void fetchSheetRange()}
                  className="h-9 px-3.5 rounded-lg bg-[#24242a] hover:bg-[#2f2f37] text-xs text-white flex items-center gap-1.5"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`}
                  />
                  <span>Load Sheet</span>
                </button>
              </div>

              <div className="border border-[#26262c] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-[#18181c] border-b border-[#24242a] flex items-center justify-between text-xs">
                  <span className="font-medium text-white">{sheetTitle}</span>
                  <span className="font-mono text-neutral-400">
                    Tab: {sheetTabName}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-[#202025]">
                      {sheetRows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className={
                            rIdx === 0
                              ? 'bg-[#141418] text-neutral-300 font-medium'
                              : 'bg-[#111113] text-neutral-300'
                          }
                        >
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3.5 py-2 tabular-nums">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <form
                onSubmit={requestAppendSheetRow}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2"
              >
                <input
                  type="text"
                  value={rowCol1}
                  onChange={(e) => setRowCol1(e.target.value)}
                  placeholder="Entity / Client"
                  className="bg-[#111113] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                />
                <input
                  type="text"
                  value={rowCol2}
                  onChange={(e) => setRowCol2(e.target.value)}
                  placeholder="Filing / Task"
                  className="bg-[#111113] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                />
                <input
                  type="text"
                  value={rowCol3}
                  onChange={(e) => setRowCol3(e.target.value)}
                  placeholder="Period / Amount"
                  className="bg-[#111113] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-9 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium"
                >
                  Append Row
                </button>
              </form>
            </div>
          )}

          {integrationId === 'google-docs' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={docId}
                  onChange={(e) => setDocId(e.target.value)}
                  placeholder="Optional Google Document ID (or use Google Picker)"
                  className="flex-1 min-w-[220px] bg-[#111113] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs font-mono text-white placeholder:text-neutral-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleLaunchGooglePicker('docs')}
                  className="h-9 px-3.5 rounded-lg bg-[#1d2b44] hover:bg-[#253758] border border-[#344d7a] text-xs text-[#9dc1ff] font-medium flex items-center gap-1.5"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Pick Doc</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void fetchGoogleDoc()}
                  className="h-9 px-3.5 rounded-lg bg-[#24242a] hover:bg-[#2f2f37] text-xs text-white flex items-center gap-1.5"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`}
                  />
                  <span>Load Doc</span>
                </button>
              </div>

              <div className="bg-[#111113] border border-[#26262c] rounded-xl p-4 space-y-2">
                <p className="text-xs font-semibold text-white">{docTitle}</p>
                <pre className="text-xs text-neutral-300 whitespace-pre-wrap leading-relaxed font-sans">
                  {docBodyText}
                </pre>
              </div>

              <form onSubmit={requestAppendDocText} className="flex gap-2">
                <input
                  type="text"
                  value={docAppendText}
                  onChange={(e) => setDocAppendText(e.target.value)}
                  placeholder="Append paragraph to document..."
                  className="flex-1 bg-[#111113] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-9 px-4 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium shrink-0"
                >
                  Append Text
                </button>
              </form>
            </div>
          )}

          {integrationId === 'google-calendar' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white">
                    Upcoming Schedule
                  </h3>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void fetchCalendarEvents()}
                    className="h-8 px-3 rounded-lg bg-[#24242a] hover:bg-[#2f2f37] text-xs text-white flex items-center gap-1.5"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`}
                    />
                    <span>Sync Events</span>
                  </button>
                </div>

                <div className="border border-[#26262c] rounded-xl divide-y divide-[#212126] overflow-hidden">
                  {calendarEvents.map((ev) => (
                    <div key={ev.id} className="p-3.5 bg-[#121215] space-y-1">
                      <p className="text-xs font-medium text-white">
                        {ev.summary}
                      </p>
                      <p className="text-[11px] text-neutral-400 tabular-nums">
                        {ev.start}
                        {ev.location ? ` · ${ev.location}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={requestCreateEvent}
                className="bg-[#121215] border border-[#26262c] rounded-xl p-4 space-y-3 h-fit"
              >
                <h3 className="text-xs font-semibold text-white">
                  Schedule Event
                </h3>
                <input
                  type="text"
                  required
                  value={eventSummary}
                  onChange={(e) => setEventSummary(e.target.value)}
                  placeholder="Event title (e.g. RJSC Filing Sign-off)"
                  className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                />
                <input
                  type="datetime-local"
                  value={eventStart}
                  onChange={(e) => setEventStart(e.target.value)}
                  className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-9 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium"
                >
                  {isGoogleConnected
                    ? 'Create Google Calendar Event'
                    : 'Add Event (Sandbox)'}
                </button>
              </form>
            </div>
          )}

          {integrationId === 'telegram' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-4">
                <form
                  onSubmit={handleSaveTgConfig}
                  className="bg-[#121215] border border-[#26262c] rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-white">
                      Telegram Connection
                    </h3>
                    <div className="flex items-center gap-1 bg-[#1b1b20] border border-[#2b2b34] rounded-lg p-0.5">
                      <button
                        type="button"
                        onClick={() => setTgMode('bot-api')}
                        className={`px-2 py-1 rounded-md text-[11px] transition-colors ${
                          tgMode === 'bot-api'
                            ? 'bg-[#2a2a32] text-white font-medium'
                            : 'text-neutral-400 hover:text-neutral-200'
                        }`}
                      >
                        Bot API
                      </button>
                      <button
                        type="button"
                        onClick={() => setTgMode('webhook')}
                        className={`px-2 py-1 rounded-md text-[11px] transition-colors ${
                          tgMode === 'webhook'
                            ? 'bg-[#2a2a32] text-white font-medium'
                            : 'text-neutral-400 hover:text-neutral-200'
                        }`}
                      >
                        Webhook
                      </button>
                    </div>
                  </div>

                  {tgMode === 'bot-api' ? (
                    <>
                      <div>
                        <label className="block text-[11px] text-neutral-400 mb-1">
                          Bot Token (session memory-only, or set TELEGRAM_BOT_TOKEN in .env)
                        </label>
                        <input
                          type="password"
                          value={telegramSessionToken}
                          onChange={(e) =>
                            onChangeTelegramSessionToken(e.target.value)
                          }
                          placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ"
                          className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs font-mono text-white placeholder:text-neutral-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-neutral-400 mb-1">
                          Target Chat ID or @channel
                        </label>
                        <input
                          type="text"
                          value={tgChatLabel}
                          onChange={(e) => setTgChatLabel(e.target.value)}
                          placeholder="-1001234567890 or @mychannel"
                          className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <label className="block text-[11px] text-neutral-400 mb-1">
                          HTTPS Webhook / Relay URL (optional)
                        </label>
                        <input
                          type="url"
                          value={tgWebhook}
                          onChange={(e) => setTgWebhook(e.target.value)}
                          placeholder="https://hooks.example.com/telegram-relay"
                          className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs font-mono text-white placeholder:text-neutral-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-neutral-400 mb-1">
                          Channel / Chat Label
                        </label>
                        <input
                          type="text"
                          value={tgChatLabel}
                          onChange={(e) => setTgChatLabel(e.target.value)}
                          placeholder="#avenquis-ops"
                          className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-[11px] text-neutral-400 mb-1">
                      Master Google Sheet URL (optional, for Daily Report link)
                    </label>
                    <input
                      type="url"
                      value={tgMasterSheetUrl}
                      onChange={(e) => setTgMasterSheetUrl(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="h-8 px-3.5 rounded-lg bg-[#24242b] hover:bg-[#2e2e36] border border-[#34343d] text-xs text-white font-medium"
                  >
                    Save Telegram Settings
                  </button>
                </form>

                <div className="border border-[#26262c] rounded-xl divide-y divide-[#202025] overflow-hidden">
                  {tgLogs.map((log) => (
                    <div key={log.id} className="px-3.5 py-2.5 bg-[#121215]">
                      <div className="flex items-center justify-between text-[11px] text-neutral-500">
                        <span>{log.mode}</span>
                        <span className="tabular-nums">{log.time}</span>
                      </div>
                      <p className="text-xs text-neutral-200 mt-0.5">
                        {log.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={(e) => void handleSendTelegram(e)}
                className="bg-[#121215] border border-[#26262c] rounded-xl p-4 space-y-3 h-fit"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-white">
                    Send Telegram Update
                  </h3>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAiAutoDraft('telegram')}
                    className="px-2.5 py-1 rounded-md bg-[#1f2436] hover:bg-[#293047] border border-[#323a56] text-[11px] text-[#9ec0ff] flex items-center gap-1 transition-colors"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>AI Auto-Draft</span>
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={tgMessage}
                  onChange={(e) => setTgMessage(e.target.value)}
                  className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white focus:outline-none resize-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setTgMessage(
                        'Reminder: Mushak 9.1 VAT Return due Dec 15 · Net Payable BDT 163,100.'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#1d1d22] hover:bg-[#26262c] text-[11px] text-neutral-300"
                  >
                    VAT Reminder
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTgMessage(
                        'RJSC Form VI draft ready for signature — Bangladesh Film Club Limited.'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#1d1d22] hover:bg-[#26262c] text-[11px] text-neutral-300"
                  >
                    RJSC Alert
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-9 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {tgMode === 'bot-api'
                      ? 'Send via Telegram Bot'
                      : tgWebhook.trim()
                      ? 'Send via Webhook'
                      : 'Send (Sandbox)'}
                  </span>
                </button>
              </form>
            </div>
          )}

          {integrationId === 'google-contacts' && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
              <div className="lg:col-span-3 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-[180px] flex items-center gap-2 bg-[#121215] border border-[#2a2a31] rounded-lg px-3 py-1.5">
                    <Search className="w-3.5 h-3.5 text-neutral-500" />
                    <input
                      type="text"
                      value={contactQuery}
                      onChange={(e) => setContactQuery(e.target.value)}
                      placeholder="Filter client contacts by name, email, or phone..."
                      className="w-full bg-transparent text-xs text-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBulkImport((v) => !v)}
                    className={`h-8 px-3 rounded-lg border text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                      showBulkImport
                        ? 'bg-[#2a2a34] border-[#424252] text-white'
                        : 'bg-[#1c1c22] hover:bg-[#25252d] border-[#2e2e38] text-neutral-200'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Bulk Paste</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void fetchContacts()}
                    className="h-8 px-3 rounded-lg bg-[#24242b] hover:bg-[#2e2e36] text-xs text-white flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`}
                    />
                    <span>Sync Google</span>
                  </button>
                </div>

                {showBulkImport && (
                  <div className="bg-[#121215] border border-[#2b2b34] rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-white">
                        Paste Multiple Clients (Name, Gmail, Phone — one per line)
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowBulkImport(false)}
                        className="text-[11px] text-neutral-400 hover:text-white"
                      >
                        Close
                      </button>
                    </div>
                    <textarea
                      rows={4}
                      value={bulkClientsText}
                      onChange={(e) => setBulkClientsText(e.target.value)}
                      placeholder={`Rahim Uddin, rahim@gmail.com, +8801711223344\nKarim Traders, karim.accounts@gmail.com, +8801812334455`}
                      className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:outline-none resize-y"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleBulkImportContacts}
                        className="h-8 px-3.5 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium"
                      >
                        Import Client List
                      </button>
                    </div>
                  </div>
                )}

                <div className="border border-[#26262c] rounded-xl divide-y divide-[#202025] overflow-hidden">
                  {filteredContacts.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-neutral-500 bg-[#121215]">
                      No saved clients match your filter. Add one on the right or use Bulk Paste.
                    </div>
                  ) : (
                    filteredContacts.map((contact) => (
                      <div
                        key={contact.id}
                        className="px-3.5 py-2.5 bg-[#121215] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">
                            {contact.name}
                          </p>
                          <p className="text-[11px] text-neutral-400 truncate mt-0.5">
                            {[contact.organization, contact.phone, contact.email]
                              .filter(Boolean)
                              .join(' · ') || 'No phone or email yet'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {contact.email && (
                            <button
                              type="button"
                              title={`Email ${contact.email}`}
                              onClick={() => {
                                clearFeedback();
                                setMailTo(contact.email);
                                onSelectIntegration('gmail');
                              }}
                              className="w-7 h-7 rounded-md bg-[#1e1e24] hover:bg-[#2a2a32] border border-[#30303a] text-neutral-200 flex items-center justify-center transition-colors"
                            >
                              <Mail className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {contact.phone && (
                            <button
                              type="button"
                              title={`WhatsApp ${contact.phone}`}
                              onClick={() => {
                                clearFeedback();
                                setWaRecipientPhone(contact.phone);
                                onSelectIntegration('whatsapp');
                              }}
                              className="w-7 h-7 rounded-md bg-[#1e1e24] hover:bg-[#2a2a32] border border-[#30303a] text-[#25D366] flex items-center justify-center transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleSyncContactToAudit(contact)}
                            className="px-2.5 py-1 rounded-md bg-[#1e1e24] hover:bg-[#2a2a32] border border-[#30303a] text-[11px] text-neutral-200 whitespace-nowrap transition-colors"
                          >
                            Sync to Audit
                          </button>
                          <button
                            type="button"
                            title="Delete client"
                            aria-label={`Delete ${contact.name}`}
                            onClick={() => handleDeleteClient(contact)}
                            className="w-7 h-7 rounded-md bg-[#1e1e24] hover:bg-red-500/20 border border-[#30303a] text-neutral-400 hover:text-red-300 flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form
                onSubmit={requestCreateContact}
                className="lg:col-span-2 bg-[#121215] border border-[#26262c] rounded-xl p-4 space-y-3 h-fit"
              >
                <div>
                  <h3 className="text-xs font-semibold text-white">
                    Add Client (Gmail & Phone)
                  </h3>
                  <p className="text-[11px] text-neutral-400 mt-0.5">
                    Saved clients work across AI Chat, Gmail & WhatsApp automatically.
                  </p>
                </div>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Client name (e.g. Tariqul Islam)"
                  className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                />
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="Client Gmail / Email (e.g. client@gmail.com)"
                  className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                />
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Phone / WhatsApp (e.g. +8801711002233)"
                  className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                />
                <input
                  type="text"
                  value={contactOrg}
                  onChange={(e) => setContactOrg(e.target.value)}
                  placeholder="Company / Entity (optional)"
                  className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-9 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save Client Contact</span>
                </button>
              </form>
            </div>
          )}

          {integrationId === 'whatsapp' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-4">
                <form
                  onSubmit={handleSaveWaConfig}
                  className="bg-[#121215] border border-[#26262c] rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-white">
                      WhatsApp Connection
                    </h3>
                    <div className="flex items-center gap-1 bg-[#1b1b20] border border-[#2b2b34] rounded-lg p-0.5">
                      <button
                        type="button"
                        onClick={() => setWaMode('webhook')}
                        className={`px-2 py-1 rounded-md text-[11px] transition-colors ${
                          waMode === 'webhook'
                            ? 'bg-[#2a2a32] text-white font-medium'
                            : 'text-neutral-400 hover:text-neutral-200'
                        }`}
                      >
                        Webhook Relay
                      </button>
                      <button
                        type="button"
                        onClick={() => setWaMode('cloud-api')}
                        className={`px-2 py-1 rounded-md text-[11px] transition-colors ${
                          waMode === 'cloud-api'
                            ? 'bg-[#2a2a32] text-white font-medium'
                            : 'text-neutral-400 hover:text-neutral-200'
                        }`}
                      >
                        Cloud API
                      </button>
                    </div>
                  </div>

                  {waMode === 'webhook' ? (
                    <div>
                      <label className="block text-[11px] text-neutral-400 mb-1">
                        HTTPS Webhook / Relay URL (optional)
                      </label>
                      <input
                        type="url"
                        value={waWebhookUrl}
                        onChange={(e) => setWaWebhookUrl(e.target.value)}
                        placeholder="https://hooks.example.com/whatsapp-relay"
                        className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs font-mono text-white placeholder:text-neutral-600 focus:outline-none"
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-[11px] text-neutral-400 mb-1">
                          Meta Phone Number ID
                        </label>
                        <input
                          type="text"
                          value={waPhoneNumberId}
                          onChange={(e) => setWaPhoneNumberId(e.target.value)}
                          placeholder="e.g. 104829103847291"
                          className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs font-mono text-white placeholder:text-neutral-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-neutral-400 mb-1">
                          Session Access Token (memory-only, never saved)
                        </label>
                        <input
                          type="password"
                          value={whatsappSessionToken}
                          onChange={(e) =>
                            onChangeWhatsappSessionToken(e.target.value)
                          }
                          placeholder="Paste session WhatsApp Cloud API token (optional)"
                          className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs font-mono text-white placeholder:text-neutral-600 focus:outline-none"
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-[11px] text-neutral-400 mb-1">
                      Recipient WhatsApp Phone
                    </label>
                    {clients.some((c) => c.phone.trim()) && (
                      <select
                        aria-label="Pick saved client phone"
                        value=""
                        onChange={(e) => {
                          if (e.target.value) setWaRecipientPhone(e.target.value);
                        }}
                        className="w-full mb-2 bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-neutral-300 focus:outline-none"
                      >
                        <option value="">Pick saved client phone...</option>
                        {clients
                          .filter((c) => c.phone.trim())
                          .map((c) => (
                            <option key={c.id} value={c.phone}>
                              {c.name}
                              {c.organization ? ` (${c.organization})` : ''} —{' '}
                              {c.phone}
                            </option>
                          ))}
                      </select>
                    )}
                    <input
                      type="tel"
                      value={waRecipientPhone}
                      onChange={(e) => setWaRecipientPhone(e.target.value)}
                      placeholder="+8801711002233"
                      className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="h-8 px-3.5 rounded-lg bg-[#24242b] hover:bg-[#2e2e36] border border-[#34343d] text-xs text-white font-medium"
                  >
                    Save WhatsApp Settings
                  </button>
                </form>

                <div className="rounded-xl bg-[#121215] border border-[#26262c] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-white">
                      {isDesktopRuntime
                        ? 'Desktop Built-in WhatsApp Web'
                        : 'Built-in Browser & Desktop Runner'}
                    </span>
                    <span className="text-[11px] text-neutral-400">
                      {isDesktopRuntime ? 'Chromium Active' : 'Web Preview'}
                    </span>
                  </div>
                  {!isDesktopRuntime && (
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      Telegram sends directly via Bot API. In web preview, WhatsApp opens a pre-filled 1-click WhatsApp Web link unless Meta Cloud API, Webhook Relay, or the Windows Desktop app is active.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenBuiltInBrowser?.('https://web.whatsapp.com');
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#222229] hover:bg-[#2c2c35] border border-[#32323d] text-xs text-neutral-100 flex items-center gap-1.5 transition-colors"
                    >
                      <Globe className="w-3.5 h-3.5 text-[#25D366]" />
                      <span>Open WhatsApp Web in Browser</span>
                    </button>
                    {isDesktopRuntime && (
                      <button
                        type="button"
                        onClick={() => {
                          void getDesktopBridge()?.openEnvFolder();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#1d1d22] hover:bg-[#26262d] border border-[#2f2f39] text-xs text-neutral-200 flex items-center gap-1.5 transition-colors"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Open Local Secrets (.env)</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="border border-[#26262c] rounded-xl divide-y divide-[#202025] overflow-hidden">
                  {waLogs.map((log) => (
                    <div key={log.id} className="px-3.5 py-2.5 bg-[#121215]">
                      <div className="flex items-center justify-between text-[11px] text-neutral-500">
                        <span>{log.mode}</span>
                        <span className="tabular-nums">{log.time}</span>
                      </div>
                      <p className="text-xs text-neutral-200 mt-0.5">
                        {log.text}
                      </p>
                      {log.linkUrl && (
                        <a
                          href={log.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[#25D366] hover:underline mt-1"
                        >
                          <span>Open & Send in WhatsApp Web</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={(e) => void handleSendWhatsApp(e)}
                className="bg-[#121215] border border-[#26262c] rounded-xl p-4 space-y-3 h-fit"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-white">
                    Send Client Follow-up / VAT Reminder
                  </h3>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAiAutoDraft('whatsapp')}
                    className="px-2.5 py-1 rounded-md bg-[#1f2436] hover:bg-[#293047] border border-[#323a56] text-[11px] text-[#9ec0ff] flex items-center gap-1 transition-colors shrink-0"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>AI Auto-Draft</span>
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white focus:outline-none resize-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setWaMessage(
                        'Follow-up: Kindly share signed bank confirmations and fixed asset invoices for the FY26 External Audit.'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#1d1d22] hover:bg-[#26262c] text-[11px] text-neutral-300"
                  >
                    Document Follow-up
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setWaMessage(
                        'VAT Deadline Reminder: Mushak 9.1 filing & A-Challan deposit due Dec 15 (Net Payable BDT 163,100).'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#1d1d22] hover:bg-[#26262c] text-[11px] text-neutral-300"
                  >
                    VAT Reminder
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-9 rounded-lg bg-[#25D366] hover:bg-[#20bd5a] text-[#0c1a10] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {(waMode === 'webhook' && waWebhookUrl.trim()) ||
                    (waMode === 'cloud-api' && waPhoneNumberId.trim())
                      ? waMode === 'cloud-api'
                        ? 'Send via WhatsApp Cloud API'
                        : 'Send via Webhook'
                      : isDesktopRuntime
                      ? 'Send via Built-in WhatsApp'
                      : 'Prepare WhatsApp Web Send'}
                  </span>
                </button>
                {waQuickSendLink && (
                  <a
                    href={waQuickSendLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-9 rounded-lg bg-[#16291e] hover:bg-[#1b3526] border border-[#25D366]/50 text-[#6df29c] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Open & Send in WhatsApp Web</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </form>
            </div>
          )}

          {integrationId === 'custom-webhook' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <form
                onSubmit={(e) => void handleSendCustomWebhook(e)}
                className="bg-[#121215] border border-[#26262c] rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-white">
                    Portal / Tracker Request
                  </h3>
                  <button
                    type="button"
                    onClick={handleSaveCustomWebhook}
                    className="px-2.5 py-1 rounded-md bg-[#222229] hover:bg-[#2c2c35] text-[11px] text-neutral-200"
                  >
                    Save Config
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    Connection Label
                  </label>
                  <input
                    type="text"
                    value={cwLabel}
                    onChange={(e) => setCwLabel(e.target.value)}
                    placeholder="Firm Portal Sync"
                    className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </div>

                <div className="flex gap-2">
                  <select
                    value={cwMethod}
                    onChange={(e) =>
                      setCwMethod(
                        e.target.value as 'GET' | 'POST' | 'PUT' | 'PATCH'
                      )
                    }
                    className="bg-[#19191d] border border-[#2c2c34] rounded-lg px-2.5 py-2 text-xs font-mono text-white focus:outline-none"
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="PATCH">PATCH</option>
                  </select>
                  <input
                    type="url"
                    value={cwEndpointUrl}
                    onChange={(e) => setCwEndpointUrl(e.target.value)}
                    placeholder="https://portal.example.com/api/audit-tracker"
                    className="flex-1 min-w-0 bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs font-mono text-white placeholder:text-neutral-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    Session Bearer / Authorization Header (memory-only)
                  </label>
                  <input
                    type="password"
                    value={cwSessionAuth}
                    onChange={(e) => setCwSessionAuth(e.target.value)}
                    placeholder="Optional Bearer token for this session"
                    className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs font-mono text-white placeholder:text-neutral-600 focus:outline-none"
                  />
                </div>

                {cwMethod !== 'GET' && (
                  <div>
                    <label className="block text-[11px] text-neutral-400 mb-1">
                      JSON Payload
                    </label>
                    <textarea
                      rows={5}
                      value={cwPayload}
                      onChange={(e) => setCwPayload(e.target.value)}
                      className="w-full bg-[#19191d] border border-[#2c2c34] rounded-lg px-3 py-2 text-xs font-mono text-neutral-200 focus:outline-none resize-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-9 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {cwEndpointUrl.trim()
                      ? `Send ${cwMethod} Request`
                      : `Run ${cwMethod} (Sandbox)`}
                  </span>
                </button>
              </form>

              <div className="bg-[#121215] border border-[#26262c] rounded-xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white">
                    Response Inspector
                  </h3>
                  {cwResponse && (
                    <span className="text-[11px] font-mono text-emerald-400 tabular-nums">
                      {cwResponse.mode} · HTTP {cwResponse.status} ·{' '}
                      {cwResponse.durationMs}ms
                    </span>
                  )}
                </div>
                <pre className="flex-1 min-h-[220px] max-h-[340px] overflow-auto bg-[#0d0d0f] border border-[#222229] rounded-lg p-3 text-[11px] font-mono text-neutral-200 whitespace-pre-wrap break-words">
                  {cwResponse
                    ? cwResponse.body
                    : '// Click Send Request to test your HTTPS portal endpoint or inspect a Sandbox payload.'}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Explicit User Confirmation Dialog for Live Google Workspace Mutations */}
        {pendingConfirm && (
          <div
            role="alertdialog"
            aria-modal="true"
            className="fixed inset-0 bg-black/75 z-[60] flex items-center justify-center p-4"
          >
            <div className="w-full max-w-sm bg-[#1a1a1e] border border-[#32323a] rounded-xl p-5 shadow-2xl space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-white">
                  {pendingConfirm.title}
                </h3>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  {pendingConfirm.description}
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs text-neutral-300 hover:bg-[#26262c]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const action = pendingConfirm.onConfirm;
                    setPendingConfirm(null);
                    void action();
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium"
                >
                  {pendingConfirm.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
