"use client";

import { useRef, useState, useTransition } from "react";
import { FileUp } from "lucide-react";
import { readSheet } from "read-excel-file/browser";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/form-error";
import { parseRows } from "@/lib/import";
import { importTest } from "./actions";

/** «Імпорт з Excel»: the file is parsed here, the server re-validates it and opens the new draft in the builder. */
export function ImportButton() {
  const input = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, start] = useTransition();

  const onFile = (file: File) =>
    start(async () => {
      setErrors([]);
      const rows = await readSheet(file).catch(() => null);
      if (!rows) return setErrors(["Не вдалося прочитати файл. Потрібен .xlsx, як у шаблоні."]);
      const parsed = parseRows(rows);
      if ("errors" in parsed) return setErrors(parsed.errors);
      // On success the action redirects to the builder; it returns only when the server refused the file.
      const res = await importTest({
        title: file.name.replace(/\.xlsx$/i, "").trim(),
        questions: parsed.questions,
      });
      if (res && !res.ok) setErrors(["Файл не вдалося імпортувати. Заповніть його за шаблоном."]);
    });

  return (
    <div className="grid justify-items-end gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="link" asChild>
          <a href="/import-template.xlsx" download="Шаблон тесту.xlsx">
            Шаблон
          </a>
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          aria-busy={pending || undefined}
          onClick={() => input.current?.click()}
        >
          <FileUp aria-hidden /> {pending ? "Імпортую…" : "Імпорт з Excel"}
        </Button>
        <input
          ref={input}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // the same file can be picked again after fixing it
            if (file) onFile(file);
          }}
        />
      </div>
      {errors.length > 0 && (
        <FormError>
          <span className="grid gap-1">
            {errors.map((e) => (
              <span key={e}>{e}</span>
            ))}
          </span>
        </FormError>
      )}
    </div>
  );
}
