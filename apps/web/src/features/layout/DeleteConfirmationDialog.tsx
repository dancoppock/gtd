import { useId, useLayoutEffect, useRef } from "react";

type DeleteConfirmationDialogProps = {
  title: string;
  description: string;
  isDeleting?: boolean;
  errorMessage?: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteConfirmationDialog({
  title,
  description,
  isDeleting = false,
  errorMessage,
  onCancel,
  onConfirm,
}: DeleteConfirmationDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    deleteButtonRef.current?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="modal-card delete-confirmation-dialog"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Tab") {
          event.preventDefault();
          const nextButton = event.target === deleteButtonRef.current
            ? cancelButtonRef.current
            : deleteButtonRef.current;
          nextButton?.focus();
        } else if (event.key === "Enter" && (event.repeat || event.nativeEvent.isComposing)) {
          event.preventDefault();
        }
      }}
    >
      <div className="modal-card__header">
        <div>
          <h2 id={titleId}>{title}</h2>
          <p id={descriptionId}>{description}</p>
        </div>
      </div>
      {errorMessage ? <p className="labels-panel__error" role="alert">{errorMessage}</p> : null}
      <div className="modal-card__actions">
        <button
          ref={cancelButtonRef}
          className="ghost-button"
          type="button"
          onClick={onCancel}
        >
          {isDeleting ? "Close" : "Cancel"}
        </button>
        <button
          ref={deleteButtonRef}
          className="ghost-button danger-button"
          type="button"
          aria-disabled={isDeleting}
          onClick={() => { if (!isDeleting) onConfirm(); }}
        >
          {isDeleting ? "Deleting…" : "Delete"}
        </button>
      </div>
    </dialog>
  );
}
