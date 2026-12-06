import { useEffect, useState } from "react";

function readVisibility(storageKey: string | undefined) {
  try {
    const stored = storageKey ? window.localStorage.getItem(storageKey) : null;
    if (stored === "true" || stored === "false") {
      return stored === "true";
    }
  } catch {
    // Use the board default when storage is unavailable.
  }
  return undefined;
}

export function usePriorityColorVisibility(boardId: string | undefined, defaultVisibility = false) {
  const storageKey = boardId ? `gtd:show-priority-colors:${boardId}` : undefined;
  const [preference, setPreference] = useState(() => ({
    storageKey,
    visible: readVisibility(storageKey),
  }));

  let visibilityOverride = preference.visible;
  if (preference.storageKey !== storageKey) {
    visibilityOverride = readVisibility(storageKey);
    setPreference({ storageKey, visible: visibilityOverride });
  }
  const showPriorityColors = visibilityOverride ?? defaultVisibility;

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

  function togglePriorityColors() {
    if (!storageKey) {
      return;
    }

    const visible = !showPriorityColors;
    try {
      window.localStorage.setItem(storageKey, String(visible));
    } catch {
      // Still update the current board when storage is unavailable.
    }
    setPreference({ storageKey, visible });
  }

  return { showPriorityColors, togglePriorityColors };
}
