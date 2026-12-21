import type { Metadata } from 'next';
import './globals.css';
import WorkspaceContextMenu from '@/components/workspace/WorkspaceContextMenu';

export const metadata: Metadata = {
  title: 'AVENQUIS Workspace',
  description:
    'Multi-pane engineering and compliance workspace with prompt composer, split tool launchpad, and Google Workspace + Telegram integrations.',
  openGraph: {
    title: 'AVENQUIS Workspace',
    description:
      'Multi-pane engineering and compliance workspace with prompt composer, split tool launchpad, and Google Workspace + Telegram integrations.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AVENQUIS Workspace',
    description:
      'Multi-pane engineering and compliance workspace with prompt composer, split tool launchpad, and Google Workspace + Telegram integrations.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        className="bg-[#141414] text-[#f4f4f5] font-sans antialiased selection:bg-[#2d68f8]/30 selection:text-white overflow-hidden"
        suppressHydrationWarning
      >
        <WorkspaceContextMenu />
        {children}
      </body>
    </html>
  );
}
