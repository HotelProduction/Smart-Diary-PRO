import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Download,
  Search,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  DayKey,
  FullDatabaseSnapshot,
  GradeHistoryEntry,
  LessonQuiz,
  QuizSubmission,
  SchoolClass,
  TeacherViewTab,
  WeekSchedule,
} from '../../types/diary';
import {
  calculateSemesterProgress,
  calculateStudentStats,
  DEFAULT_SCHEDULE,
  getAllSubjectsFromSchedule,
} from '../../utils/diaryLogic';
import { downloadCsv } from '../../utils/csv';
import { ToastTone } from '../ToastStack';
import { ClassJournalTab } from './ClassJournalTab';
import { ClassTasksTab } from './ClassTasksTab';
import { ClassQuizzesTab } from './ClassQuizzesTab';
import { ClassScheduleTab } from './ClassScheduleTab';
import { ClassSemesterTab } from './ClassSemesterTab';

interface TeacherClassWorkspaceProps {
  db: FullDatabaseSnapshot;
  currentClass: SchoolClass;
  activeTab: TeacherViewTab;
  onTabChange: (tab: TeacherViewTab) => void;
  onBackToClasses: () => void;
  onOpenStudent: (login: string) => void;
  onAddStudentToClass: (login: string, fullName: string) => Promise<void>;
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
    historySnapshot: Record<string, GradeHistoryEntry>;
  }) => Promise<void>;
  onSaveTask: (params: {
    weekKey: string;
    day: DayKey;
    subject: string;
    classwork: string;
    homework: string;
    studentLogins: string[];
  }) => Promise<void>;
  onDeleteTask: (params: {
    weekKey: string;
    day: DayKey;
    subject: string;
    studentLogins: string[];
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
  onSaveQuiz: (quiz: LessonQuiz) => Promise<void>;
  onDeleteQuiz: (quizId: string) => void;
  onRecordQuizGrade: (params: {
    quiz: LessonQuiz;
    submission: QuizSubmission;
  }) => Promise<void>;
  onSaveSchedule: (next: WeekSchedule) => Promise<void>;
  onSaveSemester: (studentLogin: string, subject: string, grade: number | null) => Promise<void>;
  onNotify: (text: string, tone?: ToastTone) => void;
}

const TABS: Array<{ id: TeacherViewTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'students', label: 'Учні', icon: Users },
  { id: 'journal', label: 'Журнал оцінок', icon: ClipboardList },
  { id: 'tasks', label: 'Завдання', icon: BookOpen },
  { id: 'quizzes', label: 'Тести / ШІ', icon: Sparkles },
  { id: 'schedule', label: 'Розклад', icon: CalendarDays },
  { id: 'semester', label: 'Семестр', icon: Award },
];

export function TeacherClassWorkspace({
  db,
  currentClass,
  activeTab,
  onTabChange,
  onBackToClasses,
  onOpenStudent,
  onAddStudentToClass,
  onAddGrade,
  onRemoveCellGrade,
  onSaveTask,
  onDeleteTask,
  onSaveVariantTask,
  onDeleteVariantTask,
  onSaveIndividualTask,
  onDeleteIndividualTask,
  onSaveQuiz,
  onDeleteQuiz,
  onRecordQuizGrade,
  onSaveSchedule,
  onSaveSemester,
  onNotify,
}: TeacherClassWorkspaceProps) {
  const [weekOffset, setWeekOffset] = useState(0);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'avg'>('name');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLogin, setNewLogin] = useState('');
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);

  const schedule = db.classSchedules[currentClass.id] ?? DEFAULT_SCHEDULE;
  const allSubjects = useMemo(() => getAllSubjectsFromSchedule(schedule), [schedule]);
  const classTasks = db.classTasks[currentClass.id] ?? {};

  const students = useMemo(() => {
    return Object.values(db.users)
      .filter((u) => u.classId === currentClass.id)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk-UA'));
  }, [db.users, currentClass.id]);

  const studentLogins = useMemo(() => students.map((s) => s.login), [students]);

  const classKpis = useMemo(() => {
    let totalGrades = 0;
    let avgSum = 0;
    let withGrades = 0;
    let honorRoll = 0;
    for (const s of students) {
      const st = calculateStudentStats(db.history[s.login]);
      totalGrades += st.total;
      if (st.total > 0) {
        avgSum += st.avg;
        withGrades += 1;
        if (st.avg >= 10) honorRoll += 1;
      }
    }
    return {
      totalGrades,
      classAvg: withGrades > 0 ? (avgSum / withGrades).toFixed(1) : '—',
      honorRoll,
    };
  }, [students, db.history]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? students.filter(
          (s) => s.fullName.toLowerCase().includes(q) || s.login.toLowerCase().includes(q)
        )
      : [...students];

    if (sortBy === 'avg') {
      list.sort((a, b) => {
        const sa = calculateStudentStats(db.history[a.login]);
        const sb = calculateStudentStats(db.history[b.login]);
        return sb.avg - sa.avg || sb.total - sa.total;
      });
    }
    return list;
  }, [students, search, sortBy, db.history]);

  const otherClasses = useMemo(
    () =>
      Object.values(db.classes)
        .filter((c) => c.id !== currentClass.id)
        .sort((a, b) => a.name.localeCompare(b.name, 'uk-UA', { numeric: true })),
    [db.classes, currentClass.id]
  );

  const handleExportRoster = () => {
    const rows = students.map((s, idx) => {
      const st = calculateStudentStats(db.history[s.login]);
      const sem = calculateSemesterProgress(db.semesters[s.login], allSubjects);
      return [
        idx + 1,
        s.fullName,
        s.login,
        st.total,
        st.total > 0 ? st.avg.toFixed(1) : '—',
        sem.count > 0 ? sem.avg.toFixed(1) : '—',
      ];
    });
    downloadCsv(
      `klas-${currentClass.name}-uchni.csv`,
      ['№', 'Учень', 'Логін', 'Оцінок', 'Середній бал', 'Табель'],
      rows
    );
    onNotify(`Список класу ${currentClass.name} експортовано (CSV).`, 'success');
  };

  const handleAddStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLogin.trim() || !newName.trim()) {
      setAddError('Введіть імʼя та прізвище учня і його логін.');
      return;
    }
    setAddError('');
    try {
      setAdding(true);
      await onAddStudentToClass(newLogin.trim(), newName.trim());
      setNewLogin('');
      setNewName('');
      setShowAddForm(false);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Не вдалося додати учня.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Clean workspace header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onBackToClasses}
            className="sd-text-muted mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Усі класи</span>
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">Клас {currentClass.name}</h1>
            <span className="tc-badge font-mono tabular-nums">{students.length} учн.</span>
          </div>
          {currentClass.teacherNote && (
            <p className="sd-text-muted mt-1 text-sm">{currentClass.teacherNote}</p>
          )}
        </div>

        {activeTab === 'students' && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {students.length > 0 && (
              <button type="button" onClick={handleExportRoster} className="tc-btn-ghost">
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="tc-btn-primary"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Додати учня</span>
            </button>
          </div>
        )}
      </div>

      {/* Class KPI strip */}
      <div className="tc-stat-strip grid-cols-2 sm:grid-cols-4">
        <div className="py-3.5 pr-4">
          <div className="sd-text-muted text-xs font-medium">Учнів</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{students.length}</div>
        </div>
        <div className="py-3.5 pl-4 sm:px-4">
          <div className="sd-text-muted text-xs font-medium">Середній бал</div>
          <div className="sd-text-accent mt-1 font-mono text-2xl font-bold tabular-nums">
            {classKpis.classAvg}
          </div>
        </div>
        <div className="border-t sd-border py-3.5 pr-4 sm:border-t-0 sm:px-4">
          <div className="sd-text-muted text-xs font-medium">Оцінок всього</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {classKpis.totalGrades}
          </div>
        </div>
        <div className="border-t sd-border py-3.5 pl-4 sm:border-t-0 sm:px-4">
          <div className="sd-text-muted text-xs font-medium">Високий рівень (10+)</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {classKpis.honorRoll}
          </div>
        </div>
      </div>

      {/* Modern underline tabs */}
      <div role="tablist" aria-label="Розділи класу" className="tc-tabs-bar">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={activeTab === id}
            onClick={() => onTabChange(id)}
            className={`tc-tab ${activeTab === id ? 'active' : ''}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'students' && (
        <div className="space-y-4">
          {showAddForm && (
            <form onSubmit={handleAddStudentSubmit} className="tc-panel overflow-hidden">
              <div className="tc-panel-header">
                <span>Додати учня в клас {currentClass.name}</span>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  aria-label="Закрити форму додавання учня"
                  className="sd-icon-btn !p-1"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-3">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Імʼя та прізвище"
                  aria-label="Імʼя та прізвище учня"
                  className="tc-input"
                />
                <input
                  type="text"
                  value={newLogin}
                  onChange={(e) => setNewLogin(e.target.value)}
                  placeholder="Логін (наприклад, maksym6a)"
                  aria-label="Логін учня"
                  className="tc-input"
                />
                <button type="submit" disabled={adding} className="tc-btn-primary">
                  {adding ? 'Додавання...' : 'Зберегти учня'}
                </button>
              </div>
              {addError && (
                <p role="alert" className="sd-text-danger px-5 pb-4 text-xs font-medium">
                  {addError}
                </p>
              )}
            </form>
          )}

          {students.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative w-full max-w-sm">
                <Search
                  className="sd-text-muted pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Пошук учня за іменем або логіном..."
                  aria-label="Пошук учня"
                  className="tc-input !pl-9"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSortBy('name')}
                  className={
                    sortBy === 'name'
                      ? 'tc-btn-primary !px-3 !py-1.5 text-xs'
                      : 'tc-btn-ghost !px-3 !py-1.5 text-xs'
                  }
                >
                  За алфавітом
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy('avg')}
                  className={
                    sortBy === 'avg'
                      ? 'tc-btn-primary !px-3 !py-1.5 text-xs'
                      : 'tc-btn-ghost !px-3 !py-1.5 text-xs'
                  }
                >
                  За рейтингом
                </button>
              </div>
            </div>
          )}

          {students.length === 0 ? (
            <div className="tc-empty-dashed px-6 py-12 text-center">
              <Users className="sd-text-muted mx-auto h-8 w-8 opacity-60" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold">Список учнів порожній</h2>
              <p className="sd-text-muted mx-auto mt-1 max-w-sm text-sm">
                Додайте учнів вручну або попросіть їх увійти та обрати клас {currentClass.name}.
              </p>
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="tc-btn-primary mt-4"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Додати першого учня</span>
              </button>
            </div>
          ) : (
            <div className="tc-panel overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="sd-surface-muted sd-row text-[11px] font-semibold uppercase tracking-wider sd-text-muted">
                    <th className="w-12 px-4 py-3 text-center">№</th>
                    <th className="px-4 py-3">Учень</th>
                    <th className="hidden px-4 py-3 sm:table-cell">Логін</th>
                    <th className="px-4 py-3 text-right">Оцінок</th>
                    <th className="px-4 py-3 text-right">Сер. бал</th>
                    <th className="hidden px-4 py-3 text-right md:table-cell">Табель</th>
                    <th className="w-10 px-3 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((st, idx) => {
                    const stats = calculateStudentStats(db.history[st.login]);
                    const sem = calculateSemesterProgress(
                      db.semesters[st.login],
                      allSubjects
                    );
                    const rosterPos = students.findIndex((s) => s.login === st.login) + 1;
                    const variantNum = rosterPos % 2 === 1 ? 1 : 2;
                    return (
                      <tr key={st.login} className="sd-row sd-row-hover">
                        <td className="sd-text-muted px-4 py-3 text-center font-mono text-xs tabular-nums">
                          <div>{rosterPos}</div>
                          <div className="mt-0.5 text-[10px] font-semibold opacity-75">
                            В{variantNum}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => onOpenStudent(st.login)}
                            className="flex items-center gap-3 text-left"
                          >
                            <span className="tc-avatar h-8 w-8 text-xs">
                              {st.fullName.charAt(0).toUpperCase()}
                            </span>
                            <div>
                              <div className="font-semibold hover:underline">{st.fullName}</div>
                              <div className="sd-text-muted font-mono text-xs sm:hidden">
                                {st.login}
                              </div>
                            </div>
                          </button>
                        </td>
                        <td className="sd-text-muted hidden px-4 py-3 font-mono text-xs sm:table-cell">
                          {st.login}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                          {stats.total}
                        </td>
                        <td className="sd-text-accent px-4 py-3 text-right font-mono text-sm font-bold tabular-nums">
                          {stats.total > 0 ? stats.avg.toFixed(1) : '—'}
                        </td>
                        <td className="hidden px-4 py-3 text-right font-mono text-sm tabular-nums md:table-cell">
                          {sem.count > 0 ? sem.avg.toFixed(1) : '—'}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onOpenStudent(st.login)}
                            aria-label={`Відкрити профіль учня ${st.fullName}`}
                            className="sd-icon-btn"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'journal' && (
        <ClassJournalTab
          classNameLabel={currentClass.name}
          students={students}
          schedule={schedule}
          scheduleByWeek={db.scheduleByWeek}
          history={db.history}
          weekOffset={weekOffset}
          onChangeWeek={(d) => setWeekOffset((w) => w + d)}
          onAddGrade={onAddGrade}
          onRemoveCellGrade={(params) =>
            onRemoveCellGrade({
              ...params,
              historySnapshot: db.history[params.studentLogin] ?? {},
            })
          }
          onOpenStudent={onOpenStudent}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'tasks' && (
        <ClassTasksTab
          classNameLabel={currentClass.name}
          students={students}
          schedule={schedule}
          classTasks={classTasks}
          classTaskVariants={db.classTaskVariants?.[currentClass.id] ?? {}}
          individualTasksMap={db.individualTasks ?? {}}
          weekOffset={weekOffset}
          onChangeWeek={(d) => setWeekOffset((w) => w + d)}
          onSaveTask={(params) => onSaveTask({ ...params, studentLogins })}
          onDeleteTask={(params) => onDeleteTask({ ...params, studentLogins })}
          onSaveVariantTask={onSaveVariantTask}
          onDeleteVariantTask={onDeleteVariantTask}
          onSaveIndividualTask={onSaveIndividualTask}
          onDeleteIndividualTask={onDeleteIndividualTask}
        />
      )}

      {activeTab === 'quizzes' && (
        <ClassQuizzesTab
          currentClass={currentClass}
          students={students}
          schedule={schedule}
          quizzes={Object.values(db.classQuizzes ?? {}).filter(
            (q) => q.classId === currentClass.id
          )}
          submissionsMap={db.quizSubmissions ?? {}}
          weekOffset={weekOffset}
          onChangeWeek={(d) => setWeekOffset((w) => w + d)}
          onSaveQuiz={onSaveQuiz}
          onDeleteQuiz={onDeleteQuiz}
          onRecordGradeToJournal={onRecordQuizGrade}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'schedule' && (
        <ClassScheduleTab
          currentClass={currentClass}
          otherClasses={otherClasses}
          otherSchedules={db.classSchedules}
          schedule={schedule}
          onSaveSchedule={onSaveSchedule}
        />
      )}

      {activeTab === 'semester' && (
        <ClassSemesterTab
          students={students}
          schedule={schedule}
          semesters={db.semesters}
          onSaveSemester={onSaveSemester}
          onOpenStudent={onOpenStudent}
        />
      )}
    </div>
  );
}
