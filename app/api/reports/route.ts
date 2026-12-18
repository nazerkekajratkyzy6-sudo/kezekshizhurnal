import { generateReport, parseReportParams, ReportParamError } from '@/lib/report-service';
import { json, withOwner } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return withOwner(req, async () => {
    let params;
    try {
      params = parseReportParams(new URL(req.url));
    } catch (error) {
      if (error instanceof ReportParamError) return json({ error: 'bad_params', reason: error.message }, 400);
      throw error;
    }
    const { model } = await generateReport(params);
    return json({ model });
  }, { mutating: false });
}
