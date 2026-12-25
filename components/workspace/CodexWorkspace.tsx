'use client';

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useSyncExternalStore,
} from 'react';
import type { User } from 'firebase/auth';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  ApprovalMode,
  ChatMessage,
  ClientContact,
  ContextSource,
  CustomWebhookConfig,
  IntegrationId,
  LaunchpadToolId,
  MODEL_OPTIONS,
  ModelOption,
  NavItemId,
  SCHEDULED_TASK_CARDS,
  SidebarEntry,
  SplitTab,
  TelegramConfig,
  WhatsAppConfig,
  WORKSTATION_CARDS,
  WORKSPACE_PROJECTS,
  WorkspaceCardItem,
  WorkspaceProject,
} from '@/lib/workspace-data';
import {
  safeReadStorage,
  safeRemoveStorage,
  safeWriteStorage,
} from '@/lib/storage';
import {
  signInWithGoogleWorkspace,
  signOutGoogleWorkspace,
  subscribeGoogleAuth,
} from '@/lib/google-auth';
import {
  buildWhatsAppQuickLink,
  getDesktopBridge,
  parseWhatsAppChatCommand,
} from '@/lib/desktop-bridge';
import { formatTelegramDailyReportHtml } from '@/lib/daily-report-xlsx';
import { WorkspaceErrorBoundary } from './WorkspaceErrorBoundary';
import TopMenuBar from './TopMenuBar';
import LeftSidebar from './LeftSidebar';
import CenterCanvas from './CenterCanvas';
import CatalogDirectoryView from './CatalogDirectoryView';
import CardDetailView from './CardDetailView';
import RightSplitPanel from './RightSplitPanel';
import IntegrationModal from './IntegrationModal';
import IntegrationsView from './IntegrationsView';
import ScheduledTasksView from './ScheduledTasksView';
import AutomationView from './AutomationView';
import type {
  AutomationConfig,
  AutomationStatusSnapshot,
} from '@/lib/automation-types';

const STORAGE_KEY = 'avenquis_workspace_state_v1';

interface PersistedWorkspaceState {
  messages: ChatMessage[];
  scheduledCards: WorkspaceCardItem[];
  workstationCards: WorkspaceCardItem[];
  clients: ClientContact[];
  telegramConfig: TelegramConfig;
  whatsappConfig: WhatsAppConfig;
  customWebhookConfig: CustomWebhookConfig;
}

const DEFAULT_CLIENT_CONTACTS: ClientContact[] = [
  {
    id: 'client-1',
    name: 'Tariqul Islam (BFCL)',
    organization: 'Bangladesh Film Club Limited',
    email: 'secretary@bfcl.example',
    phone: '+8801711002233',
  },
  {
    id: 'client-2',
    name: 'Nusrat Jahan (CRC)',
    organization: 'Capital Recreation Club',
    email: 'accounts@crc-dhaka.example',
    phone: '+8801819445566',
  },
  {
    id: 'client-3',
    name: 'Mahmudul Hasan',
    organization: 'Dhaka Logistics Hub Ltd',
    email: 'finance@dhakalogistics.example',
    phone: '+8801911778899',
  },
];

const DEFAULT_TELEGRAM_CONFIG: TelegramConfig = {
  mode: 'bot-api',
  webhookUrl: '',
  chatLabel: '#avenquis-ops',
};

const DEFAULT_WHATSAPP_CONFIG: WhatsAppConfig = {
  mode: 'webhook',
  webhookUrl: '',
  phoneNumberId: '',
  recipientPhone: '+8801711002233',
};

const DEFAULT_CUSTOM_WEBHOOK_CONFIG: CustomWebhookConfig = {
  label: 'Firm Portal Sync',
  endpointUrl: '',
  method: 'POST',
  samplePayload: JSON.stringify(
    {
      client: 'Bangladesh Film Club Limited',
      module: 'RJSC Form VI',
      status: 'Ready for Filing',
    },
    null,
    2
  ),
};

const DEFAULT_PERSISTED_STATE: PersistedWorkspaceState = {
  messages: [],
  scheduledCards: SCHEDULED_TASK_CARDS,
  workstationCards: WORKSTATION_CARDS,
  clients: DEFAULT_CLIENT_CONTACTS,
  telegramConfig: DEFAULT_TELEGRAM_CONFIG,
  whatsappConfig: DEFAULT_WHATSAPP_CONFIG,
  customWebhookConfig: DEFAULT_CUSTOM_WEBHOOK_CONFIG,
};

const DEFAULT_TABS: SplitTab[] = [
  { id: 'tab-new', title: 'New tab', type: 'new-tab' },
];

let cachedSnapshot: PersistedWorkspaceState | null = null;
const storeListeners = new Set<() => void>();

function validatePersistedState(
  raw: Partial<PersistedWorkspaceState> | null
): PersistedWorkspaceState {
  if (!raw || typeof raw !== 'object') return DEFAULT_PERSISTED_STATE;
  const rawWa = raw.whatsappConfig as Partial<WhatsAppConfig> | undefined;
  const rawCw = raw.customWebhookConfig as
    | Partial<CustomWebhookConfig>
    | undefined;
  const validMethod =
    rawCw?.method === 'GET' ||
    rawCw?.method === 'POST' ||
    rawCw?.method === 'PUT' ||
    rawCw?.method === 'PATCH'
      ? rawCw.method
      : DEFAULT_CUSTOM_WEBHOOK_CONFIG.method;

  return {
    messages: Array.isArray(raw.messages)
      ? raw.messages
      : DEFAULT_PERSISTED_STATE.messages,
    scheduledCards: Array.isArray(raw.scheduledCards)
      ? raw.scheduledCards
      : DEFAULT_PERSISTED_STATE.scheduledCards,
    workstationCards:
      Array.isArray(raw.workstationCards) && raw.workstationCards.length > 0
        ? raw.workstationCards
        : DEFAULT_PERSISTED_STATE.workstationCards,
    clients: Array.isArray(raw.clients)
      ? raw.clients.filter(
          (c): c is ClientContact =>
            Boolean(c && typeof c === 'object' && typeof c.name === 'string')
        )
      : DEFAULT_PERSISTED_STATE.clients,
    telegramConfig:
      raw.telegramConfig && typeof raw.telegramConfig === 'object'
        ? {
            mode:
              raw.telegramConfig.mode === 'webhook' ? 'webhook' : 'bot-api',
            webhookUrl:
              typeof raw.telegramConfig.webhookUrl === 'string'
                ? raw.telegramConfig.webhookUrl
                : '',
            chatLabel:
              typeof raw.telegramConfig.chatLabel === 'string'
                ? raw.telegramConfig.chatLabel
                : '#avenquis-ops',
            masterSheetUrl:
              typeof raw.telegramConfig.masterSheetUrl === 'string'
                ? raw.telegramConfig.masterSheetUrl
                : '',
          }
        : DEFAULT_TELEGRAM_CONFIG,
    whatsappConfig:
      rawWa && typeof rawWa === 'object'
        ? {
            mode: rawWa.mode === 'cloud-api' ? 'cloud-api' : 'webhook',
            webhookUrl:
              typeof rawWa.webhookUrl === 'string' ? rawWa.webhookUrl : '',
            phoneNumberId:
              typeof rawWa.phoneNumberId === 'string'
                ? rawWa.phoneNumberId
                : '',
            recipientPhone:
              typeof rawWa.recipientPhone === 'string'
                ? rawWa.recipientPhone
                : DEFAULT_WHATSAPP_CONFIG.recipientPhone,
          }
        : DEFAULT_WHATSAPP_CONFIG,
    customWebhookConfig:
      rawCw && typeof rawCw === 'object'
        ? {
            label:
              typeof rawCw.label === 'string' && rawCw.label.trim()
                ? rawCw.label
                : DEFAULT_CUSTOM_WEBHOOK_CONFIG.label,
            endpointUrl:
              typeof rawCw.endpointUrl === 'string' ? rawCw.endpointUrl : '',
            method: validMethod,
            samplePayload:
              typeof rawCw.samplePayload === 'string'
                ? rawCw.samplePayload
                : DEFAULT_CUSTOM_WEBHOOK_CONFIG.samplePayload,
          }
        : DEFAULT_CUSTOM_WEBHOOK_CONFIG,
  };
}

function getWorkspaceSnapshot(): PersistedWorkspaceState {
  if (cachedSnapshot) return cachedSnapshot;
  const raw = safeReadStorage<Partial<PersistedWorkspaceState> | null>(
    STORAGE_KEY,
    null
  );
  cachedSnapshot = validatePersistedState(raw);
  return cachedSnapshot;
}

function getServerWorkspaceSnapshot(): PersistedWorkspaceState {
  return DEFAULT_PERSISTED_STATE;
}

function subscribeWorkspaceStore(listener: () => void): () => void {
  storeListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      cachedSnapshot = null;
      listener();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    storeListeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

function updateWorkspaceStore(
  updater: (prev: PersistedWorkspaceState) => PersistedWorkspaceState
) {
  const prev = getWorkspaceSnapshot();
  const next = updater(prev);
  cachedSnapshot = next;
  safeWriteStorage<PersistedWorkspaceState>(STORAGE_KEY, next);
  storeListeners.forEach((listener) => listener());
}

function resetWorkspaceStore() {
  safeRemoveStorage(STORAGE_KEY);
  cachedSnapshot = DEFAULT_PERSISTED_STATE;
  storeListeners.forEach((listener) => listener());
}

function formatClock(): string {
  try {
    return new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return 'Now';
  }
}

export default function CodexWorkspace() {
  const isMobile = useIsMobile();
  const [sidebarOverride, setSidebarOverride] = useState<boolean | null>(null);
  const sidebarOpen = sidebarOverride ?? !isMobile;
  const setSidebarOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setSidebarOverride((prev) => {
        const current = prev ?? !isMobile;
        return typeof next === 'function' ? next(current) : next;
      });
    },
    [isMobile]
  );

  const [splitOpen, setSplitOpen] = useState(true);
  const [splitMaximized, setSplitMaximized] = useState(false);
  const [mobilePane, setMobilePane] = useState<'main' | 'tools'>('main');

  // Resizable pane dimensions (desktop)
  const DEFAULT_LEFT_WIDTH = 238;
  const DEFAULT_RIGHT_PCT = 46;
  const [leftSidebarWidth, setLeftSidebarWidth] = useState<number>(DEFAULT_LEFT_WIDTH);
  const [rightSplitPercent, setRightSplitPercent] = useState<number>(DEFAULT_RIGHT_PCT);
  const [draggingPane, setDraggingPane] = useState<'left' | 'right' | null>(null);
  const workspaceBodyRef = useRef<HTMLDivElement>(null);

  // Navigation history
  const [navHistory, setNavHistory] = useState<NavItemId[]>(['new-chat']);
  const [historyIndex, setHistoryIndex] = useState(0);
  const activeNav = navHistory[historyIndex] ?? 'new-chat';

  // Persisted Workspace State
  const store = useSyncExternalStore(
    subscribeWorkspaceStore,
    getWorkspaceSnapshot,
    getServerWorkspaceSnapshot
  );
  const {
    messages,
    scheduledCards,
    workstationCards,
    clients,
    telegramConfig,
    whatsappConfig,
    customWebhookConfig,
  } = store;

  const setMessages = useCallback(
    (updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => {
      updateWorkspaceStore((prev) => ({
        ...prev,
        messages:
          typeof updater === 'function' ? updater(prev.messages) : updater,
      }));
    },
    []
  );

  const setScheduledCards = useCallback(
    (updater: (prev: WorkspaceCardItem[]) => WorkspaceCardItem[]) => {
      updateWorkspaceStore((prev) => ({
        ...prev,
        scheduledCards: updater(prev.scheduledCards),
      }));
    },
    []
  );

  const setWorkstationCards = useCallback(
    (updater: (prev: WorkspaceCardItem[]) => WorkspaceCardItem[]) => {
      updateWorkspaceStore((prev) => ({
        ...prev,
        workstationCards: updater(prev.workstationCards),
      }));
    },
    []
  );

  const setClients = useCallback(
    (updater: ClientContact[] | ((prev: ClientContact[]) => ClientContact[])) => {
      updateWorkspaceStore((prev) => ({
        ...prev,
        clients:
          typeof updater === 'function' ? updater(prev.clients) : updater,
      }));
    },
    []
  );

  const setTelegramConfig = useCallback((cfg: TelegramConfig) => {
    updateWorkspaceStore((prev) => ({
      ...prev,
      telegramConfig: cfg,
    }));
  }, []);

  const setWhatsAppConfig = useCallback((cfg: WhatsAppConfig) => {
    updateWorkspaceStore((prev) => ({
      ...prev,
      whatsappConfig: cfg,
    }));
  }, []);

  const setCustomWebhookConfig = useCallback((cfg: CustomWebhookConfig) => {
    updateWorkspaceStore((prev) => ({
      ...prev,
      customWebhookConfig: cfg,
    }));
  }, []);

  // Ephemeral UI State
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [contextSource, setContextSource] = useState<ContextSource>('computer');
  const [selectedProject, setSelectedProject] =
    useState<WorkspaceProject | null>(WORKSPACE_PROJECTS[0]);
  const [approvalMode, setApprovalMode] =
    useState<ApprovalMode>('Approve for me');
  const [selectedModel, setSelectedModel] = useState<ModelOption>(
    MODEL_OPTIONS[0]
  );

  // Split Tabs
  const [tabs, setTabs] = useState<SplitTab[]>(DEFAULT_TABS);
  const [activeTabId, setActiveTabId] = useState<string>('tab-new');

  // Integrations Modal + In-Memory Google OAuth & Session Tokens
  const [activeIntegration, setActiveIntegration] =
    useState<IntegrationId | null>(null);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(
    null
  );
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [telegramSessionToken, setTelegramSessionToken] = useState('');
  const [whatsappSessionToken, setWhatsappSessionToken] = useState('');
  const [isAgentThinking, setIsAgentThinking] = useState(false);
  const [regeneratingMessageId, setRegeneratingMessageId] = useState<
    string | null
  >(null);
  const [quotedDraft, setQuotedDraft] = useState<{
    id: number;
    text: string;
  } | null>(null);

  // Rule-based 15m Lock Automation state
  const [automationSnapshot, setAutomationSnapshot] =
    useState<AutomationStatusSnapshot | null>(null);
  const [automationLoading, setAutomationLoading] = useState(true);
  const [automationActionPending, setAutomationActionPending] = useState(false);
  const [automationError, setAutomationError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeGoogleAuth((user, token) => {
      setGoogleUser(user);
      setGoogleAccessToken(token);
    });
  }, []);

  const callAutomationApi = useCallback(
    async (payload: Record<string, unknown>) => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (whatsappSessionToken.trim()) {
        headers['X-WhatsApp-Token'] = whatsappSessionToken.trim();
      }
      const res = await fetch('/api/automation', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...payload,
          googleAccessToken,
          whatsappRuntime: {
            mode: whatsappConfig.mode,
            webhookUrl: whatsappConfig.webhookUrl,
            phoneNumberId: whatsappConfig.phoneNumberId,
          },
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        skippedOverlap?: boolean;
        snapshot?: AutomationStatusSnapshot;
      };
      if (data.snapshot) {
        setAutomationSnapshot(data.snapshot);
      }
      if (!res.ok && !data.skippedOverlap) {
        throw new Error(data.error || 'Automation request failed.');
      }
      return data;
    },
    [
      googleAccessToken,
      whatsappConfig.mode,
      whatsappConfig.phoneNumberId,
      whatsappConfig.webhookUrl,
      whatsappSessionToken,
    ]
  );

  const isAutomationLoopActive = Boolean(
    automationSnapshot?.config.schedulerEnabled
  );

  useEffect(() => {
    let cancelled = false;
    const pollAutomation = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch('/api/automation', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          snapshot?: AutomationStatusSnapshot;
        };
        if (!cancelled && data.ok && data.snapshot) {
          setAutomationSnapshot(data.snapshot);
          setAutomationLoading(false);
        }
      } catch {
        if (!cancelled) {
          setAutomationLoading(false);
        }
      }
    };

    void pollAutomation();

    if (activeNav !== 'automation' && !isAutomationLoopActive) {
      return () => {
        cancelled = true;
      };
    }

    const pollMs = activeNav === 'automation' ? 12000 : 30000;
    const interval = setInterval(() => {
      void pollAutomation();
    }, pollMs);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeNav, isAutomationLoopActive]);

  useEffect(() => {
    if (!googleAccessToken && !whatsappConfig.webhookUrl && !whatsappConfig.phoneNumberId) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        if (cancelled) return;
        await callAutomationApi({ action: 'sync-session' });
      } catch {
        // Non-blocking session credential sync
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    callAutomationApi,
    googleAccessToken,
    whatsappConfig.phoneNumberId,
    whatsappConfig.webhookUrl,
  ]);

  const handleStartAutomation = useCallback(async () => {
    setAutomationActionPending(true);
    setAutomationError(null);
    try {
      await callAutomationApi({ action: 'start' });
    } catch (err) {
      setAutomationError(
        err instanceof Error ? err.message : 'Failed to start 15m loop.'
      );
    } finally {
      setAutomationActionPending(false);
    }
  }, [callAutomationApi]);

  const handleStopAutomation = useCallback(async () => {
    setAutomationActionPending(true);
    setAutomationError(null);
    try {
      await callAutomationApi({ action: 'stop' });
    } catch (err) {
      setAutomationError(
        err instanceof Error ? err.message : 'Failed to stop 15m loop.'
      );
    } finally {
      setAutomationActionPending(false);
    }
  }, [callAutomationApi]);

  const handleRunAutomationOnce = useCallback(async () => {
    setAutomationActionPending(true);
    setAutomationError(null);
    try {
      await callAutomationApi({ action: 'run-once' });
    } catch (err) {
      setAutomationError(
        err instanceof Error ? err.message : 'Manual cycle failed.'
      );
    } finally {
      setAutomationActionPending(false);
    }
  }, [callAutomationApi]);

  const handleSaveAutomationConfig = useCallback(
    async (patch: {
      permissions?: Partial<AutomationConfig['permissions']>;
      rules?: Partial<AutomationConfig['rules']>;
    }) => {
      setAutomationActionPending(true);
      setAutomationError(null);
      try {
        await callAutomationApi({ action: 'update-config', ...patch });
      } catch (err) {
        setAutomationError(
          err instanceof Error ? err.message : 'Failed to save automation rules.'
        );
      } finally {
        setAutomationActionPending(false);
      }
    },
    [callAutomationApi]
  );

  const handleClearAutomationLogs = useCallback(async () => {
    setAutomationActionPending(true);
    setAutomationError(null);
    try {
      await callAutomationApi({ action: 'clear-logs' });
    } catch (err) {
      setAutomationError(
        err instanceof Error ? err.message : 'Failed to clear logs.'
      );
    } finally {
      setAutomationActionPending(false);
    }
  }, [callAutomationApi]);

  const handleIngestWhatsAppEvent = useCallback(
    async (whatsappEvent: {
      sender: string;
      text: string;
      attachmentName?: string;
    }) => {
      setAutomationActionPending(true);
      setAutomationError(null);
      try {
        await callAutomationApi({ action: 'ingest-whatsapp', whatsappEvent });
      } catch (err) {
        setAutomationError(
          err instanceof Error
            ? err.message
            : 'Failed to queue WhatsApp event.'
        );
      } finally {
        setAutomationActionPending(false);
      }
    },
    [callAutomationApi]
  );

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { user, accessToken } = await signInWithGoogleWorkspace();
      setGoogleUser(user);
      setGoogleAccessToken(accessToken);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signOutGoogleWorkspace();
      setGoogleUser(null);
      setGoogleAccessToken(null);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Failed to disconnect Google.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const navigateTo = useCallback(
    (nav: NavItemId) => {
      setSelectedCardId(null);
      setActiveEntryId(null);
      setSplitMaximized(false);
      setMobilePane('main');
      if (nav === 'new-chat') {
        setSplitOpen(true);
      }
      if (nav === activeNav) return;
      const next = [...navHistory.slice(0, historyIndex + 1), nav];
      setNavHistory(next);
      setHistoryIndex(next.length - 1);
    },
    [activeNav, historyIndex, navHistory]
  );

  const handleNewChat = useCallback(() => {
    setActiveEntryId(null);
    setSelectedCardId(null);
    setMessages([]);
    navigateTo('new-chat');
  }, [navigateTo, setMessages]);

  const handleSelectEntry = useCallback(
    (entry: SidebarEntry) => {
      setActiveEntryId(entry.id);
      setSelectedCardId(null);
      navigateTo('new-chat');

      if (entry.initialMessages && entry.initialMessages.length > 0) {
        setMessages(entry.initialMessages);
      } else {
        const now = formatClock();
        setMessages([
          {
            id: `entry-user-${entry.id}`,
            role: 'user',
            content: `Open workspace context for "${entry.title}"`,
            timestamp: now,
            contextLabel: entry.meta,
          },
          {
            id: `entry-asst-${entry.id}`,
            role: 'assistant',
            content: `Loaded ${entry.title} (${entry.meta}) into AVENQUIS. Ask a follow-up question or launch a tool from the split panel.`,
            timestamp: now,
            modelLabel: `${selectedModel.name} ${selectedModel.tier}`,
          },
        ]);
      }

      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setSidebarOpen(false);
      }
    },
    [navigateTo, selectedModel, setMessages, setSidebarOpen]
  );

  const handleBack = () => {
    if (selectedCardId) {
      setSelectedCardId(null);
      return;
    }
    if (historyIndex > 0) {
      const nextIndex = historyIndex - 1;
      setHistoryIndex(nextIndex);
      setActiveEntryId(null);
    }
  };

  const handleForward = () => {
    if (historyIndex < navHistory.length - 1) {
      const nextIndex = historyIndex + 1;
      setHistoryIndex(nextIndex);
      setSelectedCardId(null);
      setActiveEntryId(null);
    }
  };

  const handleResetLayout = useCallback(() => {
    resetWorkspaceStore();
    setSidebarOverride(null);
    setSplitOpen(true);
    setSplitMaximized(false);
    setLeftSidebarWidth(DEFAULT_LEFT_WIDTH);
    setRightSplitPercent(DEFAULT_RIGHT_PCT);
    setMobilePane('main');
    setActiveEntryId(null);
    setSelectedCardId(null);
    setTabs(DEFAULT_TABS);
    setActiveTabId('tab-new');
    setNavHistory(['new-chat']);
    setHistoryIndex(0);
  }, []);

  const dispatchChannelAction = useCallback(
    async (
      channel: 'email' | 'telegram' | 'whatsapp',
      to: string,
      subject: string,
      bodyText: string
    ): Promise<{
      status: 'sent' | 'manual_link' | 'failed';
      detail: string;
      linkUrl?: string;
    }> => {
      if (channel === 'email') {
        const cleanTo = to.trim();
        const cleanSub = subject.trim() || 'AVENQUIS Workspace Update';
        const cleanBody = bodyText.trim();
        const mailtoUrl = `mailto:${encodeURIComponent(cleanTo)}?subject=${encodeURIComponent(cleanSub)}&body=${encodeURIComponent(cleanBody)}`;

        if (!googleAccessToken) {
          return {
            status: 'manual_link',
            linkUrl: mailtoUrl,
            detail:
              'Gmail is not signed in yet. Connect Google in Integrations (with an approved tester email) or click Open Directly to send via your mail app.',
          };
        }
        if (!cleanTo) {
          return {
            status: 'failed',
            detail: 'Recipient email address is required.',
          };
        }

        try {
          const mime = [
            `To: ${cleanTo}`,
            `Subject: ${cleanSub}`,
            'Content-Type: text/plain; charset="UTF-8"',
            '',
            cleanBody,
          ].join('\r\n');
          const bytes = new TextEncoder().encode(mime);
          let bin = '';
          bytes.forEach((b) => {
            bin += String.fromCharCode(b);
          });
          const raw = btoa(bin)
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=+$/, '');

          const res = await fetch(
            'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${googleAccessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ raw }),
            }
          );
          if (!res.ok) {
            return {
              status: 'failed',
              linkUrl: mailtoUrl,
              detail: `Gmail API returned HTTP ${res.status}.`,
            };
          }
          return {
            status: 'sent',
            detail: `Sent automatically via Gmail (${googleUser?.email ?? 'connected account'}) to ${cleanTo}.`,
          };
        } catch (err) {
          return {
            status: 'failed',
            linkUrl: mailtoUrl,
            detail: err instanceof Error ? err.message : 'Gmail send failed.',
          };
        }
      }

      if (channel === 'telegram') {
        try {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
          };
          if (telegramSessionToken.trim()) {
            headers.Authorization = `Bearer ${telegramSessionToken.trim()}`;
          }
          const res = await fetch('/api/integrations/telegram', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              mode: telegramConfig.mode,
              webhookUrl: telegramConfig.webhookUrl,
              chatId: to.trim() || telegramConfig.chatLabel,
              message: bodyText.trim(),
            }),
          });
          const data = (await res.json()) as {
            ok?: boolean;
            detail?: string;
            error?: string;
          };
          if (!res.ok || !data.ok) {
            return {
              status: 'failed',
              detail: data.error || data.detail || 'Telegram delivery failed.',
            };
          }
          return {
            status: 'sent',
            detail:
              data.detail ||
              `Sent to Telegram (${to.trim() || telegramConfig.chatLabel}).`,
          };
        } catch (err) {
          return {
            status: 'failed',
            detail:
              err instanceof Error ? err.message : 'Telegram request failed.',
          };
        }
      }

      // WhatsApp
      const targetPhone =
        to.trim() || whatsappConfig.recipientPhone || '+8801711002233';
      const quickLink = buildWhatsAppQuickLink(targetPhone, bodyText.trim());
      const desktopBridge = getDesktopBridge();
      const hasWebhook = Boolean(whatsappConfig.webhookUrl.trim());
      const hasCloudApi =
        whatsappConfig.mode === 'cloud-api' &&
        Boolean(whatsappConfig.phoneNumberId.trim());

      if (desktopBridge) {
        const result = await desktopBridge.sendWhatsAppCommand({
          phone: targetPhone,
          message: bodyText.trim(),
        });
        if (result.ok) {
          return {
            status: 'sent',
            detail: `Sent automatically via built-in Desktop WhatsApp Web to ${targetPhone}.`,
          };
        }
        return {
          status: 'failed',
          linkUrl: quickLink,
          detail:
            result.error ||
            'Desktop WhatsApp Web send failed. Log in inside Split Panel -> Browser -> web.whatsapp.com.',
        };
      }

      if (hasWebhook || hasCloudApi) {
        try {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
          };
          if (hasCloudApi && whatsappSessionToken.trim()) {
            headers.Authorization = `Bearer ${whatsappSessionToken.trim()}`;
          }
          const res = await fetch('/api/integrations/whatsapp', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              mode: whatsappConfig.mode,
              webhookUrl: whatsappConfig.webhookUrl,
              phoneNumberId: whatsappConfig.phoneNumberId,
              recipientPhone: targetPhone,
              message: bodyText.trim(),
            }),
          });
          const data = (await res.json()) as { ok?: boolean; error?: string };
          if (res.ok && data.ok) {
            return {
              status: 'sent',
              detail: `Sent automatically via WhatsApp API/Webhook to ${targetPhone}.`,
            };
          }
          return {
            status: 'failed',
            linkUrl: quickLink,
            detail: data.error || 'WhatsApp delivery failed.',
          };
        } catch (err) {
          return {
            status: 'failed',
            linkUrl: quickLink,
            detail:
              err instanceof Error ? err.message : 'WhatsApp delivery failed.',
          };
        }
      }

      return {
        status: 'manual_link',
        linkUrl: quickLink,
        detail:
          'Message ready for WhatsApp. Click "Open WhatsApp to Send" below (or use Desktop .exe / Cloud API / Webhook for automatic background delivery).',
      };
    },
    [
      googleAccessToken,
      googleUser?.email,
      telegramConfig.chatLabel,
      telegramConfig.mode,
      telegramConfig.webhookUrl,
      telegramSessionToken,
      whatsappConfig.mode,
      whatsappConfig.phoneNumberId,
      whatsappConfig.recipientPhone,
      whatsappConfig.webhookUrl,
      whatsappSessionToken,
    ]
  );

  const handleSendDailyReportToTelegram = useCallback(async (): Promise<{
    ok: boolean;
    detail: string;
  }> => {
    try {
      const origin =
        typeof window !== 'undefined' ? window.location.origin : '';
      const sheetParam = telegramConfig.masterSheetUrl?.trim()
        ? `?sheetUrl=${encodeURIComponent(telegramConfig.masterSheetUrl.trim())}`
        : '';
      const xlsxDownloadUrl = origin
        ? `${origin}/api/reports/daily-xlsx${sheetParam}`
        : undefined;
      const htmlMessage = formatTelegramDailyReportHtml({
        cards: scheduledCards,
        masterSheetUrl: telegramConfig.masterSheetUrl,
        xlsxDownloadUrl,
      });
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (telegramSessionToken.trim()) {
        headers.Authorization = `Bearer ${telegramSessionToken.trim()}`;
      }
      const res = await fetch('/api/integrations/telegram', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode: telegramConfig.mode,
          webhookUrl: telegramConfig.webhookUrl,
          chatId: telegramConfig.chatLabel,
          message: htmlMessage,
          parseMode: 'HTML',
          attachDailyXlsx: true,
          reportCards: scheduledCards,
          masterSheetUrl: telegramConfig.masterSheetUrl,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        detail?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        return {
          ok: false,
          detail:
            data.error ||
            data.detail ||
            'Telegram Bot Token or Chat ID needed.',
        };
      }
      return {
        ok: true,
        detail:
          data.detail ||
          'Sent Daily Regulatory & Audit Report + Excel (.xlsx) to Telegram!',
      };
    } catch (err) {
      return {
        ok: false,
        detail:
          err instanceof Error ? err.message : 'Telegram report send failed.',
      };
    }
  }, [
    scheduledCards,
    telegramConfig.chatLabel,
    telegramConfig.masterSheetUrl,
    telegramConfig.mode,
    telegramConfig.webhookUrl,
    telegramSessionToken,
  ]);

  const handleExecuteActionCard = async (messageId: string) => {
    const targetMsg = messages.find((m) => m.id === messageId);
    const card = targetMsg?.actionCard;
    if (!card || card.channel === 'browser') return;

    const outcome = await dispatchChannelAction(
      card.channel,
      card.to,
      card.subject || '',
      card.body
    );

    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId && m.actionCard
          ? {
              ...m,
              actionCard: {
                ...m.actionCard,
                status: outcome.status,
                detail: outcome.detail,
                linkUrl: outcome.linkUrl ?? m.actionCard.linkUrl,
              },
            }
          : m
      )
    );
  };

  const handleDiscardActionCard = (messageId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId && m.actionCard
          ? {
              ...m,
              actionCard: {
                ...m.actionCard,
                status: 'discarded',
                detail: 'Cancelled by user.',
              },
            }
          : m
      )
    );
  };

  const handleSubmitPrompt = (
    promptText: string,
    attachments: string[],
    files: File[] = []
  ) => {
    const now = formatClock();
    const contextLabel =
      contextSource === 'project' && selectedProject
        ? selectedProject.name
        : 'This computer';

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: promptText,
      timestamp: now,
      contextLabel,
      attachments,
    };

    const modelDisplay = selectedModel.tier
      ? `${selectedModel.name} ${selectedModel.tier}`
      : selectedModel.name;

    setMessages((prev) => [...prev, userMsg]);

    // Local document conversion fast path (only when user asks to convert)
    const isConversionRequest =
      files.length > 0 &&
      /\b(convert|conversion|to pdf|to docx?|to xlsx|to xlxs|to excel|to word)\b/i.test(
        promptText
      );

    if (isConversionRequest) {
      const targetFile = files[0];
      const isPdf = /\.pdf$/i.test(targetFile.name);
      const isDocx = /\.docx$/i.test(targetFile.name);
      const isXlsx = /\.xlsx$/i.test(targetFile.name);

      let wantDoc = /\b(docx?|word)\b/i.test(promptText);
      let wantExcel = /\b(xlsx|xlxs|xls|excel)\b/i.test(promptText);
      let wantPdf = /\bpdf\b/i.test(promptText);

      if (isPdf && !wantDoc && !wantExcel && /\b(convert|conversion|both)\b/i.test(promptText)) {
        wantDoc = true;
        wantExcel = true;
      }
      if ((isDocx || isXlsx) && !wantPdf && /\b(convert|conversion)\b/i.test(promptText)) {
        wantPdf = true;
      }

      const reply = (
        content: string,
        convertedFiles?: { name: string; url: string }[]
      ) => {
        setMessages(prev => [...prev, {
          id: `converter-${Date.now()}`,
          role: 'assistant',
          content,
          timestamp: formatClock(),
          modelLabel: 'Local Converter',
          convertedFiles
        }]);
      };

      if (approvalMode === 'Read-only') {
        reply('Conversion is disabled in Read-only mode.');
        return;
      }

      if (files.length !== 1 || (!isPdf && !isDocx && !isXlsx)) {
        reply('Please attach one PDF, DOCX, or XLSX file at a time.');
        return;
      }

      if (isPdf && !wantDoc && !wantExcel) {
        reply('Specify the output format: DOCX, XLSX, or both.');
        return;
      }

      if ((isDocx || isXlsx) && !wantPdf) {
        reply('Specify the output format: PDF.');
        return;
      }

      setIsAgentThinking(true);

      void (async () => {
        try {
          const form = new FormData();
          form.append('file', targetFile);
          form.append('docx', String(wantDoc));
          form.append('xlsx', String(wantExcel));
          form.append('pdf', String(wantPdf));

          const res = await fetch('/api/workspace/convert', {
            method: 'POST',
            body: form
          });

          const result = await res.json().catch(() => {
            throw new Error(
              `Converter API returned HTTP ${res.status} without valid JSON.`
            );
          });

          if (!res.ok || !result.ok) {
            throw new Error(result.error || 'Conversion failed.');
          }

          reply(
            'Conversion completed locally. Output files passed readback validation.',
            result.files
          );
        } catch (err) {
          reply(err instanceof Error ? err.message : 'Conversion failed.');
        } finally {
          setIsAgentThinking(false);
        }
      })();

      return;
    }

    // Explicit quick WhatsApp command fast path
    const whatsappCmd = parseWhatsAppChatCommand(promptText);
    if (whatsappCmd) {
      setIsAgentThinking(true);
      void (async () => {
        try {
          const outcome = await dispatchChannelAction(
            'whatsapp',
            whatsappCmd.phone,
            '',
            whatsappCmd.message
          );
          setMessages((prev) => [
            ...prev,
            {
              id: `asst-${Date.now() + 2}`,
              role: 'assistant',
              content: outcome.detail,
              timestamp: formatClock(),
              modelLabel: modelDisplay,
              actionCard: {
                id: `act-${Date.now()}`,
                channel: 'whatsapp',
                status: outcome.status,
                to: whatsappCmd.phone,
                body: whatsappCmd.message,
                linkUrl: outcome.linkUrl,
                detail: outcome.detail,
              },
            },
          ]);
        } finally {
          setIsAgentThinking(false);
        }
      })();
      return;
    }

    setIsAgentThinking(true);
    const recentHistory = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    void (async () => {
      try {
        let finalPrompt = promptText;
        if (files.length > 0) {
          const extractForm = new FormData();
          for (const f of files) {
            extractForm.append('files', f);
          }
          const extractRes = await fetch('/api/workspace/extract', {
            method: 'POST',
            body: extractForm,
          });
          if (extractRes.ok) {
            const extractData = (await extractRes.json()) as {
              ok?: boolean;
              extractedText?: string;
            };
            if (extractData.ok && extractData.extractedText) {
              finalPrompt = `${promptText}\n\nAttached File Contents:\n${extractData.extractedText}`;
            }
          }
        }

        const res = await fetch('/api/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: finalPrompt,
            responseLanguage: 'bn',
            contextLabel,
            approvalMode,
            history: recentHistory,
            clients,
            channels: {
              gmailConnected: Boolean(googleAccessToken),
              gmailEmail: googleUser?.email ?? null,
              telegramConfigured: Boolean(
                telegramConfig.webhookUrl.trim() || telegramSessionToken.trim()
              ),
              telegramTarget: telegramConfig.chatLabel,
              whatsappConfigured: Boolean(
                whatsappConfig.webhookUrl.trim() ||
                  (whatsappConfig.mode === 'cloud-api' &&
                    whatsappConfig.phoneNumberId.trim())
              ),
              whatsappDefaultPhone: whatsappConfig.recipientPhone,
              desktopRuntime: Boolean(getDesktopBridge()),
            },
          }),
        });

        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          result?: {
            reply: string;
            actionType:
              | 'none'
              | 'send_email'
              | 'send_telegram'
              | 'send_whatsapp'
              | 'open_browser'
              | 'save_client';
            to: string;
            subject: string;
            body: string;
            url: string;
            clientName: string;
            clientOrg: string;
            clientEmail: string;
            clientPhone: string;
            snippetFilename: string;
            snippetLanguage: string;
            snippetCode: string;
          };
        };

        if (!res.ok || !data.ok || !data.result) {
          throw new Error(data.error || 'AI Agent could not process request.');
        }

        const r = data.result;
        if (r.actionType === 'open_browser' && r.url) {
          handleOpenFileOrUrl('Browser', r.url);
        }
        if (r.actionType === 'save_client' && r.clientName.trim()) {
          const newClient: ClientContact = {
            id: `client-${Date.now()}`,
            name: r.clientName.trim(),
            organization: r.clientOrg.trim(),
            email: r.clientEmail.trim(),
            phone: r.clientPhone.trim(),
          };
          setClients((prev) => [newClient, ...prev]);
        }

        let actionCard: ChatMessage['actionCard'] = undefined;

        if (
          r.actionType === 'send_email' ||
          r.actionType === 'send_telegram' ||
          r.actionType === 'send_whatsapp'
        ) {
          const channel =
            r.actionType === 'send_email'
              ? 'email'
              : r.actionType === 'send_telegram'
              ? 'telegram'
              : 'whatsapp';

          if (approvalMode === 'Approve for me') {
            const outcome = await dispatchChannelAction(
              channel,
              r.to,
              r.subject,
              r.body
            );
            actionCard = {
              id: `act-${Date.now()}`,
              channel,
              status: outcome.status,
              to:
                r.to ||
                (channel === 'telegram'
                  ? telegramConfig.chatLabel
                  : channel === 'whatsapp'
                  ? whatsappConfig.recipientPhone
                  : ''),
              subject: r.subject || undefined,
              body: r.body,
              linkUrl: outcome.linkUrl,
              detail: outcome.detail,
            };
          } else {
            actionCard = {
              id: `act-${Date.now()}`,
              channel,
              status: 'pending_approval',
              to:
                r.to ||
                (channel === 'telegram'
                  ? telegramConfig.chatLabel
                  : channel === 'whatsapp'
                  ? whatsappConfig.recipientPhone
                  : ''),
              subject: r.subject || undefined,
              body: r.body,
              detail:
                approvalMode === 'Read-only'
                  ? 'Drafted in Read-only mode. Click Approve & Send if you want to dispatch.'
                  : 'Drafted by AI. Click Approve & Send to dispatch.',
            };
          }
        }

        const codeSnippet =
          r.snippetCode && r.snippetFilename
            ? {
                filename: r.snippetFilename,
                language: r.snippetLanguage || 'text',
                code: r.snippetCode,
              }
            : undefined;

        setMessages((prev) => [
          ...prev,
          {
            id: `asst-${Date.now() + 1}`,
            role: 'assistant',
            content: r.reply,
            timestamp: formatClock(),
            modelLabel: modelDisplay,
            actionCard,
            codeSnippet,
          },
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `asst-${Date.now() + 1}`,
            role: 'assistant',
            content:
              err instanceof Error
                ? `Agent error: ${err.message}`
                : 'AI Agent failed to respond.',
            timestamp: formatClock(),
            modelLabel: modelDisplay,
          },
        ]);
      } finally {
        setIsAgentThinking(false);
      }
    })();
  };

  const handleFeedbackMessage = useCallback(
    (messageId: string, feedback: 'up' | 'down' | null) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, feedback } : m))
      );
    },
    [setMessages]
  );

  const handleDeleteMessage = useCallback(
    (messageId: string) => {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    },
    [setMessages]
  );

  const handleRegenerateMessage = useCallback(
    async (messageId: string) => {
      if (isAgentThinking || regeneratingMessageId) return;
      const targetIndex = messages.findIndex((m) => m.id === messageId);
      if (targetIndex < 0 || messages[targetIndex].role !== 'assistant') return;

      let userPromptIndex = -1;
      for (let i = targetIndex - 1; i >= 0; i -= 1) {
        if (messages[i].role === 'user') {
          userPromptIndex = i;
          break;
        }
      }

      const targetMsg = messages[targetIndex];
      const promptText =
        userPromptIndex >= 0
          ? messages[userPromptIndex].content
          : `নিচের বিষয়টি বাংলায় পরিষ্কারভাবে পুনরায় উপস্থাপন করুন:\n${targetMsg.content}`;

      const historySlice = (
        userPromptIndex >= 0
          ? messages.slice(Math.max(0, userPromptIndex - 6), userPromptIndex)
          : messages.slice(Math.max(0, targetIndex - 6), targetIndex)
      ).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const contextLabel =
        contextSource === 'project' && selectedProject
          ? selectedProject.name
          : 'This computer';
      const modelDisplay = selectedModel.tier
        ? `${selectedModel.name} ${selectedModel.tier}`
        : selectedModel.name;

      setRegeneratingMessageId(messageId);
      try {
        const res = await fetch('/api/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: promptText,
            responseLanguage: 'bn',
            contextLabel,
            approvalMode,
            history: historySlice,
            clients,
            channels: {
              gmailConnected: Boolean(googleAccessToken),
              gmailEmail: googleUser?.email ?? null,
              telegramConfigured: Boolean(
                telegramConfig.webhookUrl.trim() || telegramSessionToken.trim()
              ),
              telegramTarget: telegramConfig.chatLabel,
              whatsappConfigured: Boolean(
                whatsappConfig.webhookUrl.trim() ||
                  (whatsappConfig.mode === 'cloud-api' &&
                    whatsappConfig.phoneNumberId.trim())
              ),
              whatsappDefaultPhone: whatsappConfig.recipientPhone,
              desktopRuntime: Boolean(getDesktopBridge()),
            },
          }),
        });

        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          result?: {
            reply: string;
            actionType:
              | 'none'
              | 'send_email'
              | 'send_telegram'
              | 'send_whatsapp'
              | 'open_browser'
              | 'save_client';
            to: string;
            subject: string;
            body: string;
            url: string;
            clientName: string;
            clientOrg: string;
            clientEmail: string;
            clientPhone: string;
            snippetFilename: string;
            snippetLanguage: string;
            snippetCode: string;
          };
        };

        if (!res.ok || !data.ok || !data.result) {
          throw new Error(data.error || 'AI Agent could not regenerate reply.');
        }

        const r = data.result;
        const codeSnippet =
          r.snippetCode && r.snippetFilename
            ? {
                filename: r.snippetFilename,
                language: r.snippetLanguage || 'text',
                code: r.snippetCode,
              }
            : undefined;

        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  content: r.reply,
                  timestamp: formatClock(),
                  modelLabel: modelDisplay,
                  feedback: null,
                  codeSnippet: codeSnippet ?? m.codeSnippet,
                }
              : m
          )
        );
      } catch (err) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  content:
                    err instanceof Error
                      ? `Regenerate error: ${err.message}`
                      : 'Failed to regenerate AI reply.',
                  timestamp: formatClock(),
                }
              : m
          )
        );
      } finally {
        setRegeneratingMessageId(null);
      }
    },
    [
      approvalMode,
      clients,
      contextSource,
      googleAccessToken,
      googleUser?.email,
      isAgentThinking,
      messages,
      regeneratingMessageId,
      selectedModel,
      selectedProject,
      setMessages,
      telegramConfig.chatLabel,
      telegramConfig.webhookUrl,
      telegramSessionToken,
      whatsappConfig.mode,
      whatsappConfig.phoneNumberId,
      whatsappConfig.recipientPhone,
      whatsappConfig.webhookUrl,
    ]
  );

  // Card Handlers
  const handleToggleCardTask = (cardId: string, taskId: string) => {
    const toggle = (list: WorkspaceCardItem[]) =>
      list.map((card) =>
        card.id === cardId
          ? {
              ...card,
              tasks: card.tasks.map((t) =>
                t.id === taskId ? { ...t, done: !t.done } : t
              ),
            }
          : card
      );
    setScheduledCards(toggle);
    setWorkstationCards(toggle);
  };

  const handleAddCardTask = (cardId: string, title: string) => {
    const append = (list: WorkspaceCardItem[]) =>
      list.map((card) =>
        card.id === cardId
          ? {
              ...card,
              tasks: [
                ...card.tasks,
                {
                  id: `task-${Date.now()}`,
                  title,
                  assignee: 'Md zahirul islam',
                  due: 'Upcoming',
                  done: false,
                },
              ],
            }
          : card
      );
    setScheduledCards(append);
    setWorkstationCards(append);
  };

  const handleCreateCard = (newCard: WorkspaceCardItem) => {
    if (newCard.section === 'scheduled-tasks') {
      setScheduledCards((prev) => [newCard, ...prev]);
    } else {
      setWorkstationCards((prev) => [newCard, ...prev]);
    }
  };

  const handleUpdateCard = (updatedCard: WorkspaceCardItem) => {
    if (updatedCard.section === 'scheduled-tasks') {
      setScheduledCards((prev) =>
        prev.map((c) => (c.id === updatedCard.id ? updatedCard : c))
      );
    } else {
      setWorkstationCards((prev) =>
        prev.map((c) => (c.id === updatedCard.id ? updatedCard : c))
      );
    }
  };

  const handleDeleteCard = (cardId: string) => {
    setScheduledCards((prev) => prev.filter((c) => c.id !== cardId));
    setWorkstationCards((prev) => prev.filter((c) => c.id !== cardId));
    if (selectedCardId === cardId) {
      setSelectedCardId(null);
    }
  };

  const handleSyncContactToChecklist = (
    contactName: string,
    detail: string
  ) => {
    setWorkstationCards((prev) => {
      if (prev.length === 0) return prev;
      const targetIndex = prev.findIndex((c) => c.head === 'External Audit');
      const idx = targetIndex >= 0 ? targetIndex : 0;
      const taskTitle = detail
        ? `Follow up with ${contactName} (${detail})`
        : `Follow up with ${contactName}`;
      return prev.map((card, i) =>
        i === idx
          ? {
              ...card,
              tasks: [
                ...card.tasks,
                {
                  id: `task-contact-${Date.now()}`,
                  title: taskTitle,
                  assignee: contactName,
                  due: 'Upcoming',
                  done: false,
                },
              ],
            }
          : card
      );
    });
  };

  // Right Split Tab Handlers
  const handleAddNewTab = () => {
    const id = `tab-${Date.now()}`;
    setTabs((prev) => [...prev, { id, title: 'New tab', type: 'new-tab' }]);
    setActiveTabId(id);
  };

  const handleCloseTab = (id: string) => {
    setTabs((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        setActiveTabId('tab-new');
        return DEFAULT_TABS;
      }
      if (activeTabId === id) {
        setActiveTabId(remaining[remaining.length - 1].id);
      }
      return remaining;
    });
  };

  const handleLaunchTool = (
    tool: LaunchpadToolId,
    inCurrentTab: boolean = true
  ) => {
    const titleMap: Record<LaunchpadToolId, string> = {
      'review-preview': 'Review & Preview',
      'open-file': 'Open File',
      terminal: 'Terminal',
      browser: 'Browser',
    };
    setSplitOpen(true);
    setMobilePane('tools');
    if (inCurrentTab) {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTabId
            ? { ...t, title: titleMap[tool], type: tool, urlOrPath: undefined }
            : t
        )
      );
    } else {
      const existing = tabs.find((t) => t.type === tool);
      if (existing) {
        setActiveTabId(existing.id);
      } else {
        const id = `tab-${Date.now()}`;
        setTabs((prev) => [...prev, { id, title: titleMap[tool], type: tool }]);
        setActiveTabId(id);
      }
    }
  };

  const handleOpenFileOrUrl = (title: string, urlOrPath: string) => {
    setSplitOpen(true);
    setMobilePane('tools');
    const isUrl =
      urlOrPath.startsWith('http://') || urlOrPath.startsWith('https://');
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTabId
          ? {
              ...t,
              title: isUrl ? 'Browser' : title,
              type: isUrl ? 'browser' : 'file',
              urlOrPath,
            }
          : t
      )
    );
  };

  const handleOpenBuiltInBrowser = (url: string) => {
    setSplitOpen(true);
    setMobilePane('tools');
    let parsed: URL;

    try {
      parsed = new URL(url);
    } catch {
      return;
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return;
    }

    const id = 'tab-' + crypto.randomUUID();

    setTabs(prev => [
      ...prev,
      {
        id,
        title: parsed.hostname,
        type: 'browser',
        urlOrPath: parsed.href
      }
    ]);

    setActiveTabId(id);
  };

  const openBuiltInBrowserRef = useRef(handleOpenBuiltInBrowser);
  openBuiltInBrowserRef.current = handleOpenBuiltInBrowser;

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge?.onOpenInAppTab) return undefined;
    return bridge.onOpenInAppTab((url) => {
      openBuiltInBrowserRef.current(url);
    });
  }, []);

  const handleInsertIntegrationSummary = (
    title: string,
    summary: string,
    snippet?: string
  ) => {
    const now = formatClock();
    const msg: ChatMessage = {
      id: `int-${Date.now()}`,
      role: 'assistant',
      content: `${title}: ${summary}`,
      timestamp: now,
      modelLabel: 'Integration Sync',
      codeSnippet: snippet
        ? {
            filename: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`,
            language: 'text',
            code: snippet,
          }
        : undefined,
    };
    navigateTo('new-chat');
    setMessages((prev) => [...prev, msg]);
  };

  useEffect(() => {
    if (!draggingPane) return;

    const handlePointerMove = (e: PointerEvent) => {
      const container = workspaceBodyRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const totalWidth = rect.width;
      if (totalWidth <= 0) return;

      const minCenterWidth = 280;

      if (draggingPane === 'left') {
        const rightUsed =
          splitOpen && !splitMaximized
            ? (rightSplitPercent / 100) * totalWidth
            : 0;
        const maxLeft = Math.min(
          420,
          Math.max(176, totalWidth - rightUsed - minCenterWidth)
        );
        const nextLeft = Math.round(e.clientX - rect.left - 8);
        setLeftSidebarWidth(Math.max(176, Math.min(maxLeft, nextLeft)));
      } else if (draggingPane === 'right') {
        const leftUsed = sidebarOpen ? leftSidebarWidth : 0;
        const maxRightPx = Math.max(260, totalWidth - leftUsed - minCenterWidth);
        const maxRightPct = Math.min(70, (maxRightPx / totalWidth) * 100);
        const rawRightPx = rect.right - e.clientX - 8;
        const rawPct = (rawRightPx / totalWidth) * 100;
        const clampedPct = Math.max(24, Math.min(maxRightPct, rawPct));
        setRightSplitPercent(Number(clampedPct.toFixed(1)));
      }
    };

    const handlePointerUp = () => {
      setDraggingPane(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [
    draggingPane,
    leftSidebarWidth,
    rightSplitPercent,
    sidebarOpen,
    splitMaximized,
    splitOpen,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        setSplitOpen((v) => !v);
        setSplitMaximized(false);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSplitOpen(true);
        setMobilePane('tools');
        setTimeout(() => {
          document.getElementById('launchpad-search-input')?.focus();
        }, 40);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setSidebarOpen]);

  const currentSectionCards =
    activeNav === 'scheduled-tasks' ? scheduledCards : workstationCards;
  const selectedCard = selectedCardId
    ? currentSectionCards.find((c) => c.id === selectedCardId) ?? null
    : null;

  return (
    <div className="h-dvh w-screen bg-[#141414] flex flex-col overflow-hidden text-[#f4f4f5]">
      <TopMenuBar
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        splitOpen={splitOpen}
        onToggleSplit={() => {
          setSplitOpen((v) => {
            const next = !v;
            setMobilePane(next ? 'tools' : 'main');
            return next;
          });
          setSplitMaximized(false);
        }}
        splitMaximized={splitMaximized}
        onToggleSplitMaximized={() => {
          if (!splitOpen) setSplitOpen(true);
          setSplitMaximized((v) => !v);
        }}
        canGoBack={historyIndex > 0 || Boolean(selectedCardId)}
        canGoForward={historyIndex < navHistory.length - 1}
        onBack={handleBack}
        onForward={handleForward}
        onNewChat={handleNewChat}
        onResetLayout={handleResetLayout}
        onOpenIntegration={(id) => setActiveIntegration(id)}
      />

      {/* Mobile Pane Switcher (< lg) */}
      {splitOpen && (
        <div className="lg:hidden shrink-0 px-2.5 pb-1 flex items-center gap-1">
          <div className="flex items-center gap-1 bg-[#1b1b1d] p-1 rounded-lg border border-[#26262a] flex-1">
            <button
              type="button"
              onClick={() => setMobilePane('main')}
              className={`flex-1 py-1 rounded-md text-xs font-medium transition-colors ${
                mobilePane === 'main'
                  ? 'bg-[#2a2a2e] text-white'
                  : 'text-neutral-400'
              }`}
            >
              Workspace
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('tools')}
              className={`flex-1 py-1 rounded-md text-xs font-medium transition-colors ${
                mobilePane === 'tools'
                  ? 'bg-[#2a2a2e] text-white'
                  : 'text-neutral-400'
              }`}
            >
              Split Tools
            </button>
          </div>
        </div>
      )}

      {/* Main 3-Pane Body */}
      <div
        ref={workspaceBodyRef}
        className={`flex-1 min-h-0 flex px-2 pb-2 overflow-hidden relative ${
          draggingPane ? 'select-none cursor-col-resize' : ''
        }`}
      >
        {/* Drag overlay to keep pointer events smooth over webviews/iframes */}
        {draggingPane && (
          <div
            className="fixed inset-0 z-50 cursor-col-resize"
            aria-hidden="true"
          />
        )}

        {/* Mobile Sidebar Backdrop */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 top-9 bg-black/60 z-20 md:hidden"
            aria-hidden="true"
          />
        )}

        {/* Left Collapsible & Resizable Sidebar */}
        {sidebarOpen && (
          <>
            <div
              style={
                {
                  '--left-sidebar-w': `${leftSidebarWidth}px`,
                } as React.CSSProperties
              }
              className="fixed inset-y-9 left-0 bottom-0 z-30 md:static md:inset-auto md:z-auto w-[238px] md:w-[var(--left-sidebar-w)] h-[calc(100dvh-2.25rem)] md:h-full shrink-0 flex bg-[#141414]"
            >
              <WorkspaceErrorBoundary
                paneName="Sidebar"
                onReset={handleResetLayout}
              >
                <LeftSidebar
                  activeNav={activeNav}
                  onSelectNav={(nav) => {
                    if (nav === 'new-chat') {
                      handleNewChat();
                    } else {
                      navigateTo(nav);
                    }
                    if (typeof window !== 'undefined' && window.innerWidth < 768) {
                      setSidebarOpen(false);
                    }
                  }}
                  activeEntryId={activeEntryId}
                  onSelectEntry={handleSelectEntry}
                  scheduledCount={scheduledCards.length}
                  workstationCount={workstationCards.length}
                  onOpenIntegration={(id) => {
                    setActiveIntegration(id);
                    if (typeof window !== 'undefined' && window.innerWidth < 768) {
                      setSidebarOpen(false);
                    }
                  }}
                  googleConnected={Boolean(googleUser && googleAccessToken)}
                  telegramConfigured={Boolean(telegramConfig.webhookUrl.trim())}
                  connectedEmail={googleUser?.email ?? null}
                  automationEnabled={Boolean(
                    automationSnapshot?.config.schedulerEnabled
                  )}
                  automationLockStatus={
                    automationSnapshot?.lockStatus ?? 'Idle'
                  }
                />
              </WorkspaceErrorBoundary>
            </div>

            {/* Left Sidebar Resize Handle (Desktop) */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize left sidebar"
              title="Drag to resize sidebar (double-click to reset)"
              onPointerDown={(e) => {
                e.preventDefault();
                setDraggingPane('left');
              }}
              onDoubleClick={() => setLeftSidebarWidth(DEFAULT_LEFT_WIDTH)}
              className="hidden md:flex w-2.5 shrink-0 items-center justify-center cursor-col-resize group relative z-10"
            >
              <div
                className={`w-[2px] rounded-full transition-all ${
                  draggingPane === 'left'
                    ? 'bg-[#2d68f8] h-full'
                    : 'h-9 bg-[#2c2c33] group-hover:h-16 group-hover:bg-[#71717a]'
                }`}
              />
            </div>
          </>
        )}

        {/* Center Main Canvas */}
        {!(splitOpen && splitMaximized) && (
          <div
            className={`${
              splitOpen && mobilePane === 'tools' ? 'hidden lg:flex' : 'flex'
            } flex-1 min-w-0 h-full`}
          >
            <WorkspaceErrorBoundary
              paneName="AVENQUIS Canvas"
              onReset={handleResetLayout}
            >
              {activeNav === 'new-chat' ? (
                <CenterCanvas
                  activeNav={activeNav}
                  splitOpen={splitOpen}
                  onOpenSplit={() => {
                    setSplitOpen(true);
                    setMobilePane('tools');
                  }}
                  onPreviewConverted={handleOpenBuiltInBrowser}
                  messages={messages}
                  isThinking={isAgentThinking}
                  onExecuteActionCard={(id) => void handleExecuteActionCard(id)}
                  onDiscardActionCard={handleDiscardActionCard}
                  onClearMessages={() => {
                    setMessages([]);
                    setActiveEntryId(null);
                  }}
                  contextSource={contextSource}
                  onChangeContextSource={setContextSource}
                  selectedProject={selectedProject}
                  onSelectProject={setSelectedProject}
                  approvalMode={approvalMode}
                  onChangeApprovalMode={setApprovalMode}
                  selectedModel={selectedModel}
                  onSelectModel={setSelectedModel}
                  onSubmitPrompt={handleSubmitPrompt}
                  regeneratingId={regeneratingMessageId}
                  onFeedbackMessage={handleFeedbackMessage}
                  onRegenerateMessage={(id) => void handleRegenerateMessage(id)}
                  onDeleteMessage={handleDeleteMessage}
                  onQuoteInPrompt={(text) =>
                    setQuotedDraft({ id: Date.now(), text })
                  }
                  quotedDraft={quotedDraft}
                />
              ) : activeNav === 'integrations' ? (
                <IntegrationsView
                  splitOpen={splitOpen}
                  onOpenSplit={() => {
                    setSplitOpen(true);
                    setMobilePane('tools');
                  }}
                  onOpenIntegration={(id) => setActiveIntegration(id)}
                  googleConnected={Boolean(googleUser && googleAccessToken)}
                  telegramConfigured={Boolean(
                    telegramConfig.webhookUrl.trim() ||
                      telegramSessionToken.trim()
                  )}
                  whatsappConfigured={Boolean(
                    whatsappConfig.webhookUrl.trim() ||
                      (whatsappConfig.mode === 'cloud-api' &&
                        whatsappConfig.phoneNumberId.trim())
                  )}
                  customWebhookConfigured={Boolean(
                    customWebhookConfig.endpointUrl.trim()
                  )}
                  connectedEmail={googleUser?.email ?? null}
                  onGoogleSignIn={handleGoogleSignIn}
                  authLoading={authLoading}
                />
              ) : activeNav === 'automation' ? (
                <AutomationView
                  snapshot={automationSnapshot}
                  loading={automationLoading}
                  actionPending={automationActionPending}
                  error={automationError}
                  splitOpen={splitOpen}
                  onOpenSplit={() => {
                    setSplitOpen(true);
                    setMobilePane('tools');
                  }}
                  googleConnected={Boolean(googleUser && googleAccessToken)}
                  connectedEmail={googleUser?.email ?? null}
                  onStartLoop={handleStartAutomation}
                  onStopLoop={handleStopAutomation}
                  onRunOnce={handleRunAutomationOnce}
                  onSaveConfig={handleSaveAutomationConfig}
                  onClearLogs={handleClearAutomationLogs}
                  onIngestWhatsApp={handleIngestWhatsAppEvent}
                  onOpenIntegration={(id) => setActiveIntegration(id)}
                />
              ) : selectedCard ? (
                <CardDetailView
                  card={selectedCard}
                  siblingCards={currentSectionCards}
                  onSelectCard={(c) => setSelectedCardId(c.id)}
                  onClose={() => setSelectedCardId(null)}
                  onToggleTask={handleToggleCardTask}
                  onAddTask={handleAddCardTask}
                />
              ) : activeNav === 'scheduled-tasks' ? (
                <ScheduledTasksView
                  cards={scheduledCards}
                  splitOpen={splitOpen}
                  onOpenSplit={() => {
                    setSplitOpen(true);
                    setMobilePane('tools');
                  }}
                  onSelectCard={(c) => setSelectedCardId(c.id)}
                  onCreateCard={handleCreateCard}
                  onUpdateCard={handleUpdateCard}
                  onDeleteCard={handleDeleteCard}
                  onRunTaskToChat={(card) =>
                    handleInsertIntegrationSummary(
                      card.docHeading,
                      `Executed scheduled task (${card.scheduleMeta ?? card.subtitle}).`,
                      card.docBody.join('\n\n')
                    )
                  }
                  telegramConfig={telegramConfig}
                  onSendDailyReportToTelegram={handleSendDailyReportToTelegram}
                  onOpenTelegramSettings={() => setActiveIntegration('telegram')}
                />
              ) : (
                <CatalogDirectoryView
                  section={activeNav}
                  cards={currentSectionCards}
                  splitOpen={splitOpen}
                  onOpenSplit={() => {
                    setSplitOpen(true);
                    setMobilePane('tools');
                  }}
                  onSelectCard={(c) => setSelectedCardId(c.id)}
                  onCreateCard={handleCreateCard}
                  onTogglePinCard={(card) =>
                    handleUpdateCard({ ...card, pinned: !card.pinned })
                  }
                />
              )}
            </WorkspaceErrorBoundary>
          </div>
        )}

        {/* Right Split Resize Handle (Desktop) */}
        {splitOpen && !splitMaximized && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize split panel"
            title="Drag to resize split panel (double-click to reset)"
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingPane('right');
            }}
            onDoubleClick={() => setRightSplitPercent(DEFAULT_RIGHT_PCT)}
            className="hidden lg:flex w-2.5 shrink-0 items-center justify-center cursor-col-resize group relative z-10"
          >
            <div
              className={`w-[2px] rounded-full transition-all ${
                draggingPane === 'right'
                  ? 'bg-[#2d68f8] h-full'
                  : 'h-9 bg-[#2c2c33] group-hover:h-16 group-hover:bg-[#71717a]'
              }`}
            />
          </div>
        )}

        {/* Right Split Panel */}
        {splitOpen && (
          <div
            style={
              !splitMaximized
                ? ({
                    '--right-split-w': `${rightSplitPercent}%`,
                  } as React.CSSProperties)
                : undefined
            }
            className={`${
              mobilePane === 'main' ? 'hidden lg:flex' : 'flex'
            } ${
              splitMaximized ? 'flex-1' : 'w-full lg:w-[var(--right-split-w)]'
            } min-w-0 h-full`}
          >
            <WorkspaceErrorBoundary
              paneName="Split Panel"
              onReset={handleResetLayout}
            >
              <RightSplitPanel
                tabs={tabs}
                activeTabId={activeTabId}
                maximized={splitMaximized}
                onSelectTab={setActiveTabId}
                onCloseTab={handleCloseTab}
                onAddNewTab={handleAddNewTab}
                onLaunchTool={handleLaunchTool}
                onOpenFileOrUrl={handleOpenFileOrUrl}
                onToggleMaximize={() => setSplitMaximized((v) => !v)}
                onClosePanel={() => {
                  setSplitOpen(false);
                  setSplitMaximized(false);
                  setMobilePane('main');
                }}
              />
            </WorkspaceErrorBoundary>
          </div>
        )}
      </div>

      {/* Interactive Integration Modal */}
      {activeIntegration && (
        <WorkspaceErrorBoundary
          paneName="Integrations"
          onReset={() => setActiveIntegration(null)}
        >
          <IntegrationModal
            integrationId={activeIntegration}
            onClose={() => setActiveIntegration(null)}
            onSelectIntegration={setActiveIntegration}
            googleUser={googleUser}
            googleAccessToken={googleAccessToken}
            onGoogleSignIn={handleGoogleSignIn}
            onGoogleSignOut={handleGoogleSignOut}
            authLoading={authLoading}
            authError={authError}
            telegramConfig={telegramConfig}
            onSaveTelegramConfig={setTelegramConfig}
            telegramSessionToken={telegramSessionToken}
            onChangeTelegramSessionToken={setTelegramSessionToken}
            whatsappConfig={whatsappConfig}
            onSaveWhatsAppConfig={setWhatsAppConfig}
            whatsappSessionToken={whatsappSessionToken}
            onChangeWhatsappSessionToken={setWhatsappSessionToken}
            customWebhookConfig={customWebhookConfig}
            onSaveCustomWebhookConfig={setCustomWebhookConfig}
            clients={clients}
            onSaveClients={setClients}
            onSyncContactToChecklist={handleSyncContactToChecklist}
            onOpenBuiltInBrowser={handleOpenBuiltInBrowser}
            onInsertToChat={handleInsertIntegrationSummary}
          />
        </WorkspaceErrorBoundary>
      )}
    </div>
  );
}
