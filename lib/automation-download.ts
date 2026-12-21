
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const MAX_BYTES = 20 * 1024 * 1024;

type MailBody = {
  attachmentId?: string;
  size?: number;
  data?: string;
};

type MailPart = {
  filename?: string;
  body?: MailBody;
  parts?: MailPart[];
};

export const reviewDownloadsEnabled = () =>
  process.env.AVENQUIS_ENABLE_REVIEW_DOWNLOADS === '1';

function permitted(name: string, extensions: string[]) {
  const ext = path.extname(name).toLowerCase();

  return ['.pdf', '.docx', '.xlsx'].includes(ext) &&
    extensions.includes(ext);
}

async function readBounded(
  response: Response,
  limit: number
): Promise<Buffer> {
  if (!response.ok) {
    throw new Error('Download HTTP ' + response.status);
  }

  if (!response.body) {
    throw new Error('Empty download response');
  }

  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;

  try {
    while (true) {
      const item = await reader.read();
      if (item.done) break;

      total += item.value.length;

      if (total > limit) {
        throw new Error('File exceeds download limit');
      }

      chunks.push(Buffer.from(item.value));
    }

    return Buffer.concat(chunks);

  } finally {
    await reader.cancel().catch(() => {});
  }
}

async function saveReviewFile(
  channel: string,
  originalName: string,
  bytes: Buffer
): Promise<string> {

  if (!process.env.LOCALAPPDATA) {
    throw new Error('Windows LOCALAPPDATA unavailable');
  }

  if (!bytes.length || bytes.length > MAX_BYTES) {
    throw new Error('Invalid file size');
  }

  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.pdf') {
    if (bytes.subarray(0, 5).toString() !== '%PDF-') {
      throw new Error('Invalid PDF signature');
    }
  } else if (ext === '.xlsx' || ext === '.docx') {
    if (bytes.subarray(0, 2).toString() !== 'PK') {
      throw new Error('Invalid Office document signature');
    }
  } else {
    throw new Error('Unsupported file extension');
  }

  const sha = createHash('sha256').update(bytes).digest('hex');

  const name = path.basename(originalName)
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 90);

  const folder = path.join(
    process.env.LOCALAPPDATA,
    'AVENQUIS',
    'FAMES-R',
    'Review-Inbox',
    channel
  );

  await fs.mkdir(folder, { recursive: true });

  const output = path.join(folder, sha.slice(0, 24) + '_' + name);

  try {
    await fs.writeFile(output, bytes, { flag: 'wx' });

  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') {
      throw err;
    }

    const existingStat = await fs.lstat(output);

    if (!existingStat.isFile() ||
        existingStat.size !== bytes.length) {
      throw new Error('Existing file conflict');
    }

    const existing = await fs.readFile(output);
    const existingHash =
      createHash('sha256').update(existing).digest('hex');

    if (existingHash !== sha) {
      throw new Error('Existing file hash mismatch');
    }
  }

  return output;
}

function listParts(part?: MailPart): MailPart[] {
  if (!part) return [];

  return [
    ...(part.filename ? [part] : []),
    ...(part.parts ?? []).flatMap(listParts)
  ];
}

export async function downloadGmailReviewFiles(
  token: string,
  messageId: string,
  payload: MailPart | undefined,
  extensions: string[]
): Promise<string[]> {

  if (!reviewDownloadsEnabled()) return [];

  const saved: string[] = [];
  const parts = listParts(payload).filter(
    part => permitted(part.filename || '', extensions)
  );

  if (parts.length > 10) {
    throw new Error('Attachment count exceeds review limit');
  }

  for (const part of parts) {

    let body = part.body;

    if (body?.size && body.size > MAX_BYTES) {
      throw new Error('Attachment exceeds 20 MB');
    }

    if (body?.attachmentId) {
      const url =
        'https://gmail.googleapis.com/gmail/v1/users/me/messages/' +
        encodeURIComponent(messageId) +
        '/attachments/' +
        encodeURIComponent(body.attachmentId);

      const response = await fetch(url, {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(30000)
      });

      body = JSON.parse(
        (await readBounded(response, MAX_BYTES * 2)).toString('utf8')
      ) as MailBody;
    }

    if (!body?.data) {
      throw new Error('Attachment data unavailable');
    }

    const bytes = Buffer.from(body.data, 'base64url');

    if (typeof body.size === 'number' &&
        body.size !== bytes.length) {
      throw new Error('Attachment size mismatch');
    }

    saved.push(
      await saveReviewFile('Gmail', part.filename!, bytes)
    );
  }

  return saved;
}

export async function downloadDriveReviewFile(
  token: string,
  fileId: string,
  fileName: string,
  extensions: string[]
): Promise<string[]> {

  if (!reviewDownloadsEnabled() ||
      !permitted(fileName, extensions)) {
    return [];
  }

  const url =
    'https://www.googleapis.com/drive/v3/files/' +
    encodeURIComponent(fileId) +
    '?alt=media';

  const response = await fetch(url, {
    headers: { Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(30000)
  });

  const bytes = await readBounded(response, MAX_BYTES);

  return [
    await saveReviewFile('Drive', fileName, bytes)
  ];
}
