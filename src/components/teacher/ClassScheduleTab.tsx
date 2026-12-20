import React, { useEffect, useState } from 'react';
import { ArrowUp, ArrowDown, Plus, Trash2, Save, RotateCcw, Copy } from 'lucide-react';
import {
  DayKey,
  DAYS_OF_WEEK,
  DAY_FULL_NAMES,
  SchoolClass,
  WeekSchedule,
} from '../../types/diary';
import {
  cloneSchedule,
  DEFAULT_SCHEDULE,
  DEFAULT_SUBJECTS,
  updateScheduleDay,
} from '../../utils/diaryLogic';

interface ClassScheduleTabProps {
  currentClass: SchoolClass;
  otherClasses: SchoolClass[];
  otherSchedules: Record<string, WeekSchedule>;
  schedule: WeekSchedule;
  onSaveSchedule: (next: WeekSchedule) => Promise<void>;
}

export function ClassScheduleTab({
  currentClass,
  otherClasses,
  otherSchedules,
  schedule,
  onSaveSchedule,
}: ClassScheduleTabProps) {
  const [draft, setDraft] = useState<WeekSchedule>(() => cloneSchedule(schedule));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newLessonText, setNewLessonText] = useState<Record<DayKey, string>>({
    Пн: '',
    Вт: '',
    Ср: '',
    Чт: '',
    Пт: '',
  });
  const [copySourceId, setCopySourceId] = useState<string>(otherClasses[0]?.id ?? '');

  useEffect(() => {
    if (!dirty) {
      setDraft(cloneSchedule(schedule));
    }
  }, [schedule, currentClass.id, dirty]);

  const applyDayAction = (
    day: DayKey,
    action: Parameters<typeof updateScheduleDay>[2]
  ) => {
    setDraft((prev) => updateScheduleDay(prev, day, action));
    setDirty(true);
  };

  const handleAddLesson = (day: DayKey) => {
    const subj = (newLessonText[day] ?? '').trim();
    if (!subj) return;
    applyDayAction(day, { type: 'add', subject: subj });
    setNewLessonText((prev) => ({ ...prev, [day]: '' }));
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await onSaveSchedule(draft);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="tc-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold">Розклад класу {currentClass.name}</h2>
          <p className="sd-text-muted mt-0.5 text-xs">
            Зміни одразу оновляться в щоденниках усіх учнів цього класу.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {otherClasses.length > 0 && (
            <div className="flex items-center gap-1.5">
              <select
                value={copySourceId}
                onChange={(e) => setCopySourceId(e.target.value)}
                aria-label="Обрати клас для копіювання"
                className="tc-input !w-auto !py-1.5 text-xs"
              >
                {otherClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    З {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!copySourceId) return;
                  setDraft(cloneSchedule(otherSchedules[copySourceId] ?? DEFAULT_SCHEDULE));
                  setDirty(true);
                }}
                className="tc-btn-ghost !px-3 !py-1.5 text-xs"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Копіювати</span>
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setDraft(cloneSchedule(DEFAULT_SCHEDULE));
              setDirty(true);
            }}
            className="tc-btn-ghost !px-3 !py-1.5 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Типовий</span>
          </button>
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={handleSave}
            className="tc-btn-primary !px-3.5 !py-1.5 text-xs"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{saving ? 'Збереження...' : dirty ? 'Зберегти розклад' : 'Збережено'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {DAYS_OF_WEEK.map((day) => {
          const lessons = draft[day] ?? [];
          return (
            <section key={day} className="tc-panel flex flex-col overflow-hidden">
              <div className="tc-panel-header">
                <span>{DAY_FULL_NAMES[day]}</span>
                <span className="tc-badge font-mono tabular-nums">{lessons.length} ур.</span>
              </div>

              <div className="flex-1">
                {lessons.length === 0 ? (
                  <p className="sd-text-muted p-6 text-center text-xs">
                    Немає уроків у цей день
                  </p>
                ) : (
                  lessons.map((subj, idx) => (
                    <div
                      key={`${day}-${idx}-${subj}`}
                      className="sd-row flex items-center gap-2 px-4 py-2.5"
                    >
                      <span className="sd-text-muted w-5 shrink-0 font-mono text-xs tabular-nums">
                        {idx + 1}.
                      </span>
                      <span className="flex-1 truncate text-sm font-medium">{subj}</span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => applyDayAction(day, { type: 'moveUp', index: idx })}
                          aria-label={`Підняти ${subj} вище`}
                          className="sd-icon-btn !p-1"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === lessons.length - 1}
                          onClick={() => applyDayAction(day, { type: 'moveDown', index: idx })}
                          aria-label={`Опустити ${subj} нижче`}
                          className="sd-icon-btn !p-1"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => applyDayAction(day, { type: 'remove', index: idx })}
                          aria-label={`Видалити ${subj}`}
                          className="sd-icon-btn !p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="sd-surface-muted border-t sd-border p-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddLesson(day);
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    list={`subjects-list-${day}`}
                    value={newLessonText[day]}
                    onChange={(e) =>
                      setNewLessonText((prev) => ({ ...prev, [day]: e.target.value }))
                    }
                    placeholder="Назва предмета..."
                    aria-label={`Додати урок у ${DAY_FULL_NAMES[day]}`}
                    className="tc-input flex-1 !py-1.5 text-sm"
                  />
                  <datalist id={`subjects-list-${day}`}>
                    {DEFAULT_SUBJECTS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                  <button
                    type="submit"
                    aria-label={`Додати урок до ${DAY_FULL_NAMES[day]}`}
                    className="tc-btn-primary !px-3 !py-1.5"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </section>
          );
        })}
      </div>

      {dirty && (
        <div
          className="tc-panel sticky bottom-4 flex flex-wrap items-center justify-between gap-3 px-5 py-3 shadow-xl"
          style={{ borderColor: 'var(--accent)' }}
        >
          <span className="text-sm font-medium">
            Є незбережені зміни в розкладі класу <b>{currentClass.name}</b>.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setDraft(cloneSchedule(schedule));
                setDirty(false);
              }}
              className="tc-btn-ghost !py-1.5 text-xs"
            >
              Скасувати
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="tc-btn-primary !py-1.5 text-xs"
            >
              {saving ? 'Збереження...' : 'Зберегти розклад'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
