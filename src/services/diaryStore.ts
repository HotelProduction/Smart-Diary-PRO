import {
  ref,
  onValue,
  set,
  get,
  push,
  remove,
  update,
  Unsubscribe,
} from 'firebase/database';
import { rtdb } from './firebaseDb';
import {
  DayKey,
  FullDatabaseSnapshot,
  GradeHistoryEntry,
  LessonQuiz,
  LessonTask,
  QuizSubmission,
  SchoolClass,
  StudentRecord,
  WeekSchedule,
} from '../types/diary';
import {
  appendGradeValue,
  cleanSub,
  cloneSchedule,
  createClassId,
  DEFAULT_SCHEDULE,
  displaySubjectName,
  getIsoDateString,
  normalizeSchedule,
  reconcileHistoryFromSchedule,
  removeGradeValueAt,
  sanitizeFirebaseKey,
} from '../utils/diaryLogic';

const EMPTY_SNAPSHOT: FullDatabaseSnapshot = {
  users: {},
  classes: {},
  classSchedules: {},
  classTasks: {},
  classTaskVariants: {},
  individualTasks: {},
  classQuizzes: {},
  quizSubmissions: {},
  tasks: {},
  scheduleByWeek: {},
  history: {},
  semesters: {},
  weekHistory: {},
};

export function createEmptySnapshot(): FullDatabaseSnapshot {
  return structuredClone(EMPTY_SNAPSHOT);
}

/**
 * Subscribe to the whole database tree once per session so the teacher cabinet
 * has instant class lists, rosters, schedules, gradebooks, and live updates.
 */
export function subscribeToDatabase(
  onData: (snapshot: FullDatabaseSnapshot) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const rootRef = ref(rtdb, '/');
  return onValue(
    rootRef,
    (snap) => {
      const val = (snap.val() ?? {}) as Partial<FullDatabaseSnapshot>;
      const normalizedSchedules: Record<string, WeekSchedule> = {};
      for (const [classId, rawSched] of Object.entries(val.classSchedules ?? {})) {
        normalizedSchedules[classId] = normalizeSchedule(rawSched);
      }

      const rawScheduleByWeek = val.scheduleByWeek ?? {};
      const reconciledHistory = reconcileHistoryFromSchedule(val.history, rawScheduleByWeek);

      onData({
        users: val.users ?? {},
        classes: val.classes ?? {},
        classSchedules: normalizedSchedules,
        classTasks: val.classTasks ?? {},
        classTaskVariants: val.classTaskVariants ?? {},
        individualTasks: val.individualTasks ?? {},
        classQuizzes: val.classQuizzes ?? {},
        quizSubmissions: val.quizSubmissions ?? {},
        tasks: val.tasks ?? {},
        scheduleByWeek: rawScheduleByWeek,
        history: reconciledHistory,
        semesters: val.semesters ?? {},
        weekHistory: val.weekHistory ?? {},
      });
    },
    (error) => {
      onError(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function registerOrUpdateStudent(
  rawLogin: string,
  fullName: string,
  classId?: string
): Promise<StudentRecord> {
  const login = sanitizeFirebaseKey(rawLogin);
  const existingSnap = await get(ref(rtdb, `users/${login}`));
  const existing = existingSnap.val() as StudentRecord | null;

  const record: StudentRecord = {
    login,
    fullName: fullName.trim() || existing?.fullName || login,
    ...(classId ? { classId } : existing?.classId ? { classId: existing.classId } : {}),
  };

  await set(ref(rtdb, `users/${login}`), record);
  return record;
}

export async function assignStudentToClass(
  login: string,
  classId: string | null
): Promise<void> {
  const safeLogin = sanitizeFirebaseKey(login);
  if (classId) {
    await set(ref(rtdb, `users/${safeLogin}/classId`), classId);
  } else {
    await remove(ref(rtdb, `users/${safeLogin}/classId`));
  }
}

export async function removeStudentFromSystem(login: string): Promise<void> {
  const safeLogin = sanitizeFirebaseKey(login);
  await Promise.all([
    remove(ref(rtdb, `users/${safeLogin}`)),
    remove(ref(rtdb, `history/${safeLogin}`)),
    remove(ref(rtdb, `scheduleByWeek/${safeLogin}`)),
    remove(ref(rtdb, `semesters/${safeLogin}`)),
    remove(ref(rtdb, `tasks/${safeLogin}`)),
  ]);
}

export async function createSchoolClass(
  name: string,
  teacherNote?: string
): Promise<SchoolClass> {
  const trimmed = name.trim();
  const id = createClassId(trimmed);
  const schoolClass: SchoolClass = {
    id,
    name: trimmed,
    teacherNote: teacherNote?.trim() || '',
    createdAt: new Date().toISOString(),
  };

  await update(ref(rtdb), {
    [`classes/${id}`]: schoolClass,
    [`classSchedules/${id}`]: cloneSchedule(DEFAULT_SCHEDULE),
  });
  return schoolClass;
}

export async function updateSchoolClass(
  id: string,
  patch: { name: string; teacherNote?: string }
): Promise<void> {
  const updates: Record<string, string> = {
    [`classes/${id}/name`]: patch.name.trim(),
    [`classes/${id}/teacherNote`]: (patch.teacherNote ?? '').trim(),
  };
  await update(ref(rtdb), updates);
}

export async function deleteSchoolClass(
  id: string,
  studentLogins: string[]
): Promise<void> {
  const updates: Record<string, null> = {
    [`classes/${id}`]: null,
    [`classSchedules/${id}`]: null,
    [`classTasks/${id}`]: null,
  };
  for (const login of studentLogins) {
    updates[`users/${sanitizeFirebaseKey(login)}/classId`] = null;
  }
  await update(ref(rtdb), updates);
}

export async function saveClassSchedule(
  classId: string,
  schedule: WeekSchedule
): Promise<void> {
  await set(ref(rtdb, `classSchedules/${classId}`), cloneSchedule(schedule));
}

export async function addGradeForStudent(params: {
  studentLogin: string;
  weekKey: string;
  day: DayKey;
  subject: string;
  grade: number;
  comment?: string;
}): Promise<void> {
  const st = sanitizeFirebaseKey(params.studentLogin);
  const subDisplay = displaySubjectName(params.subject);
  const subKey = cleanSub(subDisplay);
  const cellPath = `scheduleByWeek/${st}/${params.weekKey}/${params.day}/${subKey}`;

  const currentSnap = await get(ref(rtdb, cellPath));
  const nextCellValue = appendGradeValue(currentSnap.val(), params.grade);

  const now = new Date();
  const entry: GradeHistoryEntry = {
    subject: subDisplay,
    grade: params.grade,
    date: now.toLocaleDateString('uk-UA'),
    isoDate: getIsoDateString(now),
    week: params.weekKey,
    day: params.day,
    ...(params.comment?.trim() ? { comment: params.comment.trim() } : {}),
  };

  await Promise.all([
    set(ref(rtdb, cellPath), nextCellValue),
    push(ref(rtdb, `history/${st}`), entry),
  ]);
}

export async function removeGradeFromCellAndHistory(params: {
  studentLogin: string;
  weekKey: string;
  day: DayKey;
  subject: string;
  gradeIndex: number;
  gradeValue: number;
  historySnapshot: Record<string, GradeHistoryEntry>;
}): Promise<void> {
  const st = sanitizeFirebaseKey(params.studentLogin);
  const subKey = cleanSub(params.subject);
  const cellPath = `scheduleByWeek/${st}/${params.weekKey}/${params.day}/${subKey}`;

  const currentSnap = await get(ref(rtdb, cellPath));
  const nextCellValue = removeGradeValueAt(currentSnap.val(), params.gradeIndex);

  if (nextCellValue === null) {
    await remove(ref(rtdb, cellPath));
  } else {
    await set(ref(rtdb, cellPath), nextCellValue);
  }

  // Also remove the matching entry from history (last matching by week/day/subject/grade)
  const matchingKeys = Object.entries(params.historySnapshot ?? {})
    .filter(([, entry]) => {
      return (
        cleanSub(entry.subject) === subKey &&
        Number(entry.grade) === params.gradeValue &&
        (!entry.week || entry.week === params.weekKey) &&
        (!entry.day || entry.day === params.day)
      );
    })
    .map(([k]) => k);

  if (matchingKeys.length > 0) {
    const keyToDelete = matchingKeys[matchingKeys.length - 1];
    await remove(ref(rtdb, `history/${st}/${keyToDelete}`));
  }
}

export async function deleteHistoryGrade(
  studentLogin: string,
  historyKey: string,
  entry: GradeHistoryEntry
): Promise<void> {
  const st = sanitizeFirebaseKey(studentLogin);
  await remove(ref(rtdb, `history/${st}/${historyKey}`));

  if (entry.week && entry.day) {
    const subKey = cleanSub(entry.subject);
    const cellPath = `scheduleByWeek/${st}/${entry.week}/${entry.day}/${subKey}`;
    const snap = await get(ref(rtdb, cellPath));
    const raw = snap.val();
    if (typeof raw === 'string' && raw.length > 0) {
      const nums = raw
        .split(',')
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n));
      const idx = nums.lastIndexOf(Number(entry.grade));
      if (idx !== -1) {
        nums.splice(idx, 1);
        if (nums.length === 0) {
          await remove(ref(rtdb, cellPath));
        } else {
          await set(ref(rtdb, cellPath), nums.join(', '));
        }
      }
    }
  }
}

export async function saveSemesterGrade(
  studentLogin: string,
  subject: string,
  grade: number | null
): Promise<void> {
  const st = sanitizeFirebaseKey(studentLogin);
  const subKey = cleanSub(subject);
  if (grade === null) {
    await remove(ref(rtdb, `semesters/${st}/${subKey}`));
  } else {
    await set(ref(rtdb, `semesters/${st}/${subKey}`), grade);
  }
}

/**
 * Publishes an assignment to a class so every student in that class sees it:
 * 1. Stores canonically at `classTasks/${classId}/${weekKey}/${day}/${cleanSub}`
 * 2. Fans out to `tasks/${studentLogin}/${weekKey}/${day}/${cleanSub}` for backwards
 *    compatibility with legacy diary views.
 */
export async function saveTaskForWholeClass(params: {
  classId: string;
  studentLogins: string[];
  weekKey: string;
  day: DayKey;
  subject: string;
  classwork: string;
  homework: string;
}): Promise<void> {
  const subKey = cleanSub(params.subject);
  const task: LessonTask = {
    classwork: params.classwork.trim(),
    homework: params.homework.trim(),
    updatedAt: new Date().toISOString(),
    author: 'teacher',
  };

  const updates: Record<string, LessonTask> = {
    [`classTasks/${params.classId}/${params.weekKey}/${params.day}/${subKey}`]: task,
  };

  for (const login of params.studentLogins) {
    const safe = sanitizeFirebaseKey(login);
    updates[`tasks/${safe}/${params.weekKey}/${params.day}/${subKey}`] = task;
  }

  await update(ref(rtdb), updates);
}

export async function deleteTaskForWholeClass(params: {
  classId: string;
  studentLogins: string[];
  weekKey: string;
  day: DayKey;
  subject: string;
}): Promise<void> {
  const subKey = cleanSub(params.subject);
  const updates: Record<string, null> = {
    [`classTasks/${params.classId}/${params.weekKey}/${params.day}/${subKey}`]: null,
  };
  for (const login of params.studentLogins) {
    const safe = sanitizeFirebaseKey(login);
    updates[`tasks/${safe}/${params.weekKey}/${params.day}/${subKey}`] = null;
  }
  await update(ref(rtdb), updates);
}

export async function deleteAllGradesForStudent(studentLogin: string): Promise<void> {
  const st = sanitizeFirebaseKey(studentLogin);
  await Promise.all([
    remove(ref(rtdb, `history/${st}`)),
    remove(ref(rtdb, `scheduleByWeek/${st}`)),
    remove(ref(rtdb, `schedule/${st}`)),
    remove(ref(rtdb, `semesters/${st}`)),
  ]);
}

export async function archiveCurrentWeekAll(
  currentScheduleByWeek: FullDatabaseSnapshot['scheduleByWeek']
): Promise<void> {
  const timestamp = new Date().toLocaleDateString('uk-UA');
  const promises: Array<PromiseLike<unknown>> = [];
  for (const [student, schedule] of Object.entries(currentScheduleByWeek)) {
    promises.push(
      push(ref(rtdb, `weekHistory/${sanitizeFirebaseKey(student)}`), {
        date: timestamp,
        schedule,
      })
    );
  }
  await Promise.all(promises);
  await remove(ref(rtdb, 'scheduleByWeek'));
}

export async function saveVariantTaskForClass(params: {
  classId: string;
  weekKey: string;
  day: DayKey;
  subject: string;
  variant1: { classwork: string; homework: string };
  variant2: { classwork: string; homework: string };
}): Promise<void> {
  const subKey = cleanSub(params.subject);
  const now = new Date().toISOString();
  await set(
    ref(rtdb, `classTaskVariants/${params.classId}/${params.weekKey}/${params.day}/${subKey}`),
    {
      variant1: {
        classwork: params.variant1.classwork.trim(),
        homework: params.variant1.homework.trim(),
        updatedAt: now,
        author: 'teacher',
        targetMode: 'variants',
        variant: 1,
      },
      variant2: {
        classwork: params.variant2.classwork.trim(),
        homework: params.variant2.homework.trim(),
        updatedAt: now,
        author: 'teacher',
        targetMode: 'variants',
        variant: 2,
      },
      updatedAt: now,
      author: 'teacher',
    }
  );
}

export async function deleteVariantTaskForClass(params: {
  classId: string;
  weekKey: string;
  day: DayKey;
  subject: string;
}): Promise<void> {
  const subKey = cleanSub(params.subject);
  await remove(
    ref(rtdb, `classTaskVariants/${params.classId}/${params.weekKey}/${params.day}/${subKey}`)
  );
}

export async function saveIndividualTaskForStudent(params: {
  studentLogin: string;
  weekKey: string;
  day: DayKey;
  subject: string;
  classwork: string;
  homework: string;
}): Promise<void> {
  const st = sanitizeFirebaseKey(params.studentLogin);
  const subKey = cleanSub(params.subject);
  const task: LessonTask = {
    classwork: params.classwork.trim(),
    homework: params.homework.trim(),
    updatedAt: new Date().toISOString(),
    author: 'teacher',
    targetMode: 'individual',
  };
  await set(ref(rtdb, `individualTasks/${st}/${params.weekKey}/${params.day}/${subKey}`), task);
}

export async function deleteIndividualTaskForStudent(params: {
  studentLogin: string;
  weekKey: string;
  day: DayKey;
  subject: string;
}): Promise<void> {
  const st = sanitizeFirebaseKey(params.studentLogin);
  const subKey = cleanSub(params.subject);
  await remove(ref(rtdb, `individualTasks/${st}/${params.weekKey}/${params.day}/${subKey}`));
}

export async function saveClassQuiz(quiz: LessonQuiz): Promise<void> {
  await set(ref(rtdb, `classQuizzes/${quiz.id}`), quiz);
}

export async function deleteClassQuiz(quizId: string): Promise<void> {
  await update(ref(rtdb), {
    [`classQuizzes/${quizId}`]: null,
    [`quizSubmissions/${quizId}`]: null,
  });
}

export async function saveQuizSubmission(
  quizId: string,
  submission: QuizSubmission
): Promise<void> {
  const st = sanitizeFirebaseKey(submission.studentLogin);
  await set(ref(rtdb, `quizSubmissions/${quizId}/${st}`), submission);
}

export async function markSubmissionGradedInJournal(
  quizId: string,
  studentLogin: string
): Promise<void> {
  const st = sanitizeFirebaseKey(studentLogin);
  await set(ref(rtdb, `quizSubmissions/${quizId}/${st}/gradedInJournal`), true);
}

