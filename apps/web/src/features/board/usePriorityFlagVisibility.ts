import { useEffect, useState } from "react";

function readVisibility(storageKey: string | undefined) {
  try {
    return !storageKey || window.localStorage.getItem(storageKey) !== "false";
  } catch {
    return true;
  }
}

export function usePriorityFlagVisibility(boardId: string | undefined) {
  const storageKey = boardId ? `gtd:show-priority-flags:${boardId}` : undefined;
  const [preference, setPreference] = useState(() => ({
    storageKey,
    visible: readVisibility(storageKey),
  }));

  let showPriorityFlags = preference.visible;
  if (preference.storageKey !== storageKey) {
    showPriorityFlags = readVisibility(storageKey);
    setPreference({ storageKey, visible: showPriorityFlags });
  }

  useEffect(() => {
    if (!storageKey) {
      return;
    }

    function syncVisibility(event: StorageEvent) {
      if ((event.key === storageKey || event.key === null) && event.storageArea === window.localStorage) {
        const visible = readVisibility(storageKey);
        setPreference((current) => current.storageKey === storageKey ? { storageKey, visible } : current);
      }
    }

    window.addEventListener("storage", syncVisibility);
    return () => window.removeEventListener("storage", syncVisibility);
  }, [storageKey]);

  function togglePriorityFlags() {
    if (!storageKey) {
      return;
    }

    const visible = !showPriorityFlags;
    try {
      window.localStorage.setItem(storageKey, String(visible));
    } catch {
      // Still update the current board when storage is unavailable.
    }
    setPreference({ storageKey, visible });
  }

  return { showPriorityFlags, togglePriorityFlags };
}
