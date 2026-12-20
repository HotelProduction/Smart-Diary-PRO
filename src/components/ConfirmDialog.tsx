import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Підтвердити',
  cancelLabel = 'Скасувати',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      onClose={onCancel}
      onClick={(e) => {
        if (e.target === dialogRef.current) onCancel();
      }}
      className="sd-dialog fixed inset-0 z-50 m-auto w-[calc(100%-2rem)] max-w-md p-0"
    >
      <div className="sd-row flex items-start justify-between gap-4 px-5 py-4">
        <h3 className="text-base font-semibold leading-snug">{title}</h3>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Закрити вікно"
          className="sd-icon-btn"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="px-5 py-4">
        <p className="sd-text-muted text-sm leading-relaxed">{description}</p>
      </div>
      <div className="sd-surface-muted flex items-center justify-end gap-2 border-t sd-border px-5 py-3">
        <button type="button" onClick={onCancel} className="sd-btn-secondary">
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={destructive ? 'sd-btn-danger' : 'sd-btn'}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
