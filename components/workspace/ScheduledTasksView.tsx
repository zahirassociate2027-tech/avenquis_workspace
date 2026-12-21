'use client';

import React, { useState, useMemo } from 'react';
import {
  CalendarCheck,
  Search,
  ListFilter,
  Plus,
  Mail,
  FileSearch,
  Newspaper,
  Clock,
  Calculator,
  Wallet,
  PanelRight,
  X,
  Play,
  Pencil,
  Trash2,
  CheckCircle2,
  FileSpreadsheet,
  Send,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import { TelegramConfig, WorkspaceCardItem } from '@/lib/workspace-data';
import {
  buildDailyReportDataFromCards,
  buildDailyReportWorkbookBytes,
} from '@/lib/daily-report-xlsx';

interface ScheduledTasksViewProps {
  cards: WorkspaceCardItem[];
  splitOpen: boolean;
  onOpenSplit: () => void;
  onSelectCard: (card: WorkspaceCardItem) => void;
  onCreateCard: (newCard: WorkspaceCardItem) => void;
  onUpdateCard: (updatedCard: WorkspaceCardItem) => void;
  onDeleteCard: (cardId: string) => void;
  onRunTaskToChat: (card: WorkspaceCardItem) => void;
  telegramConfig: TelegramConfig;
  onSendDailyReportToTelegram: () => Promise<{ ok: boolean; detail: string }>;
  onOpenTelegramSettings: () => void;
}

interface ScheduleTemplate {
  id: string;
  title: string;
  description: string;
  head: string;
  cadence: string;
  time: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
}

const SCHEDULE_TEMPLATES: ScheduleTemplate[] = [
  {
    id: 'tpl-audit-inbox',
    title: 'Audit evidence inbox',
    description:
      'Summarize client document submissions, pending audit replies, and follow-ups each morning',
    head: 'Tasks',
    cadence: 'Daily',
    time: '08:30',
    icon: Mail,
    iconColor: 'text-neutral-200',
  },
  {
    id: 'tpl-audit-rfp',
    title: 'Monitor audit opportunities',
    description:
      'Scan e-GP, BDTenders, UNGM, and donor audit RFP notices every weekday.',
    head: 'Audit Opportunities',
    cadence: 'Weekdays',
    time: '09:00',
    icon: FileSearch,
    iconColor: 'text-amber-300',
  },
  {
    id: 'tpl-reg-digest',
    title: 'NBR & ICAB circular digest',
    description:
      'Summarize new NBR SROs, ICAB circulars, and RJSC gazette updates daily.',
    head: 'News & Regulatory Updates',
    cadence: 'Daily',
    time: '08:30',
    icon: Newspaper,
    iconColor: 'text-rose-400',
  },
  {
    id: 'tpl-rjsc-watch',
    title: 'RJSC filing deadline watch',
    description:
      'Check 14-day and 28-day statutory windows for Form VI, Form XII, and Schedule X.',
    head: 'Tasks',
    cadence: 'Weekly (Mon)',
    time: '09:30',
    icon: Clock,
    iconColor: 'text-purple-400',
  },
  {
    id: 'tpl-mushak-vat',
    title: 'Mushak 9.1 VAT check',
    description:
      'Reconcile Mushak 6.3 sales invoices and flag missing VDS challans every Thursday.',
    head: 'Apps & Skills',
    cadence: 'Weekly (Thu)',
    time: '10:00',
    icon: Calculator,
    iconColor: 'text-emerald-400',
  },
  {
    id: 'tpl-finance-brief',
    title: 'Office finance & retainer brief',
    description:
      'Compile monthly retainer collections, payroll status, and variance notes.',
    head: 'Tasks',
    cadence: 'Monthly',
    time: '09:00',
    icon: Wallet,
    iconColor: 'text-sky-400',
  },
];

const CADENCE_OPTIONS = [
  'Daily',
  'Weekdays',
  'Weekly (Mon)',
  'Weekly (Thu)',
  'Monthly',
  'On Trigger',
];

function extractScheduleFields(card: WorkspaceCardItem): {
  title: string;
  cadence: string;
  time: string;
  status: 'Active' | 'Paused';
  instructions: string;
} {
  const rawTitle = card.title
    .replace(/\.(task|skill)$/i, '')
    .replace(/_/g, ' ');
  const metaText = `${card.scheduleMeta ?? ''} ${card.subtitle ?? ''}`;
  const timeMatch = metaText.match(/(\d{2}:\d{2})/);
  const matchedCadence =
    CADENCE_OPTIONS.find((opt) =>
      metaText.toLowerCase().includes(opt.toLowerCase())
    ) ??
    (metaText.toLowerCase().includes('monday')
      ? 'Weekly (Mon)'
      : metaText.toLowerCase().includes('trigger')
      ? 'On Trigger'
      : 'Daily');
  const statusField = card.docFields.find(
    (f) => f.label.toLowerCase() === 'status'
  )?.value;
  const isPaused =
    statusField === 'Paused' ||
    (card.scheduleMeta ?? '').toLowerCase().includes('paused');

  return {
    title: rawTitle,
    cadence: matchedCadence,
    time: timeMatch ? timeMatch[1] : '09:00',
    status: isPaused ? 'Paused' : 'Active',
    instructions: card.docBody.join('\n\n'),
  };
}

export default function ScheduledTasksView({
  cards,
  splitOpen,
  onOpenSplit,
  onSelectCard,
  onCreateCard,
  onUpdateCard,
  onDeleteCard,
  onRunTaskToChat,
  telegramConfig,
  onSendDailyReportToTelegram,
  onOpenTelegramSettings,
}: ScheduledTasksViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterScope, setFilterScope] = useState<'all' | 'templates' | 'active'>(
    'all'
  );
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);

  // Create / Modify modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<WorkspaceCardItem | null>(
    null
  );
  const [draftTitle, setDraftTitle] = useState('');
  const [draftHead, setDraftHead] = useState('Tasks');
  const [draftCadence, setDraftCadence] = useState('Daily');
  const [draftTime, setDraftTime] = useState('09:00');
  const [draftStatus, setDraftStatus] = useState<'Active' | 'Paused'>('Active');
  const [draftInstructions, setDraftInstructions] = useState('');

  // Inline remove confirm state + Run confirmation
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [ranCardId, setRanCardId] = useState<string | null>(null);

  // Daily Regulatory & Audit Report (Telegram + Excel .xlsx)
  const [showExcelPreview, setShowExcelPreview] = useState(false);
  const [telegramSending, setTelegramSending] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const dailyReport = useMemo(
    () => buildDailyReportDataFromCards(cards),
    [cards]
  );

  const handleDownloadDailyExcel = () => {
    const { filename, bytes } = buildDailyReportWorkbookBytes({
      cards,
      masterSheetUrl: telegramConfig.masterSheetUrl,
    });
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setReportFeedback({
      ok: true,
      message: `Downloaded ${filename} (open with Excel or Google Sheets).`,
    });
  };

  const handleDispatchTelegramReport = async () => {
    setTelegramSending(true);
    setReportFeedback(null);
    try {
      const outcome = await onSendDailyReportToTelegram();
      setReportFeedback({
        ok: outcome.ok,
        message: outcome.detail,
      });
    } finally {
      setTelegramSending(false);
    }
  };

  const q = searchQuery.trim().toLowerCase();

  const filteredTemplates = useMemo(() => {
    if (filterScope === 'active') return [];
    if (!q) return SCHEDULE_TEMPLATES;
    return SCHEDULE_TEMPLATES.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [filterScope, q]);

  const filteredActiveCards = useMemo(() => {
    if (filterScope === 'templates') return [];
    if (!q) return cards;
    return cards.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.docHeading.toLowerCase().includes(q) ||
        c.head.toLowerCase().includes(q)
    );
  }, [cards, filterScope, q]);

  const openModalForCreate = (tpl?: ScheduleTemplate) => {
    setEditingCard(null);
    if (tpl) {
      setDraftTitle(tpl.title);
      setDraftHead(tpl.head);
      setDraftCadence(tpl.cadence);
      setDraftTime(tpl.time);
      setDraftStatus('Active');
      setDraftInstructions(tpl.description);
    } else {
      setDraftTitle('');
      setDraftHead('Tasks');
      setDraftCadence('Daily');
      setDraftTime('09:00');
      setDraftStatus('Active');
      setDraftInstructions('');
    }
    setModalOpen(true);
  };

  const openModalForEdit = (e: React.MouseEvent, card: WorkspaceCardItem) => {
    e.stopPropagation();
    const parsed = extractScheduleFields(card);
    setEditingCard(card);
    setDraftTitle(parsed.title);
    setDraftHead(card.head);
    setDraftCadence(parsed.cadence);
    setDraftTime(parsed.time);
    setDraftStatus(parsed.status);
    setDraftInstructions(parsed.instructions);
    setPendingDeleteId(null);
    setModalOpen(true);
  };

  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = draftTitle.trim();
    if (!cleanTitle) return;

    const ext = editingCard?.title.endsWith('.skill') ? '.skill' : '.task';
    const safeFilename =
      cleanTitle.replace(/\s+/g, '_') +
      (/\.(task|skill)$/i.test(cleanTitle) ? '' : ext);
    const scheduleSummary = `Runs ${draftCadence}${
      draftCadence === 'On Trigger' ? '' : ` at ${draftTime}`
    } · ${draftStatus}`;

    if (editingCard) {
      const updatedFields = editingCard.docFields.filter(
        (f) => !['Cadence', 'Category', 'Status'].includes(f.label)
      );
      const updated: WorkspaceCardItem = {
        ...editingCard,
        head: draftHead,
        title: safeFilename,
        subtitle: `${draftCadence} · ${draftTime}`,
        scheduleMeta: scheduleSummary,
        docHeading: cleanTitle.toUpperCase(),
        docSubheading: `${draftCadence} at ${draftTime} · ${draftStatus}`,
        docFields: [
          { label: 'Cadence', value: `${draftCadence} at ${draftTime}` },
          { label: 'Category', value: draftHead },
          { label: 'Status', value: draftStatus },
          ...updatedFields,
        ],
        docBody: [
          draftInstructions.trim() ||
            `Automated recurring task: ${cleanTitle}.`,
        ],
      };
      onUpdateCard(updated);
    } else {
      const created: WorkspaceCardItem = {
        id: `sched-${Date.now()}`,
        section: 'scheduled-tasks',
        head: draftHead,
        title: safeFilename,
        subtitle: `${draftCadence} · ${draftTime}`,
        badgeType: 'doc',
        scheduleMeta: scheduleSummary,
        docHeading: cleanTitle.toUpperCase(),
        docSubheading: `${draftCadence} at ${draftTime} · Automated AVENQUIS Schedule`,
        docReference: `SCHED-${Math.floor(100 + Math.random() * 900)}`,
        docFields: [
          { label: 'Cadence', value: `${draftCadence} at ${draftTime}` },
          { label: 'Category', value: draftHead },
          { label: 'Status', value: draftStatus },
        ],
        docBody: [
          draftInstructions.trim() ||
            `Automated recurring task: ${cleanTitle}.`,
        ],
        tasks: [
          {
            id: `t-sched-${Date.now()}`,
            title: `Verify scheduled execution for ${cleanTitle}`,
            assignee: 'Md zahirul islam',
            due: draftCadence,
            done: false,
          },
        ],
      };
      onCreateCard(created);
    }

    setModalOpen(false);
    setEditingCard(null);
  };

  const handleRunNow = (e: React.MouseEvent, card: WorkspaceCardItem) => {
    e.stopPropagation();
    setRanCardId(card.id);
    onRunTaskToChat(card);
    setTimeout(() => {
      setRanCardId((curr) => (curr === card.id ? null : curr));
    }, 2000);
  };

  return (
    <section
      aria-label="Scheduled Tasks"
      className="flex-1 min-w-0 h-full bg-[#111112] border border-[#242427] rounded-xl flex flex-col overflow-hidden relative"
    >
      {/* Top Bar */}
      <header className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <h1 className="text-[19px] font-semibold tracking-tight text-white">
          Scheduled
        </h1>

        <div className="flex items-center gap-2.5 relative">
          <div className="relative">
            <button
              type="button"
              onClick={() => setFilterMenuOpen((v) => !v)}
              title="Filter scheduled items"
              aria-label="Filter scheduled items"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                filterScope !== 'all'
                  ? 'bg-[#26262b] text-white'
                  : 'text-neutral-400 hover:text-white hover:bg-[#1e1e22]'
              }`}
            >
              <ListFilter className="w-4 h-4 stroke-[1.75]" />
            </button>

            {filterMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-44 rounded-xl bg-[#1c1c1f] border border-[#2f2f36] shadow-2xl py-1 z-30">
                {(
                  [
                    { id: 'all', label: 'All (Templates & Active)' },
                    { id: 'templates', label: 'Templates only' },
                    { id: 'active', label: 'Active schedules only' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setFilterScope(opt.id);
                      setFilterMenuOpen(false);
                    }}
                    className={`w-full px-3 py-1.5 text-left text-xs transition-colors ${
                      filterScope === opt.id
                        ? 'bg-[#28282f] text-white font-medium'
                        : 'text-neutral-300 hover:bg-[#242429]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 bg-[#161618] border border-[#2c2c31] focus-within:border-[#46464f] rounded-full px-3.5 py-1.5 w-44 sm:w-56 transition-colors">
            <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              aria-label="Search scheduled tasks"
              className="w-full bg-transparent text-xs text-white placeholder:text-neutral-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="text-neutral-500 hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => openModalForCreate()}
            className="h-8 px-3.5 rounded-full bg-white hover:bg-neutral-200 text-[#111111] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
            <span>Add</span>
          </button>

          {!splitOpen && (
            <button
              type="button"
              onClick={onOpenSplit}
              title="Open split panel"
              aria-label="Open split panel"
              className="w-8 h-8 rounded-full bg-[#1a1a1d] hover:bg-[#232327] border border-[#2a2a30] flex items-center justify-center text-neutral-400 hover:text-white transition-colors shrink-0"
            >
              <PanelRight className="w-4 h-4 stroke-[1.75]" />
            </button>
          )}
        </div>
      </header>

      {/* Main Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 pb-10 pt-4">
        <div className="w-full max-w-[680px] mx-auto space-y-8">
          {/* Centered Hero */}
          <div className="flex flex-col items-center text-center pt-2">
            <div className="w-10 h-10 flex items-center justify-center text-neutral-400 mb-2">
              <CalendarCheck className="w-7 h-7 stroke-[1.5]" />
            </div>
            <h2 className="text-[17px] font-medium text-white tracking-[-0.01em]">
              Schedule a task
            </h2>
            <p className="text-xs text-neutral-400 mt-1">
              AVENQUIS can take care of ongoing tasks so you don&apos;t have to.
            </p>
          </div>

          {/* Daily Regulatory & Audit Report (Telegram + Click-to-Open Excel .xlsx) */}
          <div className="bg-[#17181c] border border-[#2a2c35] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h3 className="text-[13px] font-semibold text-white">
                    Daily Regulatory &amp; Audit Report
                  </h3>
                  <span className="text-[11px] font-mono text-neutral-400">
                    {dailyReport.date} · {dailyReport.timeBd}
                  </span>
                </div>
                <p className="text-xs text-neutral-400">
                  Regulatory News: {dailyReport.regulatoryRows.length} · Audit
                  Opportunities: {dailyReport.auditRows.length} · Total Rows:{' '}
                  {dailyReport.rows.length} (Daily Log + Run Summary)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadDailyExcel}
                  className="h-8 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-200 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Open Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  disabled={telegramSending}
                  onClick={() => void handleDispatchTelegramReport()}
                  className="h-8 px-3 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] disabled:opacity-60 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {telegramSending
                      ? 'Sending...'
                      : 'Send Telegram + Excel'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowExcelPreview((v) => !v)}
                  className="h-8 px-2.5 rounded-lg bg-[#222229] hover:bg-[#2b2b34] border border-[#31313b] text-xs text-neutral-200 transition-colors whitespace-nowrap"
                >
                  {showExcelPreview ? 'Hide Table' : 'Preview Sheet'}
                </button>
                {telegramConfig.masterSheetUrl?.trim() && (
                  <a
                    href={telegramConfig.masterSheetUrl.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-2.5 rounded-lg bg-[#222229] hover:bg-[#2b2b34] border border-[#31313b] text-xs text-neutral-200 flex items-center gap-1 transition-colors whitespace-nowrap"
                  >
                    <span>Master Sheet</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            {reportFeedback && (
              <div
                className={`rounded-lg px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
                  reportFeedback.ok
                    ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-200'
                    : 'bg-amber-500/10 border border-amber-500/30 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {reportFeedback.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  )}
                  <span>{reportFeedback.message}</span>
                </div>
                {!reportFeedback.ok && (
                  <button
                    type="button"
                    onClick={onOpenTelegramSettings}
                    className="px-2.5 py-1 rounded-md bg-[#262630] hover:bg-[#323240] text-white text-[11px] font-medium"
                  >
                    Configure Telegram
                  </button>
                )}
              </div>
            )}

            {showExcelPreview && (
              <div className="border border-[#282830] rounded-xl overflow-hidden bg-[#121215]">
                <div className="px-3 py-2 bg-[#19191e] border-b border-[#26262e] flex items-center justify-between text-[11px] text-neutral-400">
                  <span className="font-medium text-neutral-200">
                    Sheet 1: Daily Log (Daily_Audit_Regulatory_Report_{dailyReport.date}.xlsx)
                  </span>
                  <span>Includes Sheet 2: Run Summary</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="bg-[#16161b] text-neutral-300 border-b border-[#25252d]">
                        <th className="px-2.5 py-1.5 font-medium">Date</th>
                        <th className="px-2.5 py-1.5 font-medium">Time (BD)</th>
                        <th className="px-2.5 py-1.5 font-medium">Category</th>
                        <th className="px-2.5 py-1.5 font-medium">Source</th>
                        <th className="px-2.5 py-1.5 font-medium">Title / Notice</th>
                        <th className="px-2.5 py-1.5 font-medium">Link</th>
                        <th className="px-2.5 py-1.5 font-medium">Action Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#202026] text-neutral-300">
                      {dailyReport.rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-[#18181d]">
                          <td className="px-2.5 py-1.5 tabular-nums whitespace-nowrap">
                            {row.date}
                          </td>
                          <td className="px-2.5 py-1.5 tabular-nums whitespace-nowrap">
                            {row.timeBd}
                          </td>
                          <td className="px-2.5 py-1.5 whitespace-nowrap">
                            {row.category}
                          </td>
                          <td className="px-2.5 py-1.5 whitespace-nowrap">
                            {row.source}
                          </td>
                          <td className="px-2.5 py-1.5 max-w-[220px] truncate">
                            {row.title}
                          </td>
                          <td className="px-2.5 py-1.5 whitespace-nowrap">
                            <a
                              href={row.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#6ea0ff] hover:underline"
                            >
                              Open
                            </a>
                          </td>
                          <td className="px-2.5 py-1.5 whitespace-nowrap">
                            {row.actionStatus}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* 2-Column Suggestion Grid */}
          {filteredTemplates.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredTemplates.map((tpl) => {
                const Icon = tpl.icon;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => openModalForCreate(tpl)}
                    className="group text-left bg-[#171719] hover:bg-[#1e1e21] border border-[#26262a] hover:border-[#38383f] rounded-2xl px-4 py-3.5 flex items-start gap-3.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#222226] border border-[#2e2e34] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className={`w-4 h-4 ${tpl.iconColor}`} />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="text-[13px] font-semibold text-white group-hover:text-neutral-100 truncate">
                        {tpl.title}
                      </p>
                      <p className="text-xs text-neutral-400 leading-relaxed line-clamp-3">
                        {tpl.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Scheduled Tasks List with Run, Modify (Edit), and Remove */}
          {filteredActiveCards.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-[#202024]">
              <div className="flex items-center justify-between px-0.5">
                <h3 className="text-xs font-medium text-neutral-400">
                  Your schedules ({filteredActiveCards.length})
                </h3>
                <span className="text-[11px] text-neutral-500">
                  Click row for checklist · Modify or remove anytime
                </span>
              </div>

              <div className="border border-[#242429] rounded-2xl overflow-hidden divide-y divide-[#202025] bg-[#151517]">
                {filteredActiveCards.map((card) => {
                  const doneCount = card.tasks.filter((t) => t.done).length;
                  const justRan = ranCardId === card.id;
                  const confirmingDelete = pendingDeleteId === card.id;
                  const isPaused = (card.scheduleMeta ?? '')
                    .toLowerCase()
                    .includes('paused');

                  return (
                    <div
                      key={card.id}
                      onClick={() => onSelectCard(card)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectCard(card);
                        }
                      }}
                      className="px-4 py-3 hover:bg-[#1b1b1f] flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p
                            className={`text-xs font-medium truncate ${
                              isPaused ? 'text-neutral-400' : 'text-white'
                            }`}
                          >
                            {card.docHeading}
                          </p>
                          <span
                            className={`text-[11px] shrink-0 ${
                              isPaused ? 'text-amber-400' : 'text-neutral-500'
                            }`}
                          >
                            · {card.scheduleMeta ?? card.subtitle}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-400 truncate mt-0.5">
                          {card.head} · {doneCount}/{card.tasks.length} checklist
                          items done
                        </p>
                      </div>

                      <div
                        className="flex items-center gap-1.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {confirmingDelete ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteCard(card.id);
                                setPendingDeleteId(null);
                              }}
                              className="h-7 px-2.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200 text-[11px] font-medium transition-colors"
                            >
                              Confirm remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="h-7 px-2 rounded-lg bg-[#222227] hover:bg-[#2c2c33] text-neutral-300 text-[11px] transition-colors"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={(e) => handleRunNow(e, card)}
                              title="Run schedule now in chat"
                              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-colors ${
                                justRan
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-[#222227] hover:bg-[#2c2c33] text-neutral-200 border border-[#303038]'
                              }`}
                            >
                              {justRan ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Sent</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3" />
                                  <span>Run</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={(e) => openModalForEdit(e, card)}
                              title="Modify schedule"
                              aria-label={`Modify ${card.docHeading}`}
                              className="h-7 px-2.5 rounded-lg bg-[#222227] hover:bg-[#2c2c33] border border-[#303038] text-[11px] text-neutral-200 flex items-center gap-1 transition-colors"
                            >
                              <Pencil className="w-3 h-3" />
                              <span className="hidden sm:inline">Modify</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(card.id)}
                              title="Remove schedule"
                              aria-label={`Remove ${card.docHeading}`}
                              className="w-7 h-7 rounded-lg bg-[#222227] hover:bg-red-500/15 border border-[#303038] hover:border-red-500/40 text-neutral-400 hover:text-red-300 flex items-center justify-center transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {filteredTemplates.length === 0 && filteredActiveCards.length === 0 && (
            <div className="py-12 text-center space-y-1">
              <p className="text-sm font-medium text-neutral-300">
                No matching scheduled tasks
              </p>
              <p className="text-xs text-neutral-500">
                Clear the search bar or click + Add to create a new schedule.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Add / Modify Schedule Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingCard ? 'Modify schedule' : 'Schedule a task'}
          className="absolute inset-0 bg-black/75 backdrop-blur-xs z-40 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveSchedule}
            className="w-full max-w-md bg-[#18181b] border border-[#2f2f37] rounded-2xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                {editingCard ? 'Modify schedule' : 'Schedule a task'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingCard(null);
                }}
                aria-label="Close modal"
                className="text-neutral-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Task name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="e.g. Audit evidence inbox"
                  className="w-full bg-[#121215] border border-[#2b2b32] rounded-lg px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#4b4b58]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    Frequency
                  </label>
                  <select
                    value={draftCadence}
                    onChange={(e) => setDraftCadence(e.target.value)}
                    className="w-full bg-[#121215] border border-[#2b2b32] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#4b4b58]"
                  >
                    {CADENCE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    Time
                  </label>
                  <input
                    type="time"
                    value={draftTime}
                    onChange={(e) => setDraftTime(e.target.value)}
                    className="w-full bg-[#121215] border border-[#2b2b32] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#4b4b58]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    Category
                  </label>
                  <select
                    value={draftHead}
                    onChange={(e) => setDraftHead(e.target.value)}
                    className="w-full bg-[#121215] border border-[#2b2b32] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#4b4b58]"
                  >
                    <option value="Tasks">Tasks</option>
                    <option value="Audit Opportunities">
                      Audit Opportunities
                    </option>
                    <option value="News & Regulatory Updates">
                      News &amp; Regulatory Updates
                    </option>
                    <option value="Apps & Skills">Apps &amp; Skills</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    Status
                  </label>
                  <select
                    value={draftStatus}
                    onChange={(e) =>
                      setDraftStatus(e.target.value as 'Active' | 'Paused')
                    }
                    className="w-full bg-[#121215] border border-[#2b2b32] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#4b4b58]"
                  >
                    <option value="Active">Active</option>
                    <option value="Paused">Paused</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Instructions
                </label>
                <textarea
                  rows={3}
                  value={draftInstructions}
                  onChange={(e) => setDraftInstructions(e.target.value)}
                  placeholder="Describe what AVENQUIS should check or summarize..."
                  className="w-full bg-[#121215] border border-[#2b2b32] rounded-lg px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#4b4b58] resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {editingCard ? (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteCard(editingCard.id);
                    setModalOpen(false);
                    setEditingCard(null);
                  }}
                  className="px-3 py-2 rounded-lg text-xs text-red-400 hover:bg-red-500/10 flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingCard(null);
                  }}
                  className="px-3.5 py-2 rounded-lg text-xs text-neutral-300 hover:bg-[#24242a]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-full bg-white hover:bg-neutral-200 text-[#111111] text-xs font-semibold"
                >
                  {editingCard ? 'Save changes' : 'Save schedule'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
