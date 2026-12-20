// The report as an .xlsx file: numbers stay numbers, so Excel sorts and sums them and shows the locale's decimal comma.
import writeExcelFile, { type Cell, type Row } from "write-excel-file/node";
import { requireStaff } from "@/lib/auth";
import { buildReport, getAssignment, pts } from "@/lib/staff";

const bold = (value: string): Cell => ({ value, fontWeight: "bold" });

export async function GET(
  _: Request,
  { params }: RouteContext<"/dashboard/assignments/[id]/xlsx">,
) {
  const me = await requireStaff();
  const a = await getAssignment(Number((await params).id), me);
  if (!a) return new Response(null, { status: 404 });
  const { questions, lines, correct, max } = await buildReport(a);

  const rows: Row[] = [
    [
      "№",
      "Учень",
      ...questions.map((_, i) => String(i + 1)),
      "Бал",
      `Макс. (${pts(max)})`,
      "Оцінка",
      "Можливе списування",
      "Повторна спроба",
      "Коментар вчителя",
    ].map(bold),
    ...lines.map((l) => [
      l.n,
      l.student.name,
      ...l.cells,
      l.score ?? l.state,
      l.attempt?.maxScore ?? null,
      l.grade,
      l.attempt?.flagged ? "так" : null,
      l.tries > 1 ? "так" : null,
      l.attempt?.comment || null,
    ]),
    [
      null,
      bold("% правильних"),
      ...correct.map((c): Cell => (c === null ? null : { value: c / 100, format: "0%" })),
    ],
  ];
  const file = await writeExcelFile(rows, {
    sheet: "Звіт",
    stickyRowsCount: 1,
    columns: [{ width: 4 }, { width: 28 }, ...questions.map(() => ({ width: 5 }))],
  }).toBuffer();
  const name = `${a.title} ${a.className}`.replace(/[^\p{L}\p{N} -]/gu, "").trim();
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="report.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}.xlsx`,
    },
  });
}
