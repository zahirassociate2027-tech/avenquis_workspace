'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface WorkspaceErrorBoundaryProps {
  children: React.ReactNode;
  paneName?: string;
  onReset?: () => void;
}

interface WorkspaceErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class WorkspaceErrorBoundary extends React.Component<
  WorkspaceErrorBoundaryProps,
  WorkspaceErrorBoundaryState
> {
  constructor(props: WorkspaceErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): WorkspaceErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (typeof console !== 'undefined') {
      console.error(`[${this.props.paneName ?? 'Workspace'}]`, error, info);
    }
  }

  handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex-1 min-w-0 h-full bg-[#131315] border border-[#28282c] rounded-xl p-6 flex flex-col items-center justify-center text-center gap-3"
        >
          <div className="w-10 h-10 rounded-lg bg-[#221c1d] border border-[#3d292c] flex items-center justify-center text-red-400">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="max-w-sm space-y-1">
            <h2 className="text-sm font-semibold text-white">
              {this.props.paneName
                ? `${this.props.paneName} encountered an issue`
                : 'Workspace panel encountered an issue'}
            </h2>
            <p className="text-xs text-neutral-400 leading-relaxed">
              {this.state.errorMessage ||
                'A rendering error occurred. You can safely recover this panel without losing your saved workspace.'}
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleRecover}
            className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2d68f8] hover:bg-[#3a73ff] text-white text-xs font-medium transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Recover Panel</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
