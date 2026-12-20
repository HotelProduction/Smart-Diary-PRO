import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendGradeValue,
  calculateSemesterProgress,
  calculateStreak,
  calculateStudentStats,
  calculateSubjectSummaries,
  cleanSub,
  cloneSchedule,
  DEFAULT_SCHEDULE,
  getStudentRosterInfo,
  getWeekKey,
  gradeQuizAnswers,
  mergeTasksForLesson,
  parseGradesList,
  reconcileHistoryFromSchedule,
  removeGradeValueAt,
  resolveLessonTask,
  resolveQuizForStudent,
  updateScheduleDay,
  validateGrade,
} from './diaryLogic';

test('cleanSub normalizes legacy emoji subject names to match clean names', () => {
  assert.equal(cleanSub('📜 Історія'), 'Історія');
  assert.equal(cleanSub('📐 Математика'), 'Математика');
  assert.equal(cleanSub('Математика'), 'Математика');
  assert.equal(cleanSub('📚 Укр. література'), 'Укр. література');
  assert.equal(cleanSub('🏃‍♂️ Фізкультура'), 'Фізкультура');
});

test('validateGrade enforces integers from 1 to 12', () => {
  assert.equal(validateGrade(12).valid, true);
  assert.equal(validateGrade('1').valid, true);
  assert.equal(validateGrade(0).valid, false);
  assert.equal(validateGrade(13).valid, false);
  assert.equal(validateGrade(8.5).valid, false);
  assert.equal(validateGrade('').valid, false);
});

test('parseGradesList, appendGradeValue, and removeGradeValueAt handle lists cleanly', () => {
  assert.deepEqual(parseGradesList('10, 12, 8'), [10, 12, 8]);
  assert.equal(appendGradeValue('10, 12', 9), '10, 12, 9');
  assert.equal(appendGradeValue('', 11), '11');
  assert.equal(removeGradeValueAt('10, 12, 8', 1), '10, 8');
  assert.equal(removeGradeValueAt('10', 0), null);
});

test('getWeekKey calculates Monday key consistently across offsets', () => {
  // Wednesday, 2026-12-16 -> Monday is 2026-12-14
  const wed = new Date(2026, 11, 16, 12, 0, 0);
  assert.equal(getWeekKey(0, wed), '2026-12-14');
  assert.equal(getWeekKey(-1, wed), '2026-12-07');
  assert.equal(getWeekKey(1, wed), '2026-12-21');
});

test('calculateStreak and calculateStudentStats compute real values without randomness', () => {
  const ref = new Date(2026, 11, 20, 12, 0, 0);
  assert.equal(calculateStreak(['2026-12-18', '2026-12-19', '2026-12-20'], ref), 3);
  assert.equal(calculateStreak(['2026-12-17', '2026-12-19'], ref), 1);
  assert.equal(calculateStreak(['2026-12-10'], ref), 0);

  const stats = calculateStudentStats(
    {
      a: { subject: '📜 Історія', grade: 12, date: '19.12.2026' },
      b: { subject: 'Математика', grade: 10, date: '20.12.2026' },
      c: { subject: 'Історія', grade: 8, date: '20.12.2026' },
    },
    ref
  );

  assert.equal(stats.total, 3);
  assert.equal(stats.avg, 10.0);
  assert.equal(stats.perfect, 1);
  assert.equal(stats.streak, 2);
  assert.deepEqual(stats.activeDates, ['2026-12-19', '2026-12-20']);
});

test('calculateSubjectSummaries merges legacy emoji subjects with clean names', () => {
  const summaries = calculateSubjectSummaries(
    {
      g1: { subject: '📜 Історія', grade: 8, date: '18.12.2026' },
      g2: { subject: 'Історія', grade: 12, date: '19.12.2026' },
    },
    ['Історія', 'Математика']
  );

  const history = summaries.find((s) => s.key === 'Історія');
  assert.ok(history);
  assert.equal(history.count, 2);
  assert.equal(history.avg, 10);
  assert.equal(history.highest, 12);
  assert.equal(history.trend, 'up');

  const math = summaries.find((s) => s.key === 'Математика');
  assert.ok(math);
  assert.equal(math.count, 0);
  assert.equal(math.trend, 'none');
});

test('calculateSemesterProgress calculates average and completion percentage', () => {
  const result = calculateSemesterProgress({ Історія: 12, Математика: 9 }, ['Історія', 'Математика', 'Географія']);
  assert.equal(result.count, 2);
  assert.equal(result.avg, 10.5);
  assert.equal(result.percent, 88);
});

test('mergeTasksForLesson prioritizes class-wide tasks while keeping student fallback', () => {
  const classTasks = {
    '2026-12-14': {
      Пн: {
        Історія: { classwork: 'Конспект §12', homework: 'Вивчити дати' },
      },
    },
  };
  const studentTasks = {
    '2026-12-14': {
      Пн: {
        Історія: { classwork: 'Стара робота', homework: 'Старе ДЗ' },
        Математика: { classwork: 'Приклади 1-5', homework: '№ 45' },
      },
    },
  };

  const mergedHistory = mergeTasksForLesson(classTasks, studentTasks, '2026-12-14', 'Пн', '📜 Історія');
  assert.equal(mergedHistory?.homework, 'Вивчити дати');

  const mergedMath = mergeTasksForLesson(classTasks, studentTasks, '2026-12-14', 'Пн', 'Математика');
  assert.equal(mergedMath?.homework, '№ 45');

  const none = mergeTasksForLesson(classTasks, studentTasks, '2026-12-14', 'Вт', 'Музика');
  assert.equal(none, null);
});

test('updateScheduleDay adds, reorders, renames, and removes lessons without mutating original', () => {
  const original = cloneSchedule(DEFAULT_SCHEDULE);
  const added = updateScheduleDay(original, 'Пн', { type: 'add', subject: 'Фізика' });
  assert.equal(original.Пн.length, 4);
  assert.equal(added.Пн[4], 'Фізика');

  const moved = updateScheduleDay(added, 'Пн', { type: 'moveUp', index: 4 });
  assert.equal(moved.Пн[3], 'Фізика');

  const renamed = updateScheduleDay(moved, 'Пн', { type: 'rename', index: 3, subject: 'Астрономія' });
  assert.equal(renamed.Пн[3], 'Астрономія');

  const removed = updateScheduleDay(renamed, 'Пн', { type: 'remove', index: 0 });
  assert.equal(removed.Пн.length, 4);
  assert.equal(removed.Пн[0], 'Математика');
});

test('reconcileHistoryFromSchedule restores missing history entries without duplicating existing or legacy ones', () => {
  const schedule = {
    s1: {
      '2026-11-09': { Пн: { Математика: '10' }, Вт: { Географія: '8' } },
      '2026-12-07': { Чт: { Англійська: '11' } },
    },
    s2: {
      '2026-12-07': { Чт: { Англійська: '11, 12' } },
    },
  };
  const history = {
    s2: {
      h1: { subject: 'Англійська', grade: 11, date: '10.12.2026', week: '2026-12-07', day: 'Чт' as const },
      h2: { subject: 'Англійська', grade: 12, date: '10.12.2026' }, // legacy entry without week/day
    },
  };

  const reconciled = reconcileHistoryFromSchedule(history, schedule);
  assert.equal(Object.keys(reconciled.s1).length, 3);
  assert.equal(calculateStudentStats(reconciled.s1).avg, 9.7);
  assert.equal(Object.keys(reconciled.s2).length, 2);
});

test('getStudentRosterInfo assigns Variant 1 to odd and Variant 2 to even alphabetical positions', () => {
  const users = {
    u1: { login: 'u1', fullName: 'Бондар Іван', classId: '5a' },
    u2: { login: 'u2', fullName: 'Андренко Оля', classId: '5a' },
    u3: { login: 'u3', fullName: 'Коваль Петро', classId: '5a' },
  };
  assert.deepEqual(getStudentRosterInfo(users, '5a', 'u2'), { number: 1, variant: 1, total: 3 });
  assert.deepEqual(getStudentRosterInfo(users, '5a', 'u1'), { number: 2, variant: 2, total: 3 });
  assert.deepEqual(getStudentRosterInfo(users, '5a', 'u3'), { number: 3, variant: 1, total: 3 });
  assert.equal(getStudentRosterInfo(users, 'other', 'u1'), null);
});

test('resolveLessonTask prioritizes individual > variant > class task', () => {
  const classTasks = {
    '2026-12-14': { Пн: { Математика: { classwork: 'Спільне', homework: '№10' } } },
  };
  const classTaskVariants = {
    '2026-12-14': {
      Пн: {
        Математика: {
          variant1: { classwork: '', homework: 'В1: №11, 13' },
          variant2: { classwork: '', homework: 'В2: №12, 14' },
        },
      },
    },
  };
  const individualTasks = {
    '2026-12-14': { Пн: { Математика: { classwork: '', homework: 'Особисте: №99' } } },
  };

  const r1 = resolveLessonTask({
    classTasks,
    classTaskVariants,
    individualTasks: {},
    legacyPersonalTasks: {},
    weekKey: '2026-12-14',
    day: 'Пн',
    subject: 'Математика',
    rosterInfo: { number: 1, variant: 1, total: 2 },
  });
  assert.equal(r1.source, 'variant');
  assert.equal(r1.primary?.homework, 'В1: №11, 13');
  assert.equal(r1.badge, 'Варіант 1');

  const r2 = resolveLessonTask({
    classTasks,
    classTaskVariants,
    individualTasks: {},
    legacyPersonalTasks: {},
    weekKey: '2026-12-14',
    day: 'Пн',
    subject: 'Математика',
    rosterInfo: { number: 2, variant: 2, total: 2 },
  });
  assert.equal(r2.primary?.homework, 'В2: №12, 14');

  const rInd = resolveLessonTask({
    classTasks,
    classTaskVariants,
    individualTasks,
    legacyPersonalTasks: {},
    weekKey: '2026-12-14',
    day: 'Пн',
    subject: 'Математика',
    rosterInfo: { number: 2, variant: 2, total: 2 },
  });
  assert.equal(rInd.source, 'individual');
  assert.equal(rInd.primary?.homework, 'Особисте: №99');
});

test('resolveQuizForStudent and gradeQuizAnswers handle variants, individual target, and 12-point scale', () => {
  const q1 = [{ id: '1', prompt: 'Q1', options: ['a', 'b', 'c', 'd'], correctIndex: 1 }];
  const q2 = [{ id: '1', prompt: 'Q2', options: ['x', 'y', 'z', 'w'], correctIndex: 3 }];
  const quiz = {
    id: 'qz1',
    classId: '5a',
    weekKey: '2026-12-14',
    day: 'Пн' as const,
    subject: 'Історія',
    title: 'Тест',
    kind: 'test' as const,
    targetMode: 'variants' as const,
    questions: q1,
    variant1Questions: q1,
    variant2Questions: q2,
    createdAt: '2026-12-20',
  };
  assert.equal(resolveQuizForStudent(quiz, 'u1', 1)?.variant, 1);
  assert.equal(resolveQuizForStudent(quiz, 'u2', 2)?.questions[0].prompt, 'Q2');

  const indQuiz = { ...quiz, targetMode: 'individual' as const, targetStudentLogin: 'u1' };
  assert.ok(resolveQuizForStudent(indQuiz, 'u1', 1));
  assert.equal(resolveQuizForStudent(indQuiz, 'u2', 2), null);

  assert.deepEqual(gradeQuizAnswers([...q1, ...q2], [1, 3]), {
    correctCount: 2,
    totalCount: 2,
    grade12: 12,
  });
  assert.deepEqual(gradeQuizAnswers([...q1, ...q2], [1, 0]), {
    correctCount: 1,
    totalCount: 2,
    grade12: 6,
  });
  assert.deepEqual(gradeQuizAnswers([...q1, ...q2], [0, 0]), {
    correctCount: 0,
    totalCount: 2,
    grade12: 1,
  });
});


