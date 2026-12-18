import 'server-only';
import { dateRange, isIsoDate } from './config';
import { buildReport, type ReportModel } from './report';
import { loadReportInput, getSettings } from './data';

export const MAX_REPORT_DAYS = 370;

export class ReportParamError extends Error {}

export interface ReportParams {
  from: string;
  to: string;
  classId: number | null;
}

export function parseReportParams(url: URL): ReportParams {
  const from = url.searchParams.get('from') ?? '';
  const to = url.searchParams.get('to') ?? from;
  if (!isIsoDate(from) || !isIsoDate(to) || to < from) throw new ReportParamError('dates');
  if (dateRange(from, to).length > MAX_REPORT_DAYS) throw new ReportParamError('range');
  const classRaw = url.searchParams.get('classId');
  const classId = classRaw ? Number(classRaw) : null;
  if (classId !== null && (!Number.isInteger(classId) || classId <= 0)) throw new ReportParamError('classId');
  return { from, to, classId };
}

export async function generateReport(params: ReportParams): Promise<{ model: ReportModel; schoolKz: string; schoolRu: string }> {
  const input = await loadReportInput(params.from, params.to, params.classId);
  const settings = await getSettings();
  return { model: buildReport(input), schoolKz: settings.schoolNameKz, schoolRu: settings.schoolNameRu };
}
