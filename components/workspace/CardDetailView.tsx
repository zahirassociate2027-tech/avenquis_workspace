'use client';

import React, { useState } from 'react';
import {
  FileText,
  ChevronDown,
  Download,
  Share2,
  X,
  Check,
  CheckSquare,
  Square,
  CalendarClock,
} from 'lucide-react';
import { WorkspaceCardItem } from '@/lib/workspace-data';

interface CardDetailViewProps {
  card: WorkspaceCardItem;
  siblingCards: WorkspaceCardItem[];
  onSelectCard: (card: WorkspaceCardItem) => void;
  onClose: () => void;
  onToggleTask: (cardId: string, taskId: string) => void;
  onAddTask: (cardId: string, title: string) => void;
}

export default function CardDetailView({
  card,
  siblingCards,
  onSelectCard,
  onClose,
  onToggleTask,
  onAddTask,
}: CardDetailViewProps) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  const [newTaskText, setNewTaskText] = useState('');

  const handleDownload = () => {
    try {
      const content = [
        card.docHeading,
        card.docSubheading,
        '',
        ...card.docFields.map((f) => `${f.label}: ${f.value}`),
        '',
        ...card.docBody,
        '',
        'TASKS:',
        ...card.tasks.map(
          (t) => `[${t.done ? 'x' : ' '}] ${t.title} (${t.assignee} · ${t.due})`
        ),
      ].join('\n');

      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${card.title.replace(/\.[^/.]+$/, '')}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Fail gracefully in restricted environments
    }
  };

  const handleShare = () => {
    try {
      navigator.clipboard?.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleAddTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newTaskText.trim();
    if (!text) return;
    onAddTask(card.id, text);
    setNewTaskText('');
    setAddingTask(false);
  };

  return (
    <section
      aria-label={`${card.title} detail view`}
      className="flex-1 min-w-0 h-full bg-[#111113] border border-[#242428] rounded-xl flex flex-col relative overflow-hidden"
    >
      {/* Top Action Bar */}
      <div className="h-12 shrink-0 px-4 border-b border-[#202024] bg-[#131316] flex items-center justify-between gap-3 relative z-30">
        <div className="relative min-w-0">
          <button
            type="button"
            onClick={() => setSwitcherOpen((v) => !v)}
            className="flex items-center gap-2 bg-[#1a1a1f] hover:bg-[#222228] border border-[#2c2c33] rounded-lg px-3 py-1.5 text-xs text-white transition-colors max-w-[280px]"
          >
            <FileText className="w-3.5 h-3.5 text-[#5b8cff] shrink-0" />
            <span className="truncate font-medium">{card.title}</span>
            <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
          </button>

          {switcherOpen && (
            <div className="absolute left-0 top-full mt-1.5 w-72 max-h-72 overflow-y-auto rounded-xl bg-[#1a1a1e] border border-[#2f2f36] shadow-2xl py-1.5 z-40">
              {siblingCards.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectCard(item);
                    setSwitcherOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[#25252b] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-white truncate">{item.title}</p>
                    <p className="text-[11px] text-neutral-500 truncate">
                      {item.head} · {item.tasks.length} tasks
                    </p>
                  </div>
                  {item.id === card.id && (
                    <Check className="w-3.5 h-3.5 text-[#2d68f8] shrink-0" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            title="Download specification"
            className="h-8 px-3 rounded-lg bg-[#1a1a1f] hover:bg-[#23232a] border border-[#2c2c33] text-xs text-neutral-200 flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Download</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="h-8 px-3 rounded-lg bg-[#1a1a1f] hover:bg-[#23232a] border border-[#2c2c33] text-xs text-neutral-200 flex items-center gap-1.5 transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{copiedShare ? 'Copied' : 'Copy Link'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Back to list"
            title="Back to list"
            className="w-8 h-8 rounded-lg bg-[#1a1a1f] hover:bg-[#25252c] border border-[#2c2c33] flex items-center justify-center text-neutral-300 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Document & Interactive Checklist Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-8">
        <div className="w-full max-w-[720px] mx-auto bg-[#161619] border border-[#26262c] rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5 border-b border-[#24242a] pb-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
              <span>{card.head}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{card.docReference}</span>
              {card.scheduleMeta && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-neutral-300">
                    <CalendarClock className="w-3.5 h-3.5 text-[#5b8cff]" />
                    {card.scheduleMeta}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-white">
              {card.docHeading}
            </h2>
            <p className="text-xs text-neutral-400 leading-relaxed whitespace-pre-line">
              {card.docSubheading}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {card.docFields.map((field) => (
              <div
                key={field.label}
                className="bg-[#121215] border border-[#232329] rounded-lg px-3.5 py-2.5"
              >
                <p className="text-[11px] text-neutral-500">{field.label}</p>
                <p className="text-neutral-200 font-medium mt-0.5">
                  {field.value}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-3 text-xs sm:text-[13px] leading-relaxed text-neutral-300">
            {card.docBody.map((para, idx) => (
              <p key={idx} className="whitespace-pre-line">
                {para}
              </p>
            ))}
          </div>

          {card.signatureLines && card.signatureLines.length > 0 && (
            <div className="pt-3 border-t border-[#24242a] space-y-1 text-xs text-neutral-400 font-mono">
              {card.signatureLines.map((line, idx) => (
                <p key={idx}>{line}</p>
              ))}
            </div>
          )}

          {/* Checklist */}
          <div className="pt-5 border-t border-[#24242a] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold text-white">
                  Action Checklist
                </h3>
                <p className="text-[11px] text-neutral-500 tabular-nums">
                  {card.tasks.filter((t) => t.done).length} of{' '}
                  {card.tasks.length} completed
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddingTask((v) => !v)}
                className="text-xs font-medium text-neutral-200 hover:text-white bg-[#1e1e23] hover:bg-[#27272e] border border-[#2e2e36] rounded-lg px-3 py-1.5 transition-colors"
              >
                + Add task
              </button>
            </div>

            {addingTask && (
              <form
                onSubmit={handleAddTaskSubmit}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={newTaskText}
                  onChange={(e) => setNewTaskText(e.target.value)}
                  placeholder="Describe checklist item..."
                  autoFocus
                  className="flex-1 bg-[#121215] border border-[#2e2e36] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#4b4b58]"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium"
                >
                  Save
                </button>
              </form>
            )}

            <div className="border border-[#24242a] rounded-lg overflow-hidden divide-y divide-[#202025]">
              {card.tasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onToggleTask(card.id, task.id)}
                  className="w-full px-3.5 py-2.5 text-left bg-[#131316] hover:bg-[#1a1a1f] flex items-center justify-between gap-3 transition-colors"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {task.done ? (
                      <CheckSquare className="w-4 h-4 text-[#2d68f8] shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-neutral-500 shrink-0" />
                    )}
                    <span
                      className={`text-xs truncate ${
                        task.done
                          ? 'line-through text-neutral-500'
                          : 'text-neutral-200 font-medium'
                      }`}
                    >
                      {task.title}
                    </span>
                  </span>
                  <span className="text-[11px] text-neutral-500 whitespace-nowrap shrink-0 tabular-nums">
                    {task.assignee} · {task.due}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
