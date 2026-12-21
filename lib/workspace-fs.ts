import path from 'node:path';
import fs from 'node:fs';

export const WORKSPACE_ROOT = process.cwd();

const BLOCKED_SEGMENTS = new Set([
  'node_modules',
  '.git',
  '.next',
  '.next-dev',
  'dist',
]);

export function resolveSafeWorkspacePath(
  inputPath: string
): { ok: true; fullPath: string; relativePath: string } | { ok: false; error: string } {
  const cleaned = inputPath.trim().replace(/^[/\\]+/, '');
  if (!cleaned) {
    return { ok: true, fullPath: WORKSPACE_ROOT, relativePath: '' };
  }

  const fullPath = path.resolve(WORKSPACE_ROOT, cleaned);
  if (
    fullPath !== WORKSPACE_ROOT &&
    !fullPath.startsWith(WORKSPACE_ROOT + path.sep)
  ) {
    return { ok: false, error: 'Path outside workspace is not permitted.' };
  }

  const relativePath = path.relative(WORKSPACE_ROOT, fullPath);
  const parts = relativePath.split(path.sep).filter(Boolean);
  for (const part of parts) {
    if (BLOCKED_SEGMENTS.has(part)) {
      return { ok: false, error: `Access to "${part}" is restricted.` };
    }
    if (part === '.env' || (part.startsWith('.env.') && part !== '.env.example')) {
      return { ok: false, error: 'Access to secret .env files is restricted.' };
    }
  }

  // Symlink / junction protection: check every existing path segment
  let cursor = WORKSPACE_ROOT;
  for (const part of parts) {
    cursor = path.join(cursor, part);
    try {
      const st = fs.lstatSync(cursor);
      if (st.isSymbolicLink()) {
        return { ok: false, error: `Symlink/junction not permitted: "${relativePath}"` };
      }
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') break; // rest doesn't exist yet (write ops)
      return { ok: false, error: `Filesystem check failed: ${code || 'unknown'}` };
    }
  }

  return { ok: true, fullPath, relativePath };
}