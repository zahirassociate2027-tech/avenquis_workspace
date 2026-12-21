import { NextRequest, NextResponse } from 'next/server';
import { buildDailyReportWorkbookBytes } from '@/lib/daily-report-xlsx';
import {
  SCHEDULED_TASK_CARDS,
  type WorkspaceCardItem,
} from '@/lib/workspace-data';

function buildXlsxResponse(
  cards: WorkspaceCardItem[],
  masterSheetUrl?: string
): NextResponse {
  const { filename, bytes } = buildDailyReportWorkbookBytes({
    cards,
    masterSheetUrl,
  });

  const buffer = Buffer.from(bytes);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}

export async function GET(req: NextRequest) {
  const sheetUrl = req.nextUrl.searchParams.get('sheetUrl') || undefined;
  return buildXlsxResponse(SCHEDULED_TASK_CARDS, sheetUrl);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      cards?: WorkspaceCardItem[];
      masterSheetUrl?: string;
    };
    const cards =
      Array.isArray(body.cards) && body.cards.length > 0
        ? body.cards
        : SCHEDULED_TASK_CARDS;
    return buildXlsxResponse(cards, body.masterSheetUrl);
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : 'Failed to generate Excel file.',
      },
      { status: 500 }
    );
  }
}
