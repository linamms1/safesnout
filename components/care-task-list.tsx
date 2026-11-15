"use client";

import { useTransition } from "react";
import { Brush, CalendarCheck, Home, Scissors, Smile } from "lucide-react";
import { toast } from "sonner";
import { markCareTaskDone } from "@/app/actions/care-tasks";
import { Button } from "@/components/ui/button";
import type { CareTaskKind } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface CareTaskRow {
  id: string;
  title: string;
  kind: CareTaskKind;
  householdWide: boolean;
  due: boolean;
  dueLabel: string;
  lastDoneLabel: string | null;
  recurrenceDays: number;
}

const KIND_ICON = { grooming: Brush, dental: Smile, nails: Scissors, other: CalendarCheck } as const;

export function CareTaskList({ tasks, emptyText }: { tasks: CareTaskRow[]; emptyText: string }) {
  if (tasks.length === 0) return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <ul className="flex flex-col gap-2" data-testid="care-task-list">
      {tasks.map((t) => (
        <CareTaskItem key={t.id} task={t} />
      ))}
    </ul>
  );
}

function CareTaskItem({ task }: { task: CareTaskRow }) {
  const [pending, startTransition] = useTransition();
  const Icon = KIND_ICON[task.kind];
  return (
    <li
      className={cn("flex items-center gap-3 rounded-xl border-2 p-3", task.due ? "border-amber-600 bg-amber-50" : "bg-card")}
      data-testid="care-task"
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {task.title}
          {task.householdWide && (
            <span className="ml-2 inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
              <Home className="size-3" aria-hidden /> Household
            </span>
          )}
        </p>
        <p className={cn("text-sm", task.due && "font-medium text-amber-900")}>
          {task.dueLabel} · every {task.recurrenceDays} {task.recurrenceDays === 1 ? "day" : "days"}
        </p>
        {task.lastDoneLabel && <p className="text-xs text-muted-foreground">Last done {task.lastDoneLabel}</p>}
      </div>
      <Button
        type="button"
        variant={task.due ? "default" : "outline"}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await markCareTaskDone(task.id);
            if (res.ok) toast.success(`${task.title}: marked done.`);
            else toast.error(res.error);
          })
        }
        aria-label={`Mark ${task.title} done`}
      >
        {pending ? "Saving..." : "Done"}
      </Button>
    </li>
  );
}
