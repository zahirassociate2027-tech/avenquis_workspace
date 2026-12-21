'use client';

import React, { useState } from 'react';
import {
  Search,
  ChevronDown,
  ChevronRight,
  ArrowUpRight,
  ListFilter,
  Plus,
  MoreHorizontal,
  PanelRight,
  Sparkles,
  X,
} from 'lucide-react';
import {
  IntegrationId,
  INTEGRATIONS_LIST,
} from '@/lib/workspace-data';
import { IntegrationBrandLogo } from './IntegrationLogos';

interface IntegrationsViewProps {
  splitOpen: boolean;
  onOpenSplit: () => void;
  onOpenIntegration: (id: IntegrationId) => void;
  googleConnected: boolean;
  telegramConfigured: boolean;
  whatsappConfigured: boolean;
  customWebhookConfigured: boolean;
  connectedEmail?: string | null;
  onGoogleSignIn: () => Promise<void>;
  authLoading: boolean;
}

export default function IntegrationsView({
  splitOpen,
  onOpenSplit,
  onOpenIntegration,
  googleConnected,
  telegramConfigured,
  whatsappConfigured,
  customWebhookConfigured,
  connectedEmail,
  onGoogleSignIn,
  authLoading,
}: IntegrationsViewProps) {
  const [activeTab, setActiveTab] = useState<'plugins' | 'skills'>('plugins');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | 'google' | 'messaging' | 'automation'
  >('all');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  const q = searchQuery.trim().toLowerCase();

  const filteredPlugins = INTEGRATIONS_LIST.filter((item) => {
    if (categoryFilter !== 'all' && item.category !== categoryFilter) {
      return false;
    }
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });

  const googlePlugins = filteredPlugins.filter(
    (item) => item.category === 'google'
  );
  const messagingPlugins = filteredPlugins.filter(
    (item) => item.category === 'messaging'
  );
  const automationPlugins = filteredPlugins.filter(
    (item) => item.category === 'automation'
  );

  const isItemConnected = (id: IntegrationId): boolean => {
    if (id === 'telegram') return telegramConfigured;
    if (id === 'whatsapp') return whatsappConfigured;
    if (id === 'custom-webhook') return customWebhookConfigured;
    return googleConnected;
  };

  const renderPluginRow = (item: (typeof INTEGRATIONS_LIST)[number]) => {
    const isConnected = isItemConnected(item.id);

    return (
      <div
        key={item.id}
        onClick={() => onOpenIntegration(item.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenIntegration(item.id);
          }
        }}
        className="group flex items-center justify-between gap-4 px-3 py-2.5 rounded-xl hover:bg-[#19191c] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#1c1c20] border border-[#2b2b32] flex items-center justify-center shrink-0">
            <IntegrationBrandLogo id={item.id} className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-[13px] font-medium text-white truncate">
                {item.name}
              </p>
              {isConnected && (
                <span className="text-[10px] font-medium text-emerald-400 shrink-0">
                  · Live
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400 truncate mt-0.5">
              {item.description}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenIntegration(item.id);
          }}
          aria-label={`Configure ${item.name}`}
          title={isConnected ? `Manage ${item.name}` : `Connect ${item.name}`}
          className="w-7 h-7 rounded-md flex items-center justify-center text-neutral-400 hover:text-white hover:bg-[#26262b] transition-colors shrink-0"
        >
          {isConnected ? (
            <MoreHorizontal className="w-4 h-4" />
          ) : (
            <Plus className="w-4 h-4" />
          )}
        </button>
      </div>
    );
  };

  return (
    <section
      aria-label="Integrations Directory"
      className="flex-1 min-w-0 h-full bg-[#0d0d0e] border border-[#242427] rounded-xl flex flex-col overflow-hidden relative"
    >
      {!splitOpen && (
        <div className="absolute top-3.5 right-4 z-20">
          <button
            type="button"
            onClick={onOpenSplit}
            title="Open split panel"
            aria-label="Open split panel"
            className="w-8 h-8 rounded-lg bg-[#1a1a1d] hover:bg-[#232327] border border-[#2a2a30] flex items-center justify-center text-neutral-400 hover:text-white transition-colors"
          >
            <PanelRight className="w-4 h-4 stroke-[1.75]" />
          </button>
        </div>
      )}

      {activeTab === 'skills' && (
        <div className="px-5 pt-3.5 flex items-center gap-1.5 text-xs text-neutral-400 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('plugins')}
            className="hover:text-white transition-colors"
          >
            Skills
          </button>
          <ChevronRight className="w-3 h-3 text-neutral-600" />
          <span className="text-neutral-200 font-medium">Installed</span>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 py-6">
        <div className="w-full max-w-[780px] mx-auto space-y-6">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-[22px] font-semibold tracking-tight text-white">
              {activeTab === 'plugins' ? 'Plugins' : 'Installed'}
            </h1>

            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-2 bg-[#141416] border border-[#2a2a2f] focus-within:border-[#44444e] rounded-full px-3.5 py-1.5 w-48 sm:w-64 transition-colors">
                <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    activeTab === 'plugins' ? 'Search plugins' : 'Search skills'
                  }
                  aria-label={
                    activeTab === 'plugins' ? 'Search plugins' : 'Search skills'
                  }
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

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen((v) => !v);
                    setFilterMenuOpen(false);
                  }}
                  className="h-8 px-3.5 rounded-full bg-white hover:bg-neutral-200 text-[#111111] text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Add</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {addMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-[#1c1c1f] border border-[#2f2f36] shadow-2xl py-1.5 z-30">
                    {activeTab === 'plugins' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setAddMenuOpen(false);
                            onOpenIntegration('google-contacts');
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs text-white font-medium hover:bg-[#28282d] transition-colors"
                        >
                          Add Client (Gmail & Phone)
                        </button>
                        <button
                          type="button"
                          disabled={authLoading}
                          onClick={() => {
                            setAddMenuOpen(false);
                            if (googleConnected) {
                              onOpenIntegration('google-contacts');
                            } else {
                              void onGoogleSignIn();
                            }
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs text-neutral-200 hover:bg-[#28282d] transition-colors"
                        >
                          {googleConnected
                            ? `Google connected (${connectedEmail ?? 'Active'})`
                            : 'Connect Google Workspace'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddMenuOpen(false);
                            onOpenIntegration('whatsapp');
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs text-neutral-200 hover:bg-[#28282d] transition-colors"
                        >
                          Configure WhatsApp Reminder
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddMenuOpen(false);
                            onOpenIntegration('telegram');
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs text-neutral-200 hover:bg-[#28282d] transition-colors"
                        >
                          Configure Telegram Webhook
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddMenuOpen(false);
                            onOpenIntegration('custom-webhook');
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs text-neutral-200 hover:bg-[#28282d] transition-colors"
                        >
                          Connect Custom REST / Webhook
                        </button>
                      </>
                    ) : (
                      <div className="px-3.5 py-2 text-xs text-neutral-400 leading-relaxed">
                        Custom skills will be added here later.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Sub-navigation Row */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('plugins');
                  setSearchQuery('');
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'plugins'
                    ? 'bg-[#222226] text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Plugins
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('skills');
                  setSearchQuery('');
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'skills'
                    ? 'bg-[#222226] text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Skills
              </button>
            </div>

            {activeTab === 'plugins' && (
              <div className="flex items-center gap-3 text-xs text-neutral-400 relative">
                <button
                  type="button"
                  onClick={() => onOpenIntegration('google-contacts')}
                  className="flex items-center gap-1 text-neutral-200 hover:text-white transition-colors whitespace-nowrap"
                >
                  <span>Client Contacts</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <span aria-hidden="true" className="text-neutral-700">
                  |
                </span>
                <button
                  type="button"
                  onClick={() => onOpenIntegration('gmail')}
                  className="flex items-center gap-1 hover:text-white transition-colors whitespace-nowrap"
                >
                  <span>Manage</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <span aria-hidden="true" className="text-neutral-700">
                  |
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFilterMenuOpen((v) => !v);
                    setAddMenuOpen(false);
                  }}
                  aria-label="Filter plugins"
                  className={`p-1 rounded hover:bg-[#1e1e22] transition-colors ${
                    categoryFilter !== 'all'
                      ? 'text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <ListFilter className="w-3.5 h-3.5" />
                </button>

                {filterMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-48 rounded-xl bg-[#1c1c1f] border border-[#2f2f36] shadow-2xl py-1 z-30">
                    {(
                      [
                        { id: 'all', label: 'All scoped plugins' },
                        { id: 'google', label: 'Google Workspace' },
                        { id: 'messaging', label: 'Messaging' },
                        { id: 'automation', label: 'Custom Automation' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setCategoryFilter(opt.id);
                          setFilterMenuOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left text-xs transition-colors ${
                          categoryFilter === opt.id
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
            )}
          </div>

          {/* Tab Content */}
          {activeTab === 'plugins' ? (
            <div className="space-y-7 pt-1">
              {filteredPlugins.length === 0 ? (
                <div className="py-16 text-center space-y-1">
                  <p className="text-sm text-neutral-300 font-medium">
                    No matching plugins
                  </p>
                  <p className="text-xs text-neutral-500">
                    Only apps with configured scope in AVENQUIS are displayed.
                  </p>
                </div>
              ) : (
                <>
                  {googlePlugins.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between px-1">
                        <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-white">
                          <span>Google Workspace</span>
                          <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
                        </span>
                        <span className="text-[11px] text-neutral-500">
                          {googleConnected
                            ? `Connected · ${connectedEmail ?? 'Google'}`
                            : 'Sandbox ready'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
                        {googlePlugins.map(renderPluginRow)}
                      </div>
                    </div>
                  )}

                  {messagingPlugins.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between px-1">
                        <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-white">
                          <span>Messaging</span>
                          <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
                        </span>
                        <span className="text-[11px] text-neutral-500">
                          {telegramConfigured || whatsappConfigured
                            ? 'Endpoint configured'
                            : 'Sandbox ready'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
                        {messagingPlugins.map(renderPluginRow)}
                      </div>
                    </div>
                  )}

                  {automationPlugins.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between px-1">
                        <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-white">
                          <span>Custom Automation</span>
                          <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
                        </span>
                        <span className="text-[11px] text-neutral-500">
                          {customWebhookConfigured
                            ? 'Endpoint configured'
                            : 'Sandbox ready'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
                        {automationPlugins.map(renderPluginRow)}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="py-20 flex flex-col items-center justify-center text-center border border-dashed border-[#242429] rounded-2xl bg-[#111113]/60 px-6">
              <div className="w-10 h-10 rounded-xl bg-[#1a1a1e] border border-[#2a2a31] flex items-center justify-center text-neutral-400 mb-3">
                <Sparkles className="w-4 h-4" />
              </div>
              <p className="text-sm font-medium text-neutral-200">
                No skills installed yet
              </p>
              <p className="text-xs text-neutral-500 mt-1 max-w-sm leading-relaxed">
                This Skills workspace is intentionally blank and ready for your
                custom skills when you add them later.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
