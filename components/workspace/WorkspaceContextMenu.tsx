'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  ClipboardPaste,
  Copy,
  Scissors,
} from 'lucide-react';

interface ContextMenuState {
  open: boolean;
  x: number;
  y: number;
  canCut: boolean;
  canCopy: boolean;
  canPaste: boolean;
  canSelectAll: boolean;
}

interface TargetSnapshot {
  element: HTMLElement | null;
  editableKind: 'input' | 'textarea' | 'contenteditable' | null;
  selectionStart: number;
  selectionEnd: number;
  selectedText: string;
  selectAllScope: HTMLElement | null;
}

const EDITABLE_INPUT_TYPES = new Set([
  'text',
  'search',
  'url',
  'tel',
  'email',
  'password',
  'number',
]);

function isTextInputElement(
  el: HTMLElement | null
): el is HTMLInputElement {
  if (!(el instanceof HTMLInputElement)) return false;
  const type = (el.type || 'text').toLowerCase();
  return EDITABLE_INPUT_TYPES.has(type);
}

function getEditableKind(
  el: HTMLElement | null
): 'input' | 'textarea' | 'contenteditable' | null {
  if (!el) return null;
  if (el instanceof HTMLTextAreaElement) {
    return !el.readOnly && !el.disabled ? 'textarea' : null;
  }
  if (isTextInputElement(el)) {
    return !el.readOnly && !el.disabled ? 'input' : null;
  }
  if (el.isContentEditable) {
    return 'contenteditable';
  }
  const editableAncestor = el.closest('[contenteditable="true"]');
  if (editableAncestor instanceof HTMLElement) {
    return 'contenteditable';
  }
  return null;
}

function findEditableTarget(rawTarget: EventTarget | null): HTMLElement | null {
  if (!(rawTarget instanceof HTMLElement)) return null;
  if (
    rawTarget instanceof HTMLTextAreaElement ||
    isTextInputElement(rawTarget)
  ) {
    return rawTarget;
  }
  if (rawTarget.isContentEditable) {
    return rawTarget;
  }
  const editableAncestor = rawTarget.closest('[contenteditable="true"]');
  return editableAncestor instanceof HTMLElement ? editableAncestor : null;
}

function setReactControlledValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string
) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function fallbackCopyText(text: string): boolean {
  try {
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.top = '-9999px';
    helper.style.left = '-9999px';
    document.body.appendChild(helper);
    helper.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(helper);
    return ok;
  } catch {
    return false;
  }
}

export default function WorkspaceContextMenu() {
  const [menu, setMenu] = useState<ContextMenuState>({
    open: false,
    x: 0,
    y: 0,
    canCut: false,
    canCopy: false,
    canPaste: false,
    canSelectAll: false,
  });
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const internalClipboardRef = useRef<string>('');
  const snapshotRef = useRef<TargetSnapshot>({
    element: null,
    editableKind: null,
    selectionStart: 0,
    selectionEnd: 0,
    selectedText: '',
    selectAllScope: null,
  });

  const closeMenu = useCallback(() => {
    setMenu((prev) => (prev.open ? { ...prev, open: false } : prev));
  }, []);

  const showBriefNote = useCallback((note: string) => {
    setStatusNote(note);
    window.setTimeout(() => {
      setStatusNote((cur) => (cur === note ? null : cur));
    }, 2200);
  }, []);

  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (!target) return;

      // Keep menu open handling clean if user right-clicks inside the menu itself
      if (menuRef.current?.contains(target)) {
        e.preventDefault();
        return;
      }

      const editableEl = findEditableTarget(target);
      const inputOrTextarea =
        target instanceof HTMLTextAreaElement || isTextInputElement(target)
          ? target
          : editableEl instanceof HTMLTextAreaElement ||
            isTextInputElement(editableEl)
          ? editableEl
          : null;

      const editableKind = getEditableKind(editableEl ?? target);

      let selectionStart = 0;
      let selectionEnd = 0;
      let selectedText = '';

      if (inputOrTextarea) {
        try {
          selectionStart = inputOrTextarea.selectionStart ?? 0;
          selectionEnd = inputOrTextarea.selectionEnd ?? 0;
          selectedText = inputOrTextarea.value.slice(
            selectionStart,
            selectionEnd
          );
        } catch {
          selectedText = window.getSelection()?.toString() ?? '';
        }
      } else {
        selectedText = window.getSelection()?.toString() ?? '';
      }

      const scope =
        target.closest<HTMLElement>('[data-context-scope]') ??
        target.closest<HTMLElement>('main, section, article') ??
        document.body;

      snapshotRef.current = {
        element: inputOrTextarea ?? editableEl ?? target,
        editableKind,
        selectionStart,
        selectionEnd,
        selectedText,
        selectAllScope: scope,
      };

      const hasSelection = selectedText.length > 0;
      const isEditable = editableKind !== null;
      const canSelectAll = Boolean(
        inputOrTextarea ||
          editableKind === 'contenteditable' ||
          (scope && (scope.innerText || scope.textContent || '').trim().length > 0)
      );

      e.preventDefault();

      const menuW = 196;
      const menuH = 164;
      const clampedX = Math.max(
        8,
        Math.min(e.clientX, window.innerWidth - menuW - 8)
      );
      const clampedY = Math.max(
        8,
        Math.min(e.clientY, window.innerHeight - menuH - 8)
      );

      setMenu({
        open: true,
        x: clampedX,
        y: clampedY,
        canCut: isEditable && hasSelection,
        canCopy: hasSelection,
        canPaste: isEditable,
        canSelectAll,
      });
    };

    const handleGlobalDismiss = (e: Event) => {
      if (
        e instanceof MouseEvent &&
        menuRef.current &&
        e.target instanceof Node &&
        menuRef.current.contains(e.target)
      ) {
        return;
      }
      closeMenu();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMenu();
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('mousedown', handleGlobalDismiss);
    window.addEventListener('resize', closeMenu);
    window.addEventListener('blur', closeMenu);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', closeMenu, true);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('mousedown', handleGlobalDismiss);
      window.removeEventListener('resize', closeMenu);
      window.removeEventListener('blur', closeMenu);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', closeMenu, true);
    };
  }, [closeMenu]);

  const writeClipboard = async (text: string): Promise<boolean> => {
    internalClipboardRef.current = text;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    return fallbackCopyText(text);
  };

  const readClipboard = async (): Promise<string | null> => {
    try {
      if (navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (typeof text === 'string') {
          return text;
        }
      }
    } catch {
      // Browser may deny clipboard.readText in restricted frames
    }
    if (internalClipboardRef.current) {
      return internalClipboardRef.current;
    }
    return null;
  };

  const handleCopy = async () => {
    const snap = snapshotRef.current;
    closeMenu();
    if (!snap.selectedText) return;
    await writeClipboard(snap.selectedText);
  };

  const handleCut = async () => {
    const snap = snapshotRef.current;
    closeMenu();
    if (!snap.editableKind || !snap.selectedText) return;

    await writeClipboard(snap.selectedText);

    const el = snap.element;
    if (
      el instanceof HTMLTextAreaElement ||
      isTextInputElement(el)
    ) {
      const start = Math.min(snap.selectionStart, snap.selectionEnd);
      const end = Math.max(snap.selectionStart, snap.selectionEnd);
      const current = el.value;
      const next = current.slice(0, start) + current.slice(end);
      el.focus();
      setReactControlledValue(el, next);
      try {
        el.setSelectionRange(start, start);
      } catch {
        // Ignore for input types that disallow selection range (e.g. number)
      }
      return;
    }

    if (snap.editableKind === 'contenteditable' && el) {
      el.focus();
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
      } else {
        document.execCommand('delete');
      }
    }
  };

  const handlePaste = async () => {
    const snap = snapshotRef.current;
    closeMenu();
    if (!snap.editableKind || !snap.element) return;

    const el = snap.element;
    el.focus();

    const clipText = await readClipboard();
    if (clipText === null) {
      // Attempt native paste command as last resort, else notify user cleanly
      const execOk = document.execCommand('paste');
      if (!execOk) {
        showBriefNote('Browser blocked clipboard read — use Ctrl+V');
      }
      return;
    }

    if (el instanceof HTMLTextAreaElement || isTextInputElement(el)) {
      const start = Math.min(snap.selectionStart, snap.selectionEnd);
      const end = Math.max(snap.selectionStart, snap.selectionEnd);
      const current = el.value;
      const next = current.slice(0, start) + clipText + current.slice(end);
      setReactControlledValue(el, next);
      const nextCaret = start + clipText.length;
      try {
        el.setSelectionRange(nextCaret, nextCaret);
      } catch {
        // Ignore for input types without selection range
      }
      return;
    }

    if (snap.editableKind === 'contenteditable') {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        const node = document.createTextNode(clipText);
        range.insertNode(node);
        range.setStartAfter(node);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      } else {
        document.execCommand('insertText', false, clipText);
      }
    }
  };

  const handleSelectAll = () => {
    const snap = snapshotRef.current;
    closeMenu();
    const el = snap.element;

    if (el instanceof HTMLTextAreaElement || isTextInputElement(el)) {
      el.focus();
      el.select();
      return;
    }

    if (snap.editableKind === 'contenteditable' && el) {
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      return;
    }

    const scope = snap.selectAllScope ?? document.body;
    const selection = window.getSelection();
    if (selection && scope) {
      const range = document.createRange();
      range.selectNodeContents(scope);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };

  return (
    <>
      {menu.open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Workspace context menu"
          style={{ left: `${menu.x}px`, top: `${menu.y}px` }}
          className="fixed z-[120] w-48 rounded-xl bg-[#1c1c20] border border-[#32323a] shadow-[0_14px_38px_rgba(0,0,0,0.65)] py-1.5 text-xs text-neutral-200 select-none"
        >
          <button
            type="button"
            role="menuitem"
            disabled={!menu.canCut}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void handleCut()}
            className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#2a2a32] disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
          >
            <span className="flex items-center gap-2">
              <Scissors className="w-3.5 h-3.5 text-neutral-400" />
              <span>Cut</span>
            </span>
            <span className="text-[10px] font-mono text-neutral-500">
              Ctrl+X
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={!menu.canCopy}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void handleCopy()}
            className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#2a2a32] disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
          >
            <span className="flex items-center gap-2">
              <Copy className="w-3.5 h-3.5 text-neutral-400" />
              <span>Copy</span>
            </span>
            <span className="text-[10px] font-mono text-neutral-500">
              Ctrl+C
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={!menu.canPaste}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void handlePaste()}
            className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#2a2a32] disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
          >
            <span className="flex items-center gap-2">
              <ClipboardPaste className="w-3.5 h-3.5 text-neutral-400" />
              <span>Paste</span>
            </span>
            <span className="text-[10px] font-mono text-neutral-500">
              Ctrl+V
            </span>
          </button>

          <div className="my-1 border-t border-[#2a2a31]" />

          <button
            type="button"
            role="menuitem"
            disabled={!menu.canSelectAll}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleSelectAll}
            className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#2a2a32] disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
          >
            <span className="flex items-center gap-2">
              <CheckSquare className="w-3.5 h-3.5 text-neutral-400" />
              <span>Select All</span>
            </span>
            <span className="text-[10px] font-mono text-neutral-500">
              Ctrl+A
            </span>
          </button>
        </div>
      )}

      {statusNote && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-[121] px-3 py-1.5 rounded-lg bg-[#222228] border border-[#383842] text-xs text-neutral-200 shadow-lg"
        >
          {statusNote}
        </div>
      )}
    </>
  );
}
