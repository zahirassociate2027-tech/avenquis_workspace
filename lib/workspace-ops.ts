import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { resolveSafeWorkspacePath, WORKSPACE_ROOT } from './workspace-fs.ts';

export const MAX_TEXT_BYTES = 200 * 1024;
const TEMPLATE_ROOT = path.join(WORKSPACE_ROOT, 'audit-clients', '_TEMPLATE');

export type OpResult<T = unknown> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

async function lstatOrNull(p: string): Promise<fs.Stats | null> {
  try { return await fsp.lstat(p); } catch (e) {
    const err = e as NodeJS.ErrnoException;
    if (err.code === 'ENOENT') return null;
    throw e;
  }
}

export async function listDir(rel: string): Promise<OpResult<{ path: string; items: { name: string; kind: 'dir'|'file'|'symlink'|'other'; size?: number }[] }>> {
  const r = resolveSafeWorkspacePath(rel || '');
  if (!r.ok) return fail(r.error);
  const st = await lstatOrNull(r.fullPath);
  if (!st) return fail('Path not found.');
  if (st.isSymbolicLink()) return fail('Symlink/junction not permitted.');
  if (!st.isDirectory()) return fail('Not a directory.');
  const entries = await fsp.readdir(r.fullPath, { withFileTypes: true });
  const items: { name: string; kind: 'dir'|'file'|'symlink'|'other'; size?: number }[] = [];
  for (const e of entries) {
    if (e.name === '.env' || (e.name.startsWith('.env.') && e.name !== '.env.example')) continue;
    if (['node_modules','.git','.next','.next-dev','dist'].includes(e.name)) continue;
    let kind: 'dir'|'file'|'symlink'|'other' = e.isDirectory() ? 'dir' : e.isSymbolicLink() ? 'symlink' : e.isFile() ? 'file' : 'other';
    let size: number | undefined;
    if (kind === 'file') {
      try { size = (await fsp.stat(path.join(r.fullPath, e.name))).size; } catch {}
    }
    items.push({ name: e.name, kind, size });
  }
  items.sort((a, b) => a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'dir' ? -1 : 1);
  return { ok: true, path: r.relativePath, items };
}

export async function makeDir(rel: string): Promise<OpResult<{ path: string }>> {
  const r = resolveSafeWorkspacePath(rel);
  if (!r.ok) return fail(r.error);
  if (!r.relativePath) return fail('Cannot mkdir workspace root.');
  const parent = path.dirname(r.fullPath);
  const pst = await lstatOrNull(parent);
  if (pst?.isSymbolicLink()) return fail('Parent is a symlink/junction.');
  const existing = await lstatOrNull(r.fullPath);
  if (existing?.isSymbolicLink()) return fail('Target is a symlink/junction.');
  await fsp.mkdir(r.fullPath, { recursive: true });
  return { ok: true, path: r.relativePath };
}

export async function readTextFile(rel: string): Promise<OpResult<{ path: string; content: string; size: number }>> {
  const r = resolveSafeWorkspacePath(rel);
  if (!r.ok) return fail(r.error);
  const st = await lstatOrNull(r.fullPath);
  if (!st) return fail('File not found.');
  if (st.isSymbolicLink()) return fail('Symlink/junction not permitted.');
  if (!st.isFile()) return fail('Not a file.');
  if (st.size > MAX_TEXT_BYTES) return fail(`File exceeds ${MAX_TEXT_BYTES} bytes text limit.`);
  const content = await fsp.readFile(r.fullPath, 'utf8');
  return { ok: true, path: r.relativePath, content, size: st.size };
}

export async function writeTextFile(rel: string, content: string, approveOverwrite: boolean): Promise<OpResult<{ path: string; size: number; overwritten: boolean }>> {
  if (typeof content !== 'string') return fail('content must be a string.');
  const buf = Buffer.from(content, 'utf8');
  if (buf.length > MAX_TEXT_BYTES) return fail(`Content exceeds ${MAX_TEXT_BYTES} bytes limit.`);
  const r = resolveSafeWorkspacePath(rel);
  if (!r.ok) return fail(r.error);
  if (!r.relativePath) return fail('Cannot write to workspace root.');
  const parent = path.dirname(r.fullPath);
  const pst = await lstatOrNull(parent);
  if (!pst || !pst.isDirectory()) return fail('Parent directory does not exist.');
  if (pst.isSymbolicLink()) return fail('Parent is a symlink/junction.');
  const existing = await lstatOrNull(r.fullPath);
  if (existing?.isSymbolicLink()) return fail('Target is a symlink/junction.');
  if (existing?.isDirectory()) return fail('Target is a directory.');
  const overwritten = !!existing;
  if (overwritten && !approveOverwrite) return fail('Overwrite requires approval (set approveOverwrite: true).');
  await fsp.writeFile(r.fullPath, buf);
  return { ok: true, path: r.relativePath, size: buf.length, overwritten };
}

export async function movePath(fromRel: string, toRel: string): Promise<OpResult<{ from: string; to: string }>> {
  const a = resolveSafeWorkspacePath(fromRel);
  if (!a.ok) return fail(`from: ${a.error}`);
  const b = resolveSafeWorkspacePath(toRel);
  if (!b.ok) return fail(`to: ${b.error}`);
  if (!a.relativePath || !b.relativePath) return fail('Cannot move workspace root.');
  const ast = await lstatOrNull(a.fullPath);
  if (!ast) return fail('Source not found.');
  if (ast.isSymbolicLink()) return fail('Source is a symlink/junction.');
  const bst = await lstatOrNull(b.fullPath);
  if (bst) return fail('Destination already exists.');
  const parent = path.dirname(b.fullPath);
  const pst = await lstatOrNull(parent);
  if (!pst || !pst.isDirectory()) return fail('Destination parent does not exist.');
  await fsp.rename(a.fullPath, b.fullPath);
  return { ok: true, from: a.relativePath, to: b.relativePath };
}

export async function deletePath(rel: string): Promise<OpResult<{ path: string }>> {
  const r = resolveSafeWorkspacePath(rel);
  if (!r.ok) return fail(r.error);
  if (!r.relativePath) return fail('Cannot delete workspace root.');
  const st = await lstatOrNull(r.fullPath);
  if (!st) return fail('Path not found.');
  if (st.isSymbolicLink()) return fail('Refusing to delete symlink/junction.');
  await fsp.rm(r.fullPath, { recursive: true, force: false });
  return { ok: true, path: r.relativePath };
}

function slugifyClient(clientName: unknown, year: unknown): { ok: true; slug: string } | { ok: false; error: string } {
  const cn = String(clientName ?? '').trim();
  const yr = String(year ?? '').trim();
  if (!cn || !yr) return { ok: false, error: 'clientName and year are required.' };
  if (cn.length > 60 || yr.length > 12) return { ok: false, error: 'Name/year too long.' };
  if (/[\\/]/.test(cn) || /[\\/]/.test(yr)) return { ok: false, error: 'Path separators not permitted.' };
  if (cn === '.' || cn === '..' || yr === '.' || yr === '..') return { ok: false, error: 'Dot segments not permitted.' };
  if (cn.includes('..') || yr.includes('..')) return { ok: false, error: 'Double-dot traversal not permitted.' };
  if (/^[\s.]|[\s.]$/.test(cn)) return { ok: false, error: 'Leading/trailing space or dot not permitted.' };
  const slug = `${cn}_${yr}`.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!slug || slug.length > 80) return { ok: false, error: 'Invalid slug.' };
  return { ok: true, slug };
}

export async function cloneTemplate(payload: {
  clientName?: unknown; organization?: string; year?: unknown; service?: string; policyNoteCount?: number;
}): Promise<OpResult<{ path: string; slug: string }>> {
  const { clientName, organization, year, service, policyNoteCount } = payload || {};
  const nm = slugifyClient(clientName, year);
  if (!nm.ok) return fail(nm.error);
  const tst = await lstatOrNull(TEMPLATE_ROOT);
  if (!tst || !tst.isDirectory()) return fail('_TEMPLATE folder not found.');
  if (tst.isSymbolicLink()) return fail('_TEMPLATE is symlink.');
  const dest = resolveSafeWorkspacePath(path.join('audit-clients', nm.slug));
  if (!dest.ok) return fail(dest.error);
  const dst = await lstatOrNull(dest.fullPath);
  if (dst) return fail('Client folder already exists: ' + nm.slug);
  await fsp.cp(TEMPLATE_ROOT, dest.fullPath, { recursive: true, errorOnExist: true });
  await fsp.writeFile(path.join(dest.fullPath, 'client-profile.json'), JSON.stringify({
    clientName: String(clientName), organization: organization || '', year: String(year),
    service: service || 'audit', policyNoteCount: typeof policyNoteCount === 'number' ? policyNoteCount : 5,
    createdAt: new Date().toISOString(), notes: 'Created from _TEMPLATE by PY-02 clone-template.'
  }, null, 2), 'utf8');
  return { ok: true, path: dest.relativePath, slug: nm.slug };
}