import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Plus, Trash2, X } from 'lucide-react';
import {
  DayKey,
  DAYS_OF_WEEK,
  DAY_FULL_NAMES,
  GradeHistoryEntry,
  ScheduleGradesMap,
  StudentRecord,
  WeekSchedule,
} from '../../types/diary';
import {
  cleanSub,
  formatWeekRange,
  getAllSubjectsFromSchedule,
  getDateForWeekDay,
  getGradeColorClasses,
  getWeekKey,
  parseGradesList,
  validateGrade,
} from '../../utils/diaryLogic';
import { downloadCsv } from '../../utils/csv';
import { ToastTone } from '../ToastStack';

const COMMENT_PRESETS = ['Відповідь', 'Самостійна', 'Контрольна', 'ДЗ', 'Проєкт'] as const;

interface ClassJournalTabProps {
  classNameLabel: string;
  students: StudentRecord[];
  schedule: WeekSchedule;
  scheduleByWeek: ScheduleGradesMap;
  history: Record<string, Record<string, GradeHistoryEntry>>;
  weekOffset: number;
  onChangeWeek: (delta: number) => void;
  onAddGrade: (params: {
    studentLogin: string;
    weekKey: string;
    day: DayKey;
    subject: string;
    grade: number;
    comment?: string;
  }) => Promise<void>;
  onRemoveCellGrade: (params: {
    studentLogin: string;
    weekKey: string;
    day: DayKey;
    subject: string;
    gradeIndex: number;
    gradeValue: number;
  }) => Promise<void>;
  onOpenStudent: (login: string) => void;
  onNotify: (text: string, tone?: ToastTone) => void;
}

interface ActiveCell {
  student: StudentRecord;
  day: DayKey;
  subject: string;
}

export function ClassJournalTab({
  classNameLabel,
  students,
  schedule,
  scheduleByWeek,
  history,
  weekOffset,
  onChangeWeek,
  onAddGrade,
  onRemoveCellGrade,
  onOpenStudent,
  onNotify,
}: ClassJournalTabProps) {
  const weekKey = getWeekKey(weekOffset);
  const subjects = useMemo(() => getAllSubjectsFromSchedule(schedule), [schedule]);
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [gradeInput, setGradeInput] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const columns = useMemo(() => {
    const cols: Array<{ key: string; day: DayKey; subject: string; dateShort: string }> = [];
    for (const day of DAYS_OF_WEEK) {
      const dateShort = getDateForWeekDay(weekKey, day);
      const seenInDay = new Set<string>();
      for (const subj of schedule[day] ?? []) {
        const subKey = cleanSub(subj);
        if (seenInDay.has(subKey)) continue;
        seenInDay.add(subKey);
        if (selectedSubject !== 'ALL' && subKey !== cleanSub(selectedSubject)) continue;
        cols.push({ key: `${day}-${subKey}`, day, subject: subj, dateShort });
      }
    }
    return cols;
  }, [schedule, selectedSubject, weekKey]);

  const columnAverages = useMemo(() => {
    return columns.map((col) => {
      const vals: number[] = [];
      for (const st of students) {
        const raw = scheduleByWeek[st.login]?.[weekKey]?.[col.day]?.[cleanSub(col.subject)];
        vals.push(...parseGradesList(raw));
      }
      return vals.length > 0
        ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)
        : '—';
    });
  }, [columns, students, scheduleByWeek, weekKey]);

  const activeCellGrades = useMemo(() => {
    if (!activeCell) return [];
    const raw =
      scheduleByWeek[activeCell.student.login]?.[weekKey]?.[activeCell.day]?.[
        cleanSub(activeCell.subject)
      ];
    return parseGradesList(raw);
  }, [activeCell, scheduleByWeek, weekKey]);

  const handleSaveGrade = async (valueOverride?: number) => {
    if (!activeCell) return;
    const rawVal = valueOverride !== undefined ? valueOverride : gradeInput;
    const check = validateGrade(rawVal);
    if (!check.valid || check.value === undefined) {
      setError(check.error ?? 'Некоректна оцінка.');
      return;
    }
    setError('');
    try {
      setSaving(true);
      await onAddGrade({
        studentLogin: activeCell.student.login,
        weekKey,
        day: activeCell.day,
        subject: activeCell.subject,
        grade: check.value,
        comment: comment.trim() || undefined,
      });
      setGradeInput('');
      setComment('');
    } finally {
      setSaving(false);
    }
  };

  const handleExportJournalCsv = () => {
    const headers = [
      'Учень',
      ...columns.map((c) => `${c.day} ${c.dateShort} ${c.subject}`),
      'Середній бал',
    ];
    const rows = students.map((student) => {
      const studentHist = Object.values(history[student.login] ?? {});
      const relevantHist =
        selectedSubject === 'ALL'
          ? studentHist
          : studentHist.filter((h) => cleanSub(h.subject) === cleanSub(selectedSubject));
      const validNums = relevantHist
        .map((h) => Number(h.grade))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 12);
      const avgStr =
        validNums.length > 0
          ? (validNums.reduce((a, b) => a + b, 0) / validNums.length).toFixed(1)
          : '—';

      return [
        student.fullName,
        ...columns.map((col) => {
          const raw = scheduleByWeek[student.login]?.[weekKey]?.[col.day]?.[cleanSub(col.subject)];
          return parseGradesList(raw).join(', ');
        }),
        avgStr,
      ];
    });
    downloadCsv(`zhurnal-${classNameLabel}-${weekKey}.csv`, headers, rows);
    onNotify(`Журнал класу ${classNameLabel} експортовано (CSV).`, 'success');
  };

  if (students.length === 0) {
    return (
      <div className="tc-panel p-10 text-center text-sm sd-text-muted">
        У цьому класі ще немає учнів. Додайте учнів на вкладці «Учні», щоб вести журнал оцінок.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="tc-panel inline-flex items-center gap-1 self-start px-1.5 py-1 sm:self-auto">
          <button
            type="button"
            onClick={() => onChangeWeek(-1)}
            aria-label="Попередній тиждень"
            className="sd-icon-btn"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-44 text-center text-sm font-semibold">
            {formatWeekRange(weekKey, weekOffset)}
          </span>
          <button
            type="button"
            onClick={() => onChangeWeek(1)}
            aria-label="Наступний тиждень"
            className="sd-icon-btn"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            aria-label="Фільтр за предметом"
            className="tc-input !w-auto text-sm"
          >
            <option value="ALL">Усі уроки тижня ({columns.length})</option>
            {subjects.map((subj) => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportJournalCsv}
            className="tc-btn-ghost !py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      <p className="sd-text-muted text-xs">
        Натисніть на клітинку, щоб швидко поставити або видалити оцінку. Натисніть на імʼя учня,
        щоб відкрити його повний профіль.
      </p>

      {columns.length === 0 ? (
        <div className="tc-panel p-8 text-center text-sm sd-text-muted">
          Обраного предмета немає в розкладі цього класу.
        </div>
      ) : (
        <div className="tc-panel overflow-x-auto journal-scroll">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="sd-surface-muted sd-row">
                <th className="sd-sticky-col-head min-w-48 px-4 py-3 text-[11px] font-semibold uppercase tracking-wider sd-text-muted">
                  Учень ({students.length})
                </th>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className="min-w-28 border-r sd-border px-2.5 py-2.5 text-center align-bottom font-normal last:border-r-0"
                  >
                    <div className="sd-text-muted font-mono text-[11px] tabular-nums">
                      {col.day} · {col.dateShort}
                    </div>
                    <div className="mt-0.5 max-w-28 truncate text-xs font-semibold" title={col.subject}>
                      {col.subject}
                    </div>
                  </th>
                ))}
                <th className="min-w-20 border-l sd-border px-3 py-3 text-center text-[11px] font-semibold uppercase tracking-wider sd-text-muted">
                  Сер.
                </th>
              </tr>
            </thead>
            <tbody>
              {students.map((student, rowIdx) => {
                const studentHist = Object.values(history[student.login] ?? {});
                const relevantHist =
                  selectedSubject === 'ALL'
                    ? studentHist
                    : studentHist.filter(
                        (h) => cleanSub(h.subject) === cleanSub(selectedSubject)
                      );
                const validNums = relevantHist
                  .map((h) => Number(h.grade))
                  .filter((n) => Number.isFinite(n) && n >= 1 && n <= 12);
                const avgNum =
                  validNums.length > 0
                    ? validNums.reduce((a, b) => a + b, 0) / validNums.length
                    : null;

                return (
                  <tr key={student.login} className="sd-row sd-row-hover">
                    <td className="sd-sticky-col px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenStudent(student.login)}
                        className="flex w-full items-center gap-2 text-left hover:underline"
                      >
                        <span className="sd-text-muted w-5 font-mono text-xs tabular-nums">
                          {rowIdx + 1}.
                        </span>
                        <span className="truncate font-semibold">{student.fullName}</span>
                      </button>
                    </td>
                    {columns.map((col) => {
                      const raw =
                        scheduleByWeek[student.login]?.[weekKey]?.[col.day]?.[
                          cleanSub(col.subject)
                        ];
                      const grades = parseGradesList(raw);
                      const isActive =
                        activeCell?.student.login === student.login &&
                        activeCell?.day === col.day &&
                        cleanSub(activeCell?.subject) === cleanSub(col.subject);

                      return (
                        <td key={col.key} className="border-r sd-border p-1 text-center last:border-r-0">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveCell({ student, day: col.day, subject: col.subject });
                              setGradeInput('');
                              setComment('');
                              setError('');
                            }}
                            aria-label={`Оцінки для ${student.fullName}, ${col.subject}, ${col.day}`}
                            className="flex min-h-9 w-full flex-wrap items-center justify-center gap-1 rounded-md px-1.5 py-1 transition-colors"
                            style={
                              isActive
                                ? {
                                    outline: '2px solid var(--accent)',
                                    background: 'color-mix(in srgb, var(--accent) 14%, transparent)',
                                  }
                                : undefined
                            }
                          >
                            {grades.length === 0 ? (
                              <span className="sd-text-muted text-xs opacity-45">+</span>
                            ) : (
                              grades.map((g, gi) => (
                                <span
                                  key={`${g}-${gi}`}
                                  className={`inline-flex h-6 min-w-6 items-center justify-center rounded px-1 font-mono text-xs font-bold tabular-nums ${getGradeColorClasses(
                                    g
                                  )}`}
                                >
                                  {g}
                                </span>
                              ))
                            )}
                          </button>
                        </td>
                      );
                    })}
                    <td
                      className="border-l sd-border px-3 py-2.5 text-center font-mono text-sm font-bold tabular-nums"
                      style={{
                        color:
                          avgNum !== null && avgNum < 7 ? 'var(--warning)' : 'var(--accent)',
                      }}
                    >
                      {avgNum !== null ? avgNum.toFixed(1) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="sd-surface-muted border-t sd-border text-xs font-semibold">
                <td className="sd-sticky-col px-4 py-2.5 sd-text-muted">Середній по уроку</td>
                {columnAverages.map((avg, idx) => (
                  <td
                    key={`avg-${columns[idx].key}`}
                    className="border-r sd-border px-2 py-2.5 text-center font-mono tabular-nums last:border-r-0"
                  >
                    {avg}
                  </td>
                ))}
                <td className="border-l sd-border px-3 py-2.5 text-center sd-text-muted">—</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {activeCell && (
        <div
          role="dialog"
          aria-label="Редагування оцінок у клітинці"
          className="tc-panel fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 p-4 shadow-2xl"
          style={{ borderColor: 'var(--accent)' }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold">{activeCell.student.fullName}</h3>
              <p className="sd-text-muted text-xs">
                {activeCell.subject} · {DAY_FULL_NAMES[activeCell.day]} ·{' '}
                {getDateForWeekDay(weekKey, activeCell.day)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveCell(null)}
              aria-label="Закрити редактор клітинки"
              className="sd-icon-btn"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {activeCellGrades.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="sd-text-muted text-xs">Поставлені:</span>
              {activeCellGrades.map((g, idx) => (
                <button
                  key={`${g}-${idx}`}
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    onRemoveCellGrade({
                      studentLogin: activeCell.student.login,
                      weekKey,
                      day: activeCell.day,
                      subject: activeCell.subject,
                      gradeIndex: idx,
                      gradeValue: g,
                    })
                  }
                  title="Натисніть, щоб видалити оцінку"
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${getGradeColorClasses(
                    g
                  )}`}
                >
                  <span>{g}</span>
                  <Trash2 className="h-3 w-3 opacity-80" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          <div className="mt-3">
            <div className="sd-text-muted mb-1.5 text-xs">Додати бал:</div>
            <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveGrade(n)}
                  className={`h-9 rounded-md font-mono text-xs font-bold tabular-nums transition-transform hover:scale-105 ${getGradeColorClasses(
                    n
                  )}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {COMMENT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setComment(preset)}
                className={`tc-badge cursor-pointer hover:opacity-80 ${
                  comment === preset ? 'sd-text-accent' : ''
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Коментар (необовʼязково)"
              aria-label="Коментар до оцінки"
              className="tc-input flex-1 !py-1.5 text-xs"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                min={1}
                max={12}
                step={1}
                value={gradeInput}
                onChange={(e) => setGradeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveGrade();
                }}
                placeholder="1–12"
                aria-label="Ввести бал"
                className="tc-input !w-16 !py-1.5 text-center font-mono text-xs tabular-nums"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveGrade()}
                className="tc-btn-primary !px-3 !py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Додати</span>
              </button>
            </div>
          </div>
          {error && <p role="alert" className="sd-text-danger mt-2 text-xs">{error}</p>}
        </div>
      )}
    </div>
  );
}
