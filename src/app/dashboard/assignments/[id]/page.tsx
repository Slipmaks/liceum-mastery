// The live monitor of an open assignment (PRODUCT.md › Teacher views). A closed one goes to its report.
import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { and, count, eq, isNull, notInArray } from "drizzle-orm";
import { db } from "@/db";
import { assignmentStudents, attempts, students } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { getAssignment, monitorView } from "@/lib/staff";
import { hhmm, questionsLabel } from "@/lib/format";
import { SubmitButton } from "@/components/submit-button";
import { addStudents } from "../../actions";
import { ActionForm } from "@/components/action-form";
import { Monitor } from "./monitor";

/** «(2) Моніторинг»: the tab shows how many students wait for an unlock, for a teacher in another tab. */
export async function generateMetadata({
  params,
}: PageProps<"/dashboard/assignments/[id]">): Promise<Metadata> {
  const me = await requireStaff();
  const a = await getAssignment(Number((await params).id), me);
  if (!a || a.closedAt) return { title: "Моніторинг" };
  const [{ n }] = await db
    .select({ n: count() })
    .from(attempts)
    .where(and(eq(attempts.assignmentId, a.id), eq(attempts.status, "locked")));
  return { title: n ? `(${n}) Моніторинг` : "Моніторинг" };
}

export default function MonitorPage({ params }: PageProps<"/dashboard/assignments/[id]">) {
  return (
    <Suspense>
      <Live params={params} />
    </Suspense>
  );
}

async function Live({ params }: Pick<PageProps<"/dashboard/assignments/[id]">, "params">) {
  const me = await requireStaff();
  const a = await getAssignment(Number((await params).id), me);
  if (!a) notFound();
  if (a.closedAt) redirect(`/dashboard/assignments/${a.id}/report`);
  const view = await monitorView(a);

  const notListed =
    a.canManage && !a.wholeClass
      ? await db
          .select({ id: students.id, name: students.name })
          .from(students)
          .where(
            and(
              eq(students.classId, a.classId),
              isNull(students.archivedAt),
              notInArray(
                students.id,
                db
                  .select({ id: assignmentStudents.studentId })
                  .from(assignmentStudents)
                  .where(eq(assignmentStudents.assignmentId, a.id)),
              ),
            ),
          )
      : [];

  return (
    <div className="grid gap-6">
      <Monitor
        assignmentId={a.id}
        canClose={a.canManage}
        crumb={a.subject}
        title={`${a.title} · ${a.className}`}
        meta={`${questionsLabel(view.questionCount)} · ліміт ${a.minutes} хв · відкрито о ${hhmm(a.openedAt)}`}
        view={view}
      />
      {notListed.length > 0 && (
        <details className="max-w-xl rounded-lg border bg-card p-4">
          <summary className="cursor-pointer text-sm font-medium">Додати учнів</summary>
          <ActionForm action={addStudents} className="mt-3 justify-items-stretch gap-3">
            <input type="hidden" name="assignment" value={a.id} />
            <div className="grid gap-1 sm:grid-cols-2">
              {notListed.map((s) => (
                <label key={s.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="student"
                    value={s.id}
                    className="size-4 accent-foreground"
                  />
                  {s.name}
                </label>
              ))}
            </div>
            <SubmitButton variant="outline" className="w-fit" pendingLabel="Додаю…">
              Додати
            </SubmitButton>
          </ActionForm>
        </details>
      )}
    </div>
  );
}
