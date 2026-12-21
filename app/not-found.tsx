import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-screen w-full bg-[#141414] text-white flex flex-col items-center justify-center px-6 text-center">
      <h1 className="text-xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-sm text-neutral-400 mt-2">
        The workspace route you requested could not be found.
      </p>
      <Link
        href="/"
        className="mt-5 px-4 py-2 rounded-lg bg-[#272729] hover:bg-[#323236] border border-[#343438] text-xs font-medium text-white transition-colors"
      >
        Return to Workspace
      </Link>
    </main>
  );
}
