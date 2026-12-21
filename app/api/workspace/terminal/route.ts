import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { promisify } from 'node:util';
import { NextRequest, NextResponse } from 'next/server';
import { resolveSafeWorkspacePath, WORKSPACE_ROOT } from '@/lib/workspace-fs';

const execFileAsync = promisify(execFile);

const HELP_LINES = [
  'Supported workspace commands:',
  '  ls [dir]          List workspace files or directory',
  '  pwd               Print workspace path',
  '  cat <file>        Read a workspace file',
  '  git status|log    Show git status or recent commits',
  '  node -v / npm -v  Show runtime versions',
  '  npm run lint      Run ESLint on the workspace',
  '  npx tsc --noEmit  Run TypeScript typecheck',
  '  date / whoami     Show system time and user',
  '  clear             Clear terminal output',
];

async function runBin(bin: string, args: string[], timeout = 10000) {
  const { stdout, stderr } = await execFileAsync(bin, args, {
    cwd: WORKSPACE_ROOT,
    timeout,
    maxBuffer: 512 * 1024,
  });
  return [stdout, stderr].filter(Boolean).join('\n').trim();
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { command?: string };
    const raw = typeof body.command === 'string' ? body.command.trim() : '';
    if (!raw) {
      return NextResponse.json(
        { ok: false, error: 'Command is required.' },
        { status: 400 }
      );
    }

    const tokens = raw.split(/\s+/);
    const cmd = tokens[0].toLowerCase();

    if (cmd === 'help') {
      return NextResponse.json({ ok: true, output: HELP_LINES.join('\n') });
    }
    if (cmd === 'pwd') {
      return NextResponse.json({ ok: true, output: WORKSPACE_ROOT });
    }
    if (cmd === 'echo') {
      return NextResponse.json({
        ok: true,
        output: raw.slice(4).trim(),
      });
    }
    if (cmd === 'ls' || cmd === 'dir') {
      const target = tokens[1] ?? '';
      const check = resolveSafeWorkspacePath(target);
      if (!check.ok) {
        return NextResponse.json({ ok: false, error: check.error }, { status: 400 });
      }
      const entries = await fs.readdir(check.fullPath, { withFileTypes: true });
      const lines = entries
        .filter((e) => !e.name.startsWith('.env') || e.name === '.env.example')
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((e) => (e.isDirectory() ? `${e.name}/` : e.name));
      return NextResponse.json({
        ok: true,
        output: lines.join('  ') || '(empty directory)',
      });
    }
    if (cmd === 'cat') {
      const target = tokens[1] ?? '';
      if (!target) {
        return NextResponse.json(
          { ok: false, error: 'Usage: cat <relative-file-path>' },
          { status: 400 }
        );
      }
      const check = resolveSafeWorkspacePath(target);
      if (!check.ok) {
        return NextResponse.json({ ok: false, error: check.error }, { status: 400 });
      }
      const content = await fs.readFile(check.fullPath, 'utf8');
      return NextResponse.json({
        ok: true,
        output: content.slice(0, 8000),
      });
    }
    if (cmd === 'node' && tokens[1] === '-v') {
      return NextResponse.json({ ok: true, output: process.version });
    }
    if (cmd === 'npm' && tokens[1] === '-v') {
      const out = await runBin('npm', ['-v']);
      return NextResponse.json({ ok: true, output: out });
    }
    if (cmd === 'npm' && tokens[1] === 'run' && tokens[2] === 'lint') {
      const out = await runBin('npm', ['run', 'lint'], 25000);
      return NextResponse.json({ ok: true, output: out || 'ESLint passed cleanly.' });
    }
    if (cmd === 'npx' && tokens[1] === 'tsc' && tokens[2] === '--noEmit') {
      const out = await runBin('npx', ['tsc', '--noEmit'], 25000);
      return NextResponse.json({ ok: true, output: out || 'TypeScript check passed with 0 errors.' });
    }
    if (cmd === 'git') {
      const sub = tokens[1];
      if (sub === 'status') {
        const out = await runBin('git', ['status', '-s']);
        return NextResponse.json({ ok: true, output: out || 'Clean working tree.' });
      }
      if (sub === 'branch') {
        const out = await runBin('git', ['branch']);
        return NextResponse.json({ ok: true, output: out });
      }
      if (sub === 'log') {
        const out = await runBin('git', ['log', '-n', '5', '--oneline']);
        return NextResponse.json({ ok: true, output: out });
      }
      if (sub === 'diff') {
        const out = await runBin('git', ['diff', '--stat']);
        return NextResponse.json({ ok: true, output: out || 'No unstaged changes.' });
      }
      return NextResponse.json(
        { ok: false, error: 'Allowed git subcommands: status, branch, log, diff' },
        { status: 400 }
      );
    }
    if (cmd === 'date') {
      const out = await runBin('date', []);
      return NextResponse.json({ ok: true, output: out });
    }
    if (cmd === 'whoami') {
      const out = await runBin('whoami', []);
      return NextResponse.json({ ok: true, output: out });
    }

    return NextResponse.json(
      {
        ok: false,
        error: `Command "${cmd}" is not in the workspace allowlist. Type "help" to see supported commands.`,
      },
      { status: 400 }
    );
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; message?: string };
    const detail = [e.stdout, e.stderr, e.message].filter(Boolean).join('\n').trim();
    return NextResponse.json(
      { ok: false, error: detail || 'Command failed.' },
      { status: 500 }
    );
  }
}
