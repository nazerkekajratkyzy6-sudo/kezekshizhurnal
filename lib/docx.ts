import 'server-only';
import { AlignmentType, Document, Packer, PageOrientation, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import { t, type Lang } from './i18n';
import { spanText, type ReportModel } from './report';

const FONT = 'Times New Roman';

function para(text: string, opts: { bold?: boolean; size?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) {
  return new Paragraph({
    alignment: opts.align,
    spacing: { after: 120 },
    children: [new TextRun({ text, bold: opts.bold, size: opts.size ?? 24, font: FONT })],
  });
}

function cell(text: string, bold = false) {
  return new TableCell({
    children: [new Paragraph({ children: [new TextRun({ text, bold, size: 22, font: FONT })] })],
  });
}

// Таблица за период: одна строка на ученика, даты отсутствия свёрнуты в периоды.
function buildPeriodTable(model: ReportModel, L: ReturnType<typeof t>): Table {
  const header = new TableRow({
    tableHeader: true,
    children: [
      cell(L.numberCol, true),
      cell(L.classCol, true),
      cell(L.teacherCol, true),
      cell(L.nameCol, true),
      cell(L.dateCol, true),
      cell(L.totalDaysLabel, true),
    ],
  });
  const rows: TableRow[] = [header];
  for (const block of model.blocks) {
    block.students.forEach((st, i) => {
      rows.push(
        new TableRow({
          children: [
            cell(String(i + 1)),
            cell(block.className),
            cell(block.teacher ?? L.teacherUnknown),
            cell(st.fullName),
            cell(st.spans.map((sp) => spanText(sp, L.reasons[sp.reason])).join('; ')),
            cell(String(st.totalDays)),
          ],
        }),
      );
    });
  }
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows });
}

// Настоящий DOCX (библиотека docx), открывается в Microsoft Word.
export async function buildReportDocx(
  model: ReportModel,
  opts: { lang: Lang; schoolName: string; reporter: string },
): Promise<Buffer> {
  const L = t(opts.lang);
  const isPeriod = model.kind === 'period';
  const period = isPeriod ? `${model.from} — ${model.to}` : model.from;

  const header = new TableRow({
    tableHeader: true,
    children: [
      cell(L.numberCol, true),
      cell(L.classCol, true),
      cell(L.nameCol, true),
      ...(isPeriod ? [cell(L.dateCol, true)] : []),
      cell(L.reasonCol, true),
      cell(L.noteCol, true),
    ],
  });

  const dataRows: TableRow[] = [];
  for (const block of model.blocks) {
    const teacher = block.teacher ?? L.teacherUnknown;
    const status = !isPeriod && block.checked === false ? ` (${L.uncheckedShort})` : '';
    const classLabel = `${block.className} — ${teacher}${status}`;
    if (block.rows.length === 0) continue;
    block.rows.forEach((r, i) => {
      const pre = r.checked ? '' : ' *';
      dataRows.push(
        new TableRow({
          children: [
            cell(String(i + 1)),
            cell(i === 0 ? classLabel : block.className),
            cell(r.fullName),
            ...(isPeriod ? [cell(r.day)] : []),
            cell(L.reasons[r.reason] + pre),
            cell(r.note ?? ''),
          ],
        }),
      );
    });
  }

  const table = isPeriod ? buildPeriodTable(model, L) : new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [header, ...dataRows],
  });

  const summary = [
    para(opts.schoolName, { bold: true, size: 28, align: AlignmentType.CENTER }),
    para(`${L.journalTitle}: ${period}`, { bold: true, size: 26, align: AlignmentType.CENTER }),
    para(`${L.reporter}: ${opts.reporter}`),
    para(model.incomplete ? L.incomplete : L.complete, { bold: true }),
  ];

  if (!isPeriod) {
    summary.push(
      para(`${L.dutyName}: ${model.duty[0]?.name || '—'}`),
      para(`${L.checkedCountLabel}: ${model.checkedClasses ?? 0} / ${model.classesInScope}`),
      para(`${L.presentLabel}: ${model.presentChecked ?? 0}`),
      para(`${L.absentLabel}: ${model.absentChecked}`),
      para(`${L.prelimLabel}: ${model.absentPreliminary}`),
    );
  } else {
    summary.push(
      para(L.reportPeriodNote),
      para(`${L.uniqueStudents}: ${model.uniqueStudents}`),
      para(`${L.studentDays}: ${model.studentDays}`),
    );
  }
  summary.push(para(`${L.byReason}: ` + (Object.keys(model.byReason) as (keyof typeof model.byReason)[])
    .map((r) => `${L.reasons[r]} — ${model.byReason[r]}`).join('; ')));

  const body =
    model.absentChecked + model.absentPreliminary === 0
      ? [para(L.noData)]
      : [para(`${L.details}:`, { bold: true }), table];

  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    sections: [
      {
        properties: {
          page: { size: { orientation: isPeriod ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT } },
        },
        children: [...summary, ...body],
      },
    ],
  });
  return Packer.toBuffer(doc);
}
