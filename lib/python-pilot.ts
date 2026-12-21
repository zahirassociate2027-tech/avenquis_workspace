import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';

const execFileAsync = promisify(execFile);
const WORKSPACE_ROOT = process.cwd();
const PYTHON_EXE = path.join(WORKSPACE_ROOT, '.venv', 'Scripts', 'python.exe');
const PILOT_DIR = path.join(WORKSPACE_ROOT, 'AVENQUIS_PY_PILOT');

export type PilotOperation =
  | 'python_version'
  | 'create_dummy_folder'
  | 'create_dummy_file'
  | 'readback_file';

export interface PilotParams { operation: PilotOperation; name?: string; content?: string; }
export interface PilotResult { ok: boolean; operation: string; output?: string; path?: string; content?: string; error?: string; }

const SINGLE_SEGMENT = /^[A-Za-z0-9._-]{1,64}$/;

function safeName(name: string | undefined, fallback: string): { ok: true; name: string } | { ok: false; error: string } {
  const n = (name ?? fallback).trim();
  if (!SINGLE_SEGMENT.test(n)) return { ok: false, error: 'Name must be a single safe segment (A-Z, a-z, 0-9, . _ -).' };
  if (n === '.' || n === '..' || n.startsWith('..')) return { ok: false, error: 'Name traversal not permitted.' };
  return { ok: true, name: n };
}

async function ensurePilotDir(): Promise<void> {
  await fs.mkdir(PILOT_DIR, { recursive: true });
  const st = await fs.lstat(PILOT_DIR);
  if (st.isSymbolicLink()) throw new Error('Pilot directory is a symlink/junction; refusing to use.');
}

async function verifyTarget(target: string): Promise<void> {
  const resolvedTarget = path.resolve(target);
  const resolvedRoot = path.resolve(PILOT_DIR);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw new Error('Target escapes pilot directory.');
  }
  try {
    const st = await fs.lstat(resolvedTarget);
    if (st.isSymbolicLink()) throw new Error('Target is a symlink/junction; refusing operation.');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
}

async function runPython(args: string[]): Promise<{ stdout: string; stderr: string }> {
  return execFileAsync(PYTHON_EXE, args, { timeout: 15000, windowsHide: true });
}

export async function runPilotOperation(params: PilotParams): Promise<PilotResult> {
  const { operation } = params;
  try {
    await fs.access(PYTHON_EXE);

    if (operation === 'python_version') {
      const { stdout } = await runPython(['-c', 'import sys; print(sys.version.split()[0])']);
      return { ok: true, operation, output: stdout.trim() };
    }

    await ensurePilotDir();

    if (operation === 'create_dummy_folder') {
      const nm = safeName(params.name, 'dummy_folder');
      if (!nm.ok) return { ok: false, operation, error: nm.error };
      const target = path.join(PILOT_DIR, nm.name);
      await verifyTarget(target);
      const { stdout } = await runPython(['-c', 'import sys, os; os.makedirs(sys.argv[1], exist_ok=True); print("ok:" + sys.argv[1])', target]);
      return { ok: true, operation, output: stdout.trim(), path: target };
    }

    if (operation === 'create_dummy_file') {
      const nm = safeName(params.name, 'dummy.txt');
      if (!nm.ok) return { ok: false, operation, error: nm.error };
      const content = params.content ?? 'AVENQUIS PY-01 dummy content';
      const target = path.join(PILOT_DIR, nm.name);
      await verifyTarget(target);
      const { stdout } = await runPython(['-c', 'import sys; open(sys.argv[1], "w", encoding="utf-8").write(sys.argv[2]); print("ok:" + sys.argv[1])', target, content]);
      return { ok: true, operation, output: stdout.trim(), path: target, content };
    }

    if (operation === 'readback_file') {
      const nm = safeName(params.name, 'dummy.txt');
      if (!nm.ok) return { ok: false, operation, error: nm.error };
      const target = path.join(PILOT_DIR, nm.name);
      await verifyTarget(target);
      const { stdout } = await runPython(['-c', 'import sys; print(open(sys.argv[1], "r", encoding="utf-8").read(), end="")', target]);
      return { ok: true, operation, output: stdout, path: target, content: stdout };
    }

    return { ok: false, operation, error: 'Unknown pilot operation.' };
  } catch (err) {
    return { ok: false, operation, error: err instanceof Error ? err.message : String(err) };
  }
}
// ===== Rule-based script runner (added for PY-01 conversion phase) =====
import { readFile } from 'node:fs/promises';

export interface RunScriptParams { scriptId: string; input: string; output: string; }
export interface RunScriptResult { ok: boolean; scriptId: string; output?: string; stdout?: string; stderr?: string; error?: string; }

const SCRIPTS_ROOT = path.join(WORKSPACE_ROOT, 'python-scripts');
const REGISTRY_PATH = path.join(SCRIPTS_ROOT, 'registry.json');

async function loadRegistry(): Promise<Record<string, { file: string }>> {
  const raw = await readFile(REGISTRY_PATH, 'utf8');
  return JSON.parse(raw);
}

function safeRelPath(p: string): { ok: true; rel: string } | { ok: false; error: string } {
  if (!p || typeof p !== 'string') return { ok: false, error: 'Path required.' };
  const norm = p.replace(/\\/g, '/');
  if (norm.includes('..') || norm.startsWith('/')) return { ok: false, error: 'Path traversal not permitted.' };
  if (!/^[A-Za-z0-9._/-]+$/.test(norm)) return { ok: false, error: 'Path contains disallowed characters.' };
  return { ok: true, rel: norm };
}

export async function runScript(params: RunScriptParams): Promise<RunScriptResult> {
  try {
    const registry = await loadRegistry();
    const entry = registry[params.scriptId];
    if (!entry) return { ok: false, scriptId: params.scriptId, error: 'Unknown scriptId (not in registry).' };

    const scriptPath = path.join(SCRIPTS_ROOT, entry.file);
    const scriptResolved = path.resolve(scriptPath);
    if (!scriptResolved.startsWith(path.resolve(SCRIPTS_ROOT) + path.sep)) {
      return { ok: false, scriptId: params.scriptId, error: 'Script path escapes scripts folder.' };
    }
    const scriptStat = await fs.lstat(scriptPath);
    if (scriptStat.isSymbolicLink()) return { ok: false, scriptId: params.scriptId, error: 'Script is a symlink.' };

    const inRel = safeRelPath(params.input);
    if (!inRel.ok) return { ok: false, scriptId: params.scriptId, error: `input: ${inRel.error}` };
    const outRel = safeRelPath(params.output);
    if (!outRel.ok) return { ok: false, scriptId: params.scriptId, error: `output: ${outRel.error}` };

    const inputFull = path.resolve(WORKSPACE_ROOT, inRel.rel);
    const outputFull = path.resolve(WORKSPACE_ROOT, outRel.rel);
    if (!inputFull.startsWith(path.resolve(WORKSPACE_ROOT) + path.sep)) {
      return { ok: false, scriptId: params.scriptId, error: 'Input path outside workspace.' };
    }
    if (!outputFull.startsWith(path.resolve(WORKSPACE_ROOT) + path.sep)) {
      return { ok: false, scriptId: params.scriptId, error: 'Output path outside workspace.' };
    }
    if (!(await fs.stat(inputFull)).isFile()) {
      return { ok: false, scriptId: params.scriptId, error: 'Input file not found.' };
    }
    await fs.mkdir(path.dirname(outputFull), { recursive: true });

    const { stdout, stderr } = await execFileAsync(PYTHON_EXE, [scriptPath, inputFull, outputFull], { timeout: 60000, windowsHide: true });
    return { ok: true, scriptId: params.scriptId, output: outputFull, stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (err) {
    return { ok: false, scriptId: params.scriptId, error: err instanceof Error ? err.message : String(err) };
  }
}