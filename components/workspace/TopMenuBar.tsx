'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  PanelLeft,
  ChevronLeft,
  ChevronRight,
  Minus,
  Square,
  X,
  Check,
  PanelRight,
} from 'lucide-react';
import { IntegrationId } from '@/lib/workspace-data';

interface TopMenuBarProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  splitOpen: boolean;
  onToggleSplit: () => void;
  splitMaximized: boolean;
  onToggleSplitMaximized: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onNewChat: () => void;
  onResetLayout: () => void;
  onOpenIntegration: (id: IntegrationId) => void;
}

type MenuKey = 'File' | 'Edit' | 'View' | 'Help' | null;

export default function TopMenuBar({
  sidebarOpen,
  onToggleSidebar,
  splitOpen,
  onToggleSplit,
  splitMaximized,
  onToggleSplitMaximized,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onNewChat,
  onResetLayout,
  onOpenIntegration,
}: TopMenuBarProps) {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const menus: {
    key: Exclude<MenuKey, null>;
    items: {
      label: string;
      shortcut?: string;
      checked?: boolean;
      action: () => void;
    }[];
  }[] = [
    {
      key: 'File',
      items: [
        { label: 'New Chat', shortcut: 'Ctrl+N', action: onNewChat },
        {
          label: 'Open Gmail Integration',
          action: () => onOpenIntegration('gmail'),
        },
        {
          label: 'Open Telegram Integration',
          action: () => onOpenIntegration('telegram'),
        },
        { label: 'Reset Workspace Layout', action: onResetLayout },
      ],
    },
    {
      key: 'Edit',
      items: [
        {
          label: 'Focus Prompt Composer',
          shortcut: '/',
          action: () => {
            const el = document.getElementById('prompt-composer-input');
            el?.focus();
          },
        },
        {
          label: 'Focus Launchpad Search',
          shortcut: 'Ctrl+K',
          action: () => {
            if (!splitOpen) onToggleSplit();
            setTimeout(
              () => document.getElementById('launchpad-search-input')?.focus(),
              50
            );
          },
        },
      ],
    },
    {
      key: 'View',
      items: [
        {
          label: 'Show Sidebar',
          checked: sidebarOpen,
          shortcut: 'Ctrl+B',
          action: onToggleSidebar,
        },
        {
          label: 'Show Split Panel',
          checked: splitOpen,
          shortcut: 'Ctrl+\\',
          action: onToggleSplit,
        },
        {
          label: 'Maximize Split Panel',
          checked: splitMaximized,
          action: onToggleSplitMaximized,
        },
      ],
    },
    {
      key: 'Help',
      items: [
        {
          label: 'Google Drive & Docs Setup',
          action: () => onOpenIntegration('google-drive'),
        },
        { label: 'Restore Default 3-Pane View', action: onResetLayout },
      ],
    },
  ];

  return (
    <header className="h-9 shrink-0 bg-[#141414] flex items-center justify-between px-2.5 select-none relative z-40">
      {/* Left Navigation & Menu Strip */}
      <div className="flex items-center gap-1" ref={menuRef}>
        <button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
          aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
          className="w-7 h-7 flex items-center justify-center rounded-md text-neutral-300 hover:bg-[#232325] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
        >
          <PanelLeft className="w-4 h-4 stroke-[1.75]" />
        </button>

        <div className="flex items-center gap-0.5 ml-0.5">
          <button
            type="button"
            onClick={onBack}
            disabled={!canGoBack}
            aria-label="Back"
            title="Navigate back"
            className="w-6 h-6 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#232325] disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5 stroke-[1.75]" />
          </button>
          <button
            type="button"
            onClick={onForward}
            disabled={!canGoForward}
            aria-label="Forward"
            title="Navigate forward"
            className="w-6 h-6 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#232325] disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5 stroke-[1.75]" />
          </button>
        </div>

        <nav
          className="hidden sm:flex items-center gap-0.5 ml-1"
          aria-label="Application menu"
        >
          {menus.map((menu) => {
            const isOpen = openMenu === menu.key;
            return (
              <div key={menu.key} className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(isOpen ? null : menu.key)}
                  className={`px-2 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 ${
                    isOpen
                      ? 'bg-[#262629] text-white'
                      : 'text-neutral-400 hover:text-neutral-200 hover:bg-[#1f1f21]'
                  }`}
                >
                  {menu.key}
                </button>
                {isOpen && (
                  <div className="absolute left-0 top-full mt-1 w-56 rounded-lg bg-[#1e1e20] border border-[#2e2e32] shadow-2xl py-1 z-50">
                    {menu.items.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          item.action();
                          setOpenMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-neutral-200 hover:bg-[#2a2a2d] flex items-center justify-between gap-3 transition-colors"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span className="w-3.5 flex items-center justify-center shrink-0">
                            {item.checked && (
                              <Check className="w-3 h-3 text-[#2d68f8]" />
                            )}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.shortcut && (
                          <span className="text-[11px] font-mono text-neutral-500 shrink-0">
                            {item.shortcut}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Right Shell & Split Controls */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onToggleSplit}
          title={splitOpen ? 'Hide split panel' : 'Show split panel'}
          aria-label={splitOpen ? 'Hide split panel' : 'Show split panel'}
          className="w-7 h-7 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#232325] transition-colors"
        >
          <PanelRight className="w-3.5 h-3.5 stroke-[1.75]" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (splitOpen) onToggleSplit();
          }}
          title="Collapse split pane"
          aria-label="Collapse split pane"
          className="w-8 h-7 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#232325] transition-colors"
        >
          <Minus className="w-3.5 h-3.5 stroke-[1.75]" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (sidebarOpen || splitOpen) {
              if (sidebarOpen) onToggleSidebar();
              if (splitOpen) onToggleSplit();
            } else {
              onResetLayout();
            }
          }}
          title="Toggle Zen Focus Mode"
          aria-label="Toggle Zen Focus Mode"
          className="w-8 h-7 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#232325] transition-colors"
        >
          <Square className="w-3 h-3 stroke-[1.75]" />
        </button>
        <button
          type="button"
          onClick={onResetLayout}
          title="Restore default 3-pane layout"
          aria-label="Restore default layout"
          className="w-8 h-7 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#2a2325] transition-colors"
        >
          <X className="w-3.5 h-3.5 stroke-[1.75]" />
        </button>
      </div>
    </header>
  );
}
