import type { BoardDetail } from "@gtd/contracts";
import { useEffect, useState } from "react";

function boardStoragePrefix(boardId: string) {
  return `gtd:collapsed-column:${boardId}:`;
}

function columnStorageKey(boardId: string, statusKey: string) {
  return `${boardStoragePrefix(boardId)}${statusKey}`;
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

  useEffect(() => {
    if (!board) {
      return;
    }

    const prefix = boardStoragePrefix(board.id);
    const syncColumns = (event: StorageEvent) => {
      if (
        (event.key === null || event.key.startsWith(prefix)) &&
        event.storageArea === window.localStorage
      ) {
        const statusKeys = readCollapsedStatusKeys(board);
        setPreferences((current) =>
          current.boardId === board.id ? { boardId: board.id, statusKeys } : current,
        );
      }
    };

    window.addEventListener("storage", syncColumns);
    return () => window.removeEventListener("storage", syncColumns);
  }, [board]);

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
