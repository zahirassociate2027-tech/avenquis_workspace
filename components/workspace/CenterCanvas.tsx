'use client';

import React, { useRef, useEffect } from 'react';
import {
  PanelRight,
  Copy,
  Check,
  RotateCcw,
  Send,
  CheckCircle2,
  ExternalLink,
  AlertTriangle,
  Sparkles,
  ThumbsUp,
  ThumbsDown,
  Volume2,
  Square,
  Share2,
  RefreshCw,
  MoreHorizontal,
  Download,
  Quote,
  Trash2,
} from 'lucide-react';
import {
  ApprovalMode,
  ChatMessage,
  ContextSource,
  ModelOption,
  NavItemId,
  NAV_LABELS,
  WorkspaceProject,
} from '@/lib/workspace-data';
import PromptComposer from './PromptComposer';

interface CenterCanvasProps {
  activeNav: NavItemId;
  splitOpen: boolean;
  onOpenSplit: () => void;
  onPreviewConverted?: (url: string) => void;
  messages: ChatMessage[];
  isThinking?: boolean;
  onExecuteActionCard?: (messageId: string) => void;
  onDiscardActionCard?: (messageId: string) => void;
  onClearMessages: () => void;
  contextSource: ContextSource;
  onChangeContextSource: (source: ContextSource) => void;
  selectedProject: WorkspaceProject | null;
  onSelectProject: (project: WorkspaceProject) => void;
  approvalMode: ApprovalMode;
  onChangeApprovalMode: (mode: ApprovalMode) => void;
  selectedModel: ModelOption;
  onSelectModel: (model: ModelOption) => void;
  onSubmitPrompt: (prompt: string, attachments: string[]) => void;
  regeneratingId?: string | null;
  onFeedbackMessage?: (messageId: string, feedback: 'up' | 'down' | null) => void;
  onRegenerateMessage?: (messageId: string) => void;
  onDeleteMessage?: (messageId: string) => void;
  onQuoteInPrompt?: (text: string) => void;
  quotedDraft?: { id: number; text: string } | null;
}

function BuildHeroCloudIcon() {
  return (
    <svg
      viewBox="0 0 48 48"
      className="w-11 h-11 text-[#64646a]"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M24 8.2c2.8 0 5.3 1.4 6.7 3.6 2.5-.6 5.2.3 6.9 2.3 1.7 2 2 4.8.8 7.1 2 1.7 2.8 4.4 2 6.9-.8 2.5-3 4.3-5.6 4.6-1.2 2.4-3.7 3.9-6.4 3.9-1.6 0-3.1-.5-4.4-1.5-1.3 1-2.8 1.5-4.4 1.5-2.7 0-5.2-1.5-6.4-3.9-2.6-.3-4.8-2.1-5.6-4.6-.8-2.5 0-5.2 2-6.9-1.2-2.3-.9-5.1.8-7.1 1.7-2 4.4-2.9 6.9-2.3 1.4-2.2 3.9-3.6 6.7-3.6Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <path
        d="M18.2 20.5 22 23.8l-3.8 3.3"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24.8 27.2h5.2"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function CenterCanvas({
  activeNav,
  splitOpen,
  onOpenSplit,
  onPreviewConverted,
  messages,
  isThinking = false,
  onExecuteActionCard,
  onDiscardActionCard,
  onClearMessages,
  contextSource,
  onChangeContextSource,
  selectedProject,
  onSelectProject,
  approvalMode,
  onChangeApprovalMode,
  selectedModel,
  onSelectModel,
  onSubmitPrompt,
  regeneratingId = null,
  onFeedbackMessage,
  onRegenerateMessage,
  onDeleteMessage,
  onQuoteInPrompt,
  quotedDraft = null,
}: CenterCanvasProps) {
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [copiedReplyId, setCopiedReplyId] = React.useState<string | null>(null);

  const copyMessageText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReplyId(id);
      setTimeout(() => setCopiedReplyId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };
  const [sharedReplyId, setSharedReplyId] = React.useState<string | null>(null);
  const [speakingReplyId, setSpeakingReplyId] = React.useState<string | null>(
    null
  );
  const [moreMenuId, setMoreMenuId] = React.useState<string | null>(null);
  const [toolbarNotice, setToolbarNotice] = React.useState<{
    id: string;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (messages.length > 0) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length]);

  useEffect(() => {
    const closeMenus = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-reply-more-menu]')) return;
      setMoreMenuId(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuId(null);
    };
    document.addEventListener('mousedown', closeMenus);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', closeMenus);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const showToolbarNotice = (id: string, text: string) => {
    setToolbarNotice({ id, text });
    window.setTimeout(() => {
      setToolbarNotice((cur) => (cur?.id === id && cur.text === text ? null : cur));
    }, 2200);
  };

  const copyTextSafe = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.top = '-9999px';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  };

  const formatReplyText = (msg: ChatMessage, asMarkdown = false): string => {
    const parts: string[] = [];
    if (asMarkdown) {
      parts.push(`### AVENQUIS (${msg.modelLabel ?? 'Agent'} · ${msg.timestamp})`);
    }
    if (msg.content) parts.push(msg.content);
    if (msg.actionCard?.body) {
      parts.push(
        asMarkdown
          ? `**Draft (${msg.actionCard.channel.toUpperCase()}):**\n${msg.actionCard.body}`
          : msg.actionCard.body
      );
    }
    if (msg.codeSnippet?.code) {
      parts.push(
        asMarkdown
          ? `\`\`\`${msg.codeSnippet.language || ''}\n${msg.codeSnippet.code}\n\`\`\``
          : msg.codeSnippet.code
      );
    }
    return parts.join('\n\n');
  };

  const handleCopyCode = (id: string, code: string) => {
    void copyTextSafe(code).then((ok) => {
      if (ok) {
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 1500);
      }
    });
  };

  const handleCopyReply = async (msg: ChatMessage, asMarkdown = false) => {
    const text = formatReplyText(msg, asMarkdown);
    const ok = await copyTextSafe(text);
    if (ok) {
      setCopiedReplyId(msg.id);
      setTimeout(() => setCopiedReplyId((cur) => (cur === msg.id ? null : cur)), 1600);
      if (asMarkdown) {
        showToolbarNotice(msg.id, 'Copied as Markdown');
      }
    }
    setMoreMenuId(null);
  };

  const handleReadAloud = (msg: ChatMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showToolbarNotice(msg.id, 'Read aloud unavailable in this browser');
      return;
    }

    const synth = window.speechSynthesis;
    if (speakingReplyId === msg.id) {
      synth.cancel();
      setSpeakingReplyId(null);
      return;
    }

    synth.cancel();
    const spokenText = formatReplyText(msg, false).trim();
    if (!spokenText) return;

    const utterance = new SpeechSynthesisUtterance(spokenText);
    const hasBangla = /[\u0980-\u09FF]/.test(spokenText);
    const voices = synth.getVoices();
    if (hasBangla) {
      const bnVoice = voices.find((v) => v.lang.toLowerCase().startsWith('bn'));
      if (bnVoice) utterance.voice = bnVoice;
      utterance.lang = bnVoice?.lang || 'bn-BD';
    } else {
      utterance.lang = 'en-US';
    }

    utterance.onend = () => {
      setSpeakingReplyId((cur) => (cur === msg.id ? null : cur));
    };
    utterance.onerror = () => {
      setSpeakingReplyId((cur) => (cur === msg.id ? null : cur));
    };

    setSpeakingReplyId(msg.id);
    synth.speak(utterance);
  };

  const handleShareReply = async (msg: ChatMessage) => {
    const shareText = formatReplyText(msg, false);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'AVENQUIS Response',
          text: shareText,
        });
        setSharedReplyId(msg.id);
        setTimeout(() => setSharedReplyId((cur) => (cur === msg.id ? null : cur)), 1600);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    const ok = await copyTextSafe(shareText);
    if (ok) {
      setSharedReplyId(msg.id);
      showToolbarNotice(msg.id, 'Response copied for sharing');
      setTimeout(() => setSharedReplyId((cur) => (cur === msg.id ? null : cur)), 1600);
    }
  };

  const handleDownloadReply = (msg: ChatMessage) => {
    const text = formatReplyText(msg, true);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `avenquis-reply-${msg.id}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setMoreMenuId(null);
    showToolbarNotice(msg.id, 'Downloaded .txt');
  };

  const modelDisplayName = selectedModel.tier
    ? `${selectedModel.name} ${selectedModel.tier}`
    : selectedModel.name;

  return (
    <section
      aria-label="AVENQUIS chat canvas"
      className="flex-1 min-w-0 h-full bg-[#151516] border border-[#242427] rounded-xl flex flex-col relative overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_45%_at_50%_40%,rgba(255,255,255,0.025),transparent)]"
      />

      {/* Minimal Top Bar */}
      <div
        className={`h-10 shrink-0 px-4 flex items-center justify-between relative z-10 ${
          messages.length > 0 ? 'border-b border-[#202024]' : ''
        }`}
      >
        <div className="flex items-center gap-2 text-xs text-neutral-400">
          {messages.length > 0 && (
            <>
              <span className="text-neutral-200 font-medium">
                {NAV_LABELS[activeNav]}
              </span>
              <span aria-hidden="true" className="text-neutral-600">
                ·
              </span>
              <span className="text-neutral-500">{modelDisplayName}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearMessages}
              className="flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white px-2 py-1 rounded-md hover:bg-[#1f1f22] transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}

          {!splitOpen && (
            <button
              type="button"
              onClick={onOpenSplit}
              title="Open split panel"
              aria-label="Open split panel"
              className="w-7 h-7 rounded-md flex items-center justify-center text-neutral-400 hover:text-white hover:bg-[#1f1f22] transition-colors"
            >
              <PanelRight className="w-4 h-4 stroke-[1.75]" />
            </button>
          )}
        </div>
      </div>

      {/* Main Scrollable Viewport or Centered Empty Hero */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col relative z-10">
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 pb-10">
            <div className="mb-3">
              <BuildHeroCloudIcon />
            </div>

            <h1 className="text-[22px] sm:text-[24px] font-medium tracking-[-0.015em] text-white text-center text-balance">
              What should we build, Mia bhai?
            </h1>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 max-w-[560px]">
              {[
                { label: 'Audit করতে হবে', prompt: 'Audit করতে হবে' },
                { label: 'RJSC Pack', prompt: 'RJSC Company Filings pack তৈরি করতে হবে' },
                { label: 'Personal Tax', prompt: 'Personal Tax Return V3.1 শুরু করতে হবে' },
                { label: 'Doc Converter', prompt: 'Document convert করতে হবে' },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => onSubmitPrompt(chip.prompt, [])}
                  className="px-3 py-1.5 rounded-full text-xs font-medium bg-[#1e1e22] border border-[#303036] text-neutral-300 hover:text-white hover:border-[#4b4b55] hover:bg-[#26262b] transition-colors"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="w-full max-w-[660px] mx-auto px-5 py-6 space-y-6">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                {msg.role === 'user' ? (
                  <div className="group flex flex-col items-end max-w-[85%]">
                    <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 mb-1 pr-1">
                      <span className="text-neutral-300 font-medium">Mia bhai</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{msg.timestamp}</span>
                    </div>
                    <div className="bg-[#242427] border border-[#323236] rounded-2xl px-4 py-2.5 text-sm text-white leading-relaxed">
                      <p>{msg.content}</p>
                      {(msg.attachments?.length || msg.contextLabel) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-neutral-400">
                          {msg.contextLabel && <span>{msg.contextLabel}</span>}
                          {msg.attachments?.map((att, idx) =>
                            att.startsWith('data:image/') ? (
                              <img
                                key={`att-img-${idx}`}
                                src={att}
                                alt={`Screenshot ${idx + 1}`}
                                className="h-20 w-auto max-w-[180px] rounded-md border border-[#3a3a42] object-cover"
                              />
                            ) : (
                              <span key={att} className="font-mono text-neutral-300">
                                · {att}
                              </span>
                            )
                          )}
                        </div>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => copyMessageText(msg.id, msg.content)}
                        title="Copy"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-neutral-400 hover:text-white hover:bg-[#1f1f22] transition-colors"
                      >
                        {copiedReplyId === msg.id ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>Copy</span>
                      </button>
                      {onQuoteInPrompt && (
                        <button
                          type="button"
                          onClick={() => onQuoteInPrompt(msg.content)}
                          title="Quote / Edit"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-neutral-400 hover:text-white hover:bg-[#1f1f22] transition-colors"
                        >
                          <Quote className="w-3 h-3" />
                          <span>Quote</span>
                        </button>
                      )}
                      {onDeleteMessage && (
                        <button
                          type="button"
                          onClick={() => onDeleteMessage(msg.id)}
                          title="Delete"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-neutral-400 hover:text-red-300 hover:bg-[#1f1f22] transition-colors"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div data-context-scope className="w-full space-y-3">
                    <div className="flex items-center gap-2 text-[11px] text-neutral-500">
                      <span className="text-neutral-300 font-medium">
                        AVENQUIS
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{msg.modelLabel ?? 'CEO'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{msg.timestamp}</span>
                    </div>
                    <p className="text-[14px] text-neutral-200 leading-relaxed whitespace-pre-line">
                      {msg.content}
                    </p>
                    {msg.convertedFiles?.map(file => (
                      <div key={file.url} className="flex gap-4 text-sm">
                        <a
                          href={file.url}
                          download={file.name}
                          className="text-blue-400 hover:underline"
                          onClick={async e => {
                            const save = window.avenquisDesktop?.saveConvertedFile;
                            if (!save) return;
                            e.preventDefault();
                            const result = await save(file.url);
                            if (!result.ok && !result.cancelled) {
                              alert(result.error || 'Download failed');
                            }
                          }}
                        >
                          Download {file.name}
                        </a>

                        <button
                          type="button"
                          className="text-blue-400 hover:underline"
                          onClick={() => {
                            const url = new URL(file.url, window.location.origin);
                            url.searchParams.set('preview', '1');
                            onPreviewConverted?.(url.href);
                          }}
                        >
                          Preview
                        </button>
                      </div>
                    ))}
                    {msg.actionCard && (
                      <div className="bg-[#18181b] border border-[#2c2c34] rounded-xl p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <Sparkles className="w-3.5 h-3.5 text-[#5b8cff] shrink-0" />
                            <span className="font-semibold text-white uppercase text-[11px] tracking-wide">
                              {msg.actionCard.channel}
                            </span>
                            {msg.actionCard.to && (
                              <span className="font-mono text-neutral-400 truncate">
                                → {msg.actionCard.to}
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-[11px] font-medium ${
                              msg.actionCard.status === 'sent'
                                ? 'text-emerald-400'
                                : msg.actionCard.status === 'failed'
                                ? 'text-red-300'
                                : msg.actionCard.status === 'discarded'
                                ? 'text-neutral-500'
                                : 'text-amber-300'
                            }`}
                          >
                            {msg.actionCard.status === 'sent'
                              ? 'Sent'
                              : msg.actionCard.status === 'failed'
                              ? 'Needs attention'
                              : msg.actionCard.status === 'discarded'
                              ? 'Discarded'
                              : msg.actionCard.status === 'manual_link'
                              ? 'Ready to launch'
                              : 'Awaiting approval'}
                          </span>
                        </div>

                        {msg.actionCard.subject && (
                          <p className="text-xs text-neutral-300">
                            <span className="text-neutral-500">Subject: </span>
                            {msg.actionCard.subject}
                          </p>
                        )}

                        <pre className="text-xs text-neutral-200 whitespace-pre-wrap font-sans bg-[#121214] border border-[#24242b] rounded-lg p-2.5 leading-relaxed">
                          {msg.actionCard.body}
                        </pre>

                        {msg.actionCard.detail && (
                          <p className="text-[11px] text-neutral-400 flex items-center gap-1.5">
                            {msg.actionCard.status === 'sent' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            )}
                            <span>{msg.actionCard.detail}</span>
                          </p>
                        )}

                        {msg.actionCard.status !== 'sent' &&
                          msg.actionCard.status !== 'discarded' && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {msg.actionCard.status === 'manual_link' &&
                              msg.actionCard.linkUrl ? (
                                <a
                                  href={msg.actionCard.linkUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                                    msg.actionCard.channel === 'whatsapp'
                                      ? 'bg-[#25D366] hover:bg-[#20bd5a] text-[#0c1a10]'
                                      : 'bg-[#2d68f8] hover:bg-[#3a73ff] text-white'
                                  }`}
                                >
                                  <span>
                                    {msg.actionCard.channel === 'whatsapp'
                                      ? 'Open WhatsApp to Send'
                                      : 'Open Mail App to Send'}
                                  </span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : (
                                <>
                                  {onExecuteActionCard && (
                                    <button
                                      type="button"
                                      onClick={() => onExecuteActionCard(msg.id)}
                                      className="px-3 py-1.5 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                                    >
                                      <Send className="w-3 h-3" />
                                      <span>
                                        {msg.actionCard.status === 'failed'
                                          ? 'Retry Send'
                                          : 'Approve & Send'}
                                      </span>
                                    </button>
                                  )}
                                  {msg.actionCard.linkUrl && (
                                    <a
                                      href={msg.actionCard.linkUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-3 py-1.5 rounded-lg bg-[#23232a] hover:bg-[#2d2d36] border border-[#32323c] text-neutral-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
                                    >
                                      <span>Open Directly</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </>
                              )}
                              {onDiscardActionCard && (
                                <button
                                  type="button"
                                  onClick={() => onDiscardActionCard(msg.id)}
                                  className="px-2.5 py-1.5 rounded-lg text-xs text-neutral-400 hover:text-neutral-200 hover:bg-[#222228] transition-colors"
                                >
                                  Discard
                                </button>
                              )}
                            </div>
                          )}
                      </div>
                    )}
                    {msg.codeSnippet && (
                      <div className="bg-[#18181a] border border-[#2a2a2d] rounded-xl overflow-hidden">
                        <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#252528] text-xs text-neutral-400">
                          <span className="font-mono text-[11px]">
                            {msg.codeSnippet.filename}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyCode(msg.id, msg.codeSnippet!.code)
                            }
                            className="flex items-center gap-1 text-[11px] text-neutral-400 hover:text-white transition-colors"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="p-3.5 text-xs font-mono text-neutral-200 overflow-x-auto leading-relaxed">
                          <code>{msg.codeSnippet.code}</code>
                        </pre>
                      </div>
                    )}

                    {/* UI-03: Functional Response Toolbar */}
                    <div
                      role="toolbar"
                      aria-label="AI response actions"
                      className="flex flex-wrap items-center gap-1 pt-0.5 text-neutral-400 relative"
                    >
                      <button
                        type="button"
                        onClick={() => void handleCopyReply(msg, false)}
                        aria-label="Copy reply"
                        title="Copy reply"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] hover:text-white hover:bg-[#222227] transition-colors"
                      >
                        {copiedReplyId === msg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-400">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onFeedbackMessage?.(
                            msg.id,
                            msg.feedback === 'up' ? null : 'up'
                          )
                        }
                        aria-label="Like reply"
                        aria-pressed={msg.feedback === 'up'}
                        title="Like"
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] transition-colors ${
                          msg.feedback === 'up'
                            ? 'text-emerald-400 bg-emerald-500/12'
                            : 'hover:text-white hover:bg-[#222227]'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onFeedbackMessage?.(
                            msg.id,
                            msg.feedback === 'down' ? null : 'down'
                          )
                        }
                        aria-label="Dislike reply"
                        aria-pressed={msg.feedback === 'down'}
                        title="Dislike"
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] transition-colors ${
                          msg.feedback === 'down'
                            ? 'text-rose-400 bg-rose-500/12'
                            : 'hover:text-white hover:bg-[#222227]'
                        }`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleReadAloud(msg)}
                        aria-label={
                          speakingReplyId === msg.id
                            ? 'Stop reading aloud'
                            : 'Read aloud'
                        }
                        aria-pressed={speakingReplyId === msg.id}
                        title={
                          speakingReplyId === msg.id
                            ? 'Stop reading'
                            : 'Read aloud'
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] transition-colors ${
                          speakingReplyId === msg.id
                            ? 'text-[#5b8cff] bg-[#2d68f8]/15'
                            : 'hover:text-white hover:bg-[#222227]'
                        }`}
                      >
                        {speakingReplyId === msg.id ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleShareReply(msg)}
                        aria-label="Share reply"
                        title="Share"
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] transition-colors ${
                          sharedReplyId === msg.id
                            ? 'text-emerald-400'
                            : 'hover:text-white hover:bg-[#222227]'
                        }`}
                      >
                        {sharedReplyId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {onRegenerateMessage && (
                        <button
                          type="button"
                          disabled={isThinking || Boolean(regeneratingId)}
                          onClick={() => onRegenerateMessage(msg.id)}
                          aria-label="Regenerate reply"
                          title="Regenerate"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] hover:text-white hover:bg-[#222227] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              regeneratingId === msg.id ? 'animate-spin text-[#5b8cff]' : ''
                            }`}
                          />
                        </button>
                      )}

                      <div className="relative" data-reply-more-menu>
                        <button
                          type="button"
                          onClick={() =>
                            setMoreMenuId((cur) =>
                              cur === msg.id ? null : msg.id
                            )
                          }
                          aria-label="More options"
                          aria-expanded={moreMenuId === msg.id}
                          title="More options"
                          className="inline-flex items-center justify-center px-2 py-1 rounded-md text-[11px] hover:text-white hover:bg-[#222227] transition-colors"
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>

                        {moreMenuId === msg.id && (
                          <div
                            role="menu"
                            aria-label="More reply options"
                            className="absolute left-0 bottom-full mb-1.5 w-44 rounded-xl bg-[#1d1d21] border border-[#313139] shadow-2xl py-1 z-30 text-xs text-neutral-200"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => void handleCopyReply(msg, true)}
                              className="w-full px-3 py-1.5 text-left hover:bg-[#2a2a32] flex items-center gap-2 transition-colors"
                            >
                              <Copy className="w-3.5 h-3.5 text-neutral-400" />
                              <span>Copy as Markdown</span>
                            </button>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => handleDownloadReply(msg)}
                              className="w-full px-3 py-1.5 text-left hover:bg-[#2a2a32] flex items-center gap-2 transition-colors"
                            >
                              <Download className="w-3.5 h-3.5 text-neutral-400" />
                              <span>Download (.txt)</span>
                            </button>

                            {onQuoteInPrompt && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  onQuoteInPrompt(msg.content);
                                  setMoreMenuId(null);
                                }}
                                className="w-full px-3 py-1.5 text-left hover:bg-[#2a2a32] flex items-center gap-2 transition-colors"
                              >
                                <Quote className="w-3.5 h-3.5 text-neutral-400" />
                                <span>Quote in prompt</span>
                              </button>
                            )}

                            {onDeleteMessage && (
                              <>
                                <div className="my-1 border-t border-[#2b2b33]" />
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setMoreMenuId(null);
                                    onDeleteMessage(msg.id);
                                  }}
                                  className="w-full px-3 py-1.5 text-left text-rose-300 hover:bg-rose-500/15 flex items-center gap-2 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete reply</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      {toolbarNotice?.id === msg.id && (
                        <span className="ml-1 text-[11px] text-neutral-400">
                          {toolbarNotice.text}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {isThinking && (
              <div className="text-xs text-neutral-400 flex items-center gap-2 py-1">
                <Sparkles className="w-3.5 h-3.5 text-[#5b8cff] animate-pulse" />
                <span>AVENQUIS is drafting &amp; executing...</span>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Bottom Docked Two-Tier Prompt Composer */}
      <div className="shrink-0 relative z-10">
        <PromptComposer
          contextSource={contextSource}
          onChangeContextSource={onChangeContextSource}
          selectedProject={selectedProject}
          onSelectProject={onSelectProject}
          approvalMode={approvalMode}
          onChangeApprovalMode={onChangeApprovalMode}
          selectedModel={selectedModel}
          onSelectModel={onSelectModel}
          onSubmitPrompt={onSubmitPrompt}
          quotedDraft={quotedDraft}
        />
      </div>
    </section>
  );
}
