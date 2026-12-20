import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  ClipboardCheck,
  Download,
  Minus,
  Palette,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  StickyNote,
  Target,
  Timer,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  DayKey,
  DAYS_OF_WEEK,
  DAY_FULL_NAMES,
  FullDatabaseSnapshot,
  LessonQuiz,
  LessonTask,
  QuizSubmission,
  RadiusId,
  SchoolClass,
  StudentRecord,
  StudentViewTab,
  TextScaleId,
  UserPreferences,
} from '../../types/diary';
import { FontId, FONTS, THEMES } from '../../constants/themes';
import {
  calculateSemesterProgress,
  calculateStudentStats,
  calculateSubjectSummaries,
  cleanSub,
  computeBadges,
  DEFAULT_SCHEDULE,
  formatWeekRange,
  getAllSubjectsFromSchedule,
  getDateForWeekDay,
  getGradeColorClasses,
  getGradeLevel,
  getGradeLevelLabel,
  getIsoDateString,
  getMonthCalendarDays,
  getStudentRosterInfo,
  getWeekKey,
  parseGradesList,
  resolveLessonTask,
  ResolvedLessonTask,
  resolveQuizForStudent,
} from '../../utils/diaryLogic';
import { saveQuizSubmission } from '../../services/diaryStore';
import { downloadCsv } from '../../utils/csv';
import { ToastTone } from '../ToastStack';
import { StudentAiTab } from './StudentAiTab';
import { StudentQuizModal } from './StudentQuizModal';

interface StudentPortalProps {
  student: StudentRecord;
  studentClass: SchoolClass | null;
  allClasses: SchoolClass[];
  db: FullDatabaseSnapshot;
  activeTab: StudentViewTab;
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onResetPrefs: () => void;
  onNotify: (text: string, tone?: ToastTone) => void;
  onJoinClass: (classId: string) => Promise<void>;
}

interface SelectedLesson {
  day: DayKey;
  subject: string;
  task: LessonTask | null;
  resolved: ResolvedLessonTask;
  grades: number[];
}

type NoteTag = 'ДЗ' | 'Контрольна' | 'Важливо' | 'Особисте';

interface PersonalNote {
  id: string;
  text: string;
  tag: NoteTag;
  dueDate?: string;
  done: boolean;
  createdAt: string;
}

const NOTE_TAGS: readonly NoteTag[] = ['ДЗ', 'Контрольна', 'Важливо', 'Особисте'];

const MOTIVATIONAL_QUOTES = [
  'Освіта — найпотужніша зброя, якою можна змінити світ.',
  'Успіх — це сума маленьких зусиль, що повторюються щодня.',
  'Навчання ніколи не виснажує розум — воно додає сил.',
  'Кожна хороша оцінка — впевнений крок до твоєї мрії.',
  'Помилки — це доказ того, що ти намагаєшся і ростеш.',
  'Вір у себе та тримай свій темп!',
];

const BADGE_ICONS: Record<string, string> = {
  'first-grade': '🌟',
  'active-10': '📚',
  'honor-roll': '🏆',
  'perfect-3': '💯',
  'streak-5': '🔥',
  'veteran-50': '⚡',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getTodayDayKey(): DayKey | null {
  const jsDay = new Date().getDay(); // 0=Sun..6=Sat
  const map: Record<number, DayKey> = { 1: 'Пн', 2: 'Вт', 3: 'Ср', 4: 'Чт', 5: 'Пт' };
  return map[jsDay] ?? null;
}

export function StudentPortal({
  student,
  studentClass,
  allClasses,
  db,
  activeTab,
  prefs,
  onUpdatePrefs,
  onResetPrefs,
  onNotify,
  onJoinClass,
}: StudentPortalProps) {
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedLesson, setSelectedLesson] = useState<SelectedLesson | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<LessonQuiz | null>(null);
  const [selectedSubjectKey, setSelectedSubjectKey] = useState<string | null>(null);
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set());

  // Diary search & filter
  const [diaryQuery, setDiaryQuery] = useState('');
  const [diaryFilter, setDiaryFilter] = useState<'all' | 'hw' | 'todo'>('all');

  // Grades search & What-If calculator
  const [subjectSearch, setSubjectSearch] = useState('');
  const [hypotheticalGrades, setHypotheticalGrades] = useState<number[]>([]);
  const [showGlobalCalc, setShowGlobalCalc] = useState(false);

  // Settings theme search
  const [themeSearch, setThemeSearch] = useState('');

  // LocalStorage persisted student data: homework done, lesson notes, study checklist
  const hwStorageKey = `diary-hw-done-${student.login}`;
  const lessonNotesStorageKey = `diary-lesson-notes-${student.login}`;
  const studyNotesStorageKey = `diary-study-notes-${student.login}`;

  const [hwDoneMap, setHwDoneMap] = useState<Record<string, boolean>>(() =>
    readJson(hwStorageKey, {})
  );
  const [lessonNotesMap, setLessonNotesMap] = useState<Record<string, string>>(() =>
    readJson(lessonNotesStorageKey, {})
  );
  const [notes, setNotes] = useState<PersonalNote[]>(() =>
    readJson(studyNotesStorageKey, [])
  );
  const [newNoteText, setNewNoteText] = useState('');
  const [newNoteTag, setNewNoteTag] = useState<NoteTag>('ДЗ');
  const [newNoteDue, setNewNoteDue] = useState('');
  const [noteFilter, setNoteFilter] = useState<'all' | 'active' | 'done'>('all');

  // Pomodoro focus timer
  const [pomodoroMode, setPomodoroMode] = useState<'work' | 'break'>('work');
  const [pomodoroSeconds, setPomodoroSeconds] = useState(25 * 60);
  const [pomodoroRunning, setPomodoroRunning] = useState(false);
  const [pomodoroCycles, setPomodoroCycles] = useState(0);

  useEffect(() => {
    setHwDoneMap(readJson(hwStorageKey, {}));
    setLessonNotesMap(readJson(lessonNotesStorageKey, {}));
    setNotes(readJson(studyNotesStorageKey, []));
  }, [hwStorageKey, lessonNotesStorageKey, studyNotesStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(hwStorageKey, JSON.stringify(hwDoneMap));
    } catch {
      // ignore
    }
  }, [hwDoneMap, hwStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(lessonNotesStorageKey, JSON.stringify(lessonNotesMap));
    } catch {
      // ignore
    }
  }, [lessonNotesMap, lessonNotesStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(studyNotesStorageKey, JSON.stringify(notes));
    } catch {
      // ignore
    }
  }, [notes, studyNotesStorageKey]);

  useEffect(() => {
    if (!pomodoroRunning) return;
    const id = window.setInterval(() => {
      setPomodoroSeconds((prev) => {
        if (prev <= 1) {
          setPomodoroRunning(false);
          if (pomodoroMode === 'work') {
            setPomodoroCycles((c) => c + 1);
            setPomodoroMode('break');
            onNotify('Сесію фокусу завершено! Час на 5 хв перерви.', 'success');
            return 5 * 60;
          } else {
            setPomodoroMode('work');
            onNotify('Перерва закінчилась — можна продовжити навчання!', 'info');
            return 25 * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomodoroRunning, pomodoroMode, onNotify]);

  // Reset hypothetical grades when switching subjects
  useEffect(() => {
    setHypotheticalGrades([]);
  }, [selectedSubjectKey, showGlobalCalc]);

  const weekKey = getWeekKey(weekOffset);
  const todayDayKey = weekOffset === 0 ? getTodayDayKey() : null;
  const schedule =
    (studentClass && db.classSchedules[studentClass.id]) || DEFAULT_SCHEDULE;
  const classTasks = (studentClass && db.classTasks[studentClass.id]) || {};
  const classTaskVariants = (studentClass && db.classTaskVariants?.[studentClass.id]) || {};
  const individualTasks = db.individualTasks?.[student.login] || {};
  const personalTasks = db.tasks[student.login] || {};
  const studentHistory = db.history[student.login] || {};
  const studentSemester = db.semesters[student.login] || {};
  const studentWeekGrades = db.scheduleByWeek[student.login]?.[weekKey] || {};
  const rosterInfo = useMemo(
    () => getStudentRosterInfo(db.users, studentClass?.id, student.login),
    [db.users, studentClass?.id, student.login]
  );

  const studentQuizzesForWeek = useMemo(() => {
    if (!studentClass) return [] as LessonQuiz[];
    return Object.values(db.classQuizzes ?? {}).filter((q) => {
      if (q.classId !== studentClass.id || q.weekKey !== weekKey) return false;
      return resolveQuizForStudent(q, student.login, rosterInfo?.variant ?? null) !== null;
    });
  }, [db.classQuizzes, studentClass, weekKey, student.login, rosterInfo?.variant]);

  const allSubjects = useMemo(() => getAllSubjectsFromSchedule(schedule), [schedule]);
  const stats = useMemo(() => calculateStudentStats(studentHistory), [studentHistory]);
  const subjectSummaries = useMemo(
    () => calculateSubjectSummaries(studentHistory, allSubjects),
    [studentHistory, allSubjects]
  );
  const semProgress = useMemo(
    () => calculateSemesterProgress(studentSemester, allSubjects),
    [studentSemester, allSubjects]
  );
  const badges = useMemo(() => computeBadges(stats), [stats]);

  const activeSubjectSummary = useMemo(
    () => subjectSummaries.find((s) => s.key === selectedSubjectKey) ?? null,
    [subjectSummaries, selectedSubjectKey]
  );

  const filteredSubjects = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return subjectSummaries;
    return subjectSummaries.filter((s) => s.subject.toLowerCase().includes(q));
  }, [subjectSummaries, subjectSearch]);

  const filteredThemes = useMemo(() => {
    const q = themeSearch.trim().toLowerCase();
    if (!q) return THEMES;
    return THEMES.filter(
      (t) => t.label.toLowerCase().includes(q) || t.id.toLowerCase().includes(q)
    );
  }, [themeSearch]);

  const gradeDistribution = useMemo(() => {
    const counts = { high: 0, sufficient: 0, average: 0, initial: 0 };
    for (const entry of Object.values(studentHistory)) {
      const g = Number(entry.grade);
      if (!Number.isFinite(g) || g < 1 || g > 12) continue;
      counts[getGradeLevel(g)] += 1;
    }
    return counts;
  }, [studentHistory]);

  const weekSummary = useMemo(() => {
    let lessonsCount = 0;
    let gradesCount = 0;
    let tasksTotal = 0;
    let tasksDone = 0;

    for (const d of DAYS_OF_WEEK) {
      const lessons = schedule[d] ?? [];
      lessonsCount += lessons.length;
      const dayGrades = studentWeekGrades[d] ?? {};
      for (const raw of Object.values(dayGrades)) {
        gradesCount += parseGradesList(raw).length;
      }
      for (const subj of lessons) {
        const resolved = resolveLessonTask({
          classTasks,
          classTaskVariants,
          individualTasks,
          legacyPersonalTasks: personalTasks,
          weekKey,
          day: d,
          subject: subj,
          rosterInfo,
        });
        if (resolved.primary?.homework) {
          tasksTotal += 1;
          if (hwDoneMap[`${weekKey}:${d}:${cleanSub(subj)}`]) {
            tasksDone += 1;
          }
        }
      }
    }
    return { lessonsCount, gradesCount, tasksTotal, tasksDone };
  }, [
    schedule,
    studentWeekGrades,
    classTasks,
    classTaskVariants,
    individualTasks,
    personalTasks,
    rosterInfo,
    weekKey,
    hwDoneMap,
  ]);

  const today = new Date();
  const todayIso = getIsoDateString(today);
  const monthLabel = today.toLocaleDateString('uk-UA', {
    month: 'long',
    year: 'numeric',
  });
  const calendarCells = useMemo(
    () => getMonthCalendarDays(today.getFullYear(), today.getMonth()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today.getFullYear(), today.getMonth()]
  );
  const activeDatesSet = useMemo(() => new Set(stats.activeDates), [stats.activeDates]);

  const quote = MOTIVATIONAL_QUOTES[stats.total % MOTIVATIONAL_QUOTES.length];

  const toggleReveal = (id: string) => {
    if (!prefs.privacyBlur) return;
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleHwDone = (lessonKey: string) => {
    setHwDoneMap((prev) => ({ ...prev, [lessonKey]: !prev[lessonKey] }));
  };

  const handleExportMyGradesCsv = () => {
    const entries = Object.values(studentHistory);
    if (entries.length === 0) {
      onNotify('Поки немає оцінок для експорту.', 'info');
      return;
    }
    const rows = entries.map((e) => [
      e.date,
      cleanSub(e.subject),
      e.grade,
      getGradeLevelLabel(Number(e.grade)),
      e.comment ?? '',
    ]);
    downloadCsv(
      `ocinky-${student.login}.csv`,
      ['Дата', 'Предмет', 'Оцінка', 'Рівень', 'Коментар'],
      rows
    );
    onNotify('Файл з оцінками збережено (CSV).', 'success');
  };

  // Helper for What-If calculator metrics
  const computeWhatIf = (existingNums: number[]) => {
    const curSum = existingNums.reduce((a, b) => a + b, 0);
    const curAvg = existingNums.length > 0 ? curSum / existingNums.length : 0;
    const allNums = [...existingNums, ...hypotheticalGrades];
    const nextSum = allNums.reduce((a, b) => a + b, 0);
    const nextAvg = allNums.length > 0 ? nextSum / allNums.length : 0;
    const delta = existingNums.length > 0 && hypotheticalGrades.length > 0 ? nextAvg - curAvg : 0;

    let twelvesNeeded: number | null = 0;
    if (prefs.targetAvg >= 12) {
      twelvesNeeded = nextAvg >= 12 ? 0 : null;
    } else if (nextAvg < prefs.targetAvg) {
      twelvesNeeded = Math.ceil(
        (prefs.targetAvg * allNums.length - nextSum) / (12 - prefs.targetAvg)
      );
      if (twelvesNeeded < 0) twelvesNeeded = 0;
    }

    return { curAvg, nextAvg, delta, twelvesNeeded, totalCount: allNums.length };
  };

  const allExistingGradeNumbers = useMemo(
    () =>
      Object.values(studentHistory)
        .map((e) => Number(e.grade))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 12),
    [studentHistory]
  );

  // Study notes actions
  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newNoteText.trim();
    if (!text) return;
    const created: PersonalNote = {
      id: `note-${Date.now()}`,
      text,
      tag: newNoteTag,
      dueDate: newNoteDue || undefined,
      done: false,
      createdAt: getIsoDateString(),
    };
    setNotes((prev) => [created, ...prev]);
    setNewNoteText('');
    setNewNoteDue('');
    onNotify('Нотатку додано.', 'success');
  };

  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      if (noteFilter === 'active') return !n.done;
      if (noteFilter === 'done') return n.done;
      return true;
    });
  }, [notes, noteFilter]);

  const activeNotesCount = notes.filter((n) => !n.done).length;
  const doneNotesCount = notes.filter((n) => n.done).length;

  const pomodoroTotal = pomodoroMode === 'work' ? 25 * 60 : 5 * 60;
  const pomodoroPct = Math.round(((pomodoroTotal - pomodoroSeconds) / pomodoroTotal) * 100);
  const pomodoroDisplay = `${String(Math.floor(pomodoroSeconds / 60)).padStart(2, '0')}:${String(
    pomodoroSeconds % 60
  ).padStart(2, '0')}`;

  return (
    <div className={prefs.privacyBlur ? 'privacy-blur space-y-5' : 'space-y-5'}>
      {!studentClass && allClasses.length > 0 && (
        <div
          className="tc-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
          style={{ borderColor: 'var(--accent)' }}
        >
          <div>
            <p className="sd-text-accent text-sm font-bold">Оберіть свій клас</p>
            <p className="sd-text-muted text-xs">
              Щоб бачити актуальний розклад і домашні завдання вашого класу.
            </p>
          </div>
          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) onJoinClass(e.target.value);
            }}
            aria-label="Оберіть свій клас"
            className="tc-input !w-auto text-sm"
          >
            <option value="" disabled>
              Обрати клас...
            </option>
            {allClasses.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* =================================================================
          1. РОЗКЛАД (DIARY)
          ================================================================= */}
      {activeTab === 'diary' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Щоденник</h1>
              <p className="sd-text-muted mt-0.5 text-sm">
                {studentClass ? `Клас ${studentClass.name} · ` : ''}
                Натисніть на урок, щоб переглянути завдання або додати нотатку.
              </p>
            </div>

            <div className="tc-panel inline-flex items-center justify-between gap-1 self-start px-1.5 py-1 sm:self-auto">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 1)}
                aria-label="Минулий тиждень"
                className="sd-icon-btn"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-44 px-2 text-center text-xs font-semibold sm:text-sm">
                {formatWeekRange(weekKey, weekOffset)}
              </span>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                aria-label="Наступний тиждень"
                className="sd-icon-btn"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search & quick filter */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-sm flex-1">
              <Search
                className="sd-text-muted pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={diaryQuery}
                onChange={(e) => setDiaryQuery(e.target.value)}
                placeholder="Пошук предмета або домашнього завдання..."
                aria-label="Пошук у розкладі"
                className="tc-input !pl-9"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'Усі уроки' },
                  { id: 'hw', label: 'З ДЗ' },
                  { id: 'todo', label: 'Невиконані' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDiaryFilter(f.id)}
                  className={
                    diaryFilter === f.id
                      ? 'tc-btn-primary !px-3 !py-1.5 text-xs'
                      : 'tc-btn-ghost !px-3 !py-1.5 text-xs'
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {DAYS_OF_WEEK.map((day) => {
              const rawLessons = schedule[day] ?? [];
              const dateShort = getDateForWeekDay(weekKey, day);
              const isToday = todayDayKey === day;
              const q = diaryQuery.trim().toLowerCase();

              const lessons = rawLessons
                .map((subj, idx) => {
                  const subKey = cleanSub(subj);
                  const grades = parseGradesList(studentWeekGrades[day]?.[subKey]);
                  const resolved = resolveLessonTask({
                    classTasks,
                    classTaskVariants,
                    individualTasks,
                    legacyPersonalTasks: personalTasks,
                    weekKey,
                    day,
                    subject: subj,
                    rosterInfo,
                  });
                  const task = resolved.primary;
                  const lessonQuizzes = studentQuizzesForWeek.filter(
                    (qz) => qz.day === day && cleanSub(qz.subject) === subKey
                  );
                  const lessonKey = `${weekKey}:${day}:${subKey}`;
                  const done = Boolean(hwDoneMap[lessonKey]);
                  const personalNote = lessonNotesMap[lessonKey]?.trim() ?? '';
                  return {
                    subj,
                    idx,
                    subKey,
                    grades,
                    task,
                    resolved,
                    lessonQuizzes,
                    lessonKey,
                    done,
                    personalNote,
                  };
                })
                .filter((item) => {
                  if (diaryFilter === 'hw' && !item.task?.homework) return false;
                  if (diaryFilter === 'todo' && (!item.task?.homework || item.done)) return false;
                  if (q) {
                    const hay = `${item.subj} ${item.task?.homework ?? ''} ${item.task?.classwork ?? ''} ${item.personalNote}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                  }
                  return true;
                });

              return (
                <section
                  key={day}
                  className="tc-panel overflow-hidden"
                  style={isToday ? { borderColor: 'var(--accent)' } : undefined}
                >
                  <div className="tc-panel-header">
                    <div className="flex items-center gap-2">
                      <span>{DAY_FULL_NAMES[day]}</span>
                      {isToday && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase"
                          style={{
                            background: 'color-mix(in srgb, var(--accent) 16%, transparent)',
                            color: 'var(--accent)',
                          }}
                        >
                          Сьогодні
                        </span>
                      )}
                    </div>
                    <span className="sd-text-muted font-mono text-xs font-normal tabular-nums">
                      {dateShort}
                    </span>
                  </div>

                  {lessons.length === 0 ? (
                    <p className="sd-text-muted p-6 text-center text-xs">
                      {rawLessons.length === 0 ? 'Уроків немає' : 'Немає уроків за фільтром'}
                    </p>
                  ) : (
                    <div>
                      {lessons.map(
                        ({
                          subj,
                          idx,
                          subKey,
                          grades,
                          task,
                          resolved,
                          lessonQuizzes,
                          lessonKey,
                          done,
                          personalNote,
                        }) => (
                          <div
                            key={`${day}-${idx}-${subj}`}
                            className="sd-row sd-row-hover tc-cell-pad flex items-start gap-2.5"
                          >
                            <span className="sd-text-muted mt-0.5 w-5 shrink-0 font-mono text-xs tabular-nums">
                              {idx + 1}.
                            </span>

                            <button
                              type="button"
                              onClick={() =>
                                setSelectedLesson({ day, subject: subj, task, resolved, grades })
                              }
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`truncate text-sm font-semibold ${
                                    done && task?.homework ? 'line-through opacity-60' : ''
                                  }`}
                                >
                                  {subj}
                                </span>
                                {resolved.badge && (
                                  <span
                                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                                    style={{
                                      background:
                                        resolved.source === 'individual'
                                          ? 'color-mix(in srgb, var(--warning) 18%, transparent)'
                                          : 'color-mix(in srgb, var(--accent) 16%, transparent)',
                                      color:
                                        resolved.source === 'individual'
                                          ? 'var(--warning)'
                                          : 'var(--accent)',
                                    }}
                                  >
                                    {resolved.badge}
                                  </span>
                                )}
                                {lessonQuizzes.map((qz) => {
                                  const sub = db.quizSubmissions?.[qz.id]?.[student.login];
                                  return (
                                    <span
                                      key={qz.id}
                                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                                      style={{
                                        background: sub
                                          ? 'color-mix(in srgb, var(--success) 16%, transparent)'
                                          : 'color-mix(in srgb, var(--accent) 16%, transparent)',
                                        color: sub ? 'var(--success)' : 'var(--accent)',
                                      }}
                                    >
                                      <ClipboardCheck className="h-3 w-3" aria-hidden="true" />
                                      <span>{sub ? `Тест: ${sub.grade12}` : 'Тест'}</span>
                                    </span>
                                  );
                                })}
                                {personalNote && (
                                  <StickyNote
                                    className="sd-text-accent h-3.5 w-3.5 shrink-0"
                                    aria-label="Є особиста нотатка"
                                  />
                                )}
                              </div>
                              {task?.homework ? (
                                <div className="sd-text-muted mt-0.5 line-clamp-1 text-xs">
                                  ДЗ: {task.homework}
                                </div>
                              ) : task?.classwork ? (
                                <div className="sd-text-muted mt-0.5 line-clamp-1 text-xs">
                                  Урок: {task.classwork}
                                </div>
                              ) : null}
                            </button>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {lessonQuizzes.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setActiveQuiz(lessonQuizzes[0])}
                                  title="Відкрити тест уроку"
                                  aria-label={`Відкрити тест з предмета ${subj}`}
                                  className="tc-btn-ghost !px-2 !py-1 text-[11px]"
                                >
                                  <Sparkles className="sd-text-accent h-3 w-3" aria-hidden="true" />
                                  <span>
                                    {db.quizSubmissions?.[lessonQuizzes[0].id]?.[student.login]
                                      ? 'Результат'
                                      : 'Тест'}
                                  </span>
                                </button>
                              )}
                              {task?.homework && (
                                <button
                                  type="button"
                                  onClick={() => toggleHwDone(lessonKey)}
                                  aria-label={
                                    done
                                      ? `Позначити ДЗ з ${subj} невиконаним`
                                      : `Позначити ДЗ з ${subj} виконаним`
                                  }
                                  title={done ? 'Виконано' : 'Позначити виконаним'}
                                  className="sd-icon-btn !p-1"
                                >
                                  {done ? (
                                    <CheckCircle2 className="sd-text-success h-4 w-4" />
                                  ) : (
                                    <Circle className="h-4 w-4 opacity-50" />
                                  )}
                                </button>
                              )}

                              {grades.length === 0 ? (
                                <span className="sd-text-muted w-6 text-center text-xs opacity-50">
                                  —
                                </span>
                              ) : (
                                grades.map((g, gi) => {
                                  const revId = `diary-${weekKey}-${day}-${subKey}-${gi}`;
                                  return (
                                    <button
                                      key={revId}
                                      type="button"
                                      data-revealed={revealedKeys.has(revId)}
                                      onClick={() => {
                                        if (prefs.privacyBlur) toggleReveal(revId);
                                        else
                                          setSelectedLesson({
                                            day,
                                            subject: subj,
                                            task,
                                            resolved,
                                            grades,
                                          });
                                      }}
                                      className={`grade-secret inline-flex h-7 min-w-7 items-center justify-center rounded-md px-1.5 font-mono text-xs font-bold tabular-nums ${getGradeColorClasses(
                                        g
                                      )}`}
                                    >
                                      {g}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </section>
              );
            })}

            {/* Balanced Week Summary Card */}
            <section className="tc-panel flex flex-col justify-between p-5">
              <div>
                <h2 className="text-sm font-bold">Підсумок тижня</h2>
                <p className="sd-text-muted mt-0.5 text-xs">
                  {formatWeekRange(weekKey, weekOffset)}
                </p>

                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  <div className="sd-surface-muted rounded-lg border sd-border p-3">
                    <div className="sd-text-muted text-[11px] font-medium">Уроків</div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums">
                      {weekSummary.lessonsCount}
                    </div>
                  </div>
                  <div className="sd-surface-muted rounded-lg border sd-border p-3">
                    <div className="sd-text-muted text-[11px] font-medium">Оцінок</div>
                    <div className="sd-text-accent mt-1 font-mono text-xl font-bold tabular-nums">
                      {weekSummary.gradesCount}
                    </div>
                  </div>
                  <div className="sd-surface-muted rounded-lg border sd-border p-3">
                    <div className="sd-text-muted text-[11px] font-medium">ДЗ готово</div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums">
                      {weekSummary.tasksDone}/{weekSummary.tasksTotal}
                    </div>
                  </div>
                </div>

                {weekSummary.tasksTotal > 0 && (
                  <div className="mt-4">
                    <div className="sd-text-muted mb-1.5 flex justify-between text-xs">
                      <span>Прогрес виконання ДЗ</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {Math.round((weekSummary.tasksDone / weekSummary.tasksTotal) * 100)}%
                      </span>
                    </div>
                    <div className="tc-progress">
                      <div
                        className="tc-progress-fill"
                        style={{
                          width: `${Math.round(
                            (weekSummary.tasksDone / weekSummary.tasksTotal) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t sd-border pt-3 text-xs">
                <span className="sd-text-muted">Загальний середній бал</span>
                <strong className="sd-text-accent font-mono text-sm tabular-nums">
                  {stats.total > 0 ? stats.avg.toFixed(1) : '—'}
                </strong>
              </div>
            </section>
          </div>

          {/* Lesson detail modal */}
          {selectedLesson && (() => {
            const lessonKey = `${weekKey}:${selectedLesson.day}:${cleanSub(selectedLesson.subject)}`;
            const isDone = Boolean(hwDoneMap[lessonKey]);
            const personalNote = lessonNotesMap[lessonKey] ?? '';

            return (
              <div
                role="dialog"
                aria-label={`Деталі уроку ${selectedLesson.subject}`}
                className="fixed inset-0 z-50 flex items-center justify-center p-4"
                style={{ background: 'rgba(2, 6, 23, 0.62)', backdropFilter: 'blur(5px)' }}
                onClick={() => setSelectedLesson(null)}
              >
                <div
                  className="tc-panel w-full max-w-lg overflow-hidden shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="tc-panel-header">
                    <span className="truncate">
                      {selectedLesson.subject} · {DAY_FULL_NAMES[selectedLesson.day]} (
                      {getDateForWeekDay(weekKey, selectedLesson.day)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedLesson(null)}
                      aria-label="Закрити"
                      className="sd-icon-btn !p-1"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {selectedLesson.grades.length > 0 && (
                    <div className="sd-row px-5 py-4">
                      <h4 className="sd-text-muted mb-2 text-[11px] font-bold uppercase tracking-wider">
                        Оцінки за урок
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {selectedLesson.grades.map((g, i) => (
                          <span
                            key={i}
                            className={`rounded-md px-2.5 py-1 font-mono text-sm font-bold tabular-nums ${getGradeColorClasses(
                              g
                            )}`}
                          >
                            {g} · {getGradeLevelLabel(g)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="sd-row px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="sd-text-muted text-[11px] font-bold uppercase tracking-wider">
                        Робота на уроці
                      </h4>
                      {selectedLesson.resolved.badge && (
                        <span className="tc-badge text-[10px]">
                          {selectedLesson.resolved.badge}
                          {selectedLesson.resolved.rosterNumber
                            ? ` · №${selectedLesson.resolved.rosterNumber}`
                            : ''}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
                      {selectedLesson.task?.classwork || 'Не вказано.'}
                    </p>
                  </div>

                  <div className="sd-row px-5 py-4">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="sd-text-muted text-[11px] font-bold uppercase tracking-wider">
                        Домашнє завдання
                      </h4>
                      {selectedLesson.task?.homework && (
                        <button
                          type="button"
                          onClick={() => toggleHwDone(lessonKey)}
                          className={
                            isDone
                              ? 'tc-btn-primary !px-2.5 !py-1 text-xs'
                              : 'tc-btn-ghost !px-2.5 !py-1 text-xs'
                          }
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isDone ? 'Виконано' : 'Позначити виконаним'}</span>
                        </button>
                      )}
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">
                      {selectedLesson.task?.homework || 'Для цього уроку завдань поки немає.'}
                    </p>

                    {selectedLesson.resolved.source !== 'class' &&
                      selectedLesson.resolved.classTask &&
                      (selectedLesson.resolved.classTask.homework ||
                        selectedLesson.resolved.classTask.classwork) && (
                        <div className="sd-surface-muted mt-3 rounded-lg border sd-border p-3 text-xs">
                          <div className="sd-text-muted font-semibold">
                            Загальне завдання класу:
                          </div>
                          {selectedLesson.resolved.classTask.homework && (
                            <p className="mt-1 whitespace-pre-wrap">
                              {selectedLesson.resolved.classTask.homework}
                            </p>
                          )}
                        </div>
                      )}
                  </div>

                  {/* Attached Quizzes for this lesson */}
                  {(() => {
                    const modalQuizzes = studentQuizzesForWeek.filter(
                      (qz) =>
                        qz.day === selectedLesson.day &&
                        cleanSub(qz.subject) === cleanSub(selectedLesson.subject)
                    );
                    if (modalQuizzes.length === 0) return null;
                    return (
                      <div className="sd-row px-5 py-4">
                        <h4 className="sd-text-muted mb-2 text-[11px] font-bold uppercase tracking-wider">
                          Тести та самостійні роботи
                        </h4>
                        <div className="space-y-2">
                          {modalQuizzes.map((qz) => {
                            const sub = db.quizSubmissions?.[qz.id]?.[student.login] ?? null;
                            const resolvedQ = resolveQuizForStudent(
                              qz,
                              student.login,
                              rosterInfo?.variant ?? null
                            );
                            return (
                              <div
                                key={qz.id}
                                className="sd-surface-muted flex flex-wrap items-center justify-between gap-2 rounded-lg border sd-border p-3"
                              >
                                <div>
                                  <div className="flex items-center gap-2 text-sm font-semibold">
                                    <span>{qz.title}</span>
                                    {resolvedQ && resolvedQ.variant > 0 && (
                                      <span className="tc-badge text-[10px]">
                                        Варіант {resolvedQ.variant}
                                      </span>
                                    )}
                                  </div>
                                  <div className="sd-text-muted mt-0.5 text-xs">
                                    {sub
                                      ? `Пройдено · Оцінка ${sub.grade12}/12 (${sub.correctCount}/${sub.totalCount}) · ШІ: ${sub.aiHelpCount}`
                                      : `${resolvedQ?.questions.length ?? 0} запитань · з підказками ШІ`}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedLesson(null);
                                    setActiveQuiz(qz);
                                  }}
                                  className={sub ? 'tc-btn-ghost !py-1.5 text-xs' : 'tc-btn-primary !py-1.5 text-xs'}
                                >
                                  {sub ? 'Переглянути' : 'Пройти тест'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="px-5 py-4">
                    <label
                      htmlFor="lesson-personal-note"
                      className="sd-text-muted mb-1.5 block text-[11px] font-bold uppercase tracking-wider"
                    >
                      Моя нотатка до уроку
                    </label>
                    <textarea
                      id="lesson-personal-note"
                      rows={2}
                      value={personalNote}
                      onChange={(e) =>
                        setLessonNotesMap((prev) => ({ ...prev, [lessonKey]: e.target.value }))
                      }
                      placeholder="Зберігається автоматично лише для тебе..."
                      className="tc-input text-xs"
                    />
                  </div>

                  <div className="sd-surface-muted flex justify-end border-t sd-border px-5 py-3">
                    <button
                      type="button"
                      onClick={() => setSelectedLesson(null)}
                      className="tc-btn-ghost !py-1.5 text-xs"
                    >
                      Закрити
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {activeQuiz && (() => {
            const resolvedQ = resolveQuizForStudent(
              activeQuiz,
              student.login,
              rosterInfo?.variant ?? null
            );
            if (!resolvedQ) return null;
            const existingSub: QuizSubmission | null =
              db.quizSubmissions?.[activeQuiz.id]?.[student.login] ?? null;
            return (
              <StudentQuizModal
                quiz={activeQuiz}
                questions={resolvedQ.questions}
                variant={resolvedQ.variant}
                student={student}
                existingSubmission={existingSub}
                onClose={() => setActiveQuiz(null)}
                onSubmit={async (submission) => {
                  await saveQuizSubmission(activeQuiz.id, submission);
                  onNotify(
                    `Тест завершено! Результат: ${submission.correctCount}/${submission.totalCount} (оцінка ${submission.grade12}).`,
                    'success'
                  );
                }}
              />
            );
          })()}
        </div>
      )}

      {/* =================================================================
          AI TUTOR & GRADE ANALYSIS
          ================================================================= */}
      {activeTab === 'ai' && (
        <StudentAiTab
          student={student}
          studentClass={studentClass}
          stats={stats}
          subjectSummaries={subjectSummaries}
          allSubjects={allSubjects}
          targetAvg={prefs.targetAvg}
        />
      )}

      {/* =================================================================
          2. ОЦІНКИ + КАЛЬКУЛЯТОР «ЩО ЯКЩО?»
          ================================================================= */}
      {activeTab === 'grades' && (
        <div className="space-y-5">
          {activeSubjectSummary ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <button
                    type="button"
                    onClick={() => setSelectedSubjectKey(null)}
                    className="sd-text-muted mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Усі предмети</span>
                  </button>
                  <h1 className="text-2xl font-bold tracking-tight">
                    {activeSubjectSummary.subject}
                  </h1>
                </div>
              </div>

              <div className="tc-stat-strip grid-cols-2 sm:grid-cols-4">
                <div className="border-r border-b sd-border py-4 pr-4 sm:border-b-0">
                  <div className="sd-text-muted text-xs font-medium">Всього оцінок</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {activeSubjectSummary.count}
                  </div>
                </div>
                <div className="border-b sd-border py-4 pl-4 sm:border-r sm:border-b-0 sm:px-4">
                  <div className="sd-text-muted text-xs font-medium">Середній бал</div>
                  <div className="sd-text-accent mt-1 font-mono text-2xl font-bold tabular-nums">
                    {activeSubjectSummary.count > 0 ? activeSubjectSummary.avg.toFixed(1) : '—'}
                  </div>
                </div>
                <div className="border-r sd-border py-4 pr-4 sm:px-4">
                  <div className="sd-text-muted text-xs font-medium">Найвища</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {activeSubjectSummary.count > 0 ? activeSubjectSummary.highest : '—'}
                  </div>
                </div>
                <div className="py-4 pl-4">
                  <div className="sd-text-muted text-xs font-medium">Найнижча</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {activeSubjectSummary.count > 0 ? activeSubjectSummary.lowest : '—'}
                  </div>
                </div>
              </div>

              {/* What-If Calculator for this subject */}
              {(() => {
                const nums = activeSubjectSummary.grades
                  .map((g) => Number(g.grade))
                  .filter((n) => Number.isFinite(n) && n >= 1 && n <= 12);
                const calc = computeWhatIf(nums);
                return (
                  <section className="tc-panel overflow-hidden">
                    <div className="tc-panel-header">
                      <div className="flex items-center gap-2">
                        <Calculator className="sd-text-accent h-4 w-4" aria-hidden="true" />
                        <span>Калькулятор «Що якщо?»</span>
                      </div>
                      {hypotheticalGrades.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setHypotheticalGrades([])}
                          className="sd-text-muted text-xs font-semibold hover:underline"
                        >
                          Очистити
                        </button>
                      )}
                    </div>
                    <div className="space-y-3 p-5">
                      <p className="sd-text-muted text-xs">
                        Додай уявні оцінки, щоб побачити, як зміниться твій середній бал (мета:{' '}
                        <b className="sd-text font-mono">{prefs.targetAvg}</b>).
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {[12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setHypotheticalGrades((prev) => [...prev, n])}
                            className={`h-8 min-w-9 rounded-md px-2 font-mono text-xs font-bold tabular-nums transition-transform hover:scale-105 ${getGradeColorClasses(
                              n
                            )}`}
                          >
                            +{n}
                          </button>
                        ))}
                      </div>
                      {hypotheticalGrades.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="sd-text-muted text-xs">Додано:</span>
                          {hypotheticalGrades.map((g, i) => (
                            <button
                              key={`${g}-${i}`}
                              type="button"
                              onClick={() =>
                                setHypotheticalGrades((prev) => prev.filter((_, idx) => idx !== i))
                              }
                              title="Видалити"
                              className="tc-badge hover:opacity-75"
                            >
                              <span className="font-mono font-bold">{g}</span>
                              <X className="h-3 w-3" />
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="sd-surface-muted flex flex-wrap items-center justify-between gap-3 rounded-lg border sd-border px-4 py-3 text-xs">
                        <div>
                          <span className="sd-text-muted">Прогнозований середній: </span>
                          <strong className="sd-text-accent font-mono text-base tabular-nums">
                            {calc.totalCount > 0 ? calc.nextAvg.toFixed(2) : '—'}
                          </strong>
                          {calc.delta !== 0 && (
                            <span
                              className="ml-2 font-mono font-bold"
                              style={{ color: calc.delta > 0 ? 'var(--success)' : 'var(--danger)' }}
                            >
                              {calc.delta > 0 ? `+${calc.delta.toFixed(2)}` : calc.delta.toFixed(2)}
                            </span>
                          )}
                        </div>
                        <div className="sd-text-muted">
                          {calc.totalCount === 0
                            ? 'Додай оцінки для розрахунку'
                            : calc.nextAvg >= prefs.targetAvg
                              ? `Мету ${prefs.targetAvg} досягнуто!`
                              : calc.twelvesNeeded === null
                                ? 'Для 12.0 потрібні лише «12»'
                                : `До ${prefs.targetAvg} потрібно ще ${calc.twelvesNeeded}× «12»`}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })()}

              {/* History */}
              <section className="tc-panel overflow-hidden">
                <div className="tc-panel-header">
                  <span>Історія оцінок ({activeSubjectSummary.grades.length})</span>
                </div>
                {activeSubjectSummary.grades.length === 0 ? (
                  <p className="sd-text-muted p-8 text-center text-sm">
                    Оцінок з цього предмета поки немає.
                  </p>
                ) : (
                  <div>
                    {activeSubjectSummary.grades
                      .slice()
                      .reverse()
                      .map((entry, i) => {
                        const revId = `sub-${activeSubjectSummary.key}-${i}`;
                        return (
                          <div
                            key={entry.id ?? i}
                            className="sd-row flex items-center justify-between gap-3 px-5 py-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium">{entry.date}</div>
                              <div className="sd-text-muted text-xs">
                                {getGradeLevelLabel(Number(entry.grade))}
                                {entry.comment ? ` · ${entry.comment}` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              data-revealed={revealedKeys.has(revId)}
                              onClick={() => toggleReveal(revId)}
                              className={`grade-secret inline-flex h-8 min-w-9 items-center justify-center rounded-md px-2 font-mono text-sm font-bold tabular-nums ${getGradeColorClasses(
                                Number(entry.grade)
                              )}`}
                            >
                              {entry.grade}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </section>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight">Оцінки</h1>
                  <p className="sd-text-muted mt-0.5 text-sm">
                    Натисніть на предмет, щоб переглянути історію та порахувати середній бал.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGlobalCalc((prev) => !prev)}
                    className={
                      showGlobalCalc
                        ? 'tc-btn-primary !py-1.5 text-xs'
                        : 'tc-btn-ghost !py-1.5 text-xs'
                    }
                  >
                    <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Калькулятор</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportMyGradesCsv}
                    className="tc-btn-ghost !py-1.5 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              {showGlobalCalc && (() => {
                const calc = computeWhatIf(allExistingGradeNumbers);
                return (
                  <section className="tc-panel overflow-hidden">
                    <div className="tc-panel-header">
                      <div className="flex items-center gap-2">
                        <Calculator className="sd-text-accent h-4 w-4" aria-hidden="true" />
                        <span>Загальний калькулятор «Що якщо?»</span>
                      </div>
                      {hypotheticalGrades.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setHypotheticalGrades([])}
                          className="sd-text-muted text-xs font-semibold hover:underline"
                        >
                          Очистити
                        </button>
                      )}
                    </div>
                    <div className="space-y-3 p-5">
                      <div className="flex flex-wrap gap-1.5">
                        {[12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setHypotheticalGrades((prev) => [...prev, n])}
                            className={`h-8 min-w-9 rounded-md px-2 font-mono text-xs font-bold tabular-nums ${getGradeColorClasses(
                              n
                            )}`}
                          >
                            +{n}
                          </button>
                        ))}
                      </div>
                      <div className="sd-surface-muted flex flex-wrap items-center justify-between gap-3 rounded-lg border sd-border px-4 py-3 text-xs">
                        <div>
                          <span className="sd-text-muted">Поточний: </span>
                          <b className="font-mono">{stats.avg.toFixed(2)}</b>
                          <span className="mx-2 opacity-40">→</span>
                          <span className="sd-text-muted">Прогноз: </span>
                          <strong className="sd-text-accent font-mono text-sm">
                            {calc.totalCount > 0 ? calc.nextAvg.toFixed(2) : '—'}
                          </strong>
                        </div>
                        <div className="sd-text-muted">
                          {calc.nextAvg >= prefs.targetAvg && calc.totalCount > 0
                            ? `Мету ${prefs.targetAvg} досягнуто!`
                            : calc.twelvesNeeded === null
                              ? 'Для 12.0 потрібні лише «12»'
                              : `До ${prefs.targetAvg} потрібно ще ${calc.twelvesNeeded}× «12»`}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })()}

              <div className="relative max-w-sm">
                <Search
                  className="sd-text-muted pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={subjectSearch}
                  onChange={(e) => setSubjectSearch(e.target.value)}
                  placeholder="Пошук предмета..."
                  aria-label="Пошук предмета"
                  className="tc-input !pl-9"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredSubjects.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setSelectedSubjectKey(s.key)}
                    className="tc-panel tc-panel-interactive flex flex-col justify-between p-4 text-left"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-bold">{s.subject}</span>
                      {s.trend === 'up' && (
                        <ArrowUpRight className="sd-text-success h-4 w-4 shrink-0" aria-label="Ріст" />
                      )}
                      {s.trend === 'down' && (
                        <ArrowDownRight className="sd-text-danger h-4 w-4 shrink-0" aria-label="Спад" />
                      )}
                      {s.trend === 'flat' && (
                        <Minus className="sd-text-muted h-4 w-4 shrink-0" aria-label="Стабільно" />
                      )}
                    </div>

                    <div className="mt-4 flex items-end justify-between gap-2">
                      <div className="sd-text-muted text-xs">
                        Оцінок: <b className="sd-text font-mono tabular-nums">{s.count}</b>
                        {s.count > 0 && (
                          <span className="ml-2">
                            ({s.lowest}–{s.highest})
                          </span>
                        )}
                      </div>
                      <span className="sd-text-accent font-mono text-xl font-bold leading-none tabular-nums">
                        {s.count > 0 ? s.avg.toFixed(1) : '—'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================
          3. СТАТИСТИКА + МЕТА + РОЗПОДІЛ + ДОСЯГНЕННЯ + КАЛЕНДАР + POMODORO
          ================================================================= */}
      {activeTab === 'stats' && (
        <div className="space-y-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Статистика</h1>
            <p className="sd-text-muted mt-0.5 text-sm">{quote}</p>
          </div>

          {/* Flat 4-col hairline KPI strip */}
          <div className="tc-stat-strip grid-cols-2 sm:grid-cols-4">
            <div className="border-r border-b sd-border py-4 pr-4 sm:border-b-0">
              <div className="sd-text-muted text-xs font-medium">Всього оцінок</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{stats.total}</div>
            </div>
            <div className="border-b sd-border py-4 pl-4 sm:border-r sm:border-b-0 sm:px-4">
              <div className="sd-text-muted text-xs font-medium">Середній бал</div>
              <div className="sd-text-accent mt-1 font-mono text-2xl font-bold tabular-nums">
                {stats.total > 0 ? stats.avg.toFixed(1) : '—'}
              </div>
            </div>
            <div className="border-r sd-border py-4 pr-4 sm:px-4">
              <div className="sd-text-muted text-xs font-medium">Оцінок «12»</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{stats.perfect}</div>
            </div>
            <div className="py-4 pl-4">
              <div className="sd-text-muted text-xs font-medium">Серія днів</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{stats.streak}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Goal progress */}
            <section className="tc-panel p-5 lg:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Target className="sd-text-accent h-4 w-4" aria-hidden="true" />
                  <span>Мета середнього бала</span>
                </div>
                <span className="font-mono text-xs font-bold tabular-nums">
                  {stats.avg.toFixed(1)} / {prefs.targetAvg}
                </span>
              </div>
              <div className="tc-progress mt-3">
                <div
                  className="tc-progress-fill"
                  style={{
                    width: `${Math.min(100, Math.round((stats.avg / Math.max(1, prefs.targetAvg)) * 100))}%`,
                  }}
                />
              </div>
              <p className="sd-text-muted mt-2.5 text-xs">
                {stats.total === 0
                  ? 'Отримай першу оцінку, щоб почати відстеження.'
                  : stats.avg >= prefs.targetAvg
                    ? 'Чудова робота! Ти досяг своєї мети.'
                    : `Ще ${(prefs.targetAvg - stats.avg).toFixed(1)} бала до цілі. Можеш змінити мету в «Налаштуваннях».`}
              </p>
            </section>

            {/* Pomodoro focus timer */}
            <section className="tc-panel p-5 lg:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Timer className="sd-text-accent h-4 w-4" aria-hidden="true" />
                  <span>Таймер фокусування</span>
                </div>
                <span className="tc-badge font-mono tabular-nums">
                  {pomodoroMode === 'work' ? 'Навчання' : 'Перерва'} · циклів: {pomodoroCycles}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-4">
                <div className="font-mono text-3xl font-bold tracking-tight tabular-nums">
                  {pomodoroDisplay}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPomodoroRunning((r) => !r)}
                    className="tc-btn-primary !px-3 !py-1.5 text-xs"
                  >
                    {pomodoroRunning ? (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Пауза</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Старт</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPomodoroRunning(false);
                      setPomodoroMode('work');
                      setPomodoroSeconds(25 * 60);
                    }}
                    aria-label="Скинути таймер"
                    className="tc-btn-ghost !p-1.5"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="tc-progress mt-3">
                <div className="tc-progress-fill" style={{ width: `${pomodoroPct}%` }} />
              </div>
            </section>
          </div>

          {/* Grade distribution */}
          <section className="tc-panel overflow-hidden">
            <div className="tc-panel-header">
              <span>Розподіл оцінок за рівнями</span>
              <span className="sd-text-muted font-mono text-xs font-normal tabular-nums">
                Всього: {stats.total}
              </span>
            </div>
            <div className="space-y-3 p-5">
              {(
                [
                  { key: 'high', label: 'Високий (10–12)', color: '#10b981' },
                  { key: 'sufficient', label: 'Достатній (7–9)', color: 'var(--accent)' },
                  { key: 'average', label: 'Середній (4–6)', color: '#f59e0b' },
                  { key: 'initial', label: 'Початковий (1–3)', color: '#ef4444' },
                ] as const
              ).map((row) => {
                const count = gradeDistribution[row.key];
                const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                return (
                  <div key={row.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{row.label}</span>
                      <span className="sd-text-muted font-mono tabular-nums">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full sd-surface-muted border sd-border">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${pct}%`, background: row.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Achievements */}
            <section className="tc-panel overflow-hidden lg:col-span-7">
              <div className="tc-panel-header">
                <div className="flex items-center gap-2">
                  <Trophy className="sd-text-accent h-4 w-4" aria-hidden="true" />
                  <span>Досягнення</span>
                </div>
                <span className="tc-badge font-mono tabular-nums">
                  {badges.filter((b) => b.unlocked).length}/{badges.length}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
                {badges.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-start gap-3 rounded-lg border sd-border p-3"
                    style={{
                      opacity: b.unlocked ? 1 : 0.6,
                      borderColor: b.unlocked
                        ? 'color-mix(in srgb, var(--accent) 45%, var(--border))'
                        : 'var(--border)',
                    }}
                  >
                    <span className="text-xl" aria-hidden="true">
                      {BADGE_ICONS[b.id] ?? '🏅'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold">{b.title}</span>
                        <span className="sd-text-muted font-mono text-[10px] tabular-nums">
                          {b.progressText}
                        </span>
                      </div>
                      <p className="sd-text-muted mt-0.5 text-[11px]">{b.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Activity calendar */}
            <section className="tc-panel overflow-hidden lg:col-span-5">
              <div className="tc-panel-header">
                <span>Календар активності</span>
                <span className="sd-text-muted text-xs font-normal capitalize">{monthLabel}</span>
              </div>
              <div className="p-4">
                <div className="sd-text-muted mb-2 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold">
                  {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'].map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {calendarCells.map((cell, idx) => {
                    if (!cell.day || !cell.iso) {
                      return <div key={`e-${idx}`} className="aspect-square" />;
                    }
                    const isToday = cell.iso === todayIso;
                    const hasGrade = activeDatesSet.has(cell.iso);
                    return (
                      <div
                        key={cell.iso}
                        title={hasGrade ? `${cell.iso}: є оцінки` : cell.iso}
                        className="relative flex aspect-square items-center justify-center rounded-md border font-mono text-xs tabular-nums"
                        style={
                          isToday
                            ? {
                                background: 'var(--accent)',
                                color: 'var(--accent-fg)',
                                borderColor: 'var(--accent)',
                                fontWeight: 700,
                              }
                            : {
                                background: hasGrade
                                  ? 'color-mix(in srgb, var(--success) 16%, transparent)'
                                  : 'transparent',
                                borderColor: hasGrade
                                  ? 'color-mix(in srgb, var(--success) 45%, transparent)'
                                  : 'var(--border)',
                              }
                        }
                      >
                        {cell.day}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* =================================================================
          4. ТАБЕЛЬ (SEMESTER)
          ================================================================= */}
      {activeTab === 'semester' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Табель</h1>
              <p className="sd-text-muted mt-0.5 text-sm">
                Семестрові оцінки · {student.fullName}
                {studentClass ? ` · Клас ${studentClass.name}` : ''}
              </p>
            </div>
            <div className="no-print flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="tc-btn-ghost !py-1.5 text-xs"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Друк / PDF</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const rows = allSubjects
                    .map((s) => ({ s, v: studentSemester[cleanSub(s)] }))
                    .filter((x) => Boolean(x.v))
                    .map((x) => [x.s, x.v!, getGradeLevelLabel(Number(x.v))]);
                  if (rows.length === 0) {
                    onNotify('Табель порожній.', 'info');
                    return;
                  }
                  downloadCsv(`tabel-${student.login}.csv`, ['Предмет', 'Бал', 'Рівень'], rows);
                  onNotify('Табель експортовано (CSV).', 'success');
                }}
                className="tc-btn-ghost !py-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          <section className="tc-panel p-5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">Загальна успішність</span>
              <strong className="sd-text-accent font-mono tabular-nums">
                {semProgress.count > 0
                  ? `${semProgress.avg.toFixed(1)} / 12 (${semProgress.percent}%)`
                  : '0%'}
              </strong>
            </div>
            <div className="tc-progress mt-3">
              <div className="tc-progress-fill" style={{ width: `${semProgress.percent}%` }} />
            </div>
          </section>

          {semProgress.count === 0 ? (
            <div className="tc-empty-dashed p-10 text-center">
              <Award className="sd-text-muted mx-auto h-7 w-7 opacity-60" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold">Семестрові оцінки ще не виставлено</p>
              <p className="sd-text-muted mt-1 text-xs">
                Коли вчитель заповнить табель, оцінки автоматично зʼявляться тут.
              </p>
            </div>
          ) : (
            <section className="tc-panel overflow-hidden">
              {allSubjects.map((subj) => {
                const val = studentSemester[cleanSub(subj)];
                if (!val) return null;
                return (
                  <div
                    key={subj}
                    className="sd-row flex items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div>
                      <div className="text-sm font-semibold">{subj}</div>
                      <div className="sd-text-muted text-xs">{getGradeLevelLabel(Number(val))}</div>
                    </div>
                    <span
                      className={`inline-flex h-8 min-w-11 items-center justify-center rounded-md px-3 font-mono text-sm font-bold tabular-nums ${getGradeColorClasses(
                        Number(val)
                      )}`}
                    >
                      {val}
                    </span>
                  </div>
                );
              })}
            </section>
          )}
        </div>
      )}

      {/* =================================================================
          5. НОТАТКИ ТА СПРАВИ (NOTES)
          ================================================================= */}
      {activeTab === 'notes' && (
        <div className="space-y-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Нотатки та справи</h1>
            <p className="sd-text-muted mt-0.5 text-sm">
              Особистий список завдань, підготовки до контрольних і нагадувань.
            </p>
          </div>

          <form onSubmit={handleAddNote} className="tc-panel space-y-3 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <input
                type="text"
                value={newNoteText}
                onChange={(e) => setNewNoteText(e.target.value)}
                placeholder="Що потрібно зробити? Наприклад, вивчити вірш з укр. літератури..."
                aria-label="Текст нотатки"
                className="tc-input sm:col-span-6"
              />
              <select
                value={newNoteTag}
                onChange={(e) => setNewNoteTag(e.target.value as NoteTag)}
                aria-label="Мітка"
                className="tc-input sm:col-span-2"
              >
                {NOTE_TAGS.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={newNoteDue}
                onChange={(e) => setNewNoteDue(e.target.value)}
                aria-label="Дата"
                className="tc-input sm:col-span-2"
              />
              <button type="submit" className="tc-btn-primary sm:col-span-2">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Додати</span>
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Усі (${notes.length})` },
                  { id: 'active', label: `Активні (${activeNotesCount})` },
                  { id: 'done', label: `Виконані (${doneNotesCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setNoteFilter(f.id)}
                  className={
                    noteFilter === f.id
                      ? 'tc-btn-primary !px-3 !py-1.5 text-xs'
                      : 'tc-btn-ghost !px-3 !py-1.5 text-xs'
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>

            {doneNotesCount > 0 && (
              <button
                type="button"
                onClick={() => setNotes((prev) => prev.filter((n) => !n.done))}
                className="sd-text-muted text-xs font-semibold hover:underline"
              >
                Очистити виконані
              </button>
            )}
          </div>

          {filteredNotes.length === 0 ? (
            <div className="tc-empty-dashed p-10 text-center">
              <StickyNote className="sd-text-muted mx-auto h-7 w-7 opacity-60" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold">Список порожній</p>
              <p className="sd-text-muted mt-1 text-xs">
                Додай свою першу нотатку або нагадування вище.
              </p>
            </div>
          ) : (
            <section className="tc-panel overflow-hidden">
              {filteredNotes.map((note) => (
                <div
                  key={note.id}
                  className="sd-row sd-row-hover flex items-center justify-between gap-3 px-5 py-3"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setNotes((prev) =>
                        prev.map((item) =>
                          item.id === note.id ? { ...item, done: !item.done } : item
                        )
                      )
                    }
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    {note.done ? (
                      <CheckCircle2 className="sd-text-success h-4 w-4 shrink-0" />
                    ) : (
                      <Circle className="sd-text-muted h-4 w-4 shrink-0 opacity-60" />
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-medium ${
                          note.done ? 'line-through opacity-55' : ''
                        }`}
                      >
                        {note.text}
                      </div>
                      <div className="sd-text-muted mt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="tc-badge !py-0 !text-[10px]">{note.tag}</span>
                        {note.dueDate && <span className="font-mono">{note.dueDate}</span>}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotes((prev) => prev.filter((item) => item.id !== note.id))}
                    aria-label="Видалити нотатку"
                    className="sd-icon-btn"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {/* =================================================================
          6. НАЛАШТУВАННЯ (ОДНАКОВА ПЛАСКА СІТКА 50 ТЕМ + LIQUID GLASS + НОВІ ОПЦІЇ)
          ================================================================= */}
      {activeTab === 'settings' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Налаштування</h1>
              <p className="sd-text-muted mt-0.5 text-sm">
                Оформлення, Liquid Glass, шрифти, мета навчання та всі {THEMES.length} тем.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportMyGradesCsv}
                className="tc-btn-ghost !py-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Експорт оцінок</span>
              </button>
              <button
                type="button"
                onClick={onResetPrefs}
                className="tc-btn-ghost !py-1.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Скинути</span>
              </button>
            </div>
          </div>

          <section className="tc-panel divide-y sd-border overflow-hidden">
            <div className="flex items-center justify-between gap-4 px-5 py-3.5">
              <div>
                <div className="text-sm font-semibold">Liquid Glass</div>
                <div className="sd-text-muted text-xs">Прозорі скляні панелі з розмиттям</div>
              </div>
              <label className="sd-switch">
                <input
                  type="checkbox"
                  checked={prefs.glass}
                  onChange={(e) => onUpdatePrefs({ glass: e.target.checked })}
                />
                <span className="sd-slider" />
              </label>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-3.5">
              <div>
                <div className="text-sm font-semibold">Анімації</div>
                <div className="sd-text-muted text-xs">Плавні переходи та мерехтіння прогресу</div>
              </div>
              <label className="sd-switch">
                <input
                  type="checkbox"
                  checked={prefs.anim}
                  onChange={(e) => onUpdatePrefs({ anim: e.target.checked })}
                />
                <span className="sd-slider" />
              </label>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-3.5">
              <div>
                <div className="text-sm font-semibold">Частинки</div>
                <div className="sd-text-muted text-xs">Делікатний анімований фон</div>
              </div>
              <label className="sd-switch">
                <input
                  type="checkbox"
                  checked={prefs.particles}
                  onChange={(e) => onUpdatePrefs({ particles: e.target.checked })}
                />
                <span className="sd-slider" />
              </label>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-3.5">
              <div>
                <div className="text-sm font-semibold">Приватність оцінок</div>
                <div className="sd-text-muted text-xs">Розмивати бали до натискання</div>
              </div>
              <label className="sd-switch">
                <input
                  type="checkbox"
                  checked={prefs.privacyBlur}
                  onChange={(e) => onUpdatePrefs({ privacyBlur: e.target.checked })}
                />
                <span className="sd-slider" />
              </label>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-3.5">
              <div>
                <div className="text-sm font-semibold">Компактний режим</div>
                <div className="sd-text-muted text-xs">Менші відступи, більше інформації на екрані</div>
              </div>
              <label className="sd-switch">
                <input
                  type="checkbox"
                  checked={prefs.compact}
                  onChange={(e) => onUpdatePrefs({ compact: e.target.checked })}
                />
                <span className="sd-slider" />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="pref-font" className="sd-text-muted mb-1 block text-xs font-semibold">
                  Шрифт
                </label>
                <select
                  id="pref-font"
                  value={prefs.font}
                  onChange={(e) => onUpdatePrefs({ font: e.target.value as FontId })}
                  className="tc-input"
                >
                  {FONTS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pref-scale" className="sd-text-muted mb-1 block text-xs font-semibold">
                  Розмір тексту
                </label>
                <select
                  id="pref-scale"
                  value={prefs.fontSize}
                  onChange={(e) => onUpdatePrefs({ fontSize: e.target.value as TextScaleId })}
                  className="tc-input"
                >
                  <option value="compact">Компактний</option>
                  <option value="normal">Звичайний</option>
                  <option value="large">Великий</option>
                </select>
              </div>
              <div>
                <label htmlFor="pref-radius" className="sd-text-muted mb-1 block text-xs font-semibold">
                  Кути карток
                </label>
                <select
                  id="pref-radius"
                  value={prefs.radius}
                  onChange={(e) => onUpdatePrefs({ radius: e.target.value as RadiusId })}
                  className="tc-input"
                >
                  <option value="sharp">Чіткі</option>
                  <option value="normal">Стандартні</option>
                  <option value="soft">Округлі</option>
                </select>
              </div>
              <div>
                <label htmlFor="pref-target" className="sd-text-muted mb-1 block text-xs font-semibold">
                  Мета середнього бала: <span className="sd-text font-mono">{prefs.targetAvg}</span>
                </label>
                <input
                  id="pref-target"
                  type="range"
                  min={1}
                  max={12}
                  step={0.5}
                  value={prefs.targetAvg}
                  onChange={(e) => onUpdatePrefs({ targetAvg: Number(e.target.value) })}
                  className="mt-2.5 w-full accent-[var(--accent)]"
                />
              </div>
            </div>
          </section>

          {/* Flat ungrouped 50-theme grid */}
          <section className="tc-panel overflow-hidden">
            <div className="tc-panel-header flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Palette className="sd-text-accent h-4 w-4" aria-hidden="true" />
                <span>
                  Усі теми ({filteredThemes.length} / {THEMES.length})
                </span>
              </div>
              <div className="relative w-full sm:w-64">
                <Search
                  className="sd-text-muted pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={themeSearch}
                  onChange={(e) => setThemeSearch(e.target.value)}
                  placeholder="Пошук теми..."
                  aria-label="Пошук теми"
                  className="tc-input !py-1.5 !pl-8 text-xs"
                />
              </div>
            </div>
            <div className="p-5">
              {filteredThemes.length === 0 ? (
                <p className="sd-text-muted py-6 text-center text-xs">
                  За запитом «{themeSearch}» тем не знайдено.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {filteredThemes.map((t) => {
                    const active = prefs.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onUpdatePrefs({ theme: t.id })}
                        aria-pressed={active}
                        className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-transform hover:scale-[1.02]"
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
          </section>
        </div>
      )}
    </div>
  );
}
