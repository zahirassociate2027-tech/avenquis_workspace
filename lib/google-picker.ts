'use client';

export interface PickedDriveFile {
  id: string;
  name: string;
  mimeType: string;
  url: string;
  lastEditedUtc?: number;
}

export type PickerFilterMode = 'all' | 'sheets' | 'docs';

interface GooglePickerDoc {
  id?: string;
  name?: string;
  mimeType?: string;
  url?: string;
  lastEditedUtc?: number;
}

interface GooglePickerResponse {
  action?: string;
  docs?: GooglePickerDoc[];
}

interface GooglePickerInstance {
  setVisible: (visible: boolean) => void;
}

interface GooglePickerBuilder {
  addView: (view: unknown) => GooglePickerBuilder;
  setOAuthToken: (token: string) => GooglePickerBuilder;
  setOrigin: (origin: string) => GooglePickerBuilder;
  setCallback: (cb: (data: GooglePickerResponse) => void) => GooglePickerBuilder;
  build: () => GooglePickerInstance;
}

interface WindowWithGooglePicker extends Window {
  gapi?: {
    load: (apiName: string, options: { callback: () => void; onerror?: () => void }) => void;
  };
  google?: {
    picker?: {
      PickerBuilder: new () => GooglePickerBuilder;
      DocsUploadView: new () => unknown;
      ViewId: {
        DOCS: unknown;
        SPREADSHEETS: unknown;
        DOCUMENTS: unknown;
      };
      Action: {
        PICKED: string;
        CANCEL: string;
      };
    };
  };
}

let gapiScriptPromise: Promise<void> | null = null;
let pickerModulePromise: Promise<void> | null = null;

function ensureGapiLoaded(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker runs only in a browser.'));
  }
  const win = window as WindowWithGooglePicker;
  if (win.gapi) {
    return Promise.resolve();
  }
  if (!gapiScriptPromise) {
    gapiScriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[src="https://apis.google.com/js/api.js"]'
      );
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener(
          'error',
          () => {
            gapiScriptPromise = null;
            reject(new Error('Failed to load Google API script.'));
          },
          { once: true }
        );
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://apis.google.com/js/api.js';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gapiScriptPromise = null;
        reject(new Error('Failed to load Google API script.'));
      };
      document.head.appendChild(script);
    });
  }
  return gapiScriptPromise;
}

async function ensurePickerLoaded(): Promise<void> {
  await ensureGapiLoaded();
  const win = window as WindowWithGooglePicker;
  if (win.google?.picker) {
    return;
  }
  if (!win.gapi) {
    throw new Error('Google API client did not initialize.');
  }
  if (!pickerModulePromise) {
    pickerModulePromise = new Promise<void>((resolve, reject) => {
      win.gapi?.load('picker', {
        callback: () => resolve(),
        onerror: () => {
          pickerModulePromise = null;
          reject(new Error('Failed to initialize Google Picker module.'));
        },
      });
    });
  }
  await pickerModulePromise;
}

export async function openGoogleDrivePicker(
  accessToken: string,
  mode: PickerFilterMode = 'all'
): Promise<PickedDriveFile[] | null> {
  if (!accessToken.trim()) {
    throw new Error('Google access token is required to open Google Picker.');
  }

  await ensurePickerLoaded();

  const win = window as WindowWithGooglePicker;
  const pickerApi = win.google?.picker;
  if (!pickerApi) {
    throw new Error('Google Picker API is unavailable.');
  }

  const ancestorOrigins = window.location.ancestorOrigins;
  const pickerOrigin =
    ancestorOrigins && ancestorOrigins.length > 0
      ? ancestorOrigins[ancestorOrigins.length - 1]
      : window.location.origin;

  return new Promise<PickedDriveFile[] | null>((resolve) => {
    const builder = new pickerApi.PickerBuilder();

    if (mode === 'sheets') {
      builder.addView(pickerApi.ViewId.SPREADSHEETS);
    } else if (mode === 'docs') {
      builder.addView(pickerApi.ViewId.DOCUMENTS);
    } else {
      builder.addView(pickerApi.ViewId.DOCS);
      builder.addView(new pickerApi.DocsUploadView());
    }

    const picker = builder
      .setOAuthToken(accessToken)
      .setOrigin(pickerOrigin)
      .setCallback((data: GooglePickerResponse) => {
        if (data.action === pickerApi.Action.PICKED) {
          const picked: PickedDriveFile[] = (data.docs ?? [])
            .filter((d) => Boolean(d.id))
            .map((d) => ({
              id: String(d.id),
              name: d.name || 'Untitled File',
              mimeType: d.mimeType || 'application/octet-stream',
              url:
                d.url || `https://drive.google.com/file/d/${String(d.id)}/view`,
              lastEditedUtc: d.lastEditedUtc,
            }));
          resolve(picked);
        } else if (data.action === pickerApi.Action.CANCEL) {
          resolve(null);
        }
      })
      .build();

    picker.setVisible(true);
  });
}
