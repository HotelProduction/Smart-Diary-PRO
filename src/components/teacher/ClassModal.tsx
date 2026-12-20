import React, { useEffect, useRef, useState } from 'react';
import { X, FolderPlus, PencilLine } from 'lucide-react';
import { SchoolClass } from '../../types/diary';

interface ClassModalProps {
  open: boolean;
  editingClass?: SchoolClass | null;
  onSave: (name: string, teacherNote: string) => Promise<void>;
  onClose: () => void;
}

export function ClassModal({ open, editingClass, onSave, onClose }: ClassModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  const [teacherNote, setTeacherNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(editingClass?.name ?? '');
      setTeacherNote(editingClass?.teacherNote ?? '');
      setError('');
    }
  }, [open, editingClass]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Введіть назву класу, наприклад «6-А».');
      return;
    }
    try {
      setSaving(true);
      await onSave(name.trim(), teacherNote.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося зберегти клас.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="sd-dialog fixed inset-0 z-50 m-auto w-[calc(100%-2rem)] max-w-md p-0"
    >
      <div className="tc-panel-header">
        <div className="flex items-center gap-2">
          {editingClass ? (
            <PencilLine className="sd-text-accent h-4 w-4" aria-hidden="true" />
          ) : (
            <FolderPlus className="sd-text-accent h-4 w-4" aria-hidden="true" />
          )}
          <h3>{editingClass ? 'Редагувати клас' : 'Новий клас'}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрити вікно"
          className="sd-icon-btn"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <form onSubmit={handleSubmit}>
        <div className="space-y-4 px-5 py-4">
          <div>
            <label htmlFor="class-name-input" className="sd-text-muted mb-1.5 block text-xs font-medium">
              Назва класу
            </label>
            <input
              id="class-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Наприклад, 6-А або 7-Б"
              autoFocus
              className="tc-input"
            />
          </div>
          <div>
            <label htmlFor="class-note-input" className="sd-text-muted mb-1.5 block text-xs font-medium">
              Примітка (необовʼязково)
            </label>
            <input
              id="class-note-input"
              type="text"
              value={teacherNote}
              onChange={(e) => setTeacherNote(e.target.value)}
              placeholder="Класний керівник, кабінет або спеціалізація"
              className="tc-input"
            />
          </div>
          {error && <p className="sd-text-danger text-sm font-medium">{error}</p>}
        </div>
        <div className="sd-surface-muted flex items-center justify-end gap-2 border-t sd-border px-5 py-3">
          <button type="button" onClick={onClose} className="tc-btn-ghost">
            Скасувати
          </button>
          <button type="submit" disabled={saving} className="tc-btn-primary">
            {saving ? 'Збереження...' : editingClass ? 'Зберегти зміни' : 'Створити клас'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
