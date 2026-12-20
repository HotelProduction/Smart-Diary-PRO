import {
  AchievementBadge,
  DayKey,
  DAYS_OF_WEEK,
  GradeHistoryEntry,
  GradeLevel,
  HistoryMap,
  LessonQuiz,
  LessonTask,
  QuizQuestion,
  ScheduleGradesMap,
  StudentRecord,
  SubjectSummary,
  StudentStats,
  WeekSchedule,
  WeekTasksMap,
  WeekVariantTasksMap,
} from '../types/diary';

export const DEFAULT_SUBJECTS: readonly string[] = [
  'Історія',
  'Математика',
  'Фізкультура',
  'Інформатика',
  'Географія',
  'Пізнаємо природу',
  'Англійська',
  'Укр. література',
  'Укр. мова',
  'Музика',
  'Образотворче мистецтво',
];

export const DEFAULT_SCHEDULE: WeekSchedule = {
  Пн: ['Історія', 'Математика', 'Фізкультура', 'Інформатика'],
  Вт: ['Географія', 'Пізнаємо природу', 'Англійська', 'Математика'],
  Ср: ['Укр. література', 'Фізкультура', 'Математика', 'Укр. мова'],
  Чт: ['Пізнаємо природу', 'Англійська', 'Математика', 'Музика'],
  Пт: ['Укр. література', 'Образотворче мистецтво', 'Інформатика', 'Фізкультура'],
};

/**
 * Strips leading emojis and non-letter/non-number punctuation so subjects from the
 * legacy app (e.g., "📜 Історія") and clean subjects ("Історія") share identical keys.
 */
export function cleanSub(name: string): string {
  return String(name ?? '')
    .replace(/[^\w\sа-яіїєґА-ЯІЇЄҐ.ʼ'-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns a clean display name without emoji prefixes while preserving Ukrainian punctuation.
 */
export function displaySubjectName(name: string): string {
  const cleaned = cleanSub(name);
  return cleaned || String(name ?? '').trim();
}

export function sanitizeFirebaseKey(raw: string): string {
  return String(raw ?? '')
    .trim()
    .replace(/[.#$/[\]]/g, '_');
}

export function createClassId(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9а-яіїєґ-]/gi, '');
  return base || `class-${Date.now()}`;
}

export function cloneSchedule(schedule: WeekSchedule): WeekSchedule {
  return {
    Пн: [...(schedule.Пн ?? [])],
    Вт: [...(schedule.Вт ?? [])],
    Ср: [...(schedule.Ср ?? [])],
    Чт: [...(schedule.Чт ?? [])],
    Пт: [...(schedule.Пт ?? [])],
  };
}

export function normalizeSchedule(raw: Partial<WeekSchedule> | null | undefined): WeekSchedule {
  const result: WeekSchedule = { Пн: [], Вт: [], Ср: [], Чт: [], Пт: [] };
  if (!raw || typeof raw !== 'object') {
    return cloneSchedule(DEFAULT_SCHEDULE);
  }
  for (const day of DAYS_OF_WEEK) {
    const dayItems = raw[day];
    if (Array.isArray(dayItems)) {
      result[day] = dayItems
        .filter((s): s is string => typeof s === 'string' && displaySubjectName(s).length > 0)
        .map(displaySubjectName);
    }
  }
  return result;
}

export function getAllSubjectsFromSchedule(schedule: WeekSchedule, extra: string[] = []): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  const add = (subj: string) => {
    const clean = displaySubjectName(subj);
    if (!clean) return;
    const key = cleanSub(clean).toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      ordered.push(clean);
    }
  };
  for (const day of DAYS_OF_WEEK) {
    for (const s of schedule[day] ?? []) add(s);
  }
  for (const s of extra) add(s);
  for (const s of DEFAULT_SUBJECTS) add(s);
  return ordered;
}

export function getWeekKey(offset = 0, refDate: Date = new Date()): string {
  const day = (refDate.getDay() + 6) % 7;
  const monday = new Date(
    refDate.getFullYear(),
    refDate.getMonth(),
    refDate.getDate() - day + offset * 7
  );
  const y = monday.getFullYear();
  const m = String(monday.getMonth() + 1).padStart(2, '0');
  const d = String(monday.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatWeekRange(weekKey: string, offset?: number): string {
  const parts = weekKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return weekKey;
  const monday = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  const friday = new Date(monday);
  friday.setDate(friday.getDate() + 4);
  const fmt = (dt: Date) =>
    dt.toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' });
  const range = `${fmt(monday)} — ${fmt(friday)}`;
  if (offset === 0) return `Поточний тиждень · ${range}`;
  if (offset === -1) return `Минулий тиждень · ${range}`;
  if (offset === 1) return `Наступний тиждень · ${range}`;
  return range;
}

export function getIsoDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDateForWeekDay(weekKey: string, day: DayKey): string {
  const parts = weekKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const idx = DAYS_OF_WEEK.indexOf(day);
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + (idx >= 0 ? idx : 0), 12, 0, 0);
  return dt.toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit' });
}

export function parseDateToIso(entry: GradeHistoryEntry): string | null {
  if (entry.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(entry.isoDate)) {
    return entry.isoDate;
  }
  const raw = String(entry.date ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  // Handle DD.MM.YYYY (Ukrainian locale)
  const ukMatch = raw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (ukMatch) {
    return `${ukMatch[3]}-${ukMatch[2].padStart(2, '0')}-${ukMatch[1].padStart(2, '0')}`;
  }
  // Handle MM/DD/YYYY (US locale fallback from legacy browser)
  const usMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (usMatch) {
    return `${usMatch[3]}-${usMatch[1].padStart(2, '0')}-${usMatch[2].padStart(2, '0')}`;
  }
  return null;
}

export function validateGrade(raw: string | number): { valid: boolean; value?: number; error?: string } {
  if (raw === '' || raw === null || raw === undefined) {
    return { valid: false, error: 'Введіть оцінку від 1 до 12.' };
  }
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isInteger(num) || num < 1 || num > 12) {
    return { valid: false, error: 'Оцінка має бути цілим числом від 1 до 12.' };
  }
  return { valid: true, value: num };
}

export function parseGradesList(raw: string | number | null | undefined): number[] {
  if (raw === null || raw === undefined || raw === '') return [];
  return String(raw)
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 12);
}

export function appendGradeValue(raw: string | number | null | undefined, grade: number): string {
  const existing = parseGradesList(raw);
  existing.push(grade);
  return existing.join(', ');
}

export function removeGradeValueAt(
  raw: string | number | null | undefined,
  index: number
): string | null {
  const existing = parseGradesList(raw);
  if (index < 0 || index >= existing.length) return existing.length ? existing.join(', ') : null;
  existing.splice(index, 1);
  return existing.length ? existing.join(', ') : null;
}

export function getGradeLevel(grade: number): GradeLevel {
  if (grade >= 10) return 'high';
  if (grade >= 7) return 'sufficient';
  if (grade >= 4) return 'average';
  return 'initial';
}

export function getGradeLevelLabel(grade: number): string {
  if (grade >= 10) return 'Високий';
  if (grade >= 7) return 'Достатній';
  if (grade >= 4) return 'Середній';
  return 'Початковий';
}

export function getGradeColorClasses(grade: number): string {
  const level = getGradeLevel(grade);
  switch (level) {
    case 'high':
      return 'grade-chip-high';
    case 'sufficient':
      return 'grade-chip-sufficient';
    case 'average':
      return 'grade-chip-average';
    case 'initial':
      return 'grade-chip-initial';
  }
}

export function getGradeTextColor(grade: number): string {
  const level = getGradeLevel(grade);
  switch (level) {
    case 'high':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'sufficient':
      return 'text-blue-700 dark:text-blue-400';
    case 'average':
      return 'text-amber-700 dark:text-amber-400';
    case 'initial':
      return 'text-red-700 dark:text-red-400';
  }
}

export function calculateStreak(isoDates: string[], refDate: Date = new Date()): number {
  const unique = new Set(isoDates);
  if (unique.size === 0) return 0;

  let streak = 0;
  const cursor = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  // Allow streak to start today or yesterday
  if (!unique.has(getIsoDateString(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!unique.has(getIsoDateString(cursor))) {
      return 0;
    }
  }
  while (unique.has(getIsoDateString(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function calculateStudentStats(
  historyMap: Record<string, GradeHistoryEntry> | null | undefined,
  refDate: Date = new Date()
): StudentStats {
  const entries = Object.values(historyMap ?? {});
  let total = 0;
  let sum = 0;
  let perfect = 0;
  const activeDatesSet = new Set<string>();

  for (const e of entries) {
    const g = Number(e.grade);
    if (Number.isFinite(g) && g >= 1 && g <= 12) {
      total++;
      sum += g;
      if (g === 12) perfect++;
      const iso = parseDateToIso(e);
      if (iso) activeDatesSet.add(iso);
    }
  }

  const activeDates = Array.from(activeDatesSet).sort();
  return {
    total,
    avg: total > 0 ? Number((sum / total).toFixed(1)) : 0,
    perfect,
    streak: calculateStreak(activeDates, refDate),
    activeDates,
  };
}

export function calculateSubjectSummaries(
  historyMap: Record<string, GradeHistoryEntry> | null | undefined,
  subjects: string[]
): SubjectSummary[] {
  const grouped = new Map<string, GradeHistoryEntry[]>();
  const labelMap = new Map<string, string>();

  for (const s of subjects) {
    const clean = displaySubjectName(s);
    const key = cleanSub(clean);
    labelMap.set(key, clean);
    if (!grouped.has(key)) grouped.set(key, []);
  }

  const rawEntries = Object.entries(historyMap ?? {}).map(([id, entry]) => ({
    ...entry,
    id,
  }));

  for (const entry of rawEntries) {
    const key = cleanSub(entry.subject);
    if (!key) continue;
    if (!grouped.has(key)) {
      grouped.set(key, []);
      labelMap.set(key, displaySubjectName(entry.subject));
    }
    grouped.get(key)!.push(entry);
  }

  const summaries: SubjectSummary[] = [];
  for (const [key, entries] of grouped.entries()) {
    const validGrades = entries
      .map((e) => Number(e.grade))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 12);

    const count = validGrades.length;
    const sum = validGrades.reduce((a, b) => a + b, 0);
    const avg = count > 0 ? Number((sum / count).toFixed(1)) : 0;
    const highest = count > 0 ? Math.max(...validGrades) : 0;
    const lowest = count > 0 ? Math.min(...validGrades) : 0;

    let trend: SubjectSummary['trend'] = 'none';
    if (count >= 2) {
      const last = validGrades[count - 1];
      const prev = validGrades[count - 2];
      trend = last > prev ? 'up' : last < prev ? 'down' : 'flat';
    }

    summaries.push({
      subject: labelMap.get(key) ?? key,
      key,
      grades: entries,
      count,
      avg,
      highest,
      lowest,
      trend,
    });
  }

  return summaries;
}

export function calculateSemesterProgress(
  semMap: Record<string, number> | null | undefined,
  subjects: string[]
): { count: number; avg: number; percent: number } {
  const data = semMap ?? {};
  let sum = 0;
  let count = 0;
  const seenKeys = new Set<string>();

  for (const fs of subjects) {
    const key = cleanSub(fs);
    seenKeys.add(key);
    const g = Number(data[key]);
    if (Number.isInteger(g) && g >= 1 && g <= 12) {
      sum += g;
      count++;
    }
  }
  // Include any legacy semester entries not in current schedule
  for (const [key, raw] of Object.entries(data)) {
    if (seenKeys.has(key)) continue;
    const g = Number(raw);
    if (Number.isInteger(g) && g >= 1 && g <= 12) {
      sum += g;
      count++;
    }
  }
  const avg = count > 0 ? Number((sum / count).toFixed(1)) : 0;
  const percent = count > 0 ? Math.round((sum / (count * 12)) * 100) : 0;
  return { count, avg, percent };
}

export function computeBadges(stats: StudentStats): AchievementBadge[] {
  return [
    {
      id: 'first-grade',
      title: 'Перший крок',
      description: 'Отримати першу оцінку в щоденнику',
      unlocked: stats.total >= 1,
      progressText: `${Math.min(stats.total, 1)} / 1`,
    },
    {
      id: 'active-10',
      title: 'Стабільний темп',
      description: 'Накопичити щонайменше 10 оцінок',
      unlocked: stats.total >= 10,
      progressText: `${Math.min(stats.total, 10)} / 10`,
    },
    {
      id: 'honor-roll',
      title: 'Високий рівень',
      description: 'Середній бал 10.0 або вище',
      unlocked: stats.total > 0 && stats.avg >= 10,
      progressText: `${stats.avg.toFixed(1)} / 10.0`,
    },
    {
      id: 'perfect-3',
      title: 'Три дванадцятки',
      description: 'Отримати 3 оцінки «12»',
      unlocked: stats.perfect >= 3,
      progressText: `${Math.min(stats.perfect, 3)} / 3`,
    },
    {
      id: 'streak-5',
      title: 'Серія 5 днів',
      description: 'Отримувати оцінки 5 днів поспіль',
      unlocked: stats.streak >= 5,
      progressText: `${Math.min(stats.streak, 5)} / 5`,
    },
    {
      id: 'veteran-50',
      title: 'Пів сотні оцінок',
      description: 'Досягти 50 оцінок за навчання',
      unlocked: stats.total >= 50,
      progressText: `${Math.min(stats.total, 50)} / 50`,
    },
  ];
}

/**
 * Merges class-wide tasks and student-specific legacy tasks so every student in a class
 * always sees tasks published for their class, even if they registered afterwards.
 */
export function mergeTasksForLesson(
  classTasks: WeekTasksMap | null | undefined,
  studentTasks: WeekTasksMap | null | undefined,
  weekKey: string,
  day: DayKey,
  subject: string
): LessonTask | null {
  const key = cleanSub(subject);
  const classTask = classTasks?.[weekKey]?.[day]?.[key];
  const personalTask = studentTasks?.[weekKey]?.[day]?.[key];

  if (!classTask && !personalTask) return null;

  const classwork = classTask?.classwork?.trim() || personalTask?.classwork?.trim() || '';
  const homework = classTask?.homework?.trim() || personalTask?.homework?.trim() || '';
  if (!classwork && !homework) return null;

  return {
    classwork,
    homework,
    updatedAt: classTask?.updatedAt || personalTask?.updatedAt,
    author: classTask?.author || personalTask?.author,
  };
}

export type ScheduleEditAction =
  | { type: 'add'; subject: string }
  | { type: 'remove'; index: number }
  | { type: 'moveUp'; index: number }
  | { type: 'moveDown'; index: number }
  | { type: 'rename'; index: number; subject: string };

export function updateScheduleDay(
  schedule: WeekSchedule,
  day: DayKey,
  action: ScheduleEditAction
): WeekSchedule {
  const next = cloneSchedule(schedule);
  const list = next[day];

  switch (action.type) {
    case 'add': {
      const cleaned = displaySubjectName(action.subject);
      if (cleaned) list.push(cleaned);
      break;
    }
    case 'remove': {
      if (action.index >= 0 && action.index < list.length) {
        list.splice(action.index, 1);
      }
      break;
    }
    case 'moveUp': {
      if (action.index > 0 && action.index < list.length) {
        const tmp = list[action.index - 1];
        list[action.index - 1] = list[action.index];
        list[action.index] = tmp;
      }
      break;
    }
    case 'moveDown': {
      if (action.index >= 0 && action.index < list.length - 1) {
        const tmp = list[action.index + 1];
        list[action.index + 1] = list[action.index];
        list[action.index] = tmp;
      }
      break;
    }
    case 'rename': {
      const cleaned = displaySubjectName(action.subject);
      if (cleaned && action.index >= 0 && action.index < list.length) {
        list[action.index] = cleaned;
      }
      break;
    }
  }
  return next;
}

export function getMonthCalendarDays(year: number, monthIndex: number): Array<{ day: number | null; iso: string | null }> {
  const firstDay = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const startOffset = firstDay === 0 ? 6 : firstDay - 1;
  const cells: Array<{ day: number | null; iso: string | null }> = [];

  for (let i = 0; i < startOffset; i++) {
    cells.push({ day: null, iso: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ day: d, iso });
  }
  return cells;
}

/**
 * Ensures grades present in `scheduleByWeek` are represented in a student's history map
 * even if the separate `history` node was cleared or written by a legacy client.
 * Exact (week, day, subject, grade) matches and legacy (subject, grade) matches without
 * week/day are deduplicated so existing history records are never doubled.
 */
export function reconcileHistoryFromSchedule(
  historyMap: HistoryMap | null | undefined,
  scheduleByWeek: ScheduleGradesMap | null | undefined
): HistoryMap {
  const result: HistoryMap = {};
  const baseHistory = historyMap ?? {};
  const baseSchedule = scheduleByWeek ?? {};
  const allStudents = new Set<string>([
    ...Object.keys(baseHistory),
    ...Object.keys(baseSchedule),
  ]);

  for (const login of allStudents) {
    const existing = baseHistory[login] ?? {};
    const studentWeeks = baseSchedule[login];
    if (!studentWeeks || typeof studentWeeks !== 'object') {
      if (Object.keys(existing).length > 0) result[login] = existing;
      continue;
    }

    const exactCounts = new Map<string, number>();
    const legacyCounts = new Map<string, number>();
    for (const entry of Object.values(existing)) {
      const g = Number(entry.grade);
      if (!Number.isInteger(g) || g < 1 || g > 12) continue;
      const subKey = cleanSub(entry.subject);
      if (entry.week && entry.day) {
        const k = `${entry.week}|${entry.day}|${subKey}|${g}`;
        exactCounts.set(k, (exactCounts.get(k) ?? 0) + 1);
      } else {
        const k = `${subKey}|${g}`;
        legacyCounts.set(k, (legacyCounts.get(k) ?? 0) + 1);
      }
    }

    const merged: Record<string, GradeHistoryEntry> = { ...existing };
    let added = false;

    for (const weekKey of Object.keys(studentWeeks).sort()) {
      const weekObj = studentWeeks[weekKey];
      if (!weekObj || typeof weekObj !== 'object') continue;
      const parts = weekKey.split('-').map(Number);
      const validWeek = parts.length === 3 && !parts.some(Number.isNaN);

      for (const day of DAYS_OF_WEEK) {
        const dayObj = weekObj[day];
        if (!dayObj || typeof dayObj !== 'object') continue;
        const dayIdx = DAYS_OF_WEEK.indexOf(day);
        const dt = validWeek
          ? new Date(parts[0], parts[1] - 1, parts[2] + (dayIdx >= 0 ? dayIdx : 0), 12, 0, 0)
          : null;
        const isoDate = dt ? getIsoDateString(dt) : undefined;
        const formattedDate = dt ? dt.toLocaleDateString('uk-UA') : weekKey;

        for (const [rawSub, rawGrades] of Object.entries(dayObj)) {
          const displaySub = displaySubjectName(rawSub);
          const subKey = cleanSub(displaySub);
          const grades = parseGradesList(rawGrades);

          grades.forEach((grade, idx) => {
            const exactKey = `${weekKey}|${day}|${subKey}|${grade}`;
            const ec = exactCounts.get(exactKey) ?? 0;
            if (ec > 0) {
              exactCounts.set(exactKey, ec - 1);
              return;
            }
            const legKey = `${subKey}|${grade}`;
            const lc = legacyCounts.get(legKey) ?? 0;
            if (lc > 0) {
              legacyCounts.set(legKey, lc - 1);
              return;
            }
            const synthKey = `sched_${weekKey}_${day}_${subKey}_${idx}`;
            merged[synthKey] = {
              subject: displaySub,
              grade,
              date: formattedDate,
              ...(isoDate ? { isoDate } : {}),
              week: weekKey,
              day,
            };
            added = true;
          });
        }
      }
    }

    if (added || Object.keys(merged).length > 0) {
      result[login] = added ? merged : existing;
    }
  }

  return result;
}

/**
 * Computes a student's 1-based position in their class's alphabetical (uk-UA) roster
 * and assigns Variant 1 to odd positions (1, 3, 5...) and Variant 2 to even positions (2, 4, 6...).
 */
export function getStudentRosterInfo(
  users: Record<string, StudentRecord>,
  classId: string | null | undefined,
  studentLogin: string
): { number: number; variant: 1 | 2; total: number } | null {
  if (!classId) return null;
  const roster = Object.values(users)
    .filter((u) => u.classId === classId)
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk-UA'));
  const idx = roster.findIndex((u) => u.login === studentLogin);
  if (idx === -1) return null;
  const number = idx + 1;
  return {
    number,
    variant: number % 2 === 1 ? 1 : 2,
    total: roster.length,
  };
}

export interface ResolvedLessonTask {
  primary: LessonTask | null;
  classTask: LessonTask | null;
  variantTask: LessonTask | null;
  individualTask: LessonTask | null;
  source: 'individual' | 'variant' | 'class' | 'none';
  variant: 1 | 2 | null;
  rosterNumber: number | null;
  badge: string | null;
}

/**
 * Resolves the task a student sees for a lesson using priority:
 * individual > parity variant (odd=V1, even=V2) > general class/legacy task.
 */
export function resolveLessonTask(params: {
  classTasks: WeekTasksMap | null | undefined;
  classTaskVariants: WeekVariantTasksMap | null | undefined;
  individualTasks: WeekTasksMap | null | undefined;
  legacyPersonalTasks: WeekTasksMap | null | undefined;
  weekKey: string;
  day: DayKey;
  subject: string;
  rosterInfo: { number: number; variant: 1 | 2; total: number } | null;
}): ResolvedLessonTask {
  const key = cleanSub(params.subject);
  const classBase = mergeTasksForLesson(
    params.classTasks,
    params.legacyPersonalTasks,
    params.weekKey,
    params.day,
    params.subject
  );

  const indRaw = params.individualTasks?.[params.weekKey]?.[params.day]?.[key] ?? null;
  const indTask =
    indRaw && (indRaw.classwork?.trim() || indRaw.homework?.trim())
      ? {
          classwork: indRaw.classwork?.trim() || '',
          homework: indRaw.homework?.trim() || '',
          updatedAt: indRaw.updatedAt,
          author: indRaw.author,
          targetMode: 'individual' as const,
        }
      : null;

  const varEntry = params.classTaskVariants?.[params.weekKey]?.[params.day]?.[key] ?? null;
  const assignedVariant = params.rosterInfo?.variant ?? null;
  const varRaw = varEntry && assignedVariant
    ? assignedVariant === 1
      ? varEntry.variant1
      : varEntry.variant2
    : null;
  const varTask =
    varRaw && (varRaw.classwork?.trim() || varRaw.homework?.trim())
      ? {
          classwork: varRaw.classwork?.trim() || '',
          homework: varRaw.homework?.trim() || '',
          updatedAt: varEntry?.updatedAt || varRaw.updatedAt,
          author: varEntry?.author || varRaw.author,
          targetMode: 'variants' as const,
          variant: assignedVariant ?? undefined,
        }
      : null;

  if (indTask) {
    return {
      primary: indTask,
      classTask: classBase,
      variantTask: varTask,
      individualTask: indTask,
      source: 'individual',
      variant: assignedVariant,
      rosterNumber: params.rosterInfo?.number ?? null,
      badge: 'Особисте',
    };
  }
  if (varTask && assignedVariant) {
    return {
      primary: varTask,
      classTask: classBase,
      variantTask: varTask,
      individualTask: null,
      source: 'variant',
      variant: assignedVariant,
      rosterNumber: params.rosterInfo?.number ?? null,
      badge: `Варіант ${assignedVariant}`,
    };
  }
  if (classBase) {
    return {
      primary: classBase,
      classTask: classBase,
      variantTask: null,
      individualTask: null,
      source: 'class',
      variant: assignedVariant,
      rosterNumber: params.rosterInfo?.number ?? null,
      badge: null,
    };
  }
  return {
    primary: null,
    classTask: null,
    variantTask: null,
    individualTask: null,
    source: 'none',
    variant: assignedVariant,
    rosterNumber: params.rosterInfo?.number ?? null,
    badge: null,
  };
}

/**
 * Checks whether a quiz applies to the given student and returns the exact questions
 * (handling odd/even variants and individual assignments).
 */
export function resolveQuizForStudent(
  quiz: LessonQuiz,
  studentLogin: string,
  rosterVariant: 1 | 2 | null
): { questions: QuizQuestion[]; variant: 0 | 1 | 2 } | null {
  if (quiz.targetMode === 'individual') {
    if (quiz.targetStudentLogin !== studentLogin) return null;
    return { questions: quiz.questions ?? [], variant: 0 };
  }
  if (quiz.targetMode === 'variants') {
    const v: 1 | 2 = rosterVariant ?? 1;
    const qs =
      v === 1
        ? (quiz.variant1Questions?.length ? quiz.variant1Questions : quiz.questions)
        : (quiz.variant2Questions?.length ? quiz.variant2Questions : quiz.questions);
    return { questions: qs ?? [], variant: v };
  }
  return { questions: quiz.questions ?? [], variant: 0 };
}

/**
 * Grades a student's selected option indices on the Ukrainian 12-point scale.
 */
export function gradeQuizAnswers(
  questions: QuizQuestion[],
  answers: number[]
): { correctCount: number; totalCount: number; grade12: number } {
  const totalCount = questions.length;
  if (totalCount === 0) return { correctCount: 0, totalCount: 0, grade12: 1 };
  let correctCount = 0;
  for (let i = 0; i < totalCount; i++) {
    if (answers[i] === questions[i].correctIndex) correctCount += 1;
  }
  const raw = Math.round((correctCount / totalCount) * 12);
  const grade12 = Math.max(1, Math.min(12, raw));
  return { correctCount, totalCount, grade12 };
}


