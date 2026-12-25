'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  Plus,
  X,
  Maximize2,
  Minimize2,
  PanelRight,
  Search,
  MoreHorizontal,
  Eye,
  FolderOpen,
  SquareTerminal,
  Globe,
  ArrowRight,
  RotateCw,
  FileCode2,
  CheckCircle2,
  ExternalLink,
  Save,
  Upload,
  RefreshCw,
  Printer,
  Home,
  MessageCircle,
  ArrowLeft,
  SlidersHorizontal,
  Mic,
  Sparkles,
  LayoutGrid,
  Settings,
  SquarePen,
  Camera,
} from 'lucide-react';
import {
  LaunchpadToolId,
  QUICK_FILES,
  SplitTab,
} from '@/lib/workspace-data';
import { buildWhatsAppQuickLink, getDesktopBridge } from '@/lib/desktop-bridge';

function subscribeNoop() {
  return () => {};
}

function useIsDesktopRuntime(): boolean {
  return useSyncExternalStore(
    subscribeNoop,
    () => Boolean(getDesktopBridge()),
    () => false
  );
}

interface RightSplitPanelProps {
  tabs: SplitTab[];
  activeTabId: string;
  maximized: boolean;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onAddNewTab: () => void;
  onLaunchTool: (tool: LaunchpadToolId, inCurrentTab?: boolean) => void;
  onOpenFileOrUrl: (title: string, urlOrPath: string) => void;
  onToggleMaximize: () => void;
  onClosePanel: () => void;
}

interface WorkspaceFileMeta {
  name: string;
  path: string;
  size: number;
}

interface TerminalEntry {
  id: string;
  kind: 'cmd' | 'out' | 'err';
  text: string;
}

interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
}

interface PageLinkItem {
  label: string;
  url: string;
}

interface BrowseSnapshot {
  url: string;
  ok: boolean;
  status: number;
  durationMs: number;
  title: string;
  preview: string;
  links?: PageLinkItem[];
  error?: string;
  searchQuery?: string;
  googleSearchUrl?: string;
  results?: SearchResultItem[];
}

interface InteractiveAppMeta {
  host: string;
  name: string;
  description: string;
  isWhatsApp?: boolean;
}

const INTERACTIVE_SESSION_APPS: InteractiveAppMeta[] = [
  {
    host: 'web.whatsapp.com',
    name: 'WhatsApp Web',
    description:
      'WhatsApp Web requires an active browser QR session and opens directly in Chrome (or inside the built-in Chromium browser in the Windows .exe app).',
    isWhatsApp: true,
  },
  {
    host: 'mail.google.com',
    name: 'Gmail Web',
    description:
      'Gmail requires your Google browser session and opens directly in a Chrome tab.',
  },
  {
    host: 'docs.google.com',
    name: 'Google Docs',
    description:
      'Google Docs uses interactive editing sessions and opens directly in Chrome.',
  },
  {
    host: 'sheets.google.com',
    name: 'Google Sheets',
    description:
      'Google Sheets spreadsheets open interactively in Chrome.',
  },
  {
    host: 'web.telegram.org',
    name: 'Telegram Web',
    description:
      'Telegram Web requires an active session and opens directly in Chrome.',
  },
  {
    host: 'accounts.google.com',
    name: 'Google Account',
    description:
      'Google sign-in pages require a top-level Chrome tab.',
  },
];

function getInteractiveAppInfo(rawUrl: string): InteractiveAppMeta | null {
  try {
    const parsed = new URL(rawUrl);
    return (
      INTERACTIVE_SESSION_APPS.find(
        (app) =>
          parsed.hostname === app.host ||
          parsed.hostname.endsWith(`.${app.host}`)
      ) ?? null
    );
  } catch {
    return null;
  }
}

function isGoogleHomeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const isGoogle =
      parsed.hostname === 'google.com' || parsed.hostname === 'www.google.com';
    return isGoogle && (parsed.pathname === '/' || parsed.pathname === '');
  } catch {
    return false;
  }
}

const KNOWN_IFRAME_BLOCKED_HOSTS = [
  'web.whatsapp.com',
  'google.com',
  'www.google.com',
  'nbr.gov.bd',
  'www.nbr.gov.bd',
  'mail.google.com',
  'docs.google.com',
  'sheets.google.com',
  'telegram.org',
  'web.telegram.org',
];

const BROWSER_SHORTCUTS: {
  label: string;
  subtitle: string;
  url: string;
}[] = [
  { label: 'Google', subtitle: 'Web search', url: 'https://www.google.com' },
  {
    label: 'WhatsApp Web',
    subtitle: 'Client messaging',
    url: 'https://web.whatsapp.com',
  },
  {
    label: 'RJSC e-Filing',
    subtitle: 'Corporate portal',
    url: 'https://app.rjsc.gov.bd',
  },
  { label: 'NBR / VAT', subtitle: 'Tax & Mushak', url: 'https://nbr.gov.bd' },
  {
    label: 'ICAB Portal',
    subtitle: 'Audit circulars',
    url: 'https://www.icab.org.bd',
  },
  {
    label: 'e-GP Tender',
    subtitle: 'Audit RFPs',
    url: 'https://www.eprocure.gov.bd',
  },
];

function isLooksLikeUrl(input: string): boolean {
  const s = input.trim();
  if (!s || /\s/.test(s)) return false;
  if (s.startsWith('http://') || s.startsWith('https://')) return true;
  return /^[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/i.test(s);
}

function isEmbedBlockedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      parsed.protocol === 'http:'
    ) {
      return true;
    }
    return KNOWN_IFRAME_BLOCKED_HOSTS.some(
      (h) => parsed.hostname === h || parsed.hostname.endsWith(`.${h}`)
    );
  } catch {
    return true;
  }
}

const LAUNCH_CARDS: {
  id: LaunchpadToolId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'review-preview', label: 'Review & Preview', icon: Eye },
  { id: 'open-file', label: 'Open File', icon: FolderOpen },
  { id: 'terminal', label: 'Terminal', icon: SquareTerminal },
  { id: 'browser', label: 'Browser', icon: Globe },
];

function computeLineDiff(
  originalText: string,
  modifiedText: string
): { type: 'same' | 'add' | 'del'; text: string }[] {
  const a = originalText.split('\n');
  const b = modifiedText.split('\n');
  const rows: { type: 'same' | 'add' | 'del'; text: string }[] = [];
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i += 1) {
    const left = a[i];
    const right = b[i];
    if (left === right) {
      if (left !== undefined) rows.push({ type: 'same', text: left });
    } else {
      if (left !== undefined) rows.push({ type: 'del', text: left });
      if (right !== undefined) rows.push({ type: 'add', text: right });
    }
  }
  return rows.slice(0, 120);
}


function openExternalDesktop(url: string) {
  try {
    const api = window.avenquisDesktop as
      | (typeof window.avenquisDesktop & { openExternal?: (u: string) => void })
      | undefined;
    if (api && typeof api.openExternal === 'function') {
      api.openExternal(url);
      return true;
    }
  } catch {}
  return false;
}

function RightSplitPanelInstance({
  tabs,
  activeTabId,
  maximized,
  onSelectTab,
  onCloseTab,
  onAddNewTab,
  onLaunchTool,
  onOpenFileOrUrl,
  onToggleMaximize,
  onClosePanel,
}: RightSplitPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  // Open File + Shared Active Document State (also powers Review & Preview)
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFileMeta[]>([]);
  const [fileFilter, setFileFilter] = useState('');
  const [filesLoading, setFilesLoading] = useState(false);
  const [activeFilePath, setActiveFilePath] = useState('package.json');
  const [activeFileSource, setActiveFileSource] = useState<'workspace' | 'local'>('workspace');
  const [originalFileContent, setOriginalFileContent] = useState('');
  const [editedFileContent, setEditedFileContent] = useState('');
  const [fileStatus, setFileStatus] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const localFileInputRef = useRef<HTMLInputElement>(null);

  // Review & Preview State
  const [reviewMode, setReviewMode] = useState<'review' | 'preview'>('review');
  const [reviewApproved, setReviewApproved] = useState(false);

  // Real Interactive Terminal State
  const [terminalInput, setTerminalInput] = useState('');
  const [terminalBusy, setTerminalBusy] = useState(false);
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyCursor, setHistoryCursor] = useState(-1);
  const [terminalEntries, setTerminalEntries] = useState<TerminalEntry[]>([
    {
      id: 'init-1',
      kind: 'out',
      text: 'AVENQUIS Workspace Terminal â€” connected to project directory.',
    },
    {
      id: 'init-2',
      kind: 'out',
      text: 'Try: ls, pwd, cat package.json, npm run lint, npx tsc --noEmit, or help',
    },
  ]);
  const terminalEndRef = useRef<HTMLDivElement>(null);

  // Browser State
  const isDesktopRuntime = useIsDesktopRuntime();
  const [browserUrl, setBrowserUrl] = useState('https://www.google.com');
  const [browserAddressInput, setBrowserAddressInput] = useState('');
  const [homeSearchInput, setHomeSearchInput] = useState('');
  const [browserMode, setBrowserMode] = useState<'home' | 'reader' | 'iframe'>(
    'home'
  );
  const [browserReloadTick, setBrowserReloadTick] = useState(0);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseSnapshot, setBrowseSnapshot] = useState<BrowseSnapshot | null>(
    null
  );
  const [quickWaPhone, setQuickWaPhone] = useState('');
  const [quickWaText, setQuickWaText] = useState(
    'Reminder: Kindly share signed VAT / audit documents at your convenience.'
  );
  const [browserHistory, setBrowserHistory] = useState<string[]>(['home']);
  const [browserHistoryIdx, setBrowserHistoryIdx] = useState(0);
  const [appsMenuOpen, setAppsMenuOpen] = useState(false);
  const [searchPlusOpen, setSearchPlusOpen] = useState(false);
  const [banglaUi, setBanglaUi] = useState(false);
  const [aiSearchSummary, setAiSearchSummary] = useState<string | null>(null);
  const homeSearchInputRef = useRef<HTMLInputElement>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const explicitTabUrl =
    activeTab?.type === 'browser' && activeTab.urlOrPath
      ? activeTab.urlOrPath
      : null;
  const effectiveBrowserUrl = explicitTabUrl ?? browserUrl;

  const isConverterPreview =
    /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/api\/workspace\/convert\?/i
      .test(effectiveBrowserUrl) &&
    /[?&]preview=1(?:&|$)/.test(effectiveBrowserUrl);

  const browserFitRef = useRef<HTMLDivElement>(null);

  const [guestCanGoBack, setGuestCanGoBack] = useState(false);
  const [guestCanGoForward, setGuestCanGoForward] = useState(false);

  const getGuest = () =>
    browserFitRef.current?.querySelector('webview') as
      (HTMLElement & {
        getURL: () => string;
        canGoBack: () => boolean;
        canGoForward: () => boolean;
        goBack: () => void;
        goForward: () => void;
        reload: () => void;
      }) | null | undefined;


  useEffect(() => {
    const container = browserFitRef.current;
    if (!container || !isDesktopRuntime) return;

    const webview = container.querySelector('webview') as
      (HTMLElement & {
        setZoomFactor: (factor: number) => void;
      }) | null;

    if (!webview) return;

    let timer: ReturnType<typeof setTimeout>;
    let lastAppliedZoom: number | null = null;

    const fitContent = () => {
      const width = container.clientWidth;
      if (width <= 0) return;

      const zoom = isConverterPreview
        ? 1
        : Math.max(0.5, Math.min(1, width / 1120));

      if (lastAppliedZoom !== null &&
          Math.abs(lastAppliedZoom - zoom) < 0.02) return;

      try {
        webview.setZoomFactor(zoom);
        lastAppliedZoom = zoom;
      } catch {
        // Wait until the Electron guest is ready.
      }
    };

    const scheduleFit = () => {
      clearTimeout(timer);
      timer = setTimeout(fitContent, 80);
    };

    const observer = new ResizeObserver(scheduleFit);

    observer.observe(container);
    const syncGuestNavigation = () => {
    try {
      const guest = getGuest();
      if (!guest) return;

      setBrowserAddressInput(guest.getURL());
      setGuestCanGoBack(guest.canGoBack());
      setGuestCanGoForward(guest.canGoForward());
    } catch {
      // Guest still loading.
    }
  };

  webview.addEventListener('dom-ready', fitContent);
  webview.addEventListener('dom-ready', syncGuestNavigation);
  webview.addEventListener('did-navigate', syncGuestNavigation);
  webview.addEventListener('did-navigate-in-page', syncGuestNavigation);


    fitContent();

    return () => {
      clearTimeout(timer);
      observer.disconnect();
      webview.removeEventListener('dom-ready', fitContent);
   webview.removeEventListener('dom-ready', syncGuestNavigation);
   webview.removeEventListener('did-navigate', syncGuestNavigation);
   webview.removeEventListener('did-navigate-in-page', syncGuestNavigation);
    };

  }, [
    isDesktopRuntime,
    effectiveBrowserUrl,
    browserReloadTick,
    browserMode,
    explicitTabUrl,
    activeTab?.type
  ]);


  const loadFileByPath = async (relPath: string) => {
    setFileBusy(true);
    setFileError(null);
    setFileStatus(null);
    try {
      const res = await fetch(
        `/api/workspace/files?path=${encodeURIComponent(relPath)}`
      );
      const data = (await res.json()) as {
        ok?: boolean;
        path?: string;
        content?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || typeof data.content !== 'string') {
        throw new Error(data.error || 'Could not load file.');
      }
      setActiveFilePath(data.path || relPath);
      setActiveFileSource('workspace');
      setOriginalFileContent(data.content);
      setEditedFileContent(data.content);
      setReviewApproved(false);
      setFileStatus(`Loaded ${data.path || relPath}`);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Failed to load file.');
    } finally {
      setFileBusy(false);
    }
  };

  const loadWorkspaceFiles = async () => {
    setFilesLoading(true);
    setFileError(null);
    try {
      const res = await fetch('/api/workspace/files');
      const data = (await res.json()) as {
        ok?: boolean;
        files?: WorkspaceFileMeta[];
        error?: string;
      };
      if (!res.ok || !data.ok || !data.files) {
        throw new Error(data.error || 'Failed to list files.');
      }
      setWorkspaceFiles(data.files);
      if (!originalFileContent && data.files.length > 0) {
        const preferred =
          data.files.find((f) => f.path === 'package.json') || data.files[0];
        await loadFileByPath(preferred.path);
      }
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Failed to list files.');
    } finally {
      setFilesLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (
      (activeTab?.type === 'open-file' || activeTab?.type === 'review-preview') &&
      workspaceFiles.length === 0
    ) {
      fetch('/api/workspace/files')
        .then((r) => r.json())
        .then(
          (data: { ok?: boolean; files?: WorkspaceFileMeta[] }) => {
            if (cancelled || !data.ok || !data.files) return;
            setWorkspaceFiles(data.files);
            const preferred =
              data.files.find((f) => f.path === 'package.json') ||
              data.files[0];
            if (preferred) {
              return fetch(
                `/api/workspace/files?path=${encodeURIComponent(preferred.path)}`
              )
                .then((r) => r.json())
                .then(
                  (fileData: {
                    ok?: boolean;
                    path?: string;
                    content?: string;
                  }) => {
                    if (
                      cancelled ||
                      !fileData.ok ||
                      typeof fileData.content !== 'string'
                    ) {
                      return;
                    }
                    setActiveFilePath(fileData.path || preferred.path);
                    setActiveFileSource('workspace');
                    setOriginalFileContent(fileData.content);
                    setEditedFileContent(fileData.content);
                  }
                );
            }
            return undefined;
          }
        )
        .catch(() => {
          // Ignore silent initial load failure; user can retry via Refresh
        });
    }
    return () => {
      cancelled = true;
    };
  }, [activeTab?.type, workspaceFiles.length]);

  useEffect(() => {
    let cancelled = false;
    if (
      activeTab?.type === 'browser' &&
      !isDesktopRuntime &&
      (browserMode === 'reader' || Boolean(explicitTabUrl)) &&
      !effectiveBrowserUrl.startsWith('http://localhost') &&
      !effectiveBrowserUrl.startsWith('http://127.0.0.1') &&
      !isGoogleHomeUrl(effectiveBrowserUrl) &&
      !getInteractiveAppInfo(effectiveBrowserUrl) &&
      browseSnapshot?.url !== effectiveBrowserUrl &&
      !browseSnapshot?.searchQuery
    ) {
      fetch('/api/workspace/browse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: effectiveBrowserUrl }),
      })
        .then(async (res) => {
          const data = (await res.json()) as {
            ok?: boolean;
            status?: number;
            durationMs?: number;
            title?: string;
            preview?: string;
            links?: PageLinkItem[];
            error?: string;
          };
          if (cancelled) return;
          setBrowseSnapshot({
            url: effectiveBrowserUrl,
            ok: Boolean(data.ok),
            status: data.status ?? res.status,
            durationMs: data.durationMs ?? 0,
            title: data.title || effectiveBrowserUrl,
            preview: data.preview || '',
            links: data.links ?? [],
            error: data.error,
          });
        })
        .catch((err) => {
          if (cancelled) return;
          setBrowseSnapshot({
            url: effectiveBrowserUrl,
            ok: false,
            status: 502,
            durationMs: 0,
            title: effectiveBrowserUrl,
            preview: '',
            links: [],
            error: err instanceof Error ? err.message : 'Failed to fetch URL.',
          });
        });
    }
    return () => {
      cancelled = true;
    };
  }, [
    activeTab?.type,
    isDesktopRuntime,
    browserMode,
    effectiveBrowserUrl,
    explicitTabUrl,
    browseSnapshot?.url,
    browseSnapshot?.searchQuery,
  ]);

  const handleSaveWorkspaceFile = async () => {
    if (activeFileSource !== 'workspace' || !activeFilePath) return;
    setFileBusy(true);
    setFileError(null);
    setFileStatus(null);
    try {
      const res = await fetch('/api/workspace/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: activeFilePath,
          content: editedFileContent,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        bytes?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Save failed.');
      }
      setOriginalFileContent(editedFileContent);
      setReviewApproved(true);
      setFileStatus(`Saved ${activeFilePath} (${data.bytes ?? 0} bytes).`);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Failed to save file.');
    } finally {
      setFileBusy(false);
    }
  };

  const handleOpenLocalFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError(null);
    setFileStatus(null);
    try {
      const text = await file.text();
      setActiveFilePath(file.name);
      setActiveFileSource('local');
      setOriginalFileContent(text);
      setEditedFileContent(text);
      setReviewApproved(false);
      setFileStatus(`Opened local file "${file.name}" (${file.size} bytes).`);
    } catch {
      setFileError('Could not read the selected local file as text.');
    } finally {
      e.target.value = '';
    }
  };

  const executeTerminalCommand = async (rawCmd: string) => {
    const cmd = rawCmd.trim();
    if (!cmd) return;
    if (cmd.toLowerCase() === 'clear') {
      setTerminalEntries([]);
      setTerminalInput('');
      return;
    }

    setCmdHistory((prev) => [cmd, ...prev.slice(0, 29)]);
    setHistoryCursor(-1);
    setTerminalInput('');
    setTerminalEntries((prev) => [
      ...prev,
      { id: `cmd-${Date.now()}`, kind: 'cmd', text: cmd },
    ]);
    setTerminalBusy(true);

    try {
      const res = await fetch('/api/workspace/terminal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        output?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setTerminalEntries((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            kind: 'err',
            text: data.error || 'Command failed.',
          },
        ]);
      } else {
        setTerminalEntries((prev) => [
          ...prev,
          {
            id: `out-${Date.now()}`,
            kind: 'out',
            text: data.output || '(done)',
          },
        ]);
      }
    } catch (err) {
      setTerminalEntries((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          kind: 'err',
          text: err instanceof Error ? err.message : 'Terminal request failed.',
        },
      ]);
    } finally {
      setTerminalBusy(false);
      setTimeout(() => {
        terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 30);
    }
  };

  const pushBrowserHistory = (entry: string) => {
    setBrowserHistory((prev) => {
      const sliced = prev.slice(0, browserHistoryIdx + 1);
      if (sliced[sliced.length - 1] === entry) return sliced;
      const next = [...sliced, entry];
      setBrowserHistoryIdx(next.length - 1);
      return next;
    });
  };

  const resetBrowserToHome = (recordHistory: boolean = true) => {
    setBrowserMode('home');
    setBrowserAddressInput('');
    setBrowseSnapshot(null);
    setAiSearchSummary(null);
    setAppsMenuOpen(false);
    setSearchPlusOpen(false);
    if (recordHistory) {
      pushBrowserHistory('home');
    }
    if (activeTab?.urlOrPath) {
      onLaunchTool('browser', true);
    }
  };

  const fetchWebPreview = async (targetUrl: string) => {
    setAiSearchSummary(null);
    if (
      targetUrl.startsWith('http://localhost') ||
      targetUrl.startsWith('http://127.0.0.1')
    ) {
      setBrowserMode('iframe');
      return;
    }
    const interactiveApp = getInteractiveAppInfo(targetUrl);
    if (interactiveApp) {
      setBrowseSnapshot({
        url: targetUrl,
        ok: true,
        status: 200,
        durationMs: 0,
        title: interactiveApp.name,
        preview: '',
        links: [],
      });
      return;
    }
    setBrowseLoading(true);
    try {
      const res = await fetch('/api/workspace/browse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        status?: number;
        durationMs?: number;
        title?: string;
        preview?: string;
        links?: PageLinkItem[];
        error?: string;
      };
      setBrowseSnapshot({
        url: targetUrl,
        ok: Boolean(data.ok),
        status: data.status ?? res.status,
        durationMs: data.durationMs ?? 0,
        title: data.title || targetUrl,
        preview: data.preview || '',
        links: data.links ?? [],
        error: data.error,
      });
    } catch (err) {
      setBrowseSnapshot({
        url: targetUrl,
        ok: false,
        status: 502,
        durationMs: 0,
        title: targetUrl,
        preview: '',
        links: [],
        error: err instanceof Error ? err.message : 'Failed to fetch URL.',
      });
    } finally {
      setBrowseLoading(false);
    }
  };

  const runWebSearch = async (
    queryText: string,
    options?: { withAi?: boolean; recordHistory?: boolean }
  ) => {
    const clean = queryText.trim();
    if (!clean) return;
    const withAi = Boolean(options?.withAi);
    const recordHistory = options?.recordHistory ?? true;
    const googleUrl = `https://www.google.com/search?q=${encodeURIComponent(clean)}`;
    setBrowserUrl(googleUrl);
    setBrowserAddressInput(clean);
    setAppsMenuOpen(false);
    setSearchPlusOpen(false);
    setAiSearchSummary(null);
    if (recordHistory) {
      pushBrowserHistory(`search:${clean}`);
    }
    if (isDesktopRuntime) {
      if (activeTab?.type === 'browser') {
        onOpenFileOrUrl('Browser', googleUrl);
      }
      return;
    }

    setBrowserMode('reader');
    setBrowseLoading(true);
    try {
      const searchPromise = fetch('/api/workspace/browse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: clean }),
      });

      const aiPromise = withAi
        ? fetch('/api/agent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: `Provide a concise, practical summary (3-5 bullet points) answering this search query for a Bangladesh CA / audit & tax firm user: "${clean}"`,
            }),
          }).catch(() => null)
        : Promise.resolve(null);

      const [res, aiRes] = await Promise.all([searchPromise, aiPromise]);
      const data = (await res.json()) as {
        ok?: boolean;
        status?: number;
        durationMs?: number;
        googleSearchUrl?: string;
        results?: SearchResultItem[];
        error?: string;
      };
      if (aiRes && aiRes.ok) {
        const aiData = (await aiRes.json().catch(() => null)) as {
          reply?: string;
        } | null;
        if (aiData?.reply) {
          setAiSearchSummary(aiData.reply);
        }
      }
      setBrowseSnapshot({
        url: googleUrl,
        ok: Boolean(data.ok),
        status: data.status ?? res.status,
        durationMs: data.durationMs ?? 0,
        title: `Search: ${clean}`,
        preview: '',
        searchQuery: clean,
        googleSearchUrl: data.googleSearchUrl || googleUrl,
        results: data.results ?? [],
        error: data.error,
      });
    } catch (err) {
      setBrowseSnapshot({
        url: googleUrl,
        ok: false,
        status: 502,
        durationMs: 0,
        title: `Search: ${clean}`,
        preview: '',
        searchQuery: clean,
        googleSearchUrl: googleUrl,
        results: [],
        error: err instanceof Error ? err.message : 'Search failed.',
      });
    } finally {
      setBrowseLoading(false);
    }
  };

  const navigateBrowserTo = (
    targetUrl: string,
    recordHistory: boolean = true
  ) => {
    setAppsMenuOpen(false);
    setSearchPlusOpen(false);
    if (!isDesktopRuntime && isGoogleHomeUrl(targetUrl)) {
      resetBrowserToHome(recordHistory);
      return;
    }
    setBrowserUrl(targetUrl);
    setBrowserAddressInput(targetUrl);
    setBrowserMode('reader');
    if (recordHistory) {
      pushBrowserHistory(targetUrl);
    }
    if (activeTab?.type === 'browser') {
      onOpenFileOrUrl('Browser', targetUrl);
    }
    if (!isDesktopRuntime) {
      void fetchWebPreview(targetUrl);
    }
  };

  const navigateHistoryStep = (delta: -1 | 1) => {
    if (isDesktopRuntime) {
      try {
        const guest = getGuest();

        if (delta < 0 && guest?.canGoBack()) {
          guest.goBack();
          return;
        }

        if (delta > 0 && guest?.canGoForward()) {
          guest.goForward();
          return;
        }
      } catch {
        // Use workspace history as fallback.
      }
    }

    const nextIdx = browserHistoryIdx + delta;
    if (nextIdx < 0 || nextIdx >= browserHistory.length) return;
    setBrowserHistoryIdx(nextIdx);
    const target = browserHistory[nextIdx];
    if (target === 'home') {
      resetBrowserToHome(false);
    } else if (target.startsWith('search:')) {
      void runWebSearch(target.slice(7), { recordHistory: false });
    } else {
      navigateBrowserTo(target, false);
    }
  };

  const handleBrowserNavigate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = browserAddressInput.trim();
    if (!trimmed) {
      setBrowserMode('home');
      return;
    }
    if (!isLooksLikeUrl(trimmed)) {
      void runWebSearch(trimmed);
      return;
    }
    const normalized =
      trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? trimmed
        : `https://${trimmed}`;
    navigateBrowserTo(normalized);
  };

  const filteredQuickFiles = searchQuery.trim()
    ? QUICK_FILES.filter(
        (f) =>
          f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          f.path.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = searchQuery.trim();
    if (!val) return;
    if (filteredQuickFiles.length > 0) {
      const target = filteredQuickFiles[0];
      if (target.kind === 'url') {
        navigateBrowserTo(target.path);
      } else {
        onLaunchTool('open-file', true);
      }
    } else if (val.startsWith('http://') || val.startsWith('https://')) {
      navigateBrowserTo(val);
    } else {
      onLaunchTool('open-file', true);
      setFileFilter(val);
    }
    setSearchQuery('');
  };

  const filteredWorkspaceFiles = workspaceFiles.filter((f) => {
    const q = fileFilter.trim().toLowerCase();
    if (!q) return true;
    return f.path.toLowerCase().includes(q);
  });

  const hasUnsavedChanges = originalFileContent !== editedFileContent;
  const diffRows = computeLineDiff(originalFileContent, editedFileContent);
  const addedCount = diffRows.filter((r) => r.type === 'add').length;
  const deletedCount = diffRows.filter((r) => r.type === 'del').length;

  return (
    <section
      aria-label="Split tool panel"
      className="flex-1 w-full min-w-0 h-full bg-[#131314] border border-[#242427] rounded-xl flex flex-col overflow-hidden"
    >
      {/* Top Tab Bar */}
      <div className="h-10 shrink-0 border-b border-[#222225] px-2.5 flex items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab?.id;
            return (
              <div
                key={tab.id}
                onClick={() => onSelectTab(tab.id)}
                role="tab"
                aria-selected={isActive}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onSelectTab(tab.id);
                }}
                className={`group flex items-center gap-2 px-2.5 py-1 rounded-md text-xs cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#242426] text-neutral-100'
                    : 'text-neutral-400 hover:text-neutral-200 hover:bg-[#1c1c1e]'
                }`}
              >
                {tab.type === 'new-tab' && (
                  <Plus className="w-3 h-3 text-neutral-400 shrink-0" />
                )}
                <span className="truncate max-w-[140px]">{tab.title}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  aria-label={`Close ${tab.title}`}
                  className="text-neutral-500 hover:text-white rounded p-0.5 transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {tabs.length > 0 && (
            <button
              type="button"
              onClick={onAddNewTab}
              title="Open new tab"
              aria-label="Open new tab"
              className="w-6 h-6 rounded-md flex items-center justify-center text-neutral-500 hover:text-white hover:bg-[#1f1f22] transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Right Window Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleMaximize}
            title={maximized ? 'Restore split size' : 'Maximize split panel'}
            aria-label={maximized ? 'Restore split size' : 'Maximize split panel'}
            className="w-7 h-7 rounded-md flex items-center justify-center text-neutral-400 hover:text-white hover:bg-[#222225] transition-colors"
          >
            {maximized ? (
              <Minimize2 className="w-3.5 h-3.5 stroke-[1.75]" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 stroke-[1.75]" />
            )}
          </button>
          <button
            type="button"
            onClick={onClosePanel}
            title="Close split panel"
            aria-label="Close split panel"
            className="w-7 h-7 rounded-md flex items-center justify-center text-neutral-300 bg-[#232326] hover:text-white hover:bg-[#2c2c30] transition-colors"
          >
            <PanelRight className="w-3.5 h-3.5 stroke-[1.75]" />
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
        {!activeTab || activeTab.type === 'new-tab' ? (
          /* Launchpad */
          <div className="flex-1 flex flex-col items-center justify-center px-6 py-10">
            <div className="w-full max-w-[490px]">
              <form onSubmit={handleSearchSubmit} className="relative">
                <div className="flex items-center gap-2.5 bg-[#272729] border border-[#323235] focus-within:border-[#49494f] rounded-full px-4 py-2.5 transition-colors">
                  <Search className="w-4 h-4 text-neutral-400 shrink-0 stroke-[1.75]" />
                  <input
                    id="launchpad-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search files or enter a URL"
                    className="w-full bg-transparent text-[13px] text-white placeholder:text-neutral-400 focus:outline-none"
                  />
                  {searchQuery.trim() && (
                    <button
                      type="submit"
                      aria-label="Open search query"
                      className="text-neutral-400 hover:text-white transition-colors"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {filteredQuickFiles.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-2 rounded-xl bg-[#1e1e21] border border-[#323236] shadow-2xl py-1 z-30">
                    {filteredQuickFiles.map((file) => (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => {
                          if (file.kind === 'url') {
                            navigateBrowserTo(file.path);
                          } else {
                            onOpenFileOrUrl(file.name, file.path);
                          }
                          setSearchQuery('');
                        }}
                        className="w-full px-3.5 py-2 text-left hover:bg-[#2a2a2e] flex items-center justify-between gap-2 transition-colors"
                      >
                        <span className="text-xs text-white font-mono truncate">
                          {file.name}
                        </span>
                        <span className="text-[11px] text-neutral-500 truncate">
                          {file.path}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </form>

              <div className="flex items-center justify-between mt-7 mb-3 px-0.5 relative">
                <span className="text-xs font-medium text-neutral-200">
                  Open
                </span>
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((v) => !v)}
                  aria-label="Launchpad options"
                  className="w-6 h-6 rounded flex items-center justify-center text-neutral-400 hover:text-white hover:bg-[#222225] transition-colors"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>

                {moreMenuOpen && (
                  <div className="absolute right-0 top-full mt-1 w-52 rounded-lg bg-[#1e1e21] border border-[#323236] shadow-xl py-1 z-30">
                    <button
                      type="button"
                      onClick={() => {
                        onLaunchTool('review-preview', false);
                        setMoreMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-neutral-200 hover:bg-[#2a2a2e]"
                    >
                      Open Review & Preview tab
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onLaunchTool('terminal', false);
                        setMoreMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-neutral-200 hover:bg-[#2a2a2e]"
                    >
                      Open Terminal in new tab
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onLaunchTool('browser', false);
                        setMoreMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-neutral-200 hover:bg-[#2a2a2e]"
                    >
                      Open Browser in new tab
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {LAUNCH_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => onLaunchTool(card.id, true)}
                      className="group bg-[#1f1f21] hover:bg-[#262629] border border-[#2c2c2e] hover:border-[#3d3d43] rounded-xl px-3.5 py-3.5 text-left flex flex-col justify-between gap-3.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
                    >
                      <Icon className="w-4 h-4 text-neutral-300 group-hover:text-white stroke-[1.75] transition-colors" />
                      <span className="text-xs font-medium text-neutral-200 group-hover:text-white whitespace-nowrap truncate">
                        {card.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : activeTab.type === 'review-preview' ? (
          <div className="flex-1 flex flex-col p-4 space-y-3 min-h-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222225] pb-3">
              <div className="flex items-center gap-1 bg-[#1b1b1d] p-1 rounded-lg border border-[#2a2a2d]">
                <button
                  type="button"
                  onClick={() => setReviewMode('review')}
                  className={`px-3 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                    reviewMode === 'review'
                      ? 'bg-[#2a2a2e] text-white font-medium'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  Diff Review
                </button>
                <button
                  type="button"
                  onClick={() => setReviewMode('preview')}
                  className={`px-3 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                    reviewMode === 'preview'
                      ? 'bg-[#2a2a2e] text-white font-medium'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  Live Preview
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (reviewMode !== 'preview') {
                      setReviewMode('preview');
                      setTimeout(() => window.print(), 80);
                    } else {
                      window.print();
                    }
                  }}
                  title="Print document preview"
                  aria-label="Print document preview"
                  className="px-2.5 py-1 text-xs rounded-md text-neutral-300 hover:text-white hover:bg-[#2a2a2e] flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {hasUnsavedChanges && activeFileSource === 'workspace' && (
                  <button
                    type="button"
                    disabled={fileBusy}
                    onClick={() => void handleSaveWorkspaceFile()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save &amp; Approve</span>
                  </button>
                )}
                {!hasUnsavedChanges && (
                  <button
                    type="button"
                    onClick={() => setReviewApproved((v) => !v)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      reviewApproved
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-[#242428] hover:bg-[#2d2d33] text-neutral-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{reviewApproved ? 'Approved' : 'Mark Reviewed'}</span>
                  </button>
                )}
              </div>
            </div>

            {reviewMode === 'review' ? (
              <div className="flex-1 min-h-0 flex flex-col bg-[#18181a] border border-[#28282c] rounded-xl overflow-hidden font-mono text-xs">
                <div className="px-3.5 py-2 border-b border-[#242428] flex items-center justify-between text-neutral-400 shrink-0">
                  <span className="truncate">{activeFilePath}</span>
                  <span className="tabular-nums text-[11px] shrink-0">
                    +{addedCount} âˆ’{deletedCount}
                  </span>
                </div>
                <div className="flex-1 min-h-0 overflow-auto p-3.5 space-y-0.5 leading-relaxed">
                  {diffRows.length === 0 ? (
                    <p className="text-neutral-500">
                      Open a file in the Open File tab and edit lines to inspect live diffs here.
                    </p>
                  ) : (
                    diffRows.map((row, idx) => (
                      <div
                        key={idx}
                        className={
                          row.type === 'add'
                            ? 'text-emerald-400 bg-emerald-500/10 px-2 rounded'
                            : row.type === 'del'
                            ? 'text-red-400 bg-red-500/10 px-2 rounded'
                            : 'text-neutral-400 px-2'
                        }
                      >
                        <span className="select-none mr-2 opacity-60">
                          {row.type === 'add' ? '+' : row.type === 'del' ? '-' : ' '}
                        </span>
                        <span>{row.text}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div
                id="avenquis-printable-preview"
                className="flex-1 min-h-0 flex flex-col bg-[#18181a] border border-[#28282c] rounded-xl overflow-hidden"
              >
                <div className="px-3.5 py-2 border-b border-[#242428] flex items-center justify-between text-xs text-neutral-400">
                  <span className="font-mono truncate">{activeFilePath}</span>
                  <span className="text-[11px] text-neutral-500">
                    {activeFileSource === 'local' ? 'Local PC file' : 'Workspace file'}
                  </span>
                </div>
                <pre className="flex-1 min-h-0 overflow-auto p-4 text-xs font-mono text-neutral-200 whitespace-pre-wrap leading-relaxed">
                  {editedFileContent || 'Select or open a file to preview.'}
                </pre>
              </div>
            )}
          </div>
        ) : activeTab.type === 'open-file' ? (
          <div className="flex-1 min-h-0 flex flex-col p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[160px] bg-[#19191b] border border-[#2c2c32] rounded-lg px-2.5 py-1.5">
                <Search className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                <input
                  type="text"
                  value={fileFilter}
                  onChange={(e) => setFileFilter(e.target.value)}
                  placeholder="Filter workspace files..."
                  className="w-full bg-transparent text-xs text-white placeholder:text-neutral-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <input
                  ref={localFileInputRef}
                  type="file"
                  onChange={(e) => void handleOpenLocalFile(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => localFileInputRef.current?.click()}
                  className="h-8 px-2.5 rounded-lg bg-[#1e1e22] hover:bg-[#27272d] border border-[#2f2f37] text-xs text-neutral-200 flex items-center gap-1.5 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>From PC</span>
                </button>
                <button
                  type="button"
                  disabled={filesLoading}
                  onClick={() => void loadWorkspaceFiles()}
                  title="Refresh workspace file list"
                  className="h-8 px-2.5 rounded-lg bg-[#1e1e22] hover:bg-[#27272d] border border-[#2f2f37] text-xs text-neutral-200 flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${filesLoading ? 'animate-spin' : ''}`}
                  />
                </button>
                {activeFileSource === 'workspace' && (
                  <button
                    type="button"
                    disabled={fileBusy || !hasUnsavedChanges}
                    onClick={() => void handleSaveWorkspaceFile()}
                    className="h-8 px-3 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] disabled:opacity-45 text-xs text-white font-medium flex items-center gap-1.5 transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                )}
              </div>
            </div>

            {(fileStatus || fileError) && (
              <div
                className={`px-3 py-1.5 rounded-lg text-[11px] ${
                  fileError
                    ? 'bg-red-500/10 border border-red-500/30 text-red-200'
                    : 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-200'
                }`}
              >
                {fileError || fileStatus}
              </div>
            )}

            <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5 shrink-0">
              {filteredWorkspaceFiles.map((file) => {
                const isSel =
                  activeFileSource === 'workspace' &&
                  activeFilePath === file.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => void loadFileByPath(file.path)}
                    className={`w-full px-3 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors ${
                      isSel
                        ? 'bg-[#242428] text-white border border-[#35353b]'
                        : 'bg-[#19191b] text-neutral-400 hover:text-neutral-200 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-xs font-mono truncate">
                        {file.path}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500 shrink-0 tabular-nums">
                      {(file.size / 1024).toFixed(1)} KB
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 min-h-[180px] flex flex-col bg-[#18181a] border border-[#28282c] rounded-xl overflow-hidden">
              <div className="px-3 py-1.5 border-b border-[#242428] flex items-center justify-between text-[11px] text-neutral-400">
                <span className="font-mono truncate">{activeFilePath}</span>
                <span>
                  {hasUnsavedChanges ? 'Modified (unsaved)' : 'Synced'}
                </span>
              </div>
              <textarea
                value={editedFileContent}
                onChange={(e) => setEditedFileContent(e.target.value)}
                spellCheck={false}
                className="flex-1 w-full bg-transparent p-3.5 font-mono text-xs text-neutral-200 leading-relaxed focus:outline-none resize-none"
              />
            </div>
          </div>
        ) : activeTab.type === 'terminal' ? (
          <div className="flex-1 min-h-0 flex flex-col p-4 font-mono text-xs bg-[#111112]">
            <div className="flex flex-wrap gap-1.5 pb-2.5 mb-2.5 border-b border-[#202024]">
              {['ls', 'pwd', 'git status', 'npm run lint', 'npx tsc --noEmit', 'help'].map(
                (preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={terminalBusy}
                    onClick={() => void executeTerminalCommand(preset)}
                    className="px-2 py-1 rounded bg-[#1b1b1f] hover:bg-[#25252b] border border-[#2a2a32] text-[11px] text-neutral-300 transition-colors"
                  >
                    {preset}
                  </button>
                )
              )}
            </div>

            <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto pr-1">
              {terminalEntries.map((entry) => (
                <pre
                  key={entry.id}
                  className={`whitespace-pre-wrap break-words font-mono text-xs leading-relaxed ${
                    entry.kind === 'cmd'
                      ? 'text-white font-semibold pt-1'
                      : entry.kind === 'err'
                      ? 'text-red-300'
                      : 'text-neutral-300'
                  }`}
                >
                  {entry.kind === 'cmd' ? `$ ${entry.text}` : entry.text}
                </pre>
              ))}
              {terminalBusy && (
                <div className="text-neutral-500">Running...</div>
              )}
              <div ref={terminalEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void executeTerminalCommand(terminalInput);
              }}
              className="mt-3 pt-2.5 border-t border-[#242427] flex items-center gap-2"
            >
              <span className="text-blue-400 font-medium">$</span>
              <input
                type="text"
                value={terminalInput}
                disabled={terminalBusy}
                onChange={(e) => setTerminalInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp' && cmdHistory.length > 0) {
                    e.preventDefault();
                    const nextIdx = Math.min(
                      cmdHistory.length - 1,
                      historyCursor + 1
                    );
                    setHistoryCursor(nextIdx);
                    setTerminalInput(cmdHistory[nextIdx]);
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (historyCursor <= 0) {
                      setHistoryCursor(-1);
                      setTerminalInput('');
                    } else {
                      const nextIdx = historyCursor - 1;
                      setHistoryCursor(nextIdx);
                      setTerminalInput(cmdHistory[nextIdx]);
                    }
                  }
                }}
                placeholder="Type a command (ls, cat package.json, npm run lint, help)..."
                autoFocus
                className="flex-1 bg-transparent text-white placeholder:text-neutral-600 focus:outline-none"
              />
            </form>
          </div>
        ) : activeTab.type === 'browser' ? (
          <div className="flex-1 min-h-0 flex flex-col bg-[#202124] overflow-hidden">
            {/* Chrome Dark Navigation & Omnibox Bar */}
            <form
              onSubmit={handleBrowserNavigate}
              className="shrink-0 bg-[#1b1c1f] border-b border-[#2d2e33] px-2.5 py-1.5 flex items-center gap-1.5"
            >
              <button
                type="button"
                disabled={!guestCanGoBack && browserHistoryIdx <= 0}
                onClick={() => navigateHistoryStep(-1)}
                title="Back"
                aria-label="Back"
                className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-300 hover:bg-[#2a2b30] disabled:opacity-35 transition-colors shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!guestCanGoForward && browserHistoryIdx >= browserHistory.length - 1}
                onClick={() => navigateHistoryStep(1)}
                title="Forward"
                aria-label="Forward"
                className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-300 hover:bg-[#2a2b30] disabled:opacity-35 transition-colors shrink-0"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isDesktopRuntime) {
    try {
      const guest = getGuest();
      if (guest) {
        guest.reload();
        return;
      }
    } catch {}
  }

  setBrowserReloadTick((t) => t + 1);
                  if (!isDesktopRuntime && browserMode === 'reader') {
                    if (browseSnapshot?.searchQuery) {
                      void runWebSearch(browseSnapshot.searchQuery, {
                        recordHistory: false,
                      });
                    } else {
                      void fetchWebPreview(effectiveBrowserUrl);
                    }
                  }
                }}
                title="Reload"
                aria-label="Reload page"
                className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-300 hover:bg-[#2a2b30] transition-colors shrink-0"
              >
                <RotateCw
                  className={`w-3.5 h-3.5 ${browseLoading ? 'animate-spin' : ''}`}
                />
              </button>

              <div className="flex-1 flex items-center gap-2 bg-[#28292d] border border-[#383a41] focus-within:border-[#6a90ff] rounded-full px-3 py-1 min-w-0">
                <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                <input
                  type="text"
                  value={browserAddressInput}
                  onChange={(e) => setBrowserAddressInput(e.target.value)}
                  placeholder="https://www.google.com/ or search..."
                  className="w-full bg-transparent text-xs text-neutral-100 placeholder:text-neutral-500 focus:outline-none min-w-0"
                />
              </div>

              {!isDesktopRuntime && browserMode !== 'home' && (
                <div className="hidden md:flex items-center gap-0.5 bg-[#242529] border border-[#34363d] rounded-full p-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setBrowserMode('reader');
                      void fetchWebPreview(effectiveBrowserUrl);
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] transition-colors ${
                      browserMode === 'reader' || Boolean(explicitTabUrl)
                        ? 'bg-[#353740] text-white font-medium'
                        : 'text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    Live
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrowserMode('iframe')}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] transition-colors ${
                      browserMode === 'iframe'
                        ? 'bg-[#353740] text-white font-medium'
                        : 'text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    Embed
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => resetBrowserToHome(true)}
                title="Google Home"
                aria-label="Google Home"
                className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-300 hover:bg-[#2a2b30] transition-colors shrink-0"
              >
                <Home className="w-3.5 h-3.5" />
              </button>
              <a
                href={effectiveBrowserUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open in Chrome"
                aria-label="Open in Chrome"
                className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-300 hover:bg-[#2a2b30] transition-colors shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </form>

            {/* Chrome Dark Workspace Body (Left Icon Rail + Viewport) */}
            <div className="flex-1 min-h-0 flex overflow-hidden">
              <aside
                aria-label="Chrome sidebar"
                className="w-11 shrink-0 bg-[#1b1c1f] border-r border-[#2b2c31] py-3 flex flex-col items-center justify-between"
              >
                <div className="flex flex-col items-center gap-3">
                  <button
                    type="button"
                    onClick={() => resetBrowserToHome(true)}
                    title="Google Home"
                    className="w-8 h-8 rounded-full hover:bg-[#2a2b30] flex items-center justify-center transition-colors"
                  >
                    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetBrowserToHome(true);
                      setTimeout(() => homeSearchInputRef.current?.focus(), 40);
                    }}
                    title="New Google Search"
                    aria-label="New Google Search"
                    className="w-8 h-8 rounded-full text-neutral-400 hover:text-white hover:bg-[#2a2b30] flex items-center justify-center transition-colors"
                  >
                    <SquarePen className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setAppsMenuOpen((v) => !v)}
                  title="Portals & Settings"
                  aria-label="Portals & Settings"
                  className="w-8 h-8 rounded-full text-neutral-400 hover:text-white hover:bg-[#2a2b30] flex items-center justify-center transition-colors"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </aside>

              {/* Main Chrome Content Viewport */}
              <div className="flex-1 min-w-0 min-h-0 flex flex-col relative bg-[#202124]">
                {isDesktopRuntime &&
                (browserMode !== 'home' || Boolean(explicitTabUrl)) ? (
                  <div ref={browserFitRef} className="relative flex-1 min-w-0 min-h-0 w-full bg-white flex flex-col overflow-hidden">
                    {React.createElement('webview', {
                      key: `${effectiveBrowserUrl}-${browserReloadTick}`,
                      src: effectiveBrowserUrl,
                      partition: isConverterPreview
                        ? 'avenquis-converter-preview'
                        : 'persist:avenquis-workspace',
                      useragent:
                        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                      allowpopups: 'true',
                      className: 'absolute inset-0 w-full h-full min-w-0 min-h-0 flex',
                    })}
                  </div>
                ) : browserMode === 'home' && !explicitTabUrl ? (
                  <div className="flex-1 min-h-0 flex flex-col justify-between overflow-y-auto">
                    {/* Top-Right Google Header Links */}
                    <header className="px-5 pt-3.5 flex items-center justify-end gap-4 text-xs text-neutral-200 relative">
                      <button
                        type="button"
                        onClick={() =>
                          navigateBrowserTo('https://mail.google.com')
                        }
                        className="hover:underline"
                      >
                        Gmail
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigateBrowserTo('https://web.whatsapp.com')
                        }
                        className="hover:underline"
                      >
                        WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => setAppsMenuOpen((v) => !v)}
                        title="Google & Firm Apps"
                        aria-label="Google & Firm Apps"
                        className="w-8 h-8 rounded-full hover:bg-[#303134] flex items-center justify-center text-neutral-300 transition-colors"
                      >
                        <LayoutGrid className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateBrowserTo('https://www.google.com')}
                        className="px-4 py-1.5 rounded-full bg-[#c2e7ff] hover:bg-[#d3eeff] text-[#001d35] font-medium text-xs transition-colors"
                      >
                        {isDesktopRuntime ? 'Open Google' : 'Open Chrome'}
                      </button>

                      {appsMenuOpen && (
                        <div className="absolute right-4 top-12 w-64 rounded-2xl bg-[#28292c] border border-[#3c4043] shadow-2xl p-3 z-30">
                          <p className="text-[11px] font-medium text-neutral-400 px-1 pb-2">
                            Workstation &amp; Regulatory Portals
                          </p>
                          <div className="grid grid-cols-3 gap-1.5">
                            {BROWSER_SHORTCUTS.map((item) => (
                              <button
                                key={item.url}
                                type="button"
                                onClick={() => {
                                  if (
                                    !isDesktopRuntime &&
                                    item.url === 'https://www.google.com'
                                  ) {
                                    setAppsMenuOpen(false);
                                    homeSearchInputRef.current?.focus();
                                  } else {
                                    navigateBrowserTo(item.url);
                                  }
                                }}
                                className="p-2 rounded-xl hover:bg-[#35373c] text-center transition-colors"
                              >
                                <Globe className="w-4 h-4 mx-auto text-[#8ab4f8] mb-1" />
                                <span className="block text-[11px] text-neutral-200 truncate">
                                  {item.label}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </header>

                    {/* Center Google Wordmark + Search Bar + 4 Chips */}
                    <div className="flex-1 flex flex-col items-center justify-center px-5 py-6">
                      <div className="w-full max-w-[540px] flex flex-col items-center space-y-6">
                        <h2 className="text-[48px] sm:text-[60px] font-medium tracking-tight text-white select-none leading-none">
                          Google
                        </h2>

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const val = homeSearchInput.trim();
                            if (!val) return;
                            if (isLooksLikeUrl(val)) {
                              const normalized =
                                val.startsWith('http://') ||
                                val.startsWith('https://')
                                  ? val
                                  : `https://${val}`;
                              navigateBrowserTo(normalized);
                            } else {
                              void runWebSearch(val);
                            }
                          }}
                          className="w-full relative"
                        >
                          <div className="flex items-center gap-2 bg-[#303134] hover:bg-[#36383c] focus-within:bg-[#303134] border border-[#47494e] focus-within:border-[#6a90ff] rounded-full px-3.5 py-2 shadow-lg transition-colors">
                            <button
                              type="button"
                              onClick={() => setSearchPlusOpen((v) => !v)}
                              title="Quick portal shortcuts"
                              aria-label="Quick portal shortcuts"
                              className="w-7 h-7 rounded-full hover:bg-[#414348] flex items-center justify-center text-neutral-300 shrink-0 transition-colors"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                            <input
                              ref={homeSearchInputRef}
                              type="text"
                              value={homeSearchInput}
                              onChange={(e) => setHomeSearchInput(e.target.value)}
                              placeholder={
                                banglaUi
                                  ? 'Google-à¦ à¦–à§à¦à¦œà§à¦¨ à¦¬à¦¾ à¦“à§Ÿà§‡à¦¬à¦¸à¦¾à¦‡à¦Ÿ à¦²à¦¿à¦–à§à¦¨...'
                                  : 'Ask Google'
                              }
                              className="flex-1 bg-transparent text-sm text-white placeholder:text-neutral-400 focus:outline-none min-w-0"
                            />
                            {homeSearchInput && (
                              <button
                                type="button"
                                onClick={() => setHomeSearchInput('')}
                                aria-label="Clear search"
                                className="w-6 h-6 rounded-full hover:bg-[#414348] flex items-center justify-center text-neutral-400 hover:text-white"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setHomeSearchInput(
                                  'Bangladesh NBR VAT Mushak 9.1 circular'
                                );
                                homeSearchInputRef.current?.focus();
                              }}
                              title="Quick VAT query"
                              aria-label="Quick VAT query"
                              className="w-7 h-7 rounded-full hover:bg-[#414348] hidden sm:flex items-center justify-center text-neutral-300 shrink-0 transition-colors"
                            >
                              <Mic className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => navigateBrowserTo('https://nbr.gov.bd')}
                              title="Open NBR Portal"
                              aria-label="Open NBR Portal"
                              className="w-7 h-7 rounded-full hover:bg-[#414348] hidden sm:flex items-center justify-center text-neutral-300 shrink-0 transition-colors"
                            >
                              <Camera className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const q =
                                  homeSearchInput.trim() ||
                                  'Bangladesh NBR VAT Mushak 9.1 and ICAB audit requirements';
                                void runWebSearch(q, { withAi: true });
                              }}
                              className="px-3 py-1 rounded-full bg-[#3c4043] hover:bg-[#4a4e53] border border-[#54585d] text-xs text-white font-medium flex items-center gap-1.5 shrink-0 transition-colors"
                            >
                              <Sparkles className="w-3 h-3 text-[#8ab4f8]" />
                              <span>AI Mode</span>
                            </button>
                          </div>

                          {searchPlusOpen && (
                            <div className="absolute left-0 top-full mt-2 w-64 rounded-xl bg-[#28292c] border border-[#3c4043] shadow-2xl p-1.5 z-30">
                              {BROWSER_SHORTCUTS.map((s) => (
                                <button
                                  key={s.url}
                                  type="button"
                                  onClick={() => navigateBrowserTo(s.url)}
                                  className="w-full px-3 py-1.5 rounded-lg text-left text-xs text-neutral-200 hover:bg-[#35373c] flex items-center justify-between"
                                >
                                  <span>{s.label}</span>
                                  <span className="text-[10px] text-neutral-500">
                                    {s.subtitle}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </form>

                        {/* 4 Chrome-Style Shortcut Action Buttons */}
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              navigateBrowserTo('https://web.whatsapp.com')
                            }
                            className="px-3.5 py-2 rounded-lg bg-[#303134] hover:bg-[#3c4043] border border-[#3c4043] text-xs text-neutral-200 flex items-center gap-1.5 transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />
                            <span>
                              {banglaUi ? 'à¦¹à§‹à§Ÿà¦¾à¦Ÿà¦¸à¦…à§à¦¯à¦¾à¦ª à¦“à§Ÿà§‡à¦¬' : 'WhatsApp Web'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigateBrowserTo('https://app.rjsc.gov.bd')
                            }
                            className="px-3.5 py-2 rounded-lg bg-[#303134] hover:bg-[#3c4043] border border-[#3c4043] text-xs text-neutral-200 flex items-center gap-1.5 transition-colors"
                          >
                            <Globe className="w-3.5 h-3.5 text-[#8ab4f8]" />
                            <span>
                              {banglaUi ? 'à¦†à¦°à¦œà§‡à¦à¦¸à¦¸à¦¿ à¦ªà§‹à¦°à§à¦Ÿà¦¾à¦²' : 'RJSC e-Filing'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigateBrowserTo('https://nbr.gov.bd')
                            }
                            className="px-3.5 py-2 rounded-lg bg-[#303134] hover:bg-[#3c4043] border border-[#3c4043] text-xs text-neutral-200 flex items-center gap-1.5 transition-colors"
                          >
                            <Search className="w-3.5 h-3.5 text-amber-300" />
                            <span>
                              {banglaUi ? 'à¦à¦¨à¦¬à¦¿à¦†à¦° / à¦­à§à¦¯à¦¾à¦Ÿ' : 'NBR / VAT'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void runWebSearch(
                                homeSearchInput.trim() ||
                                  'ICAB Bangladesh audit circular NBR VAT'
                              )
                            }
                            className="px-3.5 py-2 rounded-lg bg-[#303134] hover:bg-[#3c4043] border border-[#3c4043] text-xs text-neutral-200 transition-colors"
                          >
                            {banglaUi ? 'à¦¤à¦¾à§Žà¦•à§à¦·à¦£à¦¿à¦• à¦…à¦¨à§à¦¸à¦¨à§à¦§à¦¾à¦¨' : "I'm Feeling Lucky"}
                          </button>
                        </div>

                        <p className="text-xs text-neutral-400">
                          Google offered in:{' '}
                          <button
                            type="button"
                            onClick={() => setBanglaUi((v) => !v)}
                            className="text-[#8ab4f8] hover:underline"
                          >
                            {banglaUi ? 'English' : 'à¦¬à¦¾à¦‚à¦²à¦¾'}
                          </button>
                        </p>
                      </div>
                    </div>

                    {/* Chrome Dark Bottom Footer */}
                    <footer className="shrink-0 bg-[#171717] border-t border-[#2b2c30] text-[11px] text-[#9aa0a6]">
                      <div className="px-5 py-2 border-b border-[#26272b]">
                        Bangladesh
                      </div>
                      <div className="px-5 py-2 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-4">
                          <button
                            type="button"
                            onClick={() =>
                              navigateBrowserTo('https://www.icab.org.bd')
                            }
                            className="hover:underline"
                          >
                            ICAB
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigateBrowserTo('https://www.eprocure.gov.bd')
                            }
                            className="hover:underline"
                          >
                            e-GP Tender
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigateBrowserTo('https://app.rjsc.gov.bd')
                            }
                            className="hover:underline"
                          >
                            RJSC
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigateBrowserTo('https://nbr.gov.bd')
                            }
                            className="hover:underline"
                          >
                            NBR VAT
                          </button>
                        </div>
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            onClick={() =>
                              navigateBrowserTo('https://web.whatsapp.com')
                            }
                            className="hover:underline"
                          >
                            WhatsApp Web
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigateBrowserTo('https://www.google.com')
                            }
                            className="hover:underline"
                          >
                            Google.com
                          </button>
                        </div>
                      </div>
                    </footer>
                  </div>
                ) : browserMode === 'iframe' ? (
                  isEmbedBlockedUrl(effectiveBrowserUrl) ? (
                    <div className="flex-1 min-h-[340px] p-6 flex flex-col items-center justify-center text-center space-y-4">
                      <div className="w-11 h-11 rounded-2xl bg-[#2a2b30] border border-[#3a3c42] flex items-center justify-center text-neutral-300">
                        <Globe className="w-5 h-5" />
                      </div>
                      <div className="max-w-sm space-y-1.5">
                        <p className="text-sm font-medium text-white">
                          {effectiveBrowserUrl} blocks embedded frames in Chrome
                        </p>
                        <p className="text-xs text-neutral-400 leading-relaxed">
                          Sites like Google, WhatsApp Web, and NBR block iframe embedding in web browsers (built-in Chromium opens them directly in the Windows .exe app).
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <a
                          href={effectiveBrowserUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-4 py-2 rounded-full bg-[#8ab4f8] hover:bg-[#9fc2fa] text-[#0b1b33] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                        >
                          <span>Open in Chrome Tab</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setBrowserMode('reader');
                            void fetchWebPreview(effectiveBrowserUrl);
                          }}
                          className="px-4 py-2 rounded-full bg-[#303134] hover:bg-[#3c4043] border border-[#4a4d52] text-xs text-neutral-200 transition-colors"
                        >
                          Read Live Content Here
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 min-h-[340px] bg-white flex flex-col">
                      <iframe
                        key={`${effectiveBrowserUrl}-${browserReloadTick}`}
                        src={effectiveBrowserUrl}
                        title="Built-in browser frame"
                        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                        className="w-full h-full flex-1 border-0"
                      />
                    </div>
                  )
                ) : (() => {
                  const interactiveApp = getInteractiveAppInfo(effectiveBrowserUrl);
                  if (interactiveApp) {
                    const waQuickUrl =
                      interactiveApp.isWhatsApp &&
                      quickWaPhone.replace(/\D/g, '').length >= 7
                        ? buildWhatsAppQuickLink(quickWaPhone, quickWaText)
                        : 'https://web.whatsapp.com';
                    return (
                      <div className="flex-1 min-h-[340px] p-6 flex flex-col items-center justify-center overflow-y-auto">
                        <div className="w-full max-w-md space-y-5 text-center">
                          <div className="mx-auto w-12 h-12 rounded-2xl bg-[#1f2924] border border-[#2d4a3a] flex items-center justify-center text-[#25D366]">
                            {interactiveApp.isWhatsApp ? (
                              <MessageCircle className="w-6 h-6" />
                            ) : (
                              <Globe className="w-6 h-6 text-[#8ab4f8]" />
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <h3 className="text-base font-semibold text-white">
                              {interactiveApp.name}
                            </h3>
                            <p className="text-xs text-neutral-400 leading-relaxed">
                              {interactiveApp.description}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-center gap-2">
                            <a
                              href={effectiveBrowserUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-4 py-2 rounded-full bg-[#25D366] hover:bg-[#20bd5a] text-[#09180e] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                            >
                              <span>Open {interactiveApp.name} in Chrome</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => resetBrowserToHome(true)}
                              className="px-4 py-2 rounded-full bg-[#303134] hover:bg-[#3c4043] border border-[#4a4d52] text-xs text-neutral-200 transition-colors"
                            >
                              Back to Google
                            </button>
                          </div>

                          {interactiveApp.isWhatsApp && (
                            <div className="text-left bg-[#17181b] border border-[#2d2f36] rounded-2xl p-4 space-y-2.5">
                              <p className="text-xs font-medium text-neutral-200">
                                Quick Chat Launcher (1-click message in WhatsApp Web)
                              </p>
                              <input
                                type="tel"
                                value={quickWaPhone}
                                onChange={(e) => setQuickWaPhone(e.target.value)}
                                placeholder="Client number (e.g. 01711002233 or +8801711002233)"
                                className="w-full bg-[#24262b] border border-[#383a42] rounded-lg px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none"
                              />
                              <textarea
                                rows={2}
                                value={quickWaText}
                                onChange={(e) => setQuickWaText(e.target.value)}
                                className="w-full bg-[#24262b] border border-[#383a42] rounded-lg px-3 py-2 text-xs text-white focus:outline-none resize-none"
                              />
                              <a
                                href={waQuickUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full h-8 rounded-full bg-[#1b3324] hover:bg-[#22412e] border border-[#25D366]/40 text-[#7ef3a9] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <span>
                                  {quickWaPhone.replace(/\D/g, '').length >= 7
                                    ? `Open Chat (${quickWaPhone}) in WhatsApp Web`
                                    : 'Open WhatsApp Web'}
                                </span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="flex-1 min-h-0 p-4 flex flex-col gap-3 overflow-hidden">
                      <div className="flex items-center justify-between gap-2 text-xs text-neutral-400 border-b border-[#2e3036] pb-2.5 shrink-0">
                        <span className="font-mono truncate text-neutral-200">
                          {browseSnapshot?.title || effectiveBrowserUrl}
                        </span>
                        <div className="flex items-center gap-2.5 shrink-0">
                          {browseSnapshot && (
                            <span
                              className={`text-[11px] font-mono tabular-nums ${
                                browseSnapshot.ok
                                  ? 'text-emerald-400'
                                  : 'text-amber-300'
                              }`}
                            >
                              HTTP {browseSnapshot.status} Â· {browseSnapshot.durationMs}ms
                            </span>
                          )}
                          <a
                            href={browseSnapshot?.googleSearchUrl || effectiveBrowserUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open in Chrome tab"
                            className="text-[#8ab4f8] hover:underline flex items-center gap-1 text-[11px]"
                          >
                            <span>Open in Chrome</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>

                      {browseLoading || (!browseSnapshot && !isDesktopRuntime) ? (
                        <div className="flex-1 flex items-center justify-center text-xs text-neutral-400">
                          Loading live results...
                        </div>
                      ) : browseSnapshot?.results ? (
                        <div className="flex-1 min-h-0 overflow-auto space-y-3 pr-1">
                          {aiSearchSummary && (
                            <div className="p-3.5 rounded-2xl bg-[#1a2234] border border-[#32476b] space-y-1.5">
                              <div className="flex items-center gap-1.5 text-xs font-medium text-[#8ab4f8]">
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>AI Mode Summary</span>
                              </div>
                              <pre className="text-xs text-neutral-100 whitespace-pre-wrap leading-relaxed font-sans">
                                {aiSearchSummary}
                              </pre>
                            </div>
                          )}

                          {browseSnapshot.results.length === 0 ? (
                            <div className="py-8 text-center space-y-2.5">
                              <p className="text-xs text-neutral-400">
                                No instant snippets returned for &ldquo;{browseSnapshot.searchQuery}&rdquo;.
                              </p>
                              <a
                                href={browseSnapshot.googleSearchUrl || effectiveBrowserUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8ab4f8] hover:bg-[#9fc2fa] text-[#0b1b33] text-xs font-semibold"
                              >
                                <span>View on Google.com</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          ) : (
                            browseSnapshot.results.map((item, idx) => (
                              <div
                                key={`${item.url}-${idx}`}
                                className="p-3.5 rounded-2xl bg-[#18191c] border border-[#2c2e34] hover:border-[#3f424a] space-y-1 transition-colors"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => navigateBrowserTo(item.url)}
                                    className="text-left text-xs font-medium text-[#8ab4f8] hover:underline"
                                  >
                                    {item.title}
                                  </button>
                                  <a
                                    href={item.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Open in Chrome"
                                    className="text-neutral-500 hover:text-white shrink-0"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                </div>
                                <p className="text-[11px] font-mono text-emerald-400/80 truncate">
                                  {item.url}
                                </p>
                                {item.snippet && (
                                  <p className="text-xs text-neutral-300 leading-relaxed">
                                    {item.snippet}
                                  </p>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      ) : browseSnapshot && (!browseSnapshot.ok || browseSnapshot.error) ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-4 space-y-3">
                          <p className="text-xs text-amber-200 max-w-md leading-relaxed">
                            {browseSnapshot.error ||
                              `Could not load live preview (HTTP ${browseSnapshot.status}). Open directly in Chrome to interact with this portal.`}
                          </p>
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            <a
                              href={effectiveBrowserUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-4 py-2 rounded-full bg-[#8ab4f8] hover:bg-[#9fc2fa] text-[#0b1b33] text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <span>Open in Chrome Tab</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => resetBrowserToHome(true)}
                              className="px-4 py-2 rounded-full bg-[#303134] hover:bg-[#3c4043] border border-[#4a4d52] text-xs text-neutral-200"
                            >
                              Back to Google
                            </button>
                          </div>
                        </div>
                      ) : browseSnapshot ? (
                        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
                          {browseSnapshot.links && browseSnapshot.links.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pb-2 border-b border-[#2b2d33] max-h-24 overflow-y-auto shrink-0">
                              {browseSnapshot.links.slice(0, 12).map((lnk, idx) => (
                                <button
                                  key={`${lnk.url}-${idx}`}
                                  type="button"
                                  onClick={() => navigateBrowserTo(lnk.url)}
                                  title={lnk.url}
                                  className="px-2.5 py-1 rounded-full bg-[#2a2b30] hover:bg-[#363840] border border-[#3b3d45] text-[11px] text-[#8ab4f8] truncate max-w-[200px] transition-colors"
                                >
                                  {lnk.label}
                                </button>
                              ))}
                            </div>
                          )}
                          <pre className="flex-1 min-h-0 overflow-auto text-xs text-neutral-200 whitespace-pre-wrap leading-relaxed font-sans">
                            {browseSnapshot.preview}
                          </pre>
                        </div>
                      ) : null}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs text-neutral-400 pb-2 border-b border-[#242427]">
              <Globe className="w-3.5 h-3.5" />
              <span className="font-mono truncate">
                {activeTab.urlOrPath ?? activeTab.title}
              </span>
            </div>
            <div className="bg-[#18181a] border border-[#28282c] rounded-xl p-4 font-mono text-xs text-neutral-300 leading-relaxed">
              {`// Previewing ${activeTab.title}`}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}




export default function RightSplitPanel(
  props: RightSplitPanelProps
) {
  if (props.tabs.length === 0) {
    return <RightSplitPanelInstance {...props} />;
  }

  const selectedId =
    props.tabs.find(t => t.id === props.activeTabId)?.id ??
    props.tabs[0].id;

  return (
    <div className="relative flex-1 w-full h-full min-w-0 min-h-0 overflow-hidden">
      {props.tabs.map(tab => {
        const selected = tab.id === selectedId;

        return (
          <div
            key={tab.id}
            aria-hidden={!selected}
            className="absolute inset-0 flex w-full h-full min-w-0 min-h-0"
            style={{
              visibility: selected ? 'visible' : 'hidden',
              pointerEvents: selected ? 'auto' : 'none',
              zIndex: selected ? 1 : 0
            }}
          >
            <RightSplitPanelInstance
              {...props}
              activeTabId={tab.id}
            />
          </div>
        );
      })}
    </div>
  );
}
