// Excel import: sheet rows → builder questions. Pure, so `pnpm check` covers it. PRODUCT.md › Tests › Import.
// Columns: Тип · Питання · Варіант 1…8 · Правильна · Бали. The server re-validates with parseDraft.
import { blankQuestion, MAX_ITEMS, type DraftQuestion, type QType } from "./draft.ts";

const TYPES: Record<string, QType> = {
  one: "one",
  одна: "one",
  many: "many",
  кілька: "many",
  match: "match",
  відповідність: "match",
  order: "order",
  послідовність: "order",
};
const LETTERS = ["А", "Б", "В", "Г", "Д", "Е", "Є", "Ж"];
const MAX_QUESTIONS = 100;

const text = (v: unknown) => (v == null ? "" : String(v).trim());
const ids = (p: string, texts: string[]) => texts.map((t, i) => ({ id: `${p}${i + 1}`, text: t }));

/** «Б, Г» or «2 4» → option indexes; null if a token is not a letter or number of an option. */
function keyIndexes(v: unknown, count: number): number[] | null {
  const out: number[] = [];
  for (const tok of text(v)
    .toUpperCase()
    .split(/[\s,;]+/)
    .filter(Boolean)) {
    const i = /^\d+$/.test(tok) ? Number(tok) - 1 : LETTERS.indexOf(tok);
    if (!(i >= 0 && i < count)) return null;
    out.push(i);
  }
  return out;
}

export type Imported = { questions: DraftQuestion[] } | { errors: string[] };

export function parseRows(rows: unknown[][]): Imported {
  const questions: DraftQuestion[] = [];
  const errors: string[] = [];
  rows.forEach((row, r) => {
    const cells = row.map(text);
    if (cells.every((c) => !c)) return;
    const type = TYPES[cells[0].toLowerCase()];
    if (!type) {
      // The template's header row, or a typo in the type.
      if (r > 0) errors.push(`Рядок ${r + 1}: невідомий тип «${cells[0]}».`);
      return;
    }
    const options = cells.slice(2, 2 + MAX_ITEMS).filter(Boolean);
    const [key, pts] = [row[2 + MAX_ITEMS], row[3 + MAX_ITEMS]];
    const points = text(pts) ? Number(String(pts).replace(",", ".")) : blankQuestion(type).points;
    if (!(points >= 0 && points <= 100))
      errors.push(`Рядок ${r + 1}: бали мають бути числом від 0 до 100.`);
    const base = { prompt: cells[1], points };

    if (type === "one" || type === "many") {
      const idx = keyIndexes(key, options.length);
      if (!idx) errors.push(`Рядок ${r + 1}: у «Правильна» вкажіть літери або номери варіантів.`);
      const opts = ids("o", options);
      questions.push({
        ...base,
        type,
        data: { options: opts, correct: (idx ?? []).map((i) => opts[i].id) },
      });
    } else if (type === "match") {
      // «ліве = праве»; «= праве» is an extra right item, as in NMT (4 rows, 5 letters).
      // ponytail: splits on the first «=», so a left side can't contain «=»; the right side can.
      if (options.some((o) => !o.includes("="))) {
        errors.push(`Рядок ${r + 1}: варіанти відповідності пишуться як «ліве = праве».`);
        return;
      }
      const left: { id: string; text: string }[] = [];
      const right: { id: string; text: string }[] = [];
      const pairs: Record<string, string> = {};
      for (const o of options) {
        const eq = o.indexOf("=");
        const rid = `r${right.length + 1}`;
        right.push({ id: rid, text: o.slice(eq + 1).trim() });
        if (o.slice(0, eq).trim()) {
          const lid = `l${left.length + 1}`;
          left.push({ id: lid, text: o.slice(0, eq).trim() });
          pairs[lid] = rid;
        }
      }
      questions.push({ ...base, type, data: { left, right, pairs } });
    } else {
      questions.push({ ...base, type, data: { items: ids("i", options) } });
    }
  });
  if (questions.length > MAX_QUESTIONS) errors.push(`Забагато питань: максимум ${MAX_QUESTIONS}.`);
  if (!questions.length && !errors.length) errors.push("У файлі немає жодного питання.");
  return errors.length ? { errors } : { questions };
}

/**
 * Roster import: sheet rows → student names, one per row. Text cells of a row are joined, so «Прізвище | Ім’я» columns
 * work too; numbers (a «№» column) and dates are skipped. A first row that names the columns is a header.
 * The names then go through «Додати учнів», which trims, dedupes and limits them on the server.
 */
export function parseRoster(rows: unknown[][]): { names: string[] } | { errors: string[] } {
  const names = rows
    .map((row) =>
      row
        .filter((c): c is string => typeof c === "string")
        .map((c) => c.trim())
        .filter(Boolean)
        .join(" "),
    )
    .filter(Boolean);
  if (names.length && /прізвище|ім[’'ʼ`]?я|піб|учень/i.test(names[0])) names.shift();
  return names.length ? { names } : { errors: ["У файлі немає жодного імені."] };
}
