import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";
export function Dialog({
  title,
  onClose,
  dismissible = true,
  closeOnBackdrop = false,
  onDismiss,
  className,
  children,
}: {
  title: string;
  onClose: () => void;
  dismissible?: boolean;
  closeOnBackdrop?: boolean;
  onDismiss?: () => void;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  const startedOutside = useRef(false);
  const isOutside = (el: HTMLDialogElement, x: number, y: number) => {
    const rect = el.getBoundingClientRect();
    return x < rect.left || x > rect.right || y < rect.top || y > rect.bottom;
  };
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={id}
      onPointerDown={e => {
        startedOutside.current = e.target === e.currentTarget && isOutside(e.currentTarget, e.clientX, e.clientY);
      }}
      onClick={e => {
        if (closeOnBackdrop && dismissible && startedOutside.current && e.target === e.currentTarget && isOutside(e.currentTarget, e.clientX, e.clientY)) {
          onDismiss?.();
          e.currentTarget.close();
        }
        startedOutside.current = false;
      }}
      onCancel={(e) => {
        if (!dismissible) e.preventDefault();
        else onDismiss?.();
      }}
      onClose={(e) => {
        if (!e.currentTarget.open && dismissible) onClose();
      }}
    >
      <div className="dialog-head">
        <h2 id={id}>{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          disabled={!dismissible}
          onClick={() => { onDismiss?.(); ref.current?.close(); }}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function ConfirmDialog({
  title,
  description,
  confirm = "Confirm",
  danger = false,
  onConfirm,
  onClose,
  content,
}: {
  title: string;
  description: string;
  confirm?: string;
  danger?: boolean;
  content?: (pending:boolean) => ReactNode;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  return (
    <Dialog title={title} onClose={onClose} dismissible={!pending}>
      <p className="muted dialog-copy">{description}</p>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {content?.(pending)}
      <div className="dialog-actions">
        <button
          autoFocus
          onClick={onClose}
          className="button secondary"
          disabled={pending}
        >
          Cancel
        </button>
        <button
          className={`button ${danger ? "danger" : "primary"}`}
          disabled={pending}
          onClick={async () => {
            setPending(true);
            try {
              await onConfirm();
              onClose();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not save.");
              setPending(false);
            }
          }}
        >
          {pending ? "Saving…" : confirm}
        </button>
      </div>
    </Dialog>
  );
}
