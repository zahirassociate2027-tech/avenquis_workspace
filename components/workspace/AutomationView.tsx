'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileSpreadsheet,
  FileSearch,
  Filter,
  FolderOpen,
  GitFork,
  Lock,
  Mail,
  MessageSquare,
  PanelRightOpen,
  Play,
  RotateCw,
  Send,
  ShieldCheck,
  Square,
  Tag,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  AutomationActionMode,
  AutomationConfig,
  AutomationLogEntry,
  AutomationStatusSnapshot,
} from '@/lib/automation-types';

type InspectorTarget =
  | 'trigger'
  | 'gmail'
  | 'whatsapp'
  | 'drive'
  | 'rules'
  | 'output';

interface ConnectorPath {
  id: string;
  d: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dashed?: boolean;
  active: boolean;
  arrow?: boolean;
  diamondStart?: boolean;
}

interface AutomationViewProps {
  snapshot: AutomationStatusSnapshot | null;
  loading: boolean;
  actionPending: boolean;
  error: string | null;
  splitOpen: boolean;
  onOpenSplit: () => void;
  googleConnected: boolean;
  connectedEmail?: string | null;
  onStartLoop: () => Promise<void>;
  onStopLoop: () => Promise<void>;
  onRunOnce: () => Promise<void>;
  onSaveConfig: (patch: {
    permissions?: Partial<AutomationConfig['permissions']>;
    rules?: Partial<AutomationConfig['rules']>;
  }) => Promise<void>;
  onClearLogs: () => Promise<void>;
  onIngestWhatsApp: (payload: {
    sender: string;
    text: string;
    attachmentName?: string;
  }) => Promise<void>;
  onOpenIntegration: (id: 'gmail' | 'whatsapp') => void;
}

function formatTimeShort(iso: string | null): string {
  if (!iso) return '--:--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--:--';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function parseCsvList(input: string, ensureDotPrefix = false): string[] {
  const parts = input
    .split(/[\n,]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const normalized = ensureDotPrefix
    ? parts.map((p) => (p.startsWith('.') ? p : `.${p}`))
    : parts;
  return Array.from(new Set(normalized));
}

export default function AutomationView({
  snapshot,
  loading,
  actionPending,
  error,
  splitOpen,
  onOpenSplit,
  googleConnected,
  connectedEmail,
  onStartLoop,
  onStopLoop,
  onRunOnce,
  onSaveConfig,
  onClearLogs,
  onIngestWhatsApp,
  onOpenIntegration,
}: AutomationViewProps) {
  const [selectedTarget, setSelectedTarget] = useState<InspectorTarget | null>(
    null
  );
  const [feedFilter, setFeedFilter] = useState<
    'All' | 'Gmail' | 'WhatsApp' | 'Drive' | 'System' | 'Saved'
  >('All');
  const [feedOpen, setFeedOpen] = useState(true);

  // Responsive n8n connector anchor refs
  const graphContainerRef = useRef<HTMLDivElement>(null);
  const triggerNodeRef = useRef<HTMLDivElement>(null);
  const collectorsHubRef = useRef<HTMLDivElement>(null);
  const routerNodeRef = useRef<HTMLDivElement>(null);
  const saveNodeRef = useRef<HTMLDivElement>(null);
  const replyNodeRef = useRef<HTMLDivElement>(null);
  const keywordsSubRef = useRef<HTMLButtonElement>(null);
  const filesSubRef = useRef<HTMLButtonElement>(null);
  const whitelistSubRef = useRef<HTMLButtonElement>(null);
  const [connectorPaths, setConnectorPaths] = useState<ConnectorPath[]>([]);

  const config = snapshot?.config;
  const configVersion = config?.updatedAt ?? 'init';
  const [draftState, setDraftState] = useState<{
    version: string;
    keywordsText: string;
    extensionsText: string;
    whitelistText: string;
    templateReply: string;
  } | null>(null);

  const activeDraft = useMemo(() => {
    if (draftState && draftState.version === configVersion) {
      return draftState;
    }
    return {
      version: configVersion,
      keywordsText: (config?.rules.keywords ?? []).join(', '),
      extensionsText: (config?.rules.extensions ?? []).join(', '),
      whitelistText: (config?.permissions.whitelist ?? []).join(', '),
      templateReply: config?.rules.templateReply ?? '',
    };
  }, [config, configVersion, draftState]);

  const updateDraft = (
    patch: Partial<{
      keywordsText: string;
      extensionsText: string;
      whitelistText: string;
      templateReply: string;
    }>
  ) => {
    setDraftState({
      ...activeDraft,
      version: configVersion,
      ...patch,
    });
  };

  // Optional incoming WhatsApp queue input (100% deterministic rule check, zero AI)
  const [waSender, setWaSender] = useState('+8801711002233');
  const [waText, setWaText] = useState('');
  const [waAttachment, setWaAttachment] = useState('');

  const lockStatus = snapshot?.lockStatus ?? 'Idle';
  const isLoopEnabled = Boolean(config?.schedulerEnabled);
  const channels = useMemo(
    () =>
      config?.permissions.channels ?? {
        gmail: true,
        whatsapp: true,
        drive: true,
      },
    [config?.permissions.channels]
  );
  const actionMode: AutomationActionMode =
    config?.permissions.actionMode ?? 'collect_only';
  const anyChannelEnabled =
    channels.gmail || channels.whatsapp || channels.drive;

  useEffect(() => {
    const container = graphContainerRef.current;
    if (!container) return;

    const computePaths = () => {
      const cRect = container.getBoundingClientRect();
      const triggerEl = triggerNodeRef.current;
      const hubEl = collectorsHubRef.current;
      const routerEl = routerNodeRef.current;
      const saveEl = saveNodeRef.current;
      const replyEl = replyNodeRef.current;
      const kwEl = keywordsSubRef.current;
      const filesEl = filesSubRef.current;
      const wlEl = whitelistSubRef.current;

      if (
        !triggerEl ||
        !hubEl ||
        !routerEl ||
        !saveEl ||
        !replyEl ||
        !kwEl ||
        !filesEl ||
        !wlEl ||
        cRect.width === 0
      ) {
        return;
      }

      const rel = (el: HTMLElement) => {
        const r = el.getBoundingClientRect();
        return {
          left: r.left - cRect.left,
          right: r.right - cRect.left,
          top: r.top - cRect.top,
          bottom: r.bottom - cRect.top,
          cx: r.left - cRect.left + r.width / 2,
          cy: r.top - cRect.top + r.height / 2,
        };
      };

      const t = rel(triggerEl);
      const h = rel(hubEl);
      const r = rel(routerEl);
      const s = rel(saveEl);
      const rep = rel(replyEl);
      const kw = rel(kwEl);
      const fl = rel(filesEl);
      const wl = rel(wlEl);

      const hCurve = (x1: number, y1: number, x2: number, y2: number) => {
        const dx = Math.max(18, Math.abs(x2 - x1) * 0.52);
        return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
      };

      const vCurve = (x1: number, y1: number, x2: number, y2: number) => {
        const dy = Math.max(18, Math.abs(y2 - y1) * 0.52);
        return `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`;
      };

      const hubBottomY = h.bottom;
      const portLeftX = h.left + (h.right - h.left) * 0.22;
      const portMidX = h.cx;
      const portRightX = h.left + (h.right - h.left) * 0.78;

      setConnectorPaths([
        {
          id: 'trigger-hub',
          d: hCurve(t.right, t.cy, h.left, h.cy),
          x1: t.right,
          y1: t.cy,
          x2: h.left,
          y2: h.cy,
          active: anyChannelEnabled,
          arrow: true,
        },
        {
          id: 'hub-router',
          d: hCurve(h.right, h.cy, r.left, r.cy),
          x1: h.right,
          y1: h.cy,
          x2: r.left,
          y2: r.cy,
          active: anyChannelEnabled,
          arrow: true,
        },
        {
          id: 'router-save',
          d: hCurve(r.right, r.cy, s.left, s.cy),
          x1: r.right,
          y1: r.cy,
          x2: s.left,
          y2: s.cy,
          active: anyChannelEnabled,
          arrow: true,
        },
        {
          id: 'router-reply',
          d: hCurve(r.right, r.cy, rep.left, rep.cy),
          x1: r.right,
          y1: r.cy,
          x2: rep.left,
          y2: rep.cy,
          active: anyChannelEnabled && actionMode === 'collect_and_reply',
          dashed: actionMode !== 'collect_and_reply',
          arrow: true,
        },
        {
          id: 'sub-kw',
          d: vCurve(portLeftX, hubBottomY, kw.cx, kw.top),
          x1: portLeftX,
          y1: hubBottomY,
          x2: kw.cx,
          y2: kw.top,
          dashed: true,
          active: true,
          diamondStart: true,
        },
        {
          id: 'sub-files',
          d: vCurve(portMidX, hubBottomY, fl.cx, fl.top),
          x1: portMidX,
          y1: hubBottomY,
          x2: fl.cx,
          y2: fl.top,
          dashed: true,
          active: true,
          diamondStart: true,
        },
        {
          id: 'sub-wl',
          d: vCurve(portRightX, hubBottomY, wl.cx, wl.top),
          x1: portRightX,
          y1: hubBottomY,
          x2: wl.cx,
          y2: wl.top,
          dashed: true,
          active: (config?.permissions.whitelist.length ?? 0) > 0,
          diamondStart: true,
        },
      ]);
    };

    const observer = new ResizeObserver(() => {
      computePaths();
    });
    observer.observe(container);
    [
      triggerNodeRef.current,
      collectorsHubRef.current,
      routerNodeRef.current,
      saveNodeRef.current,
      replyNodeRef.current,
      keywordsSubRef.current,
      filesSubRef.current,
      whitelistSubRef.current,
    ].forEach((el) => {
      if (el) observer.observe(el);
    });

    const raf = requestAnimationFrame(computePaths);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [
    actionMode,
    anyChannelEnabled,
    config?.permissions.whitelist.length,
    splitOpen,
    feedOpen,
  ]);

  const filteredLogs = useMemo(() => {
    const logs = snapshot?.logs ?? [];
    if (feedFilter === 'All') return logs;
    if (feedFilter === 'Saved') return logs;
    return logs.filter((log) => log.channel === feedFilter);
  }, [feedFilter, snapshot?.logs]);

  const lockToneClass =
    lockStatus === 'Skipped Overlap'
      ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
      : lockStatus === '15m Lock Active'
      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
      : 'border-[#2d2d34] bg-[#1b1b1f] text-neutral-300';

  const handleToggleChannel = (
    channel: 'gmail' | 'whatsapp' | 'drive',
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    void onSaveConfig({
      permissions: {
        channels: {
          ...channels,
          [channel]: !channels[channel],
        },
      },
    });
  };

  const handleChangeActionMode = (nextMode: AutomationActionMode) => {
    void onSaveConfig({
      permissions: {
        actionMode: nextMode,
      },
    });
  };

  const handleSaveWhitelist = () => {
    void onSaveConfig({
      permissions: {
        whitelist: parseCsvList(activeDraft.whitelistText, false),
      },
    });
  };

  const handleSaveRules = () => {
    void onSaveConfig({
      rules: {
        keywords: parseCsvList(activeDraft.keywordsText, false),
        extensions: parseCsvList(activeDraft.extensionsText, true),
        templateReply: activeDraft.templateReply,
      },
    });
  };

  const handleQueueWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waSender.trim() || !waText.trim()) return;
    await onIngestWhatsApp({
      sender: waSender.trim(),
      text: waText.trim(),
      attachmentName: waAttachment.trim() || undefined,
    });
    setWaText('');
    setWaAttachment('');
  };

  const inspectorTitleMap: Record<InspectorTarget, string> = {
    trigger: '15m Lock Trigger',
    gmail: 'Gmail Channel Inspector',
    whatsapp: 'WhatsApp Channel Inspector',
    drive: 'Google Drive Channel Inspector',
    rules: 'Rules & Permissions',
    output: 'Local Save & Template Reply',
  };

  const kwCount = config?.rules.keywords.length ?? 0;
  const extCount = config?.rules.extensions.length ?? 0;
  const wlCount = config?.permissions.whitelist.length ?? 0;

  return (
    <main className="flex-1 min-w-0 h-full bg-[#141416] rounded-xl border border-[#242429] flex flex-col overflow-hidden">
      {/* UPPER 70%: N8N-INSPIRED WORKFLOW CANVAS */}
      <section
        className={`${
          feedOpen ? 'flex-[7]' : 'flex-1'
        } min-h-0 flex flex-col relative overflow-hidden`}
      >
        {/* Clean Minimal Header Bar */}
        <header className="shrink-0 px-4 py-2.5 bg-[#18181b] border-b border-[#26262c] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h1 className="text-[13.5px] font-semibold tracking-tight text-white whitespace-nowrap">
              Rule-Based Automation
            </h1>

            <span
              title="Strict 15-minute lock interval (15 Ã— 60 Ã— 1000 ms)"
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-[#2e2e35] bg-[#1e1e23] text-[11px] font-mono tabular-nums text-neutral-300 whitespace-nowrap shrink-0"
            >
              <Lock className="w-3 h-3 text-neutral-400" />
              15m Lock
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 ${lockToneClass}`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  lockStatus === 'Skipped Overlap'
                    ? 'bg-amber-400'
                    : lockStatus === '15m Lock Active'
                    ? 'bg-emerald-400'
                    : isLoopEnabled
                    ? 'bg-emerald-400'
                    : 'bg-neutral-500'
                }`}
              />
              {lockStatus}
            </span>

            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 text-[10.5px] font-mono text-emerald-300 whitespace-nowrap shrink-0">
              Zero AI Â· Rules Only
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={actionPending || loading}
              onClick={() => void (isLoopEnabled ? onStopLoop() : onStartLoop())}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                isLoopEnabled
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-200 hover:bg-rose-500/25'
                  : 'bg-[#222228] border-[#34343d] text-neutral-100 hover:bg-[#2b2b33]'
              }`}
            >
              {isLoopEnabled ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  Stop Loop
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current text-emerald-400" />
                  Start 15m Loop
                </>
              )}
            </button>

            {!splitOpen && (
              <button
                type="button"
                onClick={onOpenSplit}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#1d1d22] border border-[#2d2d35] text-neutral-300 hover:text-white hover:bg-[#25252c] whitespace-nowrap shrink-0"
              >
                <PanelRightOpen className="w-3.5 h-3.5" />
                Tools
              </button>
            )}
          </div>
        </header>

        {error && (
          <div className="shrink-0 px-4 py-1.5 bg-rose-950/60 border-b border-rose-800/60 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Matte n8n Canvas with Micro-Dot Grid & Zero Horizontal Overflow */}
        <div
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden relative bg-[#151517] px-4 py-3 flex flex-col justify-between gap-2"
          style={{
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          {/* Subtle Timing & Counter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-neutral-400">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono tabular-nums">
              <span>
                Last:{' '}
                <strong className="text-neutral-200 font-medium">
                  {formatTimeShort(snapshot?.lastCycleAt ?? null)}
                </strong>
              </span>
              <span>
                Next:{' '}
                <strong className="text-neutral-200 font-medium">
                  {isLoopEnabled
                    ? formatTimeShort(snapshot?.nextCycleAt ?? null)
                    : 'Paused'}
                </strong>
              </span>
              <span>
                Deduped:{' '}
                <strong className="text-neutral-200 font-medium">
                  {snapshot?.dedupeCount ?? 0}
                </strong>
              </span>
              <span>
                Overlap Skips:{' '}
                <strong className="text-amber-300 font-medium">
                  {snapshot?.skippedOverlapCount ?? 0}
                </strong>
              </span>
            </div>
            <span className="text-[11px] text-neutral-500">
              Click any node to edit permissions or rules
            </span>
          </div>

          {/* n8n Node Graph Area */}
          <div
            ref={graphContainerRef}
            className="relative my-auto w-full max-w-[940px] mx-auto py-2"
          >
            {/* SVG Connectors Layer */}
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
            >
              {connectorPaths.map((p) => {
                const strokeColor = !p.active
                  ? '#34343c'
                  : p.dashed
                  ? '#5b5b68'
                  : snapshot?.isCycleRunning
                  ? '#f97316'
                  : '#6b7280';

                return (
                  <g key={p.id}>
                    <path
                      d={p.d}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={p.dashed ? 1.4 : 1.75}
                      strokeDasharray={p.dashed ? '4 4' : undefined}
                    />
                    {p.diamondStart ? (
                      <rect
                        x={p.x1 - 3.5}
                        y={p.y1 - 3.5}
                        width={7}
                        height={7}
                        transform={`rotate(45 ${p.x1} ${p.y1})`}
                        fill="#1e1e24"
                        stroke={p.active ? '#8b8b99' : '#464652'}
                        strokeWidth={1.25}
                      />
                    ) : (
                      <circle
                        cx={p.x1}
                        cy={p.y1}
                        r={3}
                        fill={p.active ? '#9ca3af' : '#464652'}
                      />
                    )}
                    {p.arrow ? (
                      <polygon
                        points={`${p.x2 - 6},${p.y2 - 3.5} ${p.x2},${p.y2} ${p.x2 - 6},${p.y2 + 3.5}`}
                        fill={p.active ? '#9ca3af' : '#464652'}
                      />
                    ) : (
                      <circle
                        cx={p.x2}
                        cy={p.y2}
                        r={2.75}
                        fill={p.active ? '#8b8b99' : '#464652'}
                      />
                    )}
                  </g>
                );
              })}
            </svg>

            {/* MAIN 4-COLUMN HORIZONTAL WORKFLOW ROW */}
            <div className="relative z-10 grid grid-cols-[minmax(0,0.72fr)_minmax(0,1.45fr)_minmax(0,0.68fr)_minmax(0,0.95fr)] items-center gap-x-4 sm:gap-x-6 lg:gap-x-8">
              {/* COL 1: n8n Squircle Trigger Tile */}
              <div className="min-w-0 flex flex-col items-center">
                <div
                  ref={triggerNodeRef}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedTarget('trigger')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedTarget('trigger');
                    }
                  }}
                  className={`relative w-[78px] h-[78px] rounded-l-3xl rounded-r-xl border bg-[#222227] hover:bg-[#28282f] transition-colors cursor-pointer flex items-center justify-center shadow-md focus-visible:outline-none ${
                    selectedTarget === 'trigger'
                      ? 'border-[#f97316] ring-1 ring-[#f97316]/50'
                      : 'border-[#34343e] hover:border-[#4b4b58]'
                  }`}
                >
                  <Zap
                    className={`w-3.5 h-3.5 absolute -left-5 top-1/2 -translate-y-1/2 ${
                      isLoopEnabled ? 'text-[#f97316]' : 'text-neutral-600'
                    }`}
                  />
                  <div className="flex flex-col items-center gap-1">
                    <Lock
                      className={`w-6 h-6 ${
                        lockStatus === '15m Lock Active' || isLoopEnabled
                          ? 'text-emerald-400'
                          : 'text-neutral-200'
                      }`}
                    />
                    <span className="text-[9.5px] font-mono tabular-nums text-neutral-400">
                      15m
                    </span>
                  </div>
                </div>
                <div className="mt-2 text-center max-w-full">
                  <div className="text-[12px] font-semibold text-neutral-100 leading-tight truncate">
                    15m Lock Trigger
                  </div>
                  <div className="text-[10.5px] text-neutral-400 font-mono truncate">
                    {isLoopEnabled ? 'Loop Running' : 'Scheduler Idle'}
                  </div>
                </div>
              </div>

              {/* COL 2: Wide n8n Hub Card â€” Channel Collectors */}
              <div className="min-w-0 flex flex-col items-center">
                <div
                  ref={collectorsHubRef}
                  className="w-full rounded-xl border border-[#34343e] bg-[#222227] p-2.5 shadow-md space-y-1.5"
                >
                  <div className="flex items-center justify-between px-1 pb-1 border-b border-[#2e2e37]">
                    <span className="text-[11px] font-semibold text-neutral-200 truncate">
                      Channel Collectors
                    </span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      {[channels.gmail, channels.whatsapp, channels.drive].filter(Boolean).length}/3 ON
                    </span>
                  </div>

                  {/* Gmail Row */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedTarget('gmail')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedTarget('gmail');
                      }
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      selectedTarget === 'gmail'
                        ? 'border-[#3b82f6] bg-[#272a36]'
                        : 'border-[#2f2f38] bg-[#1a1a1f] hover:bg-[#23232a]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Mail className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[12px] font-medium text-white truncate">
                          Gmail
                        </div>
                        <div className="text-[10px] text-neutral-400 truncate">
                          {!channels.gmail
                            ? 'Disabled'
                            : googleConnected
                            ? connectedEmail || 'Connected'
                            : 'Needs Google Sign-In'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={actionPending}
                      onClick={(e) => handleToggleChannel('gmail', e)}
                      className={`px-1.5 py-0.5 rounded border text-[9.5px] font-mono shrink-0 ${
                        channels.gmail
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-[#383842] bg-[#24242a] text-neutral-500'
                      }`}
                    >
                      {channels.gmail ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  {/* WhatsApp Row */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedTarget('whatsapp')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedTarget('whatsapp');
                      }
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      selectedTarget === 'whatsapp'
                        ? 'border-[#3b82f6] bg-[#272a36]'
                        : 'border-[#2f2f38] bg-[#1a1a1f] hover:bg-[#23232a]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[12px] font-medium text-white truncate">
                          WhatsApp
                        </div>
                        <div className="text-[10px] text-neutral-400 truncate font-mono tabular-nums">
                          {!channels.whatsapp
                            ? 'Disabled'
                            : `Queue: ${snapshot?.queuedWhatsappCount ?? 0}`}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={actionPending}
                      onClick={(e) => handleToggleChannel('whatsapp', e)}
                      className={`px-1.5 py-0.5 rounded border text-[9.5px] font-mono shrink-0 ${
                        channels.whatsapp
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-[#383842] bg-[#24242a] text-neutral-500'
                      }`}
                    >
                      {channels.whatsapp ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  {/* Google Drive Row */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedTarget('drive')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedTarget('drive');
                      }
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      selectedTarget === 'drive'
                        ? 'border-[#3b82f6] bg-[#272a36]'
                        : 'border-[#2f2f38] bg-[#1a1a1f] hover:bg-[#23232a]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderOpen className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[12px] font-medium text-white truncate">
                          Google Drive
                        </div>
                        <div className="text-[10px] text-neutral-400 truncate">
                          {!channels.drive
                            ? 'Disabled'
                            : googleConnected
                            ? 'Scanner Ready'
                            : 'Needs Google Sign-In'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={actionPending}
                      onClick={(e) => handleToggleChannel('drive', e)}
                      className={`px-1.5 py-0.5 rounded border text-[9.5px] font-mono shrink-0 ${
                        channels.drive
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-[#383842] bg-[#24242a] text-neutral-500'
                      }`}
                    >
                      {channels.drive ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              </div>

              {/* COL 3: n8n Square Router Tile â€” Rule Router */}
              <div className="min-w-0 flex flex-col items-center">
                <div
                  ref={routerNodeRef}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedTarget('rules')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedTarget('rules');
                    }
                  }}
                  className={`w-[74px] h-[74px] rounded-xl border bg-[#222227] hover:bg-[#28282f] transition-colors cursor-pointer flex items-center justify-center shadow-md focus-visible:outline-none ${
                    selectedTarget === 'rules'
                      ? 'border-[#3b82f6] ring-1 ring-[#3b82f6]/50'
                      : 'border-[#34343e] hover:border-[#4b4b58]'
                  }`}
                >
                  <GitFork className="w-6 h-6 text-sky-400 rotate-90" />
                </div>
                <div className="mt-2 text-center max-w-full">
                  <div className="text-[12px] font-semibold text-neutral-100 leading-tight truncate">
                    Rule Router
                  </div>
                  <div className="text-[10.5px] text-neutral-400 font-mono truncate">
                    mode: Rules
                  </div>
                </div>
              </div>

              {/* COL 4: Two Stacked n8n Output Action Nodes */}
              <div className="min-w-0 flex flex-col gap-3">
                {/* Output 1: Local Save + Dedupe */}
                <div
                  ref={saveNodeRef}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedTarget('output')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedTarget('output');
                    }
                  }}
                  className={`rounded-xl border px-3 py-2.5 bg-[#222227] hover:bg-[#28282f] transition-colors cursor-pointer shadow-md flex items-center gap-2.5 focus-visible:outline-none ${
                    selectedTarget === 'output'
                      ? 'border-[#3b82f6] ring-1 ring-[#3b82f6]/50'
                      : 'border-[#34343e] hover:border-[#4b4b58]'
                  }`}
                >
                  <span className="w-8 h-8 rounded-lg bg-[#1a1a20] border border-[#30303a] flex items-center justify-center text-emerald-400 shrink-0">
                    <Database className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold text-white truncate">
                      Local Save
                    </div>
                    <div className="text-[10.5px] text-neutral-400 font-mono tabular-nums truncate">
                      {snapshot?.collectedCount ?? 0} saved Â·{' '}
                      {snapshot?.dedupeCount ?? 0} deduped
                    </div>
                  </div>
                </div>

                {/* Output 2: Template Auto-Reply */}
                <div
                  ref={replyNodeRef}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedTarget('output')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedTarget('output');
                    }
                  }}
                  className={`rounded-xl border px-3 py-2.5 transition-colors cursor-pointer shadow-md flex items-center gap-2.5 focus-visible:outline-none ${
                    actionMode === 'collect_and_reply'
                      ? 'bg-[#222227] border-[#34343e] hover:bg-[#28282f]'
                      : 'bg-[#1b1b20] border-[#2b2b33] opacity-80 hover:opacity-100'
                  } ${
                    selectedTarget === 'output'
                      ? 'ring-1 ring-[#3b82f6]/50 border-[#3b82f6]'
                      : ''
                  }`}
                >
                  <span className="w-8 h-8 rounded-lg bg-[#1a1a20] border border-[#30303a] flex items-center justify-center text-amber-300 shrink-0">
                    <Send className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold text-white truncate">
                      Template Reply
                    </div>
                    <div className="text-[10.5px] text-neutral-400 font-mono truncate">
                      {actionMode === 'collect_and_reply'
                        ? 'Auto-reply: ON'
                        : 'Notify Only (Muted)'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* N8N CIRCULAR SUB-NODES ROW (Keywords Â· File Types Â· Whitelist) */}
            <div className="relative z-10 mt-6 grid grid-cols-[minmax(0,0.72fr)_minmax(0,1.45fr)_minmax(0,0.68fr)_minmax(0,0.95fr)] gap-x-4 sm:gap-x-6 lg:gap-x-8">
              <div />
              <div className="grid grid-cols-3 gap-2">
                <div className="flex flex-col items-center">
                  <button
                    ref={keywordsSubRef}
                    type="button"
                    onClick={() => setSelectedTarget('rules')}
                    className="w-11 h-11 rounded-full border border-[#3a3a45] bg-[#222227] hover:bg-[#2a2a32] hover:border-[#555566] flex items-center justify-center text-sky-300 transition-colors shadow"
                    title="Edit keyword rules"
                  >
                    <Tag className="w-4 h-4" />
                  </button>
                  <span className="mt-1.5 text-[11px] font-medium text-neutral-200 truncate">
                    Keywords
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-neutral-400">
                    {kwCount} rules
                  </span>
                </div>

                <div className="flex flex-col items-center">
                  <button
                    ref={filesSubRef}
                    type="button"
                    onClick={() => setSelectedTarget('rules')}
                    className="w-11 h-11 rounded-full border border-[#3a3a45] bg-[#222227] hover:bg-[#2a2a32] hover:border-[#555566] flex items-center justify-center text-emerald-300 transition-colors shadow"
                    title="Edit file extension filters"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                  </button>
                  <span className="mt-1.5 text-[11px] font-medium text-neutral-200 truncate">
                    File Types
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-neutral-400">
                    {extCount} ext
                  </span>
                </div>

                <div className="flex flex-col items-center">
                  <button
                    ref={whitelistSubRef}
                    type="button"
                    onClick={() => setSelectedTarget('rules')}
                    className="w-11 h-11 rounded-full border border-[#3a3a45] bg-[#222227] hover:bg-[#2a2a32] hover:border-[#555566] flex items-center justify-center text-violet-300 transition-colors shadow"
                    title="Edit sender whitelist"
                  >
                    <ShieldCheck className="w-4 h-4" />
                  </button>
                  <span className="mt-1.5 text-[11px] font-medium text-neutral-200 truncate">
                    Whitelist
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-neutral-400">
                    {wlCount > 0 ? `${wlCount} allowed` : 'Open'}
                  </span>
                </div>
              </div>
              <div />
              <div />
            </div>
          </div>

          {/* Centered n8n-style Primary Action Button */}
          <div className="shrink-0 flex items-center justify-center pt-1 pb-0.5">
            <button
              type="button"
              disabled={actionPending || loading}
              onClick={() => void onRunOnce()}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#ea580c] hover:bg-[#f97316] text-white shadow-lg shadow-black/30 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RotateCw
                className={`w-3.5 h-3.5 ${
                  snapshot?.isCycleRunning ? 'animate-spin' : ''
                }`}
              />
              Run Once Now
            </button>
          </div>

          {/* Overlay Node Inspector Drawer (never crowds or squishes the canvas) */}
          {selectedTarget && (
            <div className="absolute inset-0 z-20 flex justify-end bg-black/45">
              <div
                className="flex-1"
                onClick={() => setSelectedTarget(null)}
                aria-hidden="true"
              />
              <aside className="w-[340px] max-w-full h-full bg-[#17171a] border-l border-[#2c2c34] flex flex-col shadow-2xl">
                <div className="shrink-0 px-4 py-2.5 border-b border-[#25252b] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {selectedTarget === 'rules' ? (
                      <FileSearch className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : selectedTarget === 'trigger' ? (
                      <Lock className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    )}
                    <span className="text-xs font-semibold text-white truncate">
                      {inspectorTitleMap[selectedTarget]}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTarget(null)}
                    className="p-1 rounded text-neutral-400 hover:text-white hover:bg-[#25252a]"
                    aria-label="Close inspector"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                  {selectedTarget === 'trigger' && (
                    <div className="space-y-3">
                      <div className="p-3 rounded-lg border border-[#2a2a30] bg-[#1d1d21] space-y-1.5">
                        <div className="text-neutral-400 text-[11px]">
                          Strict Locked Interval
                        </div>
                        <div className="font-mono tabular-nums text-white font-semibold">
                          15 minutes (900,000 ms)
                        </div>
                        <p className="text-[11px] text-neutral-400 leading-relaxed">
                          Enforced with an in-process{' '}
                          <code className="text-neutral-200">
                            isCycleRunning
                          </code>{' '}
                          mutex released via{' '}
                          <code className="text-neutral-200">try / finally</code>
                          . Overlapping triggers are logged and skipped cleanly.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 font-mono tabular-nums text-[11px]">
                        <div className="p-2.5 rounded-lg border border-[#2a2a30] bg-[#1a1a1d]">
                          <div className="text-neutral-500">Status</div>
                          <div className="text-white mt-0.5">{lockStatus}</div>
                        </div>
                        <div className="p-2.5 rounded-lg border border-[#2a2a30] bg-[#1a1a1d]">
                          <div className="text-neutral-500">Overlap Skips</div>
                          <div className="text-amber-300 mt-0.5">
                            {snapshot?.skippedOverlapCount ?? 0}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {(selectedTarget === 'gmail' ||
                    selectedTarget === 'drive') && (
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-2 p-3 rounded-lg border border-[#2a2a30] bg-[#1d1d21]">
                        <div>
                          <div className="font-medium text-white">
                            {selectedTarget === 'gmail'
                              ? 'Gmail Collector'
                              : 'Google Drive Collector'}
                          </div>
                          <div className="text-[11px] text-neutral-400">
                            {channels[selectedTarget]
                              ? 'Active during 15m cycle'
                              : 'Disabled â€” API is never called'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={actionPending}
                          onClick={() => handleToggleChannel(selectedTarget)}
                          className={`px-3 py-1 rounded text-[11px] font-mono border ${
                            channels[selectedTarget]
                              ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                              : 'bg-[#26262b] border-[#34343c] text-neutral-400'
                          }`}
                        >
                          {channels[selectedTarget] ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <div className="p-3 rounded-lg border border-[#2a2a30] bg-[#1a1a1e] space-y-2">
                        <div className="text-[11px] text-neutral-400">
                          Google OAuth Status
                        </div>
                        <div className="text-xs text-white">
                          {googleConnected
                            ? `Connected (${connectedEmail ?? 'Google Account'})`
                            : 'Not signed in yet'}
                        </div>
                        {!googleConnected && (
                          <button
                            type="button"
                            onClick={() => onOpenIntegration('gmail')}
                            className="w-full py-1.5 rounded-lg border border-[#32323a] bg-[#24242b] text-neutral-100 hover:bg-[#2c2c34] text-[11px] font-medium"
                          >
                            Sign In with Google
                          </button>
                        )}
                      </div>

                      <div className="space-y-2">
                        <label className="block text-[11px] font-medium text-neutral-300">
                          Sender / Owner Whitelist (Optional)
                        </label>
                        <textarea
                          rows={2}
                          value={activeDraft.whitelistText}
                          onChange={(e) =>
                            updateDraft({ whitelistText: e.target.value })
                          }
                          placeholder="e.g. @bfcl.example, accounts@crc.com"
                          className="w-full rounded-lg bg-[#121215] border border-[#2d2d34] px-2.5 py-1.5 text-xs text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#3b82f6]"
                        />
                        <button
                          type="button"
                          disabled={actionPending}
                          onClick={handleSaveWhitelist}
                          className="w-full py-1.5 rounded-lg bg-[#27272e] border border-[#383842] text-white hover:bg-[#31313a] text-[11px] font-medium"
                        >
                          Save Whitelist
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedTarget === 'whatsapp' && (
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-2 p-3 rounded-lg border border-[#2a2a30] bg-[#1d1d21]">
                        <div>
                          <div className="font-medium text-white">
                            WhatsApp Collector
                          </div>
                          <div className="text-[11px] text-neutral-400">
                            {channels.whatsapp
                              ? 'Active during 15m cycle'
                              : 'Disabled â€” queue untouched'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={actionPending}
                          onClick={() => handleToggleChannel('whatsapp')}
                          className={`px-3 py-1 rounded text-[11px] font-mono border ${
                            channels.whatsapp
                              ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                              : 'bg-[#26262b] border-[#34343c] text-neutral-400'
                          }`}
                        >
                          {channels.whatsapp ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <form
                        onSubmit={(e) => void handleQueueWhatsApp(e)}
                        className="p-3 rounded-lg border border-[#2a2a30] bg-[#1a1a1e] space-y-2"
                      >
                        <div className="text-[11px] font-medium text-neutral-200">
                          Queue Incoming WhatsApp Message
                        </div>
                        <input
                          type="text"
                          value={waSender}
                          onChange={(e) => setWaSender(e.target.value)}
                          placeholder="Sender phone (+880...)"
                          className="w-full rounded-lg bg-[#121215] border border-[#2d2d34] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#3b82f6]"
                        />
                        <input
                          type="text"
                          value={waText}
                          onChange={(e) => setWaText(e.target.value)}
                          placeholder="Message text (e.g. VAT return docs attached)"
                          className="w-full rounded-lg bg-[#121215] border border-[#2d2d34] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#3b82f6]"
                        />
                        <input
                          type="text"
                          value={waAttachment}
                          onChange={(e) => setWaAttachment(e.target.value)}
                          placeholder="Attachment (e.g. vat_return.xlsx)"
                          className="w-full rounded-lg bg-[#121215] border border-[#2d2d34] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#3b82f6]"
                        />
                        <button
                          type="submit"
                          disabled={
                            actionPending || !waSender.trim() || !waText.trim()
                          }
                          className="w-full py-1.5 rounded-lg bg-[#2563eb] text-white hover:bg-[#1d4ed8] text-[11px] font-medium disabled:opacity-50"
                        >
                          Add to WhatsApp Queue
                        </button>
                      </form>
                    </div>
                  )}

                  {selectedTarget === 'rules' && (
                    <div className="space-y-3.5">
                      <div className="p-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-200">
                        100% deterministic rule matching â€” zero AI / LLM calls.
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-neutral-300 mb-1">
                          Keyword Rules (comma-separated)
                        </label>
                        <textarea
                          rows={3}
                          value={activeDraft.keywordsText}
                          onChange={(e) =>
                            updateDraft({ keywordsText: e.target.value })
                          }
                          className="w-full rounded-lg bg-[#121215] border border-[#2d2d34] px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-[#3b82f6]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-neutral-300 mb-1">
                          File Extension Rules (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={activeDraft.extensionsText}
                          onChange={(e) =>
                            updateDraft({ extensionsText: e.target.value })
                          }
                          className="w-full rounded-lg bg-[#121215] border border-[#2d2d34] px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-[#3b82f6]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-neutral-300 mb-1">
                          Sender / Domain Whitelist (Optional)
                        </label>
                        <textarea
                          rows={2}
                          value={activeDraft.whitelistText}
                          onChange={(e) =>
                            updateDraft({ whitelistText: e.target.value })
                          }
                          placeholder="e.g. @bfcl.example, +8801711002233"
                          className="w-full rounded-lg bg-[#121215] border border-[#2d2d34] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#3b82f6]"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={actionPending}
                        onClick={() => {
                          void onSaveConfig({
                            permissions: {
                              whitelist: parseCsvList(
                                activeDraft.whitelistText, false
                              ),
                            },
                            rules: {
                              keywords: parseCsvList(
                                activeDraft.keywordsText, false
                              ),
                              extensions: parseCsvList(
                                activeDraft.extensionsText, true
                              ),
                              templateReply: activeDraft.templateReply,
                            },
                          });
                        }}
                        className="w-full py-1.5 rounded-lg bg-[#2563eb] text-white hover:bg-[#1d4ed8] text-xs font-medium disabled:opacity-50"
                      >
                        Save Rules &amp; Whitelist
                      </button>
                    </div>
                  )}

                  {selectedTarget === 'output' && (
                    <div className="space-y-3.5">
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-medium text-neutral-300">
                          Action Mode
                        </div>
                        <div className="grid grid-cols-1 gap-1.5">
                          <button
                            type="button"
                            disabled={actionPending}
                            onClick={() => handleChangeActionMode('collect_only')}
                            className={`text-left py-2 px-3 rounded-lg border text-xs ${
                              actionMode === 'collect_only'
                                ? 'border-[#3b82f6] bg-[#3b82f6]/15 text-white font-medium'
                                : 'border-[#2a2a30] bg-[#1d1d21] text-neutral-400'
                            }`}
                          >
                            Collect &amp; Notify Only
                          </button>
                          <button
                            type="button"
                            disabled={actionPending}
                            onClick={() =>
                              handleChangeActionMode('collect_and_reply')
                            }
                            className={`text-left py-2 px-3 rounded-lg border text-xs ${
                              actionMode === 'collect_and_reply'
                                ? 'border-[#3b82f6] bg-[#3b82f6]/15 text-white font-medium'
                                : 'border-[#2a2a30] bg-[#1d1d21] text-neutral-400'
                            }`}
                          >
                            Collect + Template Auto-Reply
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-neutral-300 mb-1">
                          Template Auto-Reply Text
                        </label>
                        <textarea
                          rows={4}
                          value={activeDraft.templateReply}
                          onChange={(e) =>
                            updateDraft({ templateReply: e.target.value })
                          }
                          className="w-full rounded-lg bg-[#121215] border border-[#2d2d34] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#3b82f6]"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={actionPending}
                        onClick={handleSaveRules}
                        className="w-full py-1.5 rounded-lg bg-[#2563eb] text-white hover:bg-[#1d4ed8] text-xs font-medium disabled:opacity-50"
                      >
                        Save Template Reply
                      </button>

                      <div className="pt-2 border-t border-[#25252b] text-[11px] text-neutral-400 font-mono tabular-nums space-y-1">
                        <div>
                          Deduped IDs stored:{' '}
                          <span className="text-white">
                            {snapshot?.dedupeCount ?? 0}
                          </span>
                        </div>
                        <div>
                          Saved items:{' '}
                          <span className="text-emerald-300">
                            {snapshot?.collectedCount ?? 0}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          )}
        </div>
      </section>

      {/* LOWER 30%: LIVE NOTIFICATION & EXECUTION FEED (COLLAPSIBLE) */}
      <section
        className={`${
          feedOpen ? 'flex-[3] min-h-[195px]' : 'shrink-0'
        } flex flex-col border-t border-[#26262a] bg-[#151517]`}
      >
        <div
          className={`shrink-0 px-4 py-2 flex flex-wrap items-center justify-between gap-2 ${
            feedOpen ? 'border-b border-[#232327]' : ''
          }`}
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs font-semibold text-white">
              Live Notification &amp; Execution Feed
            </span>
            {feedOpen ? (
              <div className="flex items-center gap-1 bg-[#1b1b1e] p-0.5 rounded-md border border-[#28282d]">
                {(
                  ['All', 'Gmail', 'WhatsApp', 'Drive', 'System', 'Saved'] as const
                ).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFeedFilter(tab)}
                    className={`px-2 py-0.5 rounded text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                      feedFilter === tab
                        ? 'bg-[#2a2a30] text-white font-medium'
                        : 'text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    {tab === 'System'
                      ? '15m Lock'
                      : tab === 'Saved'
                      ? `Collected (${snapshot?.collectedCount ?? 0})`
                      : tab}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-[11px] font-mono tabular-nums text-neutral-400">
                {snapshot?.logs.length ?? 0} events Â·{' '}
                {snapshot?.collectedCount ?? 0} collected
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            {feedOpen && (
              <>
                <span className="inline-flex items-center gap-1 text-neutral-400 font-mono tabular-nums">
                  <Filter className="w-3 h-3" />
                  {feedFilter === 'Saved'
                    ? `${snapshot?.collectedItems.length ?? 0} items`
                    : `${filteredLogs.length} events`}
                </span>
                {feedFilter !== 'Saved' && (
                  <button
                    type="button"
                    disabled={actionPending || filteredLogs.length === 0}
                    onClick={() => void onClearLogs()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#2c2c33] text-neutral-400 hover:text-white hover:bg-[#222227] disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => setFeedOpen((prev) => !prev)}
              aria-expanded={feedOpen}
              title={feedOpen ? 'Hide execution feed' : 'Show execution feed'}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#2c2c33] bg-[#1d1d22] text-neutral-300 hover:text-white hover:bg-[#26262e] whitespace-nowrap shrink-0 transition-colors"
            >
              {feedOpen ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Hide
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Show Feed
                </>
              )}
            </button>
          </div>
        </div>

        {feedOpen && (
          <div className="flex-1 min-h-0 overflow-y-auto">
          {feedFilter === 'Saved' ? (
            (snapshot?.collectedItems.length ?? 0) === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-neutral-500 px-4 text-center">
                No matched items collected yet. Run a cycle or start the 15m
                loop to save matched Gmail, WhatsApp, or Drive records locally.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#18181b] text-[11px] text-neutral-400 border-b border-[#252529]">
                  <tr>
                    <th className="py-1.5 px-3 font-medium">Collected</th>
                    <th className="py-1.5 px-3 font-medium">Channel</th>
                    <th className="py-1.5 px-3 font-medium">Title / File</th>
                    <th className="py-1.5 px-3 font-medium">Sender / Owner</th>
                    <th className="py-1.5 px-3 font-medium">Matched Rules</th>
                    <th className="py-1.5 px-3 font-medium">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202024]">
                  {snapshot?.collectedItems.map((item) => (
                    <tr key={item.id} className="hover:bg-[#1c1c20]">
                      <td className="py-1.5 px-3 font-mono tabular-nums text-[11px] text-neutral-400 whitespace-nowrap">
                        {formatTimeShort(item.collectedAt)}
                      </td>
                      <td className="py-1.5 px-3 uppercase font-mono text-[10px] text-neutral-200 whitespace-nowrap">
                        {item.channel}
                      </td>
                      <td className="py-1.5 px-3 text-white font-medium max-w-[220px] truncate">
                        {item.title}
                      </td>
                      <td className="py-1.5 px-3 text-neutral-300 max-w-[160px] truncate">
                        {item.senderOrOwner}
                      </td>
                      <td className="py-1.5 px-3 font-mono text-[11px] text-emerald-300">
                        {[...item.matchedKeywords, ...item.matchedExtensions].join(
                          ', '
                        )}
                      </td>
                      <td className="py-1.5 px-3 text-neutral-200 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          {item.actionTaken}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : filteredLogs.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-neutral-500 px-4 text-center">
              Execution feed is empty. Click &ldquo;Run Once Now&rdquo; or
              &ldquo;Start 15m Loop&rdquo; to inspect rule checks and 15m lock
              events.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#18181b] text-[11px] text-neutral-400 border-b border-[#252529]">
                <tr>
                  <th className="py-1.5 px-3 font-medium">Time</th>
                  <th className="py-1.5 px-3 font-medium">Channel</th>
                  <th className="py-1.5 px-3 font-medium">Item / Event</th>
                  <th className="py-1.5 px-3 font-medium">Rule Matched</th>
                  <th className="py-1.5 px-3 font-medium">Permission</th>
                  <th className="py-1.5 px-3 font-medium">15m Lock</th>
                  <th className="py-1.5 px-3 font-medium">Action Taken</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202024]">
                {filteredLogs.map((log: AutomationLogEntry) => {
                  const channelStyle =
                    log.channel === 'Gmail'
                      ? 'border-sky-500/35 bg-sky-500/10 text-sky-300'
                      : log.channel === 'WhatsApp'
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                      : log.channel === 'Drive'
                      ? 'border-indigo-500/35 bg-indigo-500/10 text-indigo-300'
                      : 'border-[#34343c] bg-[#222227] text-neutral-300';

                  const lockStyle =
                    log.lockEvent === 'Skipped Overlap'
                      ? 'text-amber-300 font-medium'
                      : log.lockEvent === '15m Lock Active'
                      ? 'text-emerald-300'
                      : 'text-neutral-400';

                  return (
                    <tr key={log.id} className="hover:bg-[#1c1c20]">
                      <td className="py-1.5 px-3 font-mono tabular-nums text-[11px] text-neutral-400 whitespace-nowrap">
                        {formatTimeShort(log.timestamp)}
                      </td>
                      <td className="py-1.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-mono ${channelStyle}`}
                        >
                          {log.channel}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-neutral-100 max-w-[200px] truncate">
                        {log.itemTitle}
                      </td>
                      <td className="py-1.5 px-3 font-mono text-[11px] text-neutral-300 max-w-[180px] truncate">
                        {log.matchedRule}
                      </td>
                      <td className="py-1.5 px-3 text-[11px] text-neutral-300 whitespace-nowrap">
                        {log.permissionDecision}
                      </td>
                      <td
                        className={`py-1.5 px-3 font-mono text-[11px] whitespace-nowrap ${lockStyle}`}
                      >
                        {log.lockEvent}
                      </td>
                      <td className="py-1.5 px-3 text-neutral-200 max-w-[220px] truncate">
                        {log.actionTaken}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          </div>
        )}
      </section>
    </main>
  );
}

