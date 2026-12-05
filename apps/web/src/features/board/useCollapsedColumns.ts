import type { BoardDetail } from "@gtd/contracts";
import { useState } from "react";

function columnStorageKey(boardId: string, statusKey: string) {
  return `gtd:collapsed-column:${boardId}:${statusKey}`;
}

function readCollapsedStatusKeys(board: BoardDetail) {
  try {
    return new Set(
      board.columns
        .map(({ statusKey }) => statusKey)
        .filter((statusKey) => window.localStorage.getItem(columnStorageKey(board.id, statusKey)) === "true"),
    );
  } catch {
    return new Set<string>();
  }
}

export function useCollapsedColumns(board: BoardDetail | undefined) {
  const boardId = board?.id;
  const [preferences, setPreferences] = useState(() => ({
    boardId,
    statusKeys: board ? readCollapsedStatusKeys(board) : new Set<string>(),
  }));

  let collapsedStatusKeys = preferences.statusKeys;
  if (preferences.boardId !== boardId) {
    collapsedStatusKeys = board ? readCollapsedStatusKeys(board) : new Set();
    setPreferences({ boardId, statusKeys: collapsedStatusKeys });
  }

  function toggleColumn(statusKey: string) {
    if (!boardId) {
      return;
    }

    const nextStatusKeys = new Set(collapsedStatusKeys);
    const storageKey = columnStorageKey(boardId, statusKey);
    try {
      if (nextStatusKeys.delete(statusKey)) {
        window.localStorage.removeItem(storageKey);
      } else {
        nextStatusKeys.add(statusKey);
        window.localStorage.setItem(storageKey, "true");
      }
    } catch {
      // Keep the current board usable when storage is unavailable.
    }
    setPreferences({ boardId, statusKeys: nextStatusKeys });
  }

  return { collapsedStatusKeys, toggleColumn };
}
