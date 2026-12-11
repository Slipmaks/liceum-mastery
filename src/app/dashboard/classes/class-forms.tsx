"use client";

import { useActionState, useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { readSheet } from "read-excel-file/browser";
import { Button } from "@/components/ui/button";
import { parseRoster } from "@/lib/import";
import { FormError, FormStatus } from "@/components/form-error";
import { ClassFields } from "./class-fields";
import {
  addStudentsState,
  createClassState,
  updateClassState,
  type AddStudentsState,
  type CreateClassState,
  type UpdateClassState,
} from "./actions";

type TeacherOption = { id: number; name: string };
type ClassValues = { name: string; grade: number; homeroomTeacherId: number | null };

export function CreateClassForm({ teachers }: { teachers: TeacherOption[] }) {
  const [fields, setFields] = useState({ name: "", grade: "9", homeroom: "" });
  const [state, action, pending] = useActionState(async (prev: CreateClassState, fd: FormData) => {
    const res = await createClassState(prev, fd);
    if (res?.values) setFields(res.values);
    return res;
  }, undefined);

  return (
    <form action={action} className="grid gap-3">
      <ClassFields
        teachers={teachers}
        controlled={{
          ...fields,
          onChange: (patch) => setFields((prev) => ({ ...prev, ...patch })),
        }}
        error={Boolean(state?.error)}
      />
      <FormError>{state?.error}</FormError>
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Створюю…" : "Створити клас"}
      </Button>
    </form>
  );
}

export function UpdateClassForm({
  classId,
  teachers,
  values: initial,
}: {
  classId: number;
  teachers: TeacherOption[];
  values: ClassValues;
}) {
  const [fields, setFields] = useState({
    name: initial.name,
    grade: String(initial.grade),
    homeroom: initial.homeroomTeacherId ? String(initial.homeroomTeacherId) : "",
  });
  const [state, action, pending] = useActionState(async (prev: UpdateClassState, fd: FormData) => {
    const res = await updateClassState(prev, fd);
    if (res?.values) setFields(res.values);
    return res;
  }, undefined);

  return (
    <form action={action} className="mt-3 grid gap-3">
      <input type="hidden" name="class" value={classId} />
      <ClassFields
        teachers={teachers}
        controlled={{
          ...fields,
          onChange: (patch) => setFields((prev) => ({ ...prev, ...patch })),
        }}
        error={Boolean(state?.error)}
      />
      <FormError>{state?.error}</FormError>
      {state?.ok && <FormStatus>Зміни збережено.</FormStatus>}
      <Button type="submit" variant="outline" disabled={pending} className="w-fit">
        {pending ? "Зберігаю…" : "Зберегти"}
      </Button>
    </form>
  );
}

export function AddStudentsForm({ classId }: { classId: number }) {
  const [names, setNames] = useState("");
  // «Імпорт з Excel» only fills the list: the teacher checks it and adds it like a typed one.
  const file = useRef<HTMLInputElement>(null);
  const [imported, setImported] = useState<{ ok?: string; error?: string }>({});
  const onFile = async (f: File) => {
    const rows = await readSheet(f).catch(() => null);
    const parsed = rows
      ? parseRoster(rows)
      : { errors: ["Не вдалося прочитати файл. Потрібен .xlsx, як у шаблоні."] };
    if ("errors" in parsed) return setImported({ error: parsed.errors[0] });
    setNames((prev) => [prev.trim(), ...parsed.names].filter(Boolean).join("\n"));
    setImported({
      ok: `З файлу додано до списку: ${parsed.names.length}. Перевірте і натисніть «Додати».`,
    });
  };
  const [state, action, pending] = useActionState(async (prev: AddStudentsState, fd: FormData) => {
    setImported({});
    const res = await addStudentsState(prev, fd);
    if (res?.ok) setNames("");
    else if (res?.value !== undefined) setNames(res.value);
    return res;
  }, undefined);

  return (
    <form action={action} className="grid max-w-xl gap-2">
      <input type="hidden" name="class" value={classId} />
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <label htmlFor="names" className="text-sm font-medium">
          Додати учнів: прізвище та ім’я, по одному в рядку
        </label>
        <div className="flex items-center gap-1">
          <Button variant="link" size="sm" asChild>
            <a href="/roster-template.xlsx" download="Шаблон списку класу.xlsx">
              Шаблон
            </a>
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => file.current?.click()}>
            <FileUp aria-hidden /> Імпорт з Excel
          </Button>
          <input
            ref={file}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = ""; // the same file can be picked again after fixing it
              if (f) void onFile(f);
            }}
          />
        </div>
      </div>
      <textarea
        id="names"
        name="names"
        required
        rows={4}
        value={names}
        onChange={(e) => setNames(e.target.value)}
        aria-invalid={Boolean(state?.error)}
        placeholder={"Бондаренко Аліна\nВасильченко Максим"}
        className="w-full rounded-md border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
      {/* The latest of the two speaks: a file just read, or the last «Додати». */}
      <FormError>{imported.ok || imported.error ? imported.error : state?.error}</FormError>
      {imported.ok ? (
        <FormStatus>{imported.ok}</FormStatus>
      ) : (
        !imported.error && state?.ok && <FormStatus>{state.message}</FormStatus>
      )}
      <Button type="submit" variant="outline" disabled={pending} className="w-fit">
        {pending ? "Додаю…" : "Додати"}
      </Button>
    </form>
  );
}
