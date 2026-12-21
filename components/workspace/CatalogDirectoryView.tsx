'use client';

import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  ListFilter,
  LayoutGrid,
  List,
  PanelRight,
  ChevronDown,
  Bell,
  Pin,
  X,
} from 'lucide-react';
import {
  WORKSTATION_HEADS,
  WorkspaceCardItem,
} from '@/lib/workspace-data';

interface CatalogDirectoryViewProps {
  section: 'scheduled-tasks' | 'workstation';
  cards: WorkspaceCardItem[];
  splitOpen: boolean;
  onOpenSplit: () => void;
  onSelectCard: (card: WorkspaceCardItem) => void;
  onCreateCard: (newCard: WorkspaceCardItem) => void;
  onTogglePinCard?: (card: WorkspaceCardItem) => void;
}

const FORMAT_TABS = [
  'Suggested',
  'All',
  'Pages',
  'Slides',
  'Sheets',
  'Images',
  'Sites',
] as const;

type FormatTab = (typeof FORMAT_TABS)[number];

function matchesFormatTab(card: WorkspaceCardItem, tab: FormatTab): boolean {
  if (tab === 'Suggested' || tab === 'All') return true;
  if (tab === 'Sheets') return card.badgeType === 'sheet';
  if (tab === 'Pages') {
    return (
      card.badgeType === 'doc' ||
      card.badgeType === 'pdf' ||
      card.badgeType === 'icon' ||
      !card.badgeType
    );
  }
  return false;
}

export default function CatalogDirectoryView({
  section,
  cards,
  splitOpen,
  onOpenSplit,
  onSelectCard,
  onCreateCard,
  onTogglePinCard,
}: CatalogDirectoryViewProps) {
  const spaceCategories = WORKSTATION_HEADS.slice(2);
  const pageTitle =
    section === 'scheduled-tasks' ? 'Scheduled Tasks' : 'Workstation';

  const [selectedSpace, setSelectedSpace] = useState<string>('All');
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false);
  const [activeFormatTab, setActiveFormatTab] = useState<FormatTab>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortAsc, setSortAsc] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newHead, setNewHead] = useState<string>(spaceCategories[0] ?? 'RJSC');
  const [newFormat, setNewFormat] = useState<'doc' | 'sheet'>('doc');
  const [newSummary, setNewSummary] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = cards.filter((card) => {
      const matchesSpace =
        selectedSpace === 'All' || card.head === selectedSpace;
      if (!matchesSpace) return false;
      if (!matchesFormatTab(card, activeFormatTab)) return false;
      if (!q) return true;
      return (
        card.title.toLowerCase().includes(q) ||
        card.head.toLowerCase().includes(q) ||
        card.docHeading.toLowerCase().includes(q) ||
        card.docBody.some((p) => p.toLowerCase().includes(q))
      );
    });

    const sorted = sortAsc
      ? [...list].sort((a, b) => a.title.localeCompare(b.title))
      : list;

    return [...sorted].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [cards, selectedSpace, activeFormatTab, searchQuery, sortAsc]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) return;

    const resolvedHead = newHead || 'External Audit';
    const created: WorkspaceCardItem = {
      id: `custom-${Date.now()}`,
      section,
      head: resolvedHead,
      title: cleanTitle,
      subtitle: `${resolvedHead} · Custom`,
      badgeType:
        newFormat === 'sheet' || cleanTitle.endsWith('.xlsx')
          ? 'sheet'
          : cleanTitle.endsWith('.pdf')
          ? 'pdf'
          : 'doc',
      docHeading: cleanTitle
        .replace(/\.[^/.]+$/, '')
        .replace(/_/g, ' '),
      docSubheading: `${resolvedHead} — AVENQUIS Workstation`,
      docReference: `AVQ-${Math.floor(100 + Math.random() * 900)}`,
      docFields: [
        { label: 'Category', value: resolvedHead },
        { label: 'Created', value: 'Just now' },
      ],
      docBody: [
        newSummary.trim() ||
          `Operational specification and checklist for ${cleanTitle}.`,
      ],
      tasks: [
        {
          id: `t-custom-${Date.now()}`,
          title: newTaskTitle.trim() || `Review and verify ${cleanTitle}`,
          assignee: 'Md zahirul islam',
          due: 'Upcoming',
          done: false,
        },
      ],
    };

    onCreateCard(created);
    setNewTitle('');
    setNewSummary('');
    setNewTaskTitle('');
    setCreateOpen(false);
    setActiveFormatTab(created.badgeType === 'sheet' ? 'Sheets' : 'Pages');
  };

  return (
    <section
      aria-label={pageTitle}
      className="flex-1 min-w-0 h-full bg-[#0d0d0e] border border-[#242427] rounded-xl flex flex-col overflow-hidden relative"
    >
      {/* Top Bar matching Space screenshot */}
      <div className="px-6 pt-5 pb-4 shrink-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[20px] font-semibold tracking-tight text-white">
            {pageTitle}
          </h1>

          <div className="flex items-center gap-2.5 relative">
            <div className="flex items-center gap-2 bg-[#141416] border border-[#2b2b30] focus-within:border-[#474750] rounded-full px-3.5 py-1.5 w-44 sm:w-60 transition-colors">
              <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search"
                aria-label={`Search ${pageTitle}`}
                className="w-full bg-transparent text-xs text-white placeholder:text-neutral-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-neutral-500 hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="h-8 px-3.5 rounded-full bg-white hover:bg-neutral-200 text-[#111111] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>Create</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((v) => !v)}
                aria-label="Recent workstation activity"
                title="Recent workstation activity"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                  bellOpen
                    ? 'bg-[#26262b] text-white'
                    : 'text-neutral-400 hover:text-white hover:bg-[#1e1e22]'
                }`}
              >
                <Bell className="w-4 h-4 stroke-[1.75]" />
              </button>

              {bellOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 rounded-xl bg-[#1a1a1d] border border-[#2f2f36] shadow-2xl p-3 z-30 space-y-2">
                  <p className="text-[11px] font-medium text-neutral-400">
                    Recent workstation activity
                  </p>
                  <div className="space-y-1.5">
                    {cards.slice(0, 3).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setBellOpen(false);
                          onSelectCard(c);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-[#242429] transition-colors"
                      >
                        <p className="text-xs text-white truncate">
                          {c.docHeading}
                        </p>
                        <p className="text-[10px] text-neutral-500 truncate">
                          {c.head} · {c.tasks.filter((t) => t.done).length}/
                          {c.tasks.length} tasks done
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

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
        </div>

        {/* Sub-bar: Spaces dropdown | Suggested All | Pages Slides Sheets Images Sites + Sort/View */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {/* Spaces Category Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSpaceMenuOpen((v) => !v)}
                className="px-2.5 py-1.5 rounded-lg text-neutral-200 hover:bg-[#1c1c20] font-medium flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <span>
                  {selectedSpace === 'All' ? 'Spaces' : selectedSpace}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-neutral-400" />
              </button>

              {spaceMenuOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-48 rounded-xl bg-[#1c1c1f] border border-[#2f2f36] shadow-2xl py-1 z-30">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSpace('All');
                      setSpaceMenuOpen(false);
                    }}
                    className={`w-full px-3 py-1.5 text-left text-xs transition-colors ${
                      selectedSpace === 'All'
                        ? 'bg-[#28282f] text-white font-medium'
                        : 'text-neutral-300 hover:bg-[#242429]'
                    }`}
                  >
                    All Spaces
                  </button>
                  {spaceCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedSpace(cat);
                        setSpaceMenuOpen(false);
                      }}
                      className={`w-full px-3 py-1.5 text-left text-xs transition-colors ${
                        selectedSpace === cat
                          ? 'bg-[#28282f] text-white font-medium'
                          : 'text-neutral-300 hover:bg-[#242429]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <span aria-hidden="true" className="text-neutral-700 px-1">
              |
            </span>

            {FORMAT_TABS.slice(0, 2).map((tab) => {
              const active = activeFormatTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveFormatTab(tab)}
                  className={`px-3 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#222226] text-white font-medium'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {tab}
                </button>
              );
            })}

            <span aria-hidden="true" className="text-neutral-700 px-1">
              |
            </span>

            {FORMAT_TABS.slice(2).map((tab) => {
              const active = activeFormatTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveFormatTab(tab)}
                  className={`px-3 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#222226] text-white font-medium'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSortAsc((v) => !v)}
              title="Sort alphabetically"
              aria-label="Sort items"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                sortAsc
                  ? 'bg-[#26262b] text-white'
                  : 'text-neutral-400 hover:text-white hover:bg-[#1e1e22]'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
            </button>

            <span aria-hidden="true" className="text-neutral-700 text-xs">
              |
            </span>

            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              aria-label="Grid view"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#242428] border border-[#34343b] text-white'
                  : 'text-neutral-400 hover:text-white hover:bg-[#1e1e22]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="List view"
              aria-label="List view"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#242428] border border-[#34343b] text-white'
                  : 'text-neutral-400 hover:text-white hover:bg-[#1e1e22]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Cards Grid / List */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-8 pt-2">
        {filteredCards.length === 0 ? (
          <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center py-12">
            <p className="text-sm text-neutral-200 font-medium">
              No {activeFormatTab.toLowerCase()} in{' '}
              {selectedSpace === 'All' ? 'Workstation' : selectedSpace}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              Switch tabs, clear search, or click + Create to add a document.
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-x-4 gap-y-6">
            {filteredCards.map((card) => {
              const displayTitle = card.title
                .replace(/\.(docx|xlsx|pdf)$/i, '')
                .replace(/_/g, ' ');
              return (
                <div key={card.id} className="group flex flex-col">
                  {/* Outer Thumbnail Frame */}
                  <div
                    onClick={() => onSelectCard(card)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectCard(card);
                      }
                    }}
                    className="relative bg-[#171719] hover:bg-[#1d1d20] border border-[#242429] hover:border-[#36363e] rounded-2xl pt-3 px-4 pb-0 h-[176px] overflow-hidden cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
                  >
                    {/* Pin Button (visible when pinned or on hover) */}
                    {onTogglePinCard && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePinCard(card);
                        }}
                        title={card.pinned ? 'Unpin' : 'Pin to top'}
                        aria-label={card.pinned ? 'Unpin card' : 'Pin card'}
                        className={`absolute top-2.5 left-2.5 z-10 w-6 h-6 rounded-md flex items-center justify-center transition-all ${
                          card.pinned
                            ? 'text-neutral-200 opacity-100'
                            : 'text-neutral-400 opacity-0 group-hover:opacity-100 hover:text-white hover:bg-[#2a2a30]'
                        }`}
                      >
                        <Pin
                          className={`w-3.5 h-3.5 ${
                            card.pinned ? 'fill-neutral-200' : ''
                          }`}
                        />
                      </button>
                    )}

                    {/* Inner Miniature Document Page Preview */}
                    <div className="w-full h-full bg-[#222225] border border-b-0 border-[#2e2e33] rounded-t-xl px-3.5 pt-3.5 pb-2 shadow-inner overflow-hidden flex flex-col">
                      <p className="text-[12px] font-semibold text-white leading-snug line-clamp-2">
                        {card.docHeading}
                      </p>
                      <p className="text-[10px] font-medium text-neutral-200 mt-1.5 line-clamp-2">
                        {card.docSubheading.split('\n')[0]}
                      </p>
                      <div className="mt-1.5 space-y-1 text-[9px] text-neutral-400 leading-relaxed overflow-hidden">
                        {card.docFields.slice(0, 2).map((f) => (
                          <p key={f.label} className="truncate">
                            {f.label}: {f.value}
                          </p>
                        ))}
                        {card.tasks.slice(0, 2).map((t) => (
                          <p key={t.id} className="truncate">
                            {t.done ? '☑' : '☐'} {t.title}
                          </p>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Centered Caption Underneath Card */}
                  <button
                    type="button"
                    onClick={() => onSelectCard(card)}
                    className="mt-2 px-1 text-center text-xs text-neutral-300 group-hover:text-white transition-colors truncate"
                  >
                    {displayTitle}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="border border-[#242429] rounded-xl overflow-hidden divide-y divide-[#202025]">
            {filteredCards.map((card) => {
              const doneCount = card.tasks.filter((t) => t.done).length;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onSelectCard(card)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-4 bg-[#151518] hover:bg-[#1c1c21] text-left transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    {card.pinned && (
                      <Pin className="w-3.5 h-3.5 text-neutral-300 fill-neutral-300 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">
                        {card.title}
                      </p>
                      <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                        {card.head} · {card.docHeading}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0 text-xs font-mono tabular-nums text-neutral-400">
                    <span>
                      {doneCount}/{card.tasks.length} tasks
                    </span>
                    <span className="text-neutral-500">{card.docReference}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Workstation Item Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create workstation page"
          className="absolute inset-0 bg-black/75 backdrop-blur-xs z-40 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md bg-[#18181c] border border-[#2f2f37] rounded-2xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                Create Workstation Document
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-neutral-400 hover:text-white"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Audit Task Tracker"
                  className="w-full bg-[#121215] border border-[#2b2b32] rounded-lg px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#4b4b58]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    Space
                  </label>
                  <select
                    value={newHead}
                    onChange={(e) => setNewHead(e.target.value)}
                    className="w-full bg-[#121215] border border-[#2b2b32] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#4b4b58]"
                  >
                    {spaceCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    Type
                  </label>
                  <select
                    value={newFormat}
                    onChange={(e) =>
                      setNewFormat(e.target.value as 'doc' | 'sheet')
                    }
                    className="w-full bg-[#121215] border border-[#2b2b32] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#4b4b58]"
                  >
                    <option value="doc">Page / Document</option>
                    <option value="sheet">Sheet</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Summary
                </label>
                <textarea
                  rows={2}
                  value={newSummary}
                  onChange={(e) => setNewSummary(e.target.value)}
                  placeholder="Key notes or document overview..."
                  className="w-full bg-[#121215] border border-[#2b2b32] rounded-lg px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#4b4b58] resize-none"
                />
              </div>

              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Initial Checklist Task
                </label>
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="e.g. Verify working paper sign-off"
                  className="w-full bg-[#121215] border border-[#2b2b32] rounded-lg px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#4b4b58]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs text-neutral-300 hover:bg-[#24242a]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-white hover:bg-neutral-200 text-[#111111] text-xs font-semibold"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
