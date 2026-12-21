import CodexWorkspace from '@/components/workspace/CodexWorkspace';
import { WorkspaceErrorBoundary } from '@/components/workspace/WorkspaceErrorBoundary';

export default function HomePage() {
  return (
    <WorkspaceErrorBoundary paneName="Codex Workspace">
      <CodexWorkspace />
    </WorkspaceErrorBoundary>
  );
}
