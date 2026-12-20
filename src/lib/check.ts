// Self-check for question logic and secrets. Run: pnpm check
import assert from "node:assert/strict";
import { forStudent, grade12, isValidResponse, makeShuffle, scoreAnswer } from "./questions.ts";
import { hashSecret, verifySecret } from "./secret.ts";
import { blankQuestion, nextId, parseDraft, problems } from "./draft.ts";
import {
  codeBlocks,
  inlineCode,
  normalizeClassCode,
  pluralUk,
  questionsLabel,
  studentsLabel,
} from "./format.ts";
import { parseRoster, parseRows } from "./import.ts";
import { readSheet } from "read-excel-file/node";
import { fileURLToPath } from "node:url";

const opts = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `o${i + 1}`, text: "" }));
const one = { type: "one" as const, points: 1, data: { options: opts(4), correct: ["o2"] } };
const many = {
  type: "many" as const,
  points: 3,
  data: { options: opts(6), correct: ["o1", "o2", "o3"] },
};
const items = (p: string, n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `${p}${i + 1}`, text: "" }));
const match = {
  type: "match" as const,
  points: 4,
  data: {
    left: items("l", 4),
    right: items("r", 5),
    pairs: { l1: "r1", l2: "r2", l3: "r3", l4: "r4" },
  },
};
const order = { type: "order" as const, points: 3, data: { items: items("i", 3) } };

assert.equal(scoreAnswer(one, ["o2"]), 1);
assert.equal(scoreAnswer(one, ["o1"]), 0);
assert.equal(scoreAnswer(one, ["o2", "o1"]), 0, "one: picking two never scores");
assert.equal(scoreAnswer(many, ["o1", "o2", "o3"]), 3);
assert.equal(scoreAnswer(many, ["o1", "o2"]), 2);
assert.equal(scoreAnswer(many, ["o1", "o2", "o4"]), 1, "one wrong pick cancels one hit");
assert.equal(scoreAnswer(many, ["o4", "o5", "o6"]), 0, "never below zero");
assert.equal(
  scoreAnswer(many, ["o1", "o2", "o3", "o4", "o5", "o6"]),
  0,
  "picking everything scores 0",
);
assert.equal(scoreAnswer(match, { l1: "r1", l2: "r2", l3: "r3", l4: "r4" }), 4);
assert.equal(scoreAnswer(match, { l1: "r1", l2: "r5" }), 1);
assert.equal(scoreAnswer(order, ["i1", "i2", "i3"]), 3);
assert.equal(scoreAnswer(order, ["i1", "i3", "i2"]), 1);
assert.equal(scoreAnswer(order, { i1: "x" }), 0, "wrong shape scores 0");
assert.equal(grade12(0, 20), 1);
assert.equal(grade12(20, 20), 12);
assert.equal(grade12(10, 20), 6);

// Responses from the browser.
assert.ok(isValidResponse(one, ["o2"]));
assert.ok(!isValidResponse(one, ["o1", "o2"]), "one: exactly one pick");
assert.ok(!isValidResponse(many, ["o1", "o1"]), "no duplicates");
assert.ok(!isValidResponse(many, ["o9"]), "unknown option");
assert.ok(!isValidResponse(many, []), "empty is null, not []");
assert.ok(isValidResponse(match, { l1: "r5" }), "a partial match is fine");
assert.ok(!isValidResponse(match, { l9: "r1" }));
assert.ok(!isValidResponse(match, JSON.parse('{"__proto__": "r1"}')));
assert.ok(!isValidResponse(match, ["r1"]));
assert.ok(isValidResponse(order, ["i3", "i1", "i2"]));
assert.ok(!isValidResponse(order, ["i1", "i2"]), "order: a full arrangement");
assert.ok(!isValidResponse(order, ["i1", "i1", "i2"]));

// The student's view never carries the answer, and follows the shuffle.
const full = { id: 7, prompt: "?", ...match };
const shuffle = makeShuffle([full], () => 0.5);
const view = forStudent(full, ["r5", "r4", "r3", "r2", "r1"]);
assert.ok(
  !JSON.stringify(view).includes("pairs") &&
    !JSON.stringify(forStudent({ id: 1, prompt: "?", ...one })).includes("correct"),
);
assert.deepEqual(view.kind === "match" && view.right.map((r) => r.id), [
  "r5",
  "r4",
  "r3",
  "r2",
  "r1",
]);
assert.deepEqual(
  view.kind === "match" && view.left.map((r) => r.id),
  ["l1", "l2", "l3", "l4"],
  "rows keep their numbers",
);
assert.equal(shuffle.options[7].length, 5);

const h = await hashSecret("1234");
assert.ok(await verifySecret("1234", h));
assert.ok(!(await verifySecret("1235", h)));
assert.ok(!(await verifySecret("1234", "garbage")));

// Builder drafts: structure is strict, content may be half-written until the test is opened.
const meta = { title: "Т", topic: "", subjectId: 1, grade: 9, timeLimitMin: 20 };
const blank = parseDraft({
  ...meta,
  questions: (["one", "many", "match", "order"] as const).map(blankQuestion),
});
assert.ok(blank, "blank questions save");
assert.ok(problems(blank).length >= 4, "but are not ready");
assert.equal(parseDraft({ ...meta, grade: 12, questions: [] }), null);
assert.equal(
  parseDraft({ ...meta, questions: [{ ...blankQuestion("one"), type: "essay" }] }),
  null,
);
assert.equal(
  parseDraft({
    ...meta,
    questions: [
      {
        type: "one",
        prompt: "",
        points: 1,
        data: { options: [{ id: "__proto__", text: "" }], correct: [] },
      },
    ],
  }),
  null,
);
const dropped = parseDraft({
  ...meta,
  questions: [
    {
      type: "match",
      prompt: "",
      points: 4,
      data: {
        left: [{ id: "l1", text: "" }],
        right: [{ id: "r1", text: "" }],
        pairs: { l1: "r9", l7: "r1" },
      },
    },
  ],
});
assert.deepEqual(
  dropped?.questions[0].data,
  { left: [{ id: "l1", text: "" }], right: [{ id: "r1", text: "" }], pairs: {} },
  "stale pairs are dropped",
);
const ready = {
  ...meta,
  questions: [
    {
      type: "one" as const,
      prompt: "?",
      points: 1,
      data: {
        options: [
          { id: "o1", text: "так" },
          { id: "o2", text: "ні" },
        ],
        correct: ["o1"],
      },
    },
  ],
};
assert.deepEqual(problems(ready), []);
assert.deepEqual(problems({ ...ready, title: " " }), ["Немає назви тесту."]);
assert.equal(
  nextId(
    [
      { id: "o1", text: "" },
      { id: "o4", text: "" },
    ],
    "o",
  ),
  "o5",
);

// Excel import: rows → questions; the shipped template must import as a ready test.
const row = (type: string, q: string, opts: string[], key = "", pts: unknown = null) => [
  type,
  q,
  ...opts,
  ...Array(8 - opts.length).fill(null),
  key,
  pts,
];
const imp = parseRows([
  ["Тип", "Питання"],
  row("Одна", "2+2?", ["3", "4"], "б"),
  row("many", "Парні?", ["1", "2", "3", "4"], "2, 4", "2,5"),
  row("відповідність", "Столиці", ["Україна = Київ", "= Мадрид", "Польща = Варшава"]),
  [],
]);
assert.ok("questions" in imp);
assert.deepEqual(imp.questions[0].data, {
  options: [
    { id: "o1", text: "3" },
    { id: "o2", text: "4" },
  ],
  correct: ["o2"],
});
assert.equal(imp.questions[0].points, 1, "empty points → the type's default");
assert.deepEqual("correct" in imp.questions[1].data && imp.questions[1].data.correct, ["o2", "o4"]);
assert.equal(imp.questions[1].points, 2.5, "decimal comma");
assert.deepEqual(imp.questions[2].data, {
  left: [
    { id: "l1", text: "Україна" },
    { id: "l2", text: "Польща" },
  ],
  right: [
    { id: "r1", text: "Київ" },
    { id: "r2", text: "Мадрид" },
    { id: "r3", text: "Варшава" },
  ],
  pairs: { l1: "r1", l2: "r3" },
});
assert.deepEqual(parseRows([[], row("essay", "?", [])]), {
  errors: ["Рядок 2: невідомий тип «essay»."],
});
assert.ok("errors" in parseRows([row("one", "?", ["a", "b"], "В")]), "key beyond the options");
assert.ok("errors" in parseRows([row("match", "?", ["no equals sign"])]));
assert.ok("errors" in parseRows([["Тип"]]), "no questions");
const tpl = parseRows(
  await readSheet(fileURLToPath(new URL("../../public/import-template.xlsx", import.meta.url))),
);
assert.ok("questions" in tpl && tpl.questions.length === 4);
const tplDraft = parseDraft({ ...meta, questions: tpl.questions });
assert.ok(tplDraft, "the server accepts the template");
assert.deepEqual(problems(tplDraft), [], "every template question is ready");

// Roster import: one name per row, text cells joined, «№» and dates skipped, a header row dropped.
assert.deepEqual(
  parseRoster([
    ["№", "Прізвище", "Ім’я"],
    [1, " Бондаренко ", "Аліна"],
    [],
    [2, "Васильченко Максим", new Date(2011, 0, 1)],
  ]),
  { names: ["Бондаренко Аліна", "Васильченко Максим"] },
);
assert.deepEqual(parseRoster([["Петренко Іван"]]), { names: ["Петренко Іван"] }, "no header");
assert.ok("errors" in parseRoster([["ПІБ"], [1]]), "no names");
assert.deepEqual(
  parseRoster(
    await readSheet(fileURLToPath(new URL("../../public/roster-template.xlsx", import.meta.url))),
  ),
  { names: ["Бондаренко Аліна", "Васильченко Максим", "Гнатюк Олена"] },
  "the shipped roster template",
);

assert.equal(pluralUk(1, "учень", "учні", "учнів"), "учень");
assert.equal(pluralUk(2, "учень", "учні", "учнів"), "учні");
assert.equal(pluralUk(11, "учень", "учні", "учнів"), "учнів");
assert.equal(pluralUk(21, "учень", "учні", "учнів"), "учень");
assert.equal(questionsLabel(4), "4 питання");
assert.equal(questionsLabel(5), "5 питань");
assert.equal(questionsLabel(12), "12 питань");
assert.equal(studentsLabel(10), "10 учнів");
assert.equal(normalizeClassCode(" l1-9а "), "L1-9A");
assert.equal(normalizeClassCode("авсенікмортх"), "ABCEHIKMOPTX");
assert.deepEqual(codeBlocks("Що виведе?\n```python\nfor i in range(2):\n    print(i)\n```"), [
  { code: false, text: "Що виведе?" },
  { code: true, text: "for i in range(2):\n    print(i)" },
]);
assert.deepEqual(codeBlocks("```\nx = 1\n```\nЩо в x?"), [
  { code: true, text: "x = 1" },
  { code: false, text: "Що в x?" },
]);
assert.deepEqual(codeBlocks("Без коду"), [{ code: false, text: "Без коду" }]);
assert.deepEqual(inlineCode("Метод `append` додає"), [
  { code: false, text: "Метод " },
  { code: true, text: "append" },
  { code: false, text: " додає" },
]);

console.log("ok");
