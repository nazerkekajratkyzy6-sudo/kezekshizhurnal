import { buildReportDocx } from '@/lib/docx';
import { generateReport, parseReportParams, ReportParamError } from '@/lib/report-service';
import { json, withOwner } from '@/lib/api';
import { isLang } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return withOwner(req, async () => {
    const url = new URL(req.url);
    let params;
    try {
      params = parseReportParams(url);
    } catch (error) {
      if (error instanceof ReportParamError) return json({ error: 'bad_params' }, 400);
      throw error;
    }
    const reporter = (url.searchParams.get('reporter') ?? '').trim();
    if (!reporter) return json({ error: 'reporter_required' }, 400);
    const lang = isLang(url.searchParams.get('lang')) ? (url.searchParams.get('lang') as 'kz' | 'ru') : 'kz';

    const { model, schoolKz, schoolRu } = await generateReport(params);
    const buffer = await buildReportDocx(model, {
      lang,
      schoolName: lang === 'kz' ? schoolKz : schoolRu,
      reporter,
    });
    const name = params.from === params.to ? `zhurnal_${params.from}.docx` : `zhurnal_${params.from}_${params.to}.docx`;
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${name}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }, { mutating: false });
}
