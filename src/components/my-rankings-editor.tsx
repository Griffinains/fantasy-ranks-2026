"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Papa from "papaparse";
import { saveUserRankingsAction } from "@/actions/ranking-actions";

export type EditableRankingRow = {
  playerId: number;
  fullName: string;
  position: string;
  nflTeam: string | null;
  byeWeek: number | null;
};

function SortableRow({ row, rank }: { row: EditableRankingRow; rank: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: row.playerId });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 border-b border-neutral-100 px-2 py-2 text-sm dark:border-neutral-900 ${
        isDragging ? "bg-neutral-100 dark:bg-neutral-800" : ""
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Drag to reorder ${row.fullName}`}
        className="cursor-grab touch-none select-none rounded px-1 text-neutral-400 hover:text-neutral-700 active:cursor-grabbing dark:hover:text-neutral-200"
      >
        ⠿
      </button>
      <span className="w-8 shrink-0 font-medium">{rank}</span>
      <span className="flex-1">{row.fullName}</span>
      <span className="w-10 shrink-0 text-neutral-500">{row.position}</span>
      <span className="w-14 shrink-0 text-neutral-500">{row.nflTeam ?? "—"}</span>
      <span className="w-10 shrink-0 text-neutral-500">{row.byeWeek ?? "—"}</span>
    </li>
  );
}

export function MyRankingsEditor({
  rankingSetId,
  initialRows,
}: {
  rankingSetId: number;
  initialRows: EditableRankingRow[];
}) {
  const [rows, setRows] = useState(initialRows);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    setRows(initialRows);
    setIsDirty(false);
    setSaveMessage(null);
  }, [rankingSetId, initialRows]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const playerIds = useMemo(() => rows.map((row) => row.playerId), [rows]);

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setRows((current) => {
      const oldIndex = current.findIndex((row) => row.playerId === active.id);
      const newIndex = current.findIndex((row) => row.playerId === over.id);
      if (oldIndex === -1 || newIndex === -1) return current;

      const next = current.slice();
      const [moved] = next.splice(oldIndex, 1);
      next.splice(newIndex, 0, moved);
      return next;
    });
    setIsDirty(true);
    setSaveMessage(null);
  }

  function handleSave() {
    if (rows.length !== initialRows.length) {
      setSaveMessage(
        "Rankings are out of sync with this format. Switch formats again or refresh the page."
      );
      return;
    }

    startSaving(async () => {
      const result = await saveUserRankingsAction(
        rankingSetId,
        rows.map((row) => row.playerId)
      );
      if (result.success) {
        setIsDirty(false);
        setSaveMessage("Saved!");
      } else {
        setSaveMessage(result.error ?? "Something went wrong saving your rankings.");
      }
    });
  }

  function handleExportCsv() {
    const csv = Papa.unparse(
      rows.map((row, index) => ({
        Rank: index + 1,
        Player: row.fullName,
        Position: row.position,
        Team: row.nflTeam ?? "",
        Bye: row.byeWeek ?? "",
      }))
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "my-rankings.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={!isDirty || isSaving}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:opacity-50 dark:bg-white dark:text-neutral-900"
        >
          {isSaving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={handleExportCsv}
          className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium transition hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-900"
        >
          Export to CSV
        </button>
        {isDirty && !isSaving && (
          <span className="text-sm text-amber-600 dark:text-amber-400">
            Unsaved changes
          </span>
        )}
        {saveMessage && (
          <span className="text-sm text-neutral-500">{saveMessage}</span>
        )}
      </div>

      <p className="mb-2 text-xs text-neutral-400">
        Drag the ⠿ handle to reorder players.
      </p>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={playerIds} strategy={verticalListSortingStrategy}>
          <ul className="max-h-[70vh] overflow-y-auto rounded-md border border-neutral-200 dark:border-neutral-800">
            {rows.map((row, index) => (
              <SortableRow key={row.playerId} row={row} rank={index + 1} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </div>
  );
}
