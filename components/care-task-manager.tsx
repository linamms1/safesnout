"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { deleteCareTask } from "@/app/actions/care-tasks";
import { CareTaskForm, type CareTaskFormValues } from "@/components/log-forms";
import { Button } from "@/components/ui/button";

/** Edit/delete existing care tasks shown for the selected pet. */
export function CareTaskManager({
  tasks,
  pets,
  today,
}: {
  tasks: (CareTaskFormValues & { dueLabel: string; forLabel: string })[];
  pets: { id: string; name: string }[];
  today: string;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  if (tasks.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {tasks.map((t) => (
        <li key={t.id} className="rounded-lg border p-3">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{t.title}</p>
              <p className="text-sm text-muted-foreground">
                {t.forLabel} · every {t.recurrence_days} {t.recurrence_days === 1 ? "day" : "days"} · {t.dueLabel}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={`Edit ${t.title}`}
              aria-expanded={editing === t.id}
              onClick={() => setEditing(editing === t.id ? null : t.id)}
            >
              <Pencil aria-hidden />
            </Button>
            <form
              action={deleteCareTask}
              onSubmit={(e) => {
                if (!window.confirm(`Delete "${t.title}"?`)) e.preventDefault();
              }}
            >
              <input type="hidden" name="task_id" value={t.id} />
              <Button type="submit" variant="ghost" size="icon" aria-label={`Delete ${t.title}`}>
                <Trash2 aria-hidden />
              </Button>
            </form>
          </div>
          {editing === t.id && (
            <div className="mt-3 border-t pt-3">
              <CareTaskForm pets={pets} defaultPetId={t.pet_id} task={t} today={today} onDone={() => setEditing(null)} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
