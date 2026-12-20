import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import {
  DayKey,
  DAYS_OF_WEEK,
  DAY_FULL_NAMES,
  GradeHistoryEntry,
  SchoolClass,
  StudentRecord,
  WeekSchedule,
} from '../../types/diary';
import {
  calculateSemesterProgress,
  calculateStudentStats,
  cleanSub,
  formatWeekRange,
  getAllSubjectsFromSchedule,
  getGradeColorClasses,
  getGradeLevel,
  getGradeLevelLabel,
  getWeekKey,
  validateGrade,
} from '../../utils/diaryLogic';
import { downloadCsv } from '../../utils/csv';
import { ToastTone } from '../ToastStack';

const COMMENT_PRESETS = ['Відповідь', 'Самостійна', 'Контрольна', 'ДЗ', 'Проєкт'] as const;

interface TeacherStudentProfileProps {
  student: StudentRecord;
  currentClass: SchoolClass | null;
  allClasses: SchoolClass[];
  schedule: WeekSchedule;
  historyMap: Record<string, GradeHistoryEntry>;
  semesterMap: Record<string, number>;
  onBack: () => void;
  onAddGrade: (params: {
    studentLogin: string;
    weekKey: string;
    day: DayKey;
    subject: string;
    grade: number;
    comment?: string;
  }) => Promise<void>;
  onDeleteHistoryEntry: (key: string, entry: GradeHistoryEntry) => Promise<void>;
  onSaveSemester: (subject: string, grade: number | null) => Promise<void>;
  onTransferStudent: (classId: string | null) => Promise<void>;
  onClearAllGrades: () => void;
  onRemoveStudent: () => void;
  onNotify: (text: string, tone?: ToastTone) => void;
}

export function TeacherStudentProfile({
  student,
  currentClass,
  allClasses,
  schedule,
  historyMap,
  semesterMap,
  onBack,
  onAddGrade,
  onDeleteHistoryEntry,
  onSaveSemester,
  onTransferStudent,
  onClearAllGrades,
  onRemoveStudent,
  onNotify,
}: TeacherStudentProfileProps) {
  const [weekOffset, setWeekOffset] = useState(0);
  const [day, setDay] = useState<DayKey>('Пн');
  const daySubjects = schedule[day] ?? [];
  const [subject, setSubject] = useState<string>(daySubjects[0] ?? '');
  const [gradeInput, setGradeInput] = useState('');
  const [comment, setComment] = useState('');
  const [gradeError, setGradeError] = useState('');
  const [savingGrade, setSavingGrade] = useState(false);

  const [editingSemSub, setEditingSemSub] = useState<string | null>(null);
  const [editingSemVal, setEditingSemVal] = useState('');
  const [semError, setSemError] = useState('');

  const allSubjects = useMemo(() => getAllSubjectsFromSchedule(schedule), [schedule]);
  const stats = useMemo(() => calculateStudentStats(historyMap), [historyMap]);
  const semProgress = useMemo(
    () => calculateSemesterProgress(semesterMap, allSubjects),
    [semesterMap, allSubjects]
  );

  const gradeDistribution = useMemo(() => {
    const counts = { high: 0, sufficient: 0, average: 0, initial: 0 };
    for (const entry of Object.values(historyMap ?? {})) {
      const g = Number(entry.grade);
      if (Number.isFinite(g) && g >= 1 && g <= 12) {
        counts[getGradeLevel(g)] += 1;
      }
    }
    return counts;
  }, [historyMap]);

  const effectiveSubject = daySubjects.includes(subject)
    ? subject
    : (daySubjects[0] ?? '');

  const historyList = useMemo(() => {
    return Object.entries(historyMap ?? {})
      .map(([id, entry]) => ({ id, entry }))
      .reverse();
  }, [historyMap]);

  const handleCopyLogin = async () => {
    try {
      await navigator.clipboard.writeText(student.login);
      onNotify(`Логін «${student.login}» скопійовано.`, 'success');
    } catch {
      onNotify('Не вдалося скопіювати логін.', 'error');
    }
  };

  const handleExportStudentReport = () => {
    const rows = historyList.map(({ entry }) => [
      entry.date,
      cleanSub(entry.subject),
      entry.grade,
      getGradeLevelLabel(Number(entry.grade)),
      entry.comment ?? '',
    ]);
    downloadCsv(
      `zvit-${student.login}.csv`,
      ['Дата', 'Предмет', 'Оцінка', 'Рівень', 'Коментар'],
      rows
    );
    onNotify('Звіт учня експортовано (CSV).', 'success');
  };

  const handleGradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSubject) {
      setGradeError('На вибраний день у розкладі класу немає уроків.');
      return;
    }
    const check = validateGrade(gradeInput);
    if (!check.valid || check.value === undefined) {
      setGradeError(check.error ?? 'Некоректна оцінка.');
      return;
    }
    setGradeError('');
    try {
      setSavingGrade(true);
      await onAddGrade({
        studentLogin: student.login,
        weekKey: getWeekKey(weekOffset),
        day,
        subject: effectiveSubject,
        grade: check.value,
        comment: comment.trim() || undefined,
      });
      setGradeInput('');
      setComment('');
    } finally {
      setSavingGrade(false);
    }
  };

  const handleSaveSemRow = async (sub: string) => {
    if (editingSemVal.trim() === '') {
      await onSaveSemester(sub, null);
      setEditingSemSub(null);
      setSemError('');
      return;
    }
    const check = validateGrade(editingSemVal);
    if (!check.valid || check.value === undefined) {
      setSemError(check.error ?? 'Оцінка має бути 1–12.');
      return;
    }
    await onSaveSemester(sub, check.value);
    setEditingSemSub(null);
    setSemError('');
  };

  return (
    <div className="space-y-5">
      {/* Header matching r2-student-profile-dark */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="sd-text-accent mb-2 inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {currentClass ? `Назад до класу ${currentClass.name}` : 'Назад до усіх класів'}
            </span>
          </button>
          <h1 className="text-2xl font-bold tracking-tight">{student.fullName}</h1>
          <div className="sd-text-muted mt-0.5 flex flex-wrap items-center gap-2 text-xs">
            <span>
              Логін: <span className="font-mono">{student.login}</span>
            </span>
            <button
              type="button"
              onClick={handleCopyLogin}
              aria-label="Скопіювати логін"
              className="sd-icon-btn !p-1"
              title="Скопіювати логін"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <span aria-hidden="true">·</span>
            <span>
              Клас: <b>{currentClass ? currentClass.name : 'Не призначено'}</b>
            </span>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="tc-btn-ghost !py-1.5 text-xs"
            title="Друк / PDF"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Друк</span>
          </button>
          <button
            type="button"
            onClick={handleExportStudentReport}
            className="tc-btn-ghost !py-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CSV</span>
          </button>
          <select
            aria-label="Перевести учня до іншого класу"
            value={student.classId ?? ''}
            onChange={(e) => onTransferStudent(e.target.value || null)}
            className="tc-input !w-auto !py-1.5 text-xs"
          >
            <option value="">Без класу</option>
            {allClasses.map((cls) => (
              <option key={cls.id} value={cls.id}>
                Клас: {cls.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Flat hairline KPI strip */}
      <div className="tc-stat-strip grid-cols-2 sm:grid-cols-4">
        <div className="py-4 pr-4">
          <div className="sd-text-muted text-xs font-medium">Всього оцінок</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{stats.total}</div>
        </div>
        <div className="py-4 pl-4 sm:px-4">
          <div className="sd-text-muted text-xs font-medium">Середній бал</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {stats.total > 0 ? stats.avg.toFixed(1) : '—'}
          </div>
        </div>
        <div className="border-t sd-border py-4 pr-4 sm:border-t-0 sm:px-4">
          <div className="sd-text-muted text-xs font-medium">Оцінок «12»</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{stats.perfect}</div>
        </div>
        <div className="border-t sd-border py-4 pl-4 sm:border-t-0 sm:px-4">
          <div className="sd-text-muted text-xs font-medium">Семестр. середнє</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {semProgress.count > 0 ? semProgress.avg.toFixed(1) : '—'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          {/* Grade entry panel */}
          <section className="tc-panel overflow-hidden">
            <div className="tc-panel-header flex-col items-start gap-0.5">
              <span>Поставити оцінку</span>
              <span className="sd-text-muted text-xs font-normal">
                {formatWeekRange(getWeekKey(weekOffset), weekOffset)}
              </span>
            </div>
            <form onSubmit={handleGradeSubmit} className="space-y-3 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="student-grade-week" className="sd-text-muted mb-1 block text-xs font-medium">
                    Тиждень
                  </label>
                  <select
                    id="student-grade-week"
                    value={weekOffset}
                    onChange={(e) => setWeekOffset(Number(e.target.value))}
                    className="tc-input"
                  >
                    <option value={-1}>Минулий тиждень</option>
                    <option value={0}>Поточний тиждень</option>
                    <option value={1}>Наступний тиждень</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="student-grade-day" className="sd-text-muted mb-1 block text-xs font-medium">
                    День тижня
                  </label>
                  <select
                    id="student-grade-day"
                    value={day}
                    onChange={(e) => setDay(e.target.value as DayKey)}
                    className="tc-input"
                  >
                    {DAYS_OF_WEEK.map((d) => (
                      <option key={d} value={d}>
                        {DAY_FULL_NAMES[d]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="student-grade-subject" className="sd-text-muted mb-1 block text-xs font-medium">
                    Предмет з розкладу класу
                  </label>
                  <select
                    id="student-grade-subject"
                    value={effectiveSubject}
                    onChange={(e) => setSubject(e.target.value)}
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
                <div>
                  <label htmlFor="student-grade-value" className="sd-text-muted mb-1 block text-xs font-medium">
                    Оцінка (1–12)
                  </label>
                  <input
                    id="student-grade-value"
                    type="number"
                    min={1}
                    max={12}
                    step={1}
                    value={gradeInput}
                    onChange={(e) => {
                      setGradeInput(e.target.value);
                      if (gradeError) setGradeError('');
                    }}
                    placeholder="1–12"
                    className="tc-input font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Швидкий вибір бала">
                {[12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setGradeInput(String(n));
                      if (gradeError) setGradeError('');
                    }}
                    className={`h-8 w-8 rounded-md font-mono text-xs font-bold tabular-nums transition-colors ${
                      Number(gradeInput) === n ? 'tc-btn-primary !p-0' : 'tc-btn-ghost !p-0'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <label htmlFor="student-grade-comment" className="sd-text-muted block text-xs font-medium">
                  Коментар (необовʼязково)
                </label>
                <div className="flex flex-wrap gap-1.5">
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
                <input
                  id="student-grade-comment"
                  type="text"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Наприклад, контрольна робота, відповідь біля дошки"
                  className="tc-input"
                />
              </div>

              {gradeError && (
                <p role="alert" className="sd-text-danger text-xs font-medium">
                  {gradeError}
                </p>
              )}

              <button type="submit" disabled={savingGrade} className="tc-btn-primary">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{savingGrade ? 'Збереження...' : 'Зберегти оцінку'}</span>
              </button>
            </form>
          </section>

          {/* Grade history */}
          <section className="tc-panel overflow-hidden">
            <div className="tc-panel-header">
              <span>Історія оцінок ({historyList.length})</span>
              {historyList.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAllGrades}
                  className="sd-text-danger text-xs font-semibold hover:underline"
                >
                  Очистити всі оцінки
                </button>
              )}
            </div>
            {historyList.length === 0 ? (
              <p className="sd-text-muted p-8 text-center text-sm">
                У цього учня ще немає оцінок.
              </p>
            ) : (
              <div className="max-h-96 overflow-y-auto journal-scroll">
                {historyList.map(({ id, entry }) => (
                  <div
                    key={id}
                    className="sd-row sd-row-hover flex items-center justify-between gap-3 px-5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{cleanSub(entry.subject)}</div>
                      <div className="sd-text-muted mt-0.5 text-xs">
                        {entry.date}
                        {entry.day ? ` · ${entry.day}` : ''} · {getGradeLevelLabel(Number(entry.grade))}
                        {entry.comment ? ` · ${entry.comment}` : ''}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`inline-flex h-7 min-w-8 items-center justify-center rounded-md px-2 font-mono text-sm font-bold tabular-nums ${getGradeColorClasses(
                          Number(entry.grade)
                        )}`}
                      >
                        {entry.grade}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteHistoryEntry(id, entry)}
                        aria-label={`Видалити оцінку ${entry.grade} з ${cleanSub(entry.subject)}`}
                        className="sd-icon-btn"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-5 lg:col-span-5">
          {/* Semester grades panel */}
          <section className="tc-panel overflow-hidden">
            <div className="tc-panel-header flex-col items-start gap-0.5">
              <span>Семестрові оцінки (табель)</span>
              <span className="sd-text-muted text-xs font-normal">
                Натисніть на клітинку, щоб виставити або змінити бал.
              </span>
            </div>
            {semError && (
              <p className="sd-text-danger border-b sd-border px-5 py-2 text-xs font-medium">
                {semError}
              </p>
            )}
            <div>
              {allSubjects.map((sub) => {
                const key = cleanSub(sub);
                const val = semesterMap?.[key];
                const isEditing = editingSemSub === sub;
                return (
                  <div
                    key={sub}
                    className="sd-row flex items-center justify-between gap-3 px-5 py-2.5 text-sm"
                  >
                    <span className="truncate font-medium">{sub}</span>
                    {isEditing ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={12}
                          step={1}
                          value={editingSemVal}
                          onChange={(e) => setEditingSemVal(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveSemRow(sub);
                            if (e.key === 'Escape') {
                              setEditingSemSub(null);
                              setSemError('');
                            }
                          }}
                          autoFocus
                          aria-label={`Семестрова оцінка з ${sub}`}
                          className="tc-input !w-14 !px-2 !py-1 text-center font-mono tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveSemRow(sub)}
                          aria-label="Зберегти"
                          className="tc-btn-primary !p-1.5"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSemSub(null);
                            setSemError('');
                          }}
                          aria-label="Скасувати"
                          className="tc-btn-ghost !p-1.5"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSemSub(sub);
                          setEditingSemVal(val ? String(val) : '');
                          setSemError('');
                        }}
                        className={`inline-flex h-8 min-w-12 items-center justify-center rounded-md px-2.5 font-mono text-sm font-bold tabular-nums ${
                          val ? getGradeColorClasses(val) : 'tc-btn-ghost !py-0'
                        }`}
                      >
                        {val ?? '—'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Mini grade distribution */}
          {stats.total > 0 && (
            <section className="tc-panel overflow-hidden">
              <div className="tc-panel-header">
                <span>Розподіл балів</span>
              </div>
              <div className="grid grid-cols-4 gap-2 p-4 text-center">
                <div>
                  <div className="font-mono text-base font-bold" style={{ color: '#10b981' }}>
                    {gradeDistribution.high}
                  </div>
                  <div className="sd-text-muted text-[10px]">10–12</div>
                </div>
                <div>
                  <div className="sd-text-accent font-mono text-base font-bold">
                    {gradeDistribution.sufficient}
                  </div>
                  <div className="sd-text-muted text-[10px]">7–9</div>
                </div>
                <div>
                  <div className="font-mono text-base font-bold" style={{ color: '#f59e0b' }}>
                    {gradeDistribution.average}
                  </div>
                  <div className="sd-text-muted text-[10px]">4–6</div>
                </div>
                <div>
                  <div className="sd-text-danger font-mono text-base font-bold">
                    {gradeDistribution.initial}
                  </div>
                  <div className="sd-text-muted text-[10px]">1–3</div>
                </div>
              </div>
            </section>
          )}

          {/* Danger zone */}
          <section className="no-print tc-panel overflow-hidden">
            <div className="tc-panel-header">
              <span>Видалення профілю</span>
            </div>
            <div className="p-5">
              <p className="sd-text-muted text-xs">
                Повністю видаляє профіль учня разом з усіма його оцінками та табелем.
              </p>
              <button
                type="button"
                onClick={onRemoveStudent}
                className="tc-btn-danger-outline mt-3 w-full"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Видалити учня зі школи</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
