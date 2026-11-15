"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** A list of local "HH:mm" times, submitted as repeated form fields named `name`. */
export function TimeListInput({
  name,
  label,
  itemLabel,
  initial,
  max = 12,
  onCountChange,
}: {
  name: string;
  label: string;
  itemLabel: string;
  initial: string[];
  max?: number;
  onCountChange?: (count: number) => void;
}) {
  const [times, setTimes] = useState<{ key: number; value: string }[]>(() =>
    (initial.length ? initial : ["08:00"]).map((value, key) => ({ key, value })),
  );
  const [nextKey, setNextKey] = useState(times.length);

  function update(next: { key: number; value: string }[]) {
    setTimes(next);
    onCountChange?.(next.length);
  }

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <ul className="flex flex-col gap-2">
        {times.map((t, i) => (
          <li key={t.key} className="flex items-center gap-2">
            <Input
              type="time"
              name={name}
              required
              aria-label={`${itemLabel} ${i + 1}`}
              value={t.value}
              onChange={(e) => update(times.map((x) => (x.key === t.key ? { ...x, value: e.target.value } : x)))}
              className="max-w-40"
            />
            {times.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove ${itemLabel.toLowerCase()} ${i + 1}`}
                onClick={() => update(times.filter((x) => x.key !== t.key))}
              >
                <X aria-hidden />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {times.length < max && (
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          onClick={() => {
            update([...times, { key: nextKey, value: "" }]);
            setNextKey((k) => k + 1);
          }}
        >
          <Plus aria-hidden /> Add {itemLabel.toLowerCase()}
        </Button>
      )}
    </fieldset>
  );
}
