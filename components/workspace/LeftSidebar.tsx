'use client';

import React, { useState } from 'react';
import {
  ChevronRight,
  ListFilter,
  Search,
  SquarePen,
  CalendarClock,
  Briefcase,
  Blocks,
  Workflow,
  Lock,
  Compass,
  X,
} from 'lucide-react';
import type { AutomationLockStatus } from '@/lib/automation-types';
import {
  IntegrationId,
  INTEGRATIONS_LIST,
  NavItemId,
  SIDEBAR_ENTRIES,
  SidebarEntry,
} from '@/lib/workspace-data';

interface LeftSidebarProps {
  activeNav: NavItemId;
  onSelectNav: (nav: NavItemId) => void;
  activeEntryId: string | null;
  onSelectEntry: (entry: SidebarEntry) => void;
  scheduledCount: number;
  workstationCount: number;
  onOpenIntegration: (id: IntegrationId) => void;
  googleConnected: boolean;
  telegramConfigured: boolean;
  connectedEmail?: string | null;
  automationEnabled?: boolean;
  automationLockStatus?: AutomationLockStatus;
}

export default function LeftSidebar({
  activeNav,
  onSelectNav,
  activeEntryId,
  onSelectEntry,
  scheduledCount,
  workstationCount,
  onOpenIntegration,
  googleConnected,
  telegramConfigured,
  connectedEmail,
  automationEnabled = false,
  automationLockStatus = 'Idle',
}: LeftSidebarProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortRecentFirst, setSortRecentFirst] = useState(true);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [expandedSections, setExpandedSections] = useState<{
    pinned: boolean;
    projects: boolean;
    recents: boolean;
  }>({
    pinned: true,
    projects: false,
    recents: false,
  });

  const toggleSection = (section: 'pinned' | 'projects' | 'recents') => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const getEntriesFor = (section: 'pinned' | 'projects' | 'recents') => {
    const filtered = SIDEBAR_ENTRIES.filter((entry) => {
      if (entry.section !== section) return false;
      if (!searchQuery.trim()) return true;
      return entry.title.toLowerCase().includes(searchQuery.toLowerCase());
    });
    return sortRecentFirst ? filtered : [...filtered].reverse();
  };

  const entrySections: {
    key: 'pinned' | 'projects' | 'recents';
    label: string;
  }[] = [
    { key: 'pinned', label: 'Pinned' },
    { key: 'projects', label: 'Projects' },
    { key: 'recents', label: 'Recents' },
  ];

  const primaryNav: {
    id: NavItemId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    { id: 'new-chat', label: 'New Chat', icon: SquarePen },
    {
      id: 'scheduled-tasks',
      label: 'Scheduled Tasks',
      icon: CalendarClock,
      count: scheduledCount,
    },
    {
      id: 'workstation',
      label: 'Workstation',
      icon: Briefcase,
      count: workstationCount,
    },
    {
      id: 'integrations',
      label: 'Integrations',
      icon: Blocks,
      count: INTEGRATIONS_LIST.length,
    },
    {
      id: 'automation',
      label: 'Automation',
      icon: Workflow,
    },
  ];

  return (
    <aside
      aria-label="AVENQUIS workspace sidebar"
      className="w-full shrink-0 h-full bg-[#141414] flex flex-col justify-between select-none px-2.5 pb-2.5 pt-1"
    >
      {/* Top Section */}
      <div className="flex flex-col min-h-0 flex-1">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-2 pt-2 pb-2.5 border-b border-[#242427]">
          <span className="text-[15px] font-bold tracking-[0.04em] text-white whitespace-nowrap">
            AVENQUIS
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSortRecentFirst((v) => !v)}
              title={
                sortRecentFirst
                  ? 'Sorted: Newest first'
                  : 'Sorted: Oldest first'
              }
              aria-label="Sort sidebar entries"
              className={`w-6 h-6 flex items-center justify-center rounded transition-colors ${
                !sortRecentFirst
                  ? 'text-white bg-[#262629]'
                  : 'text-neutral-400 hover:text-white hover:bg-[#222224]'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5 stroke-[1.75]" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setSearchQuery('');
              }}
              title="Search sidebar"
              aria-label="Search sidebar"
              className={`w-6 h-6 flex items-center justify-center rounded transition-colors ${
                searchOpen
                  ? 'text-white bg-[#262629]'
                  : 'text-neutral-400 hover:text-white hover:bg-[#222224]'
              }`}
            >
              <Search className="w-3.5 h-3.5 stroke-[1.75]" />
            </button>
          </div>
        </div>

        {/* Inline Sidebar Search */}
        {searchOpen && (
          <div className="px-1 pt-2 pb-1">
            <div className="flex items-center gap-1.5 bg-[#1f1f22] border border-[#2f2f34] rounded-lg px-2.5 py-1.5">
              <Search className="w-3 h-3 text-neutral-500 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (e.target.value.trim()) {
                    setExpandedSections({
                      pinned: true,
                      projects: true,
                      recents: true,
                    });
                  }
                }}
                placeholder="Filter sidebar..."
                autoFocus
                className="w-full bg-transparent text-xs text-white placeholder:text-neutral-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-neutral-500 hover:text-white"
                  aria-label="Clear filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Navigation + Sections */}
        <div className="mt-2.5 flex-1 overflow-y-auto pr-0.5 space-y-3.5">
          {/* Primary Nav */}
          <nav aria-label="Primary sections" className="space-y-0.5">
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id && !activeEntryId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectNav(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[13px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                    isActive
                      ? 'bg-[#2a2a2c] text-white font-medium'
                      : 'text-neutral-300 hover:bg-[#1e1e20] hover:text-white font-normal'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 stroke-[1.75] ${
                        isActive ? 'text-white' : 'text-neutral-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'automation' ? (
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono tabular-nums shrink-0 ${
                        automationLockStatus === 'Skipped Overlap'
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                          : automationLockStatus === '15m Lock Active'
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : automationEnabled
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-[#2c2c33] bg-[#1a1a1d] text-neutral-400'
                      }`}
                    >
                      <Lock className="w-2.5 h-2.5 shrink-0" />
                      {automationLockStatus === 'Skipped Overlap'
                        ? 'Overlap'
                        : automationLockStatus === '15m Lock Active'
                        ? 'Locking'
                        : automationEnabled
                        ? 'Active · 15m'
                        : '15m Lock'}
                    </span>
                  ) : typeof item.count === 'number' ? (
                    <span className="text-[11px] font-mono tabular-nums text-neutral-500">
                      {item.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Pinned / Projects / Recents */}
          <div className="border-t border-[#222225] pt-2.5 space-y-2">
            {entrySections.map((section) => {
              const isExpanded = expandedSections[section.key];
              const entries = getEntriesFor(section.key);

              return (
                <div key={section.key}>
                  <button
                    type="button"
                    onClick={() => toggleSection(section.key)}
                    className="w-full flex items-center gap-1 px-2 py-1 text-xs font-medium text-neutral-400 hover:text-neutral-200 transition-colors rounded focus-visible:outline-none"
                  >
                    <span>{section.label}</span>
                    <ChevronRight
                      className={`w-3 h-3 text-neutral-500 transition-transform duration-150 ${
                        isExpanded ? 'rotate-90' : ''
                      }`}
                    />
                  </button>

                  {isExpanded && (
                    <div className="mt-1 space-y-0.5 pl-1">
                      {entries.length === 0 ? (
                        <p className="px-2 py-1 text-[11px] text-neutral-500">
                          No matching items
                        </p>
                      ) : (
                        entries.map((entry) => {
                          const isSelected = activeEntryId === entry.id;
                          return (
                            <button
                              key={entry.id}
                              type="button"
                              onClick={() => onSelectEntry(entry)}
                              className={`w-full text-left px-2 py-1.5 rounded-md transition-colors flex flex-col gap-0.5 ${
                                isSelected
                                  ? 'bg-[#2a2a2c] text-white'
                                  : 'text-neutral-400 hover:bg-[#1e1e20] hover:text-neutral-200'
                              }`}
                            >
                              <span className="text-xs truncate font-normal">
                                {entry.title}
                              </span>
                              <span className="text-[10px] text-neutral-500 truncate">
                                {entry.meta}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom User Profile Row */}
      <div className="pt-2 border-t border-[#1e1e20] relative">
        {profileMenuOpen && (
          <div className="absolute bottom-full left-0 mb-2 w-full rounded-lg bg-[#1e1e20] border border-[#2f2f33] shadow-2xl p-1.5 z-30">
            <div className="px-2.5 py-1.5 border-b border-[#2a2a2e] mb-1">
              <p className="text-xs font-medium text-white truncate">
                Md zahirul islam
              </p>
              <p className="text-[11px] text-neutral-400 truncate">
                {connectedEmail ?? 'zahirul.ca24@gmail.com'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false);
                onOpenIntegration('gmail');
              }}
              className="w-full px-2.5 py-1.5 text-left text-xs text-neutral-300 hover:bg-[#2a2a2e] rounded transition-colors flex items-center justify-between"
            >
              <span>Google Workspace</span>
              <span
                className={`text-[10px] ${
                  googleConnected ? 'text-emerald-400' : 'text-neutral-500'
                }`}
              >
                {googleConnected ? 'Live' : 'Sandbox'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false);
                onOpenIntegration('telegram');
              }}
              className="w-full px-2.5 py-1.5 text-left text-xs text-neutral-300 hover:bg-[#2a2a2e] rounded transition-colors flex items-center justify-between"
            >
              <span>Telegram Webhook</span>
              <span
                className={`text-[10px] ${
                  telegramConfigured ? 'text-emerald-400' : 'text-neutral-500'
                }`}
              >
                {telegramConfigured ? 'Live' : 'Sandbox'}
              </span>
            </button>
          </div>
        )}

        <div className="flex items-center justify-between px-1 py-1">
          <button
            type="button"
            onClick={() => setProfileMenuOpen((v) => !v)}
            className="flex items-center gap-2 min-w-0 hover:opacity-90 transition-opacity focus-visible:outline-none"
          >
            <span className="w-6 h-6 rounded-full bg-[#333338] text-[10px] font-medium text-neutral-300 flex items-center justify-center shrink-0">
              MB
            </span>
            <span className="text-xs text-neutral-400 truncate">
              Mia bhai
            </span>
          </button>

          <button
            type="button"
            onClick={() => setProfileMenuOpen((v) => !v)}
            aria-label="Workspace preferences"
            title="Workspace preferences"
            className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-400 hover:text-white hover:bg-[#232325] transition-colors shrink-0"
          >
            <Compass className="w-4 h-4 stroke-[1.75]" />
          </button>
        </div>
      </div>
    </aside>
  );
}
