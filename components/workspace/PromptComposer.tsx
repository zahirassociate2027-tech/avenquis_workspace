'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Laptop,
  Folder,
  Plus,
  Mic,
  AudioLines,
  ArrowUp,
  Check,
  X,
  FileCode2,
  GitBranch,
} from 'lucide-react';
import {
  ApprovalMode,
  ContextSource,
  MODEL_OPTIONS,
  ModelOption,
  WORKSPACE_PROJECTS,
  WorkspaceProject,
} from '@/lib/workspace-data';

interface PromptComposerProps {
  contextSource: ContextSource;
  onChangeContextSource: (source: ContextSource) => void;
  selectedProject: WorkspaceProject | null;
  onSelectProject: (project: WorkspaceProject) => void;
  approvalMode: ApprovalMode;
  onChangeApprovalMode: (mode: ApprovalMode) => void;
  selectedModel: ModelOption;
  onSelectModel: (model: ModelOption) => void;
  onSubmitPrompt: (prompt: string, attachments: string[], files?: File[]) => void;
  quotedDraft?: { id: number; text: string } | null;
}

const APPROVAL_MODES: ApprovalMode[] = [
  'Approve for me',
  'Ask before edits',
  'Read-only',
];

export default function PromptComposer({
  contextSource,
  onChangeContextSource,
  selectedProject,
  onSelectProject,
  approvalMode,
  onChangeApprovalMode,
  selectedModel,
  onSelectModel,
  onSubmitPrompt,
  quotedDraft,
}: PromptComposerProps) {
  const [prompt, setPrompt] = useState('');
  const [lastQuotedId, setLastQuotedId] = useState<number | null>(null);
  const [attachments, setAttachments] = useState<string[]>([]);
  const documentFiles = useRef<Map<string, File>>(new Map());
  const [pastedImages, setPastedImages] = useState<
    { id: string; name: string; dataUrl: string }[]
  >([]);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [approvalMenuOpen, setApprovalMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  if (quotedDraft && quotedDraft.id !== lastQuotedId) {
    setLastQuotedId(quotedDraft.id);
    const excerpt = quotedDraft.text
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
    setPrompt((prev) =>
      prev.trim() ? `${excerpt}\n\n${prev}` : `${excerpt}\n\n`
    );
  }

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setProjectMenuOpen(false);
        setAttachMenuOpen(false);
        setApprovalMenuOpen(false);
        setModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!quotedDraft?.id) return;
    const raf = requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    });
    return () => cancelAnimationFrame(raf);
  }, [quotedDraft?.id]);

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setPrompt(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  const handleSend = () => {
    const trimmed = prompt.trim();
    if (!trimmed && attachments.length === 0 && pastedImages.length === 0) return;
    const allAttachments = [
      ...attachments,
      ...pastedImages.map((img) => img.dataUrl),
    ];
    const selectedFiles = attachments.flatMap(name => {
      const file = documentFiles.current.get(name);
      return file ? [file] : [];
    });
    onSubmitPrompt(trimmed || '[Screenshot attached]', allAttachments, selectedFiles);
    documentFiles.current.clear();
    setPrompt('');
    setAttachments([]);
    setPastedImages([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const readImageFiles = (files: File[]) => {
    let handled = false;
    files.forEach((file, idx) => {
      if (file.type.startsWith('image/')) {
        handled = true;
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (!dataUrl) return;
          const id = `img-${Date.now()}-${idx}`;
          const name = file.name || `screenshot-${Date.now()}.png`;
          setPastedImages((prev) => [...prev, { id, name, dataUrl }]);
        };
        reader.readAsDataURL(file);
      } else if (file.name) {
        documentFiles.current.set(file.name, file);
        handled = true;
        setAttachments((prev) =>
          prev.includes(file.name) ? prev : [...prev, file.name]
        );
      }
    });
    return handled;
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const itemFiles = Array.from(e.clipboardData?.items ?? [])
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));
    const directFiles = Array.from(e.clipboardData?.files ?? []);
    const allFiles = itemFiles.length > 0 ? itemFiles : directFiles;
    if (allFiles.length === 0) return;

    if (readImageFiles(allFiles)) {
      e.preventDefault();
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer?.files ?? []);
    readImageFiles(files);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const addAttachment = (label: string) => {
    setAttachments((prev) => (prev.includes(label) ? prev : [...prev, label]));
    setAttachMenuOpen(false);
  };

  const hasText =
    prompt.trim().length > 0 ||
    attachments.length > 0 ||
    pastedImages.length > 0;

  return (
    <div
      ref={containerRef}
      className="w-full max-w-[720px] mx-auto px-4 pb-5 pt-2 relative select-none"
    >
      {/* Upper Context Selector Tray */}
      <div className="mx-4 bg-[#18181b]/95 backdrop-blur-md border border-b-0 border-[#2d2d33] rounded-t-2xl px-4 pt-2.5 pb-4 -mb-2.5 flex items-center gap-5 relative">
        <button
          type="button"
          onClick={() => {
            onChangeContextSource('computer');
            setProjectMenuOpen(false);
          }}
          className={`flex items-center gap-2 text-xs transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none ${
            contextSource === 'computer'
              ? 'text-white font-medium'
              : 'text-neutral-400 hover:text-neutral-200'
          }`}
        >
          <Laptop className="w-3.5 h-3.5 stroke-[1.75]" />
          <span>This computer</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              onChangeContextSource('project');
              setProjectMenuOpen((v) => !v);
            }}
            className={`flex items-center gap-2 text-xs transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none ${
              contextSource === 'project'
                ? 'text-white font-medium'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <Folder className="w-3.5 h-3.5 stroke-[1.75]" />
            <span>
              {contextSource === 'project' && selectedProject
                ? selectedProject.name
                : 'Choose project'}
            </span>
          </button>

          {projectMenuOpen && (
            <div className="absolute left-0 bottom-full mb-3 w-64 rounded-xl bg-[#1e1e21] border border-[#323236] shadow-2xl py-1.5 z-40">
              <div className="px-3 py-1 text-[11px] font-medium text-neutral-500">
                Select workspace folder
              </div>
              {WORKSPACE_PROJECTS.map((proj) => {
                const isSelected = selectedProject?.id === proj.id;
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => {
                      onSelectProject(proj);
                      onChangeContextSource('project');
                      setProjectMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-[#2a2a2e] flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-white font-medium truncate">
                        {proj.name}
                      </p>
                      <p className="text-[11px] text-neutral-500 font-mono truncate">
                        {proj.path} · {proj.branch}
                      </p>
                    </div>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-[#2d68f8] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Lower Primary Composer Card */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="relative z-10 bg-[#222226]/95 backdrop-blur-md border border-[#383840] rounded-3xl px-5 pt-4 pb-3 shadow-[0_20px_50px_rgba(0,0,0,0.6)] focus-within:border-[#4d7cff]/70 focus-within:bg-[#25252a] focus-within:shadow-[0_20px_50px_rgba(45,104,248,0.12)] transition-all duration-200"
      >
        <input
          ref={imageInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            readImageFiles(Array.from(e.target.files ?? []));
            e.target.value = '';
            setAttachMenuOpen(false);
          }}
        />
        {attachments.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pb-2.5 mb-1 border-b border-[#333337]">
            {attachments.map((item) => {
              const ext = item.split('.').pop()?.toLowerCase() || '';
              const isPdf = ext === 'pdf';
              const isExcel = ext === 'xlsx' || ext === 'xls' || ext === 'csv';
              const isWord = ext === 'docx' || ext === 'doc';
              const badgeColor = isPdf
                ? 'bg-red-500/20 text-red-400 border-red-500/30'
                : isExcel
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                : isWord
                ? 'bg-blue-500/20 text-blue-400 border-blue-500/30'
                : 'bg-neutral-500/20 text-neutral-300 border-neutral-500/30';
              const badgeLabel = isPdf
                ? 'PDF'
                : isExcel
                ? ext.toUpperCase()
                : isWord
                ? 'DOC'
                : 'FILE';

              return (
                <div
                  key={item}
                  className="relative group flex items-center gap-2.5 bg-[#1e1e21] border border-[#3a3a42] rounded-xl px-2.5 py-2 pr-7 max-w-[220px]"
                >
                  <span
                    className={`shrink-0 px-1.5 py-1 rounded-md text-[10px] font-bold border ${badgeColor}`}
                  >
                    {badgeLabel}
                  </span>
                  <span className="text-xs text-neutral-200 truncate" title={item}>
                    {item}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) => prev.filter((x) => x !== item))
                    }
                    className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-black/60 text-neutral-300 hover:text-white flex items-center justify-center"
                    aria-label={`Remove ${item}`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {voiceActive && (
          <div className="flex items-center justify-between bg-[#1c2334] border border-[#2d68f8]/40 rounded-lg px-3 py-1.5 mb-2">
            <span className="text-xs text-blue-200 flex items-center gap-2">
              <AudioLines className="w-3.5 h-3.5 text-[#5b8cff]" />
              Listening for voice instruction...
            </span>
            <button
              type="button"
              onClick={() => setVoiceActive(false)}
              className="text-[11px] text-neutral-300 hover:text-white"
            >
              Stop
            </button>
          </div>
        )}

        {pastedImages.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pb-2.5 mb-1 border-b border-[#333337]">
            {pastedImages.map((img) => (
              <div
                key={img.id}
                className="relative group rounded-lg overflow-hidden border border-[#3a3a42] bg-[#1a1a1d]"
              >
                <img
                  src={img.dataUrl}
                  alt={img.name}
                  className="h-14 w-auto max-w-[120px] object-cover block"
                />
                <button
                  type="button"
                  onClick={() =>
                    setPastedImages((prev) => prev.filter((x) => x.id !== img.id))
                  }
                  className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/75 text-white flex items-center justify-center opacity-80 hover:opacity-100"
                  aria-label={`Remove ${img.name}`}
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          id="prompt-composer-input"
          ref={textareaRef}
          rows={1}
          value={prompt}
          onChange={handleTextareaChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder="Do anything"
          className="w-full bg-transparent text-[14px] text-white placeholder:text-neutral-500 resize-none focus:outline-none leading-relaxed min-h-[28px] max-h-[160px] select-text"
        />

        {/* Bottom Controls Bar */}
        <div className="flex items-center justify-between pt-3 gap-2">
          {/* Left: + attachment and + Approve for me toggle */}
          <div className="flex items-center gap-2 relative">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAttachMenuOpen((v) => !v);
                  setApprovalMenuOpen(false);
                  setModelMenuOpen(false);
                }}
                aria-label="Attach context"
                title="Attach file or diff"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-neutral-300 hover:text-white hover:bg-[#333336] transition-colors"
              >
                <Plus className="w-4 h-4 stroke-[1.75]" />
              </button>

              {attachMenuOpen && (
                <div className="absolute left-0 bottom-full mb-2 w-52 rounded-xl bg-[#1e1e21] border border-[#323236] shadow-2xl py-1 z-40">
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="w-full px-3 py-1.5 text-left text-xs text-neutral-200 hover:bg-[#2a2a2e] flex items-center gap-2"
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-neutral-400" />
                    <span>Attach files / images</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addAttachment('audit/external-audit-plan.md')}
                    className="w-full px-3 py-1.5 text-left text-xs text-neutral-200 hover:bg-[#2a2a2e] flex items-center gap-2"
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-neutral-400" />
                    <span>Attach active file</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addAttachment('git diff HEAD~1')}
                    className="w-full px-3 py-1.5 text-left text-xs text-neutral-200 hover:bg-[#2a2a2e] flex items-center gap-2"
                  >
                    <GitBranch className="w-3.5 h-3.5 text-neutral-400" />
                    <span>Include working tree diff</span>
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setApprovalMenuOpen((v) => !v);
                  setAttachMenuOpen(false);
                  setModelMenuOpen(false);
                }}
                className="text-xs text-neutral-300 hover:text-white px-2 py-1 rounded-md hover:bg-[#333336] transition-colors whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                <span>+ {approvalMode}</span>
              </button>

              {approvalMenuOpen && (
                <div className="absolute left-0 bottom-full mb-2 w-44 rounded-xl bg-[#1e1e21] border border-[#323236] shadow-2xl py-1 z-40">
                  {APPROVAL_MODES.map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        onChangeApprovalMode(mode);
                        setApprovalMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-neutral-200 hover:bg-[#2a2a2e] flex items-center justify-between"
                    >
                      <span>{mode}</span>
                      {approvalMode === mode && (
                        <Check className="w-3.5 h-3.5 text-[#2d68f8]" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Model Label + Mic + Send Button */}
          <div className="flex items-center gap-2 relative">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setModelMenuOpen((v) => !v);
                  setAttachMenuOpen(false);
                  setApprovalMenuOpen(false);
                }}
                className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-[#333336] transition-colors whitespace-nowrap shrink-0"
              >
                <span className="text-xs font-medium text-white">
                  {selectedModel.name}
                </span>
                {selectedModel.tier && (
                  <span className="text-xs text-neutral-400">
                    {selectedModel.tier}
                  </span>
                )}
              </button>

              {modelMenuOpen && (
                <div className="absolute right-0 bottom-full mb-2 w-64 rounded-xl bg-[#1e1e21] border border-[#323236] shadow-2xl py-1.5 z-40">
                  {MODEL_OPTIONS.map((model) => {
                    const isSelected = selectedModel.id === model.id;
                    return (
                      <button
                        key={model.id}
                        type="button"
                        onClick={() => {
                          onSelectModel(model);
                          setModelMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-[#2a2a2e] flex items-start justify-between gap-2 transition-colors"
                      >
                        <div>
                          <p className="text-xs font-medium text-white">
                            {model.name}
                            {model.tier && (
                              <span className="text-neutral-400 font-normal">
                                {' '}
                                {model.tier}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug">
                            {model.description}
                          </p>
                        </div>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[#2d68f8] shrink-0 mt-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setVoiceActive((v) => !v)}
              aria-label="Dictate prompt"
              title="Voice dictation"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                voiceActive
                  ? 'text-blue-400 bg-blue-500/15'
                  : 'text-neutral-300 hover:text-white hover:bg-[#333336]'
              }`}
            >
              <Mic className="w-3.5 h-3.5 stroke-[1.75]" />
            </button>

            <button
              type="button"
              onClick={hasText ? handleSend : () => setVoiceActive((v) => !v)}
              aria-label={hasText ? 'Send prompt' : 'Start voice mode'}
              title={hasText ? 'Send prompt (Enter)' : 'Voice waveform mode'}
              className="w-8 h-8 rounded-full bg-[#2d68f8] hover:bg-[#3a73ff] text-white flex items-center justify-center transition-colors shadow-[0_2px_12px_rgba(45,104,248,0.4)] shrink-0"
            >
              {hasText ? (
                <ArrowUp className="w-4 h-4 stroke-[2]" />
              ) : (
                <AudioLines className="w-4 h-4 stroke-[2]" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
