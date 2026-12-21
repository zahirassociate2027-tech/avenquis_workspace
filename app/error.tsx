'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function GlobalSegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-dvh w-full bg-[#0d0d0f] text-white flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md w-full bg-[#141416] border border-[#26262c] rounded-xl p-6 space-y-4">
        <div className="w-10 h-10 rounded-lg bg-[#221c1d] border border-[#3d292c] flex items-center justify-center text-red-400 mx-auto">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h1 className="text-base font-semibold text-white">
            Codex Workspace recovered from an error
          </h1>
          <p className="text-xs text-neutral-400 leading-relaxed">
            {error?.message || 'An unexpected runtime issue occurred.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reload Workspace</span>
        </button>
      </div>
    </main>
  );
}
