import { generateReport, parseReportParams, ReportParamError } from '@/lib/report-service';
import { json, withOwner } from '@/lib/api';
import { renderReportText } from '@/lib/report';
import { isLang, type Lang } from '@/lib/i18n';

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
    const lang: Lang = isLang(url.searchParams.get('lang')) ? (url.searchParams.get('lang') as Lang) : 'kz';
    const { model, schoolKz, schoolRu } = await generateReport(params);
    const text = renderReportText(model, { lang, schoolName: lang === 'kz' ? schoolKz : schoolRu, reporter });
    const name = params.from === params.to ? `zhurnal_${params.from}.txt` : `zhurnal_${params.from}_${params.to}.txt`;
    return new Response(text, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${name}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }, { mutating: false });
}
