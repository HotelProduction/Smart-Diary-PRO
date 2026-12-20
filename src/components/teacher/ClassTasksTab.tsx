import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Pencil,
  Send,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import {
  DayKey,
  DAYS_OF_WEEK,
  DAY_FULL_NAMES,
  LessonTask,
  StudentRecord,
  TaskTargetMode,
  VariantTaskEntry,
  WeekSchedule,
  WeekTasksMap,
  WeekVariantTasksMap,
} from '../../types/diary';
import {
  cleanSub,
  formatWeekRange,
  getDateForWeekDay,
  getWeekKey,
} from '../../utils/diaryLogic';

interface ClassTasksTabProps {
  classNameLabel: string;
  students: StudentRecord[];
  schedule: WeekSchedule;
  classTasks: WeekTasksMap;
  classTaskVariants: WeekVariantTasksMap;
  individualTasksMap: Record<string, WeekTasksMap>;
  weekOffset: number;
  onChangeWeek: (delta: number) => void;
  onSaveTask: (params: {
    weekKey: string;
    day: DayKey;
    subject: string;
    classwork: string;
    homework: string;
  }) => Promise<void>;
  onDeleteTask: (params: {
    weekKey: string;
    day: DayKey;
    subject: string;
  }) => Promise<void>;
  onSaveVariantTask: (params: {
    weekKey: string;
    day: DayKey;
    subject: string;
    variant1: { classwork: string; homework: string };
    variant2: { classwork: string; homework: string };
  }) => Promise<void>;
  onDeleteVariantTask: (params: {
    weekKey: string;
    day: DayKey;
    subject: string;
  }) => Promise<void>;
  onSaveIndividualTask: (params: {
    studentLogin: string;
    weekKey: string;
    day: DayKey;
    subject: string;
    classwork: string;
    homework: string;
  }) => Promise<void>;
  onDeleteIndividualTask: (params: {
    studentLogin: string;
    weekKey: string;
    day: DayKey;
    subject: string;
  }) => Promise<void>;
}

export function ClassTasksTab({
  classNameLabel,
  students,
  schedule,
  classTasks,
  classTaskVariants,
  individualTasksMap,
  weekOffset,
  onChangeWeek,
  onSaveTask,
  onDeleteTask,
  onSaveVariantTask,
  onDeleteVariantTask,
  onSaveIndividualTask,
  onDeleteIndividualTask,
}: ClassTasksTabProps) {
  const weekKey = getWeekKey(weekOffset);
  const [targetMode, setTargetMode] = useState<TaskTargetMode>('all');
  const [day, setDay] = useState<DayKey>('Пн');
  const daySubjects = schedule[day] ?? [];
  const [subject, setSubject] = useState<string>(daySubjects[0] ?? '');
  const [targetStudentLogin, setTargetStudentLogin] = useState<string>(
    students[0]?.login ?? ''
  );

  // All-class / individual fields
  const [classwork, setClasswork] = useState('');
  const [homework, setHomework] = useState('');

  // Variant 1 / Variant 2 fields
  const [v1Classwork, setV1Classwork] = useState('');
  const [v1Homework, setV1Homework] = useState('');
  const [v2Classwork, setV2Classwork] = useState('');
  const [v2Homework, setV2Homework] = useState('');

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const effectiveSubject = daySubjects.includes(subject)
    ? subject
    : (daySubjects[0] ?? '');

  const oddStudents = useMemo(
    () => students.filter((_, i) => (i + 1) % 2 === 1),
    [students]
  );
  const evenStudents = useMemo(
    () => students.filter((_, i) => (i + 1) % 2 === 0),
    [students]
  );

  const existingForSelected = useMemo<LessonTask | null>(() => {
    if (!effectiveSubject || targetMode !== 'all') return null;
    return classTasks[weekKey]?.[day]?.[cleanSub(effectiveSubject)] ?? null;
  }, [classTasks, weekKey, day, effectiveSubject, targetMode]);

  const handleLoadClassTask = (d: DayKey, subj: string, task: LessonTask) => {
    setTargetMode('all');
    setDay(d);
    setSubject(subj);
    setClasswork(task.classwork ?? '');
    setHomework(task.homework ?? '');
    setError('');
  };

  const handleLoadVariantTask = (d: DayKey, subj: string, entry: VariantTaskEntry) => {
    setTargetMode('variants');
    setDay(d);
    setSubject(subj);
    setV1Classwork(entry.variant1?.classwork ?? '');
    setV1Homework(entry.variant1?.homework ?? '');
    setV2Classwork(entry.variant2?.classwork ?? '');
    setV2Homework(entry.variant2?.homework ?? '');
    setError('');
  };

  const handleLoadIndividualTask = (
    studentLogin: string,
    d: DayKey,
    subj: string,
    task: LessonTask
  ) => {
    setTargetMode('individual');
    setTargetStudentLogin(studentLogin);
    setDay(d);
    setSubject(subj);
    setClasswork(task.classwork ?? '');
    setHomework(task.homework ?? '');
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSubject) {
      setError('На вибраний день у розкладі класу немає уроків.');
      return;
    }

    if (targetMode === 'variants') {
      if (
        !v1Classwork.trim() &&
        !v1Homework.trim() &&
        !v2Classwork.trim() &&
        !v2Homework.trim()
      ) {
        setError('Заповніть завдання хоча б для одного варіанта.');
        return;
      }
      setError('');
      try {
        setSaving(true);
        await onSaveVariantTask({
          weekKey,
          day,
          subject: effectiveSubject,
          variant1: { classwork: v1Classwork.trim(), homework: v1Homework.trim() },
          variant2: { classwork: v2Classwork.trim(), homework: v2Homework.trim() },
        });
        setV1Classwork('');
        setV1Homework('');
        setV2Classwork('');
        setV2Homework('');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (targetMode === 'individual') {
      if (!targetStudentLogin) {
        setError('Оберіть учня для особистого завдання.');
        return;
      }
      if (!classwork.trim() && !homework.trim()) {
        setError('Введіть завдання на уроці та/або домашнє завдання.');
        return;
      }
      setError('');
      try {
        setSaving(true);
        await onSaveIndividualTask({
          studentLogin: targetStudentLogin,
          weekKey,
          day,
          subject: effectiveSubject,
          classwork: classwork.trim(),
          homework: homework.trim(),
        });
        setClasswork('');
        setHomework('');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!classwork.trim() && !homework.trim()) {
      setError('Введіть завдання на уроці та/або домашнє завдання.');
      return;
    }
    setError('');
    try {
      setSaving(true);
      await onSaveTask({
        weekKey,
        day,
        subject: effectiveSubject,
        classwork: classwork.trim(),
        homework: homework.trim(),
      });
      setClasswork('');
      setHomework('');
    } finally {
      setSaving(false);
    }
  };

  const weekClassEntries = useMemo(() => {
    const items: Array<{ day: DayKey; subject: string; task: LessonTask }> = [];
    const weekData = classTasks[weekKey];
    if (!weekData) return items;
    for (const d of DAYS_OF_WEEK) {
      const dayMap = weekData[d];
      if (!dayMap) continue;
      for (const [subKey, task] of Object.entries(dayMap)) {
        if (!task || (!task.classwork && !task.homework)) continue;
        items.push({ day: d, subject: subKey, task });
      }
    }
    return items;
  }, [classTasks, weekKey]);

  const weekVariantEntries = useMemo(() => {
    const items: Array<{ day: DayKey; subject: string; entry: VariantTaskEntry }> = [];
    const weekData = classTaskVariants?.[weekKey];
    if (!weekData) return items;
    for (const d of DAYS_OF_WEEK) {
      const dayMap = weekData[d];
      if (!dayMap) continue;
      for (const [subKey, entry] of Object.entries(dayMap)) {
        if (!entry) continue;
        items.push({ day: d, subject: subKey, entry });
      }
    }
    return items;
  }, [classTaskVariants, weekKey]);

  const weekIndividualEntries = useMemo(() => {
    const items: Array<{
      student: StudentRecord;
      day: DayKey;
      subject: string;
      task: LessonTask;
    }> = [];
    for (const st of students) {
      const weekData = individualTasksMap?.[st.login]?.[weekKey];
      if (!weekData) continue;
      for (const d of DAYS_OF_WEEK) {
        const dayMap = weekData[d];
        if (!dayMap) continue;
        for (const [subKey, task] of Object.entries(dayMap)) {
          if (!task || (!task.classwork && !task.homework)) continue;
          items.push({ student: st, day: d, subject: subKey, task });
        }
      }
    }
    return items;
  }, [individualTasksMap, students, weekKey]);

  const totalCount =
    weekClassEntries.length + weekVariantEntries.length + weekIndividualEntries.length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="tc-panel inline-flex items-center gap-1 !rounded-xl px-1.5 py-1">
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

        <span className="tc-badge">
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            Клас {classNameLabel} · {students.length} учн.
          </span>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="tc-panel overflow-hidden lg:col-span-6">
          <div className="tc-panel-header">
            <span>Нове завдання</span>
          </div>
          <form onSubmit={handleSubmit} className="space-y-3.5 p-5">
            {/* Target mode selector */}
            <div>
              <div className="sd-text-muted mb-1.5 text-xs font-medium">Кому призначити</div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setTargetMode('all');
                    setError('');
                  }}
                  className={
                    targetMode === 'all'
                      ? 'tc-btn-primary !px-3 !py-1.5 text-xs'
                      : 'tc-btn-ghost !px-3 !py-1.5 text-xs'
                  }
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Весь клас</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTargetMode('variants');
                    setError('');
                  }}
                  className={
                    targetMode === 'variants'
                      ? 'tc-btn-primary !px-3 !py-1.5 text-xs'
                      : 'tc-btn-ghost !px-3 !py-1.5 text-xs'
                  }
                >
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>По варіантах</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTargetMode('individual');
                    setError('');
                  }}
                  className={
                    targetMode === 'individual'
                      ? 'tc-btn-primary !px-3 !py-1.5 text-xs'
                      : 'tc-btn-ghost !px-3 !py-1.5 text-xs'
                  }
                >
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Окремий учень</span>
                </button>
              </div>
            </div>

            {targetMode === 'variants' && students.length > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="sd-surface-muted rounded-lg border sd-border p-2.5 text-[11px]">
                  <div className="font-bold">В1 — непарні № ({oddStudents.length})</div>
                  <div className="sd-text-muted mt-0.5 line-clamp-2">
                    {oddStudents.map((s) => s.fullName).join(', ')}
                  </div>
                </div>
                <div className="sd-surface-muted rounded-lg border sd-border p-2.5 text-[11px]">
                  <div className="font-bold">В2 — парні № ({evenStudents.length})</div>
                  <div className="sd-text-muted mt-0.5 line-clamp-2">
                    {evenStudents.map((s) => s.fullName).join(', ') || '—'}
                  </div>
                </div>
              </div>
            )}

            {targetMode === 'individual' && (
              <div>
                <label htmlFor="task-target-student" className="sd-text-muted mb-1 block text-xs font-medium">
                  Оберіть учня
                </label>
                <select
                  id="task-target-student"
                  value={targetStudentLogin}
                  onChange={(e) => setTargetStudentLogin(e.target.value)}
                  className="tc-input"
                >
                  {students.length === 0 ? (
                    <option value="">У класі ще немає учнів</option>
                  ) : (
                    students.map((st, idx) => (
                      <option key={st.login} value={st.login}>
                        {idx + 1}. {st.fullName} ({st.login})
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="class-task-day" className="sd-text-muted mb-1 block text-xs font-medium">
                  День тижня
                </label>
                <select
                  id="class-task-day"
                  value={day}
                  onChange={(e) => {
                    setDay(e.target.value as DayKey);
                    setError('');
                  }}
                  className="tc-input"
                >
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d} value={d}>
                      {DAY_FULL_NAMES[d]} ({getDateForWeekDay(weekKey, d)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="class-task-subject" className="sd-text-muted mb-1 block text-xs font-medium">
                  Предмет
                </label>
                <select
                  id="class-task-subject"
                  value={effectiveSubject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setError('');
                  }}
                  disabled={daySubjects.length === 0}
                  className="tc-input"
                >
                  {daySubjects.length === 0 ? (
                    <option value="">Немає уроків</option>
                  ) : (
                    daySubjects.map((s, idx) => (
                      <option key={`${s}-${idx}`} value={s}>
                        {idx + 1}. {s}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {existingForSelected && (
              <div
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: 'color-mix(in srgb, var(--accent) 45%, transparent)',
                  background: 'color-mix(in srgb, var(--accent) 8%, transparent)',
                }}
              >
                <span>Для цього уроку вже є загальне завдання.</span>
                <button
                  type="button"
                  onClick={() => handleLoadClassTask(day, effectiveSubject, existingForSelected)}
                  className="sd-text-accent font-semibold underline"
                >
                  Підставити
                </button>
              </div>
            )}

            {targetMode === 'variants' ? (
              <div className="space-y-3">
                <div className="sd-surface-muted space-y-2 rounded-lg border sd-border p-3">
                  <div className="text-xs font-bold">Варіант 1 (непарні № у списку)</div>
                  <textarea
                    rows={2}
                    value={v1Classwork}
                    onChange={(e) => setV1Classwork(e.target.value)}
                    placeholder="На уроці (В1)…"
                    className="tc-input text-xs"
                  />
                  <textarea
                    rows={2}
                    value={v1Homework}
                    onChange={(e) => setV1Homework(e.target.value)}
                    placeholder="Домашнє завдання (В1)…"
                    className="tc-input text-xs"
                  />
                </div>
                <div className="sd-surface-muted space-y-2 rounded-lg border sd-border p-3">
                  <div className="text-xs font-bold">Варіант 2 (парні № у списку)</div>
                  <textarea
                    rows={2}
                    value={v2Classwork}
                    onChange={(e) => setV2Classwork(e.target.value)}
                    placeholder="На уроці (В2)…"
                    className="tc-input text-xs"
                  />
                  <textarea
                    rows={2}
                    value={v2Homework}
                    onChange={(e) => setV2Homework(e.target.value)}
                    placeholder="Домашнє завдання (В2)…"
                    className="tc-input text-xs"
                  />
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="class-task-classwork" className="sd-text-muted mb-1 block text-xs font-medium">
                    Завдання на уроці
                  </label>
                  <textarea
                    id="class-task-classwork"
                    rows={3}
                    value={classwork}
                    onChange={(e) => {
                      setClasswork(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Що виконували на уроці…"
                    className="tc-input"
                  />
                </div>

                <div>
                  <label htmlFor="class-task-homework" className="sd-text-muted mb-1 block text-xs font-medium">
                    Домашнє завдання
                  </label>
                  <textarea
                    id="class-task-homework"
                    rows={3}
                    value={homework}
                    onChange={(e) => {
                      setHomework(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Що задати додому…"
                    className="tc-input"
                  />
                </div>
              </>
            )}

            {error && <p role="alert" className="sd-text-danger text-xs font-medium">{error}</p>}

            <button type="submit" disabled={saving} className="tc-btn-primary w-full">
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>
                {saving
                  ? 'Публікація...'
                  : targetMode === 'variants'
                    ? 'Опублікувати по варіантах'
                    : targetMode === 'individual'
                      ? 'Опублікувати для учня'
                      : 'Опублікувати для всього класу'}
              </span>
            </button>
          </form>
        </section>

        <section className="tc-panel overflow-hidden lg:col-span-6">
          <div className="tc-panel-header">
            <span>Завдання на тиждень</span>
            <span className="tc-badge font-mono tabular-nums">{totalCount}</span>
          </div>
          {totalCount === 0 ? (
            <p className="sd-text-muted p-10 text-center text-sm">
              На цей тиждень для класу {classNameLabel} завдань ще не додано.
            </p>
          ) : (
            <div>
              {/* Variant tasks */}
              {weekVariantEntries.map(({ day: d, subject: subj, entry }) => (
                <div key={`var-${d}-${subj}`} className="sd-row p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="sd-text-muted flex flex-wrap items-center gap-1.5 text-xs">
                        <span>
                          {DAY_FULL_NAMES[d]} · {getDateForWeekDay(weekKey, d)}
                        </span>
                        <span className="tc-badge text-[10px]">По варіантах (В1 / В2)</span>
                      </div>
                      <h3 className="mt-0.5 text-sm font-bold">{subj}</h3>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => handleLoadVariantTask(d, subj, entry)}
                        aria-label={`Редагувати варіанти ${subj} (${d})`}
                        className="sd-icon-btn"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteVariantTask({ weekKey, day: d, subject: subj })}
                        aria-label={`Видалити варіанти ${subj} (${d})`}
                        className="sd-icon-btn"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                    <div className="sd-surface-muted rounded-lg border sd-border p-2.5">
                      <div className="font-bold">В1 (непарні №)</div>
                      {entry.variant1?.homework && (
                        <p className="mt-1 whitespace-pre-wrap">{entry.variant1.homework}</p>
                      )}
                      {entry.variant1?.classwork && (
                        <p className="sd-text-muted mt-1 whitespace-pre-wrap">
                          Урок: {entry.variant1.classwork}
                        </p>
                      )}
                    </div>
                    <div className="sd-surface-muted rounded-lg border sd-border p-2.5">
                      <div className="font-bold">В2 (парні №)</div>
                      {entry.variant2?.homework && (
                        <p className="mt-1 whitespace-pre-wrap">{entry.variant2.homework}</p>
                      )}
                      {entry.variant2?.classwork && (
                        <p className="sd-text-muted mt-1 whitespace-pre-wrap">
                          Урок: {entry.variant2.classwork}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {/* Individual tasks */}
              {weekIndividualEntries.map(({ student: st, day: d, subject: subj, task }) => (
                <div key={`ind-${st.login}-${d}-${subj}`} className="sd-row p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="sd-text-muted flex flex-wrap items-center gap-1.5 text-xs">
                        <span>
                          {DAY_FULL_NAMES[d]} · {getDateForWeekDay(weekKey, d)}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            background: 'color-mix(in srgb, var(--warning) 16%, transparent)',
                            color: 'var(--warning)',
                          }}
                        >
                          Особисте: {st.fullName}
                        </span>
                      </div>
                      <h3 className="mt-0.5 text-sm font-bold">{subj}</h3>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => handleLoadIndividualTask(st.login, d, subj, task)}
                        aria-label={`Редагувати особисте завдання ${st.fullName}`}
                        className="sd-icon-btn"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onDeleteIndividualTask({
                            studentLogin: st.login,
                            weekKey,
                            day: d,
                            subject: subj,
                          })
                        }
                        aria-label={`Видалити особисте завдання ${st.fullName}`}
                        className="sd-icon-btn"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 space-y-1.5 text-sm">
                    {task.classwork && (
                      <div>
                        <span className="sd-text-muted text-xs font-semibold">На уроці:</span>
                        <p className="whitespace-pre-wrap">{task.classwork}</p>
                      </div>
                    )}
                    {task.homework && (
                      <div>
                        <span className="sd-text-muted text-xs font-semibold">Домашнє завдання:</span>
                        <p className="whitespace-pre-wrap font-medium">{task.homework}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Class-wide tasks */}
              {weekClassEntries.map(({ day: d, subject: subj, task }) => (
                <div key={`${d}-${subj}`} className="sd-row p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="sd-text-muted text-xs">
                        {DAY_FULL_NAMES[d]} · {getDateForWeekDay(weekKey, d)}
                      </div>
                      <h3 className="mt-0.5 text-sm font-bold">{subj}</h3>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => handleLoadClassTask(d, subj, task)}
                        aria-label={`Редагувати завдання ${subj} (${d})`}
                        className="sd-icon-btn"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTask({ weekKey, day: d, subject: subj })}
                        aria-label={`Видалити завдання ${subj} (${d})`}
                        className="sd-icon-btn"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2.5 space-y-2 text-sm">
                    {task.classwork && (
                      <div>
                        <span className="sd-text-muted text-xs font-semibold">На уроці:</span>
                        <p className="whitespace-pre-wrap">{task.classwork}</p>
                      </div>
                    )}
                    {task.homework && (
                      <div>
                        <span className="sd-text-muted text-xs font-semibold">Домашнє завдання:</span>
                        <p className="whitespace-pre-wrap font-medium">{task.homework}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
