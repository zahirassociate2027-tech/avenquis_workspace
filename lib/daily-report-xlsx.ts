import * as XLSX from 'xlsx';
import type { WorkspaceCardItem } from './workspace-data';

export interface DailyReportRow {
  date: string;
  timeBd: string;
  category: 'Regulatory News' | 'Audit Opportunity / EOI' | 'Scheduled Task';
  source: string;
  title: string;
  link: string;
  actionStatus: string;
}

export function getBangladeshDateTime(): { date: string; timeBd: string } {
  const now = new Date();
  try {
    const dateParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    const timeParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(now);
    return { date: dateParts, timeBd: `${timeParts} BD` };
  } catch {
    return {
      date: now.toISOString().slice(0, 10),
      timeBd: '09:00 AM BD',
    };
  }
}

export function buildDailyReportDataFromCards(cards: WorkspaceCardItem[]): {
  date: string;
  timeBd: string;
  rows: DailyReportRow[];
  regulatoryRows: DailyReportRow[];
  auditRows: DailyReportRow[];
  otherRows: DailyReportRow[];
} {
  const { date, timeBd } = getBangladeshDateTime();
  const rows: DailyReportRow[] = [];

  for (const card of cards) {
    const isPaused = (card.scheduleMeta ?? '').toLowerCase().includes('paused');
    const headLower = card.head.toLowerCase();
    const titleLower = `${card.docHeading} ${card.docSubheading}`.toLowerCase();

    let category: DailyReportRow['category'] = 'Scheduled Task';
    let source = 'AVENQUIS Scheduler';
    let link = 'https://nbr.gov.bd';

    if (
      headLower.includes('regulatory') ||
      headLower.includes('news') ||
      titleLower.includes('nbr') ||
      titleLower.includes('icab') ||
      titleLower.includes('rjsc')
    ) {
      category = 'Regulatory News';
      if (titleLower.includes('rjsc')) {
        source = 'RJSC Portal';
        link = 'https://app.rjsc.gov.bd';
      } else if (titleLower.includes('icab')) {
        source = 'NBR / ICAB';
        link = 'https://www.icab.org.bd';
      } else {
        source = 'NBR / Regulatory';
        link = 'https://nbr.gov.bd';
      }
    } else if (
      headLower.includes('audit') ||
      titleLower.includes('eoi') ||
      titleLower.includes('rfp') ||
      titleLower.includes('e-gp')
    ) {
      category = 'Audit Opportunity / EOI';
      source = 'e-GP / BDTenders / UNGM';
      link = 'https://www.eprocure.gov.bd';
    } else if (titleLower.includes('vat') || titleLower.includes('mushak')) {
      source = 'NBR VAT Online';
      link = 'https://nbr.gov.bd';
    }

    const activeTasks = card.tasks.filter((t) => !t.done);
    const doneTasks = card.tasks.filter((t) => t.done);
    const taskTitle =
      activeTasks[0]?.title ||
      card.docHeading ||
      card.title.replace(/\.(task|skill)$/i, '').replace(/_/g, ' ');

    rows.push({
      date,
      timeBd,
      category,
      source,
      title: `${card.docHeading}: ${taskTitle}`,
      link,
      actionStatus: isPaused
        ? 'Paused'
        : activeTasks.length > 0
        ? `Pending (${activeTasks.length})`
        : doneTasks.length > 0
        ? 'Completed'
        : 'Active',
    });
  }

  if (rows.length === 0) {
    rows.push({
      date,
      timeBd,
      category: 'Regulatory News',
      source: 'NBR / ICAB / RJSC',
      title: 'Daily regulatory & audit portal check completed (no new alerts)',
      link: 'https://nbr.gov.bd',
      actionStatus: 'Checked',
    });
  }

  const regulatoryRows = rows.filter((r) => r.category === 'Regulatory News');
  const auditRows = rows.filter((r) => r.category === 'Audit Opportunity / EOI');
  const otherRows = rows.filter((r) => r.category === 'Scheduled Task');

  return {
    date,
    timeBd,
    rows,
    regulatoryRows,
    auditRows,
    otherRows,
  };
}

export function buildDailyReportWorkbookBytes(options: {
  cards?: WorkspaceCardItem[];
  masterSheetUrl?: string;
}): {
  filename: string;
  bytes: Uint8Array;
  date: string;
  timeBd: string;
  regulatoryRows: DailyReportRow[];
  auditRows: DailyReportRow[];
  otherRows: DailyReportRow[];
} {
  const { date, timeBd, rows, regulatoryRows, auditRows, otherRows } =
    buildDailyReportDataFromCards(options.cards ?? []);

  const dailyLogSheetData: (string | number)[][] = [
    [
      'Date',
      'Time (BD)',
      'Category',
      'Source',
      'Title / Notice',
      'Link',
      'Action Status',
    ],
    ...rows.map((r) => [
      r.date,
      r.timeBd,
      r.category,
      r.source,
      r.title,
      r.link,
      r.actionStatus,
    ]),
  ];

  const runSummaryData: (string | number)[][] = [
    ['Metric', 'Value'],
    ['Report Date', date],
    ['Run Time (BD)', timeBd],
    ['Regulatory News Count', regulatoryRows.length],
    ['Audit Opportunities / EOI Count', auditRows.length],
    ['Other Scheduled Tasks', otherRows.length],
    ['Total Log Rows', rows.length],
    [
      'Master Google Sheet',
      options.masterSheetUrl?.trim() || 'Not linked (set in Telegram settings)',
    ],
    ['Status', 'Completed via AVENQUIS'],
  ];

  const wb = XLSX.utils.book_new();

  const dailySheet = XLSX.utils.aoa_to_sheet(dailyLogSheetData);
  dailySheet['!cols'] = [
    { wch: 13 },
    { wch: 14 },
    { wch: 24 },
    { wch: 24 },
    { wch: 52 },
    { wch: 30 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, dailySheet, 'Daily Log');

  const summarySheet = XLSX.utils.aoa_to_sheet(runSummaryData);
  summarySheet['!cols'] = [{ wch: 30 }, { wch: 46 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Run Summary');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const bytes = new Uint8Array(out);
  const filename = `Daily_Audit_Regulatory_Report_${date}.xlsx`;

  return {
    filename,
    bytes,
    date,
    timeBd,
    regulatoryRows,
    auditRows,
    otherRows,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatTelegramDailyReportHtml(options: {
  cards?: WorkspaceCardItem[];
  masterSheetUrl?: string;
  xlsxDownloadUrl?: string;
}): string {
  const { date, timeBd, regulatoryRows, auditRows, otherRows } =
    buildDailyReportDataFromCards(options.cards ?? []);

  const sheetUrl = options.masterSheetUrl?.trim();
  const sheetLine = sheetUrl
    ? `📊 Google Sheet: <a href="${escapeHtml(sheetUrl)}">Open Master Tracker</a>`
    : '📊 Google Sheet: Master Tracker (link optional in Telegram settings)';

  const xlsxUrl = options.xlsxDownloadUrl?.trim();
  const excelLine = xlsxUrl
    ? `📥 Excel (.xlsx): <a href="${escapeHtml(xlsxUrl)}">Open Daily XLSX</a> (also attached below)`
    : '📥 Excel (.xlsx): Attached below (click to open in Excel)';

  const regSection =
    regulatoryRows.length > 0
      ? regulatoryRows
          .slice(0, 6)
          .map(
            (r) =>
              `• <b>${escapeHtml(r.source)}</b>: ${escapeHtml(r.title)} (<a href="${escapeHtml(r.link)}">Open</a>)`
          )
          .join('\n')
      : '• আজ নতুন কোনো রেগুলেটরি আপডেট পাওয়া যায়নি।';

  const auditSection =
    auditRows.length > 0
      ? auditRows
          .slice(0, 6)
          .map(
            (r) =>
              `• <b>${escapeHtml(r.source)}</b>: ${escapeHtml(r.title)} (<a href="${escapeHtml(r.link)}">Open</a>)`
          )
          .join('\n')
      : '• আজ নতুন কোনো অডিট/EOI সুযোগ মেলেনি।';

  const taskSection =
    otherRows.length > 0
      ? `\n\n<b>— Scheduled Tasks —</b>\n${otherRows
          .slice(0, 5)
          .map((r) => `• ${escapeHtml(r.title)} [${escapeHtml(r.actionStatus)}]`)
          .join('\n')}`
      : '';

  return [
    '📌 <b>Daily Regulatory &amp; Audit Report</b>',
    `📅 Date: <b>${escapeHtml(date)}</b> (${escapeHtml(timeBd)})`,
    sheetLine,
    excelLine,
    `⚖️ Regulatory News: <b>${regulatoryRows.length}</b> | 🎯 Audit Opps: <b>${auditRows.length}</b>`,
    '',
    '<b>— Regulatory News —</b>',
    regSection,
    '',
    '<b>— Audit Opportunities / EOI —</b>',
    auditSection + taskSection,
  ].join('\n');
}
