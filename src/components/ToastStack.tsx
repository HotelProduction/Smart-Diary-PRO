import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

interface ToastBannerProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastBannerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-[calc(100%-2.5rem)] max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'success' ? (
            <CheckCircle2 className="sd-text-success h-4 w-4 shrink-0" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="sd-text-danger h-4 w-4 shrink-0" />
          ) : (
            <Info className="sd-text-accent h-4 w-4 shrink-0" />
          );

        return (
          <div
            key={toast.id}
            role="status"
            className="sd-card pointer-events-auto flex items-center gap-3 px-4 py-3 text-sm"
          >
            {icon}
            <span className="flex-1 font-medium leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Закрити сповіщення"
              className="sd-icon-btn"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
