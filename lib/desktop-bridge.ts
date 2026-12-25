export interface AvenquisDesktopBridge {
  saveConvertedFile?: (url: string) => Promise<{
    ok: boolean;
    cancelled?: boolean;
    path?: string;
    error?: string;
  }>;
  openExternal?: (url: string) => Promise<boolean>;
  isDesktop: boolean;
  getInfo: () => Promise<{
    isDesktop: boolean;
    platform: string;
    envPath: string;
  }>;
  openEnvFolder: () => Promise<{ ok: boolean; envPath: string }>;
  sendWhatsAppCommand: (payload: {
    phone: string;
    message: string;
  }) => Promise<{ ok: boolean; needsLogin?: boolean; error?: string }>;
  onOpenInAppTab?: (callback: (url: string) => void) => () => void;
  workspace: {
    list: (relPath?: string) => Promise<WorkspaceListResult>;
    mkdir: (relPath: string) => Promise<WorkspaceSimpleResult>;
    delete: (relPath: string) => Promise<WorkspaceSimpleResult>;
    cloneTemplate: (payload: CloneTemplatePayload) => Promise<WorkspaceSimpleResult>;
  };
}

declare global {
  interface Window {
    avenquisDesktop?: AvenquisDesktopBridge;
  }
}

export type WorkspaceItem = { name: string; kind: 'dir' | 'file' | 'symlink' | 'other'; symlink: boolean };
export type WorkspaceListResult = { ok: true; path: string; items: WorkspaceItem[] } | { ok: false; error: string };
export type WorkspaceSimpleResult = { ok: true; path: string; slug?: string } | { ok: false; error: string };
export type CloneTemplatePayload = { clientName: string; organization?: string; year: string | number; service?: string; policyNoteCount?: number };

export function getDesktopBridge(): AvenquisDesktopBridge | null {
  if (typeof window === 'undefined') return null;
  return window.avenquisDesktop?.isDesktop ? window.avenquisDesktop : null;
}

export function parseWhatsAppChatCommand(
  prompt: string
): { phone: string; message: string } | null {
  const trimmed = prompt.trim();
  // Supports:
  //   /whatsapp +8801711002233 Reminder text
  //   whatsapp send +8801711002233 Reminder text
  //   whatsapp +8801711002233: Reminder text
  const match = trimmed.match(
    /^\/?(?:whatsapp|wa)\s+(?:send\s+|to\s+)?(\+?\d[\d\s-]{6,18}\d)\s*[:,-]?\s+([\s\S]+)$/i
  );
  if (!match) return null;
  const phone = match[1].replace(/[^\d+]/g, '');
  const message = match[2].trim();
  if (!phone || !message) return null;
  return { phone, message };
}

export function normalizeWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.startsWith('01') && digits.length === 11) {
    return `88${digits}`;
  }
  return digits;
}

export function buildWhatsAppQuickLink(phone: string, message: string): string {
  const digits = normalizeWhatsAppDigits(phone);
  if (!digits) {
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
