import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Palette, RotateCcw, Search, X } from 'lucide-react';
import { FontId, FONTS, THEMES } from '../../constants/themes';
import { RadiusId, TextScaleId, UserPreferences } from '../../types/diary';

interface ThemePickerModalProps {
  open: boolean;
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onResetPrefs: () => void;
  onClose: () => void;
}

export function ThemePickerModal({
  open,
  prefs,
  onUpdatePrefs,
  onResetPrefs,
  onClose,
}: ThemePickerModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const filteredThemes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return THEMES;
    return THEMES.filter(
      (t) => t.label.toLowerCase().includes(q) || t.id.toLowerCase().includes(q)
    );
  }, [search]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="sd-dialog fixed inset-0 z-50 m-auto w-[calc(100%-1.5rem)] max-w-4xl p-0"
    >
      <div className="tc-panel-header">
        <div className="flex items-center gap-2">
          <Palette className="sd-text-accent h-4 w-4" aria-hidden="true" />
          <span>Оформлення та теми ({THEMES.length})</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрити вибір тем"
          className="sd-icon-btn"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-[74vh] space-y-5 overflow-y-auto p-5 journal-scroll">
        {/* Quick visual effects & layout controls */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="tc-panel flex cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold">
            <span>💧 Liquid Glass</span>
            <span className="sd-switch sd-switch-sm">
              <input
                type="checkbox"
                checked={prefs.glass}
                onChange={(e) => onUpdatePrefs({ glass: e.target.checked })}
              />
              <span className="sd-slider" />
            </span>
          </label>
          <label className="tc-panel flex cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold">
            <span>✨ Частинки</span>
            <span className="sd-switch sd-switch-sm">
              <input
                type="checkbox"
                checked={prefs.particles}
                onChange={(e) => onUpdatePrefs({ particles: e.target.checked })}
              />
              <span className="sd-slider" />
            </span>
          </label>
          <label className="tc-panel flex cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold">
            <span>⚡ Анімації</span>
            <span className="sd-switch sd-switch-sm">
              <input
                type="checkbox"
                checked={prefs.anim}
                onChange={(e) => onUpdatePrefs({ anim: e.target.checked })}
              />
              <span className="sd-slider" />
            </span>
          </label>
          <label className="tc-panel flex cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold">
            <span>👁️ Приватність</span>
            <span className="sd-switch sd-switch-sm">
              <input
                type="checkbox"
                checked={prefs.privacyBlur}
                onChange={(e) => onUpdatePrefs({ privacyBlur: e.target.checked })}
              />
              <span className="sd-slider" />
            </span>
          </label>
        </div>

        {/* Font, scale, radius, compact */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="modal-font-select" className="sd-text-muted mb-1 block text-[11px] font-semibold">
              Шрифт
            </label>
            <select
              id="modal-font-select"
              value={prefs.font}
              onChange={(e) => onUpdatePrefs({ font: e.target.value as FontId })}
              className="tc-input !py-1.5 text-xs"
            >
              {FONTS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="modal-size-select" className="sd-text-muted mb-1 block text-[11px] font-semibold">
              Розмір тексту
            </label>
            <select
              id="modal-size-select"
              value={prefs.fontSize}
              onChange={(e) => onUpdatePrefs({ fontSize: e.target.value as TextScaleId })}
              className="tc-input !py-1.5 text-xs"
            >
              <option value="compact">Компактний</option>
              <option value="normal">Звичайний</option>
              <option value="large">Великий</option>
            </select>
          </div>
          <div>
            <label htmlFor="modal-radius-select" className="sd-text-muted mb-1 block text-[11px] font-semibold">
              Кути карток
            </label>
            <select
              id="modal-radius-select"
              value={prefs.radius}
              onChange={(e) => onUpdatePrefs({ radius: e.target.value as RadiusId })}
              className="tc-input !py-1.5 text-xs"
            >
              <option value="sharp">Чіткі</option>
              <option value="normal">Стандартні</option>
              <option value="soft">Округлі</option>
            </select>
          </div>
          <div className="flex flex-col justify-end">
            <label className="flex h-[34px] cursor-pointer items-center justify-between gap-2 rounded-lg border sd-border px-3 text-xs font-semibold">
              <span className="truncate">Компактний режим</span>
              <span className="sd-switch sd-switch-sm">
                <input
                  type="checkbox"
                  checked={prefs.compact}
                  onChange={(e) => onUpdatePrefs({ compact: e.target.checked })}
                />
                <span className="sd-slider" />
              </span>
            </label>
          </div>
        </div>

        {/* Flat ungrouped search + 50 themes grid */}
        <div className="space-y-3 border-t sd-border pt-4 pb-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs font-semibold">
              Усі теми ({filteredThemes.length} / {THEMES.length})
            </span>
            <div className="relative w-full sm:w-64">
              <Search
                className="sd-text-muted pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Пошук теми..."
                aria-label="Пошук теми"
                className="tc-input !py-1.5 !pl-8 text-xs"
              />
            </div>
          </div>

          {filteredThemes.length === 0 ? (
            <p className="sd-text-muted py-8 text-center text-xs">
              За запитом «{search}» тем не знайдено.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {filteredThemes.map((t) => {
                const active = t.id === prefs.theme;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ theme: t.id })}
                    aria-pressed={active}
                    className="group relative flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-transform hover:scale-[1.02]"
                    style={{
                      background: t.card,
                      color: t.text,
                      borderColor: active
                        ? t.accent
                        : `color-mix(in srgb, ${t.text} 18%, transparent)`,
                      boxShadow: active ? `0 0 0 2px ${t.accent}` : undefined,
                    }}
                  >
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded border"
                      style={{
                        background: t.accent,
                        borderColor: 'rgba(255,255,255,0.2)',
                      }}
                    >
                      {active && <Check className="h-3 w-3" style={{ color: t.bg }} />}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[11px] font-semibold">
                      {t.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="sd-surface-muted flex flex-wrap items-center justify-between gap-2 border-t sd-border px-5 py-3">
        <button
          type="button"
          onClick={onResetPrefs}
          className="tc-btn-ghost !py-1.5 text-xs"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Скинути налаштування</span>
        </button>
        <button type="button" onClick={onClose} className="tc-btn-primary !py-1.5 text-xs">
          Готово
        </button>
      </div>
    </dialog>
  );
}
