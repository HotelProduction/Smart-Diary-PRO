import React, { useMemo, useState } from 'react';
import {
  Archive,
  CalendarDays,
  ChevronRight,
  Download,
  Palette,
  Pencil,
  Plus,
  Search,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import {
  DAYS_OF_WEEK,
  FullDatabaseSnapshot,
  SchoolClass,
  StudentRecord,
  UserPreferences,
} from '../../types/diary';
import { calculateStudentStats, DEFAULT_SCHEDULE } from '../../utils/diaryLogic';
import { downloadCsv } from '../../utils/csv';

interface TeacherClassesOverviewProps {
  db: FullDatabaseSnapshot;
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onOpenThemes: () => void;
  onSelectClass: (classId: string) => void;
  onOpenStudent: (login: string) => void;
  onCreateClass: () => void;
  onEditClass: (cls: SchoolClass) => void;
  onDeleteClass: (cls: SchoolClass, studentLogins: string[]) => void;
  onAssignStudent: (login: string, classId: string) => Promise<void>;
  onArchiveWeek: () => void;
}

export function TeacherClassesOverview({
  db,
  onOpenThemes,
  onSelectClass,
  onOpenStudent,
  onCreateClass,
  onEditClass,
  onDeleteClass,
  onAssignStudent,
  onArchiveWeek,
}: TeacherClassesOverviewProps) {
  const [search, setSearch] = useState('');
  const [assignTarget, setAssignTarget] = useState<Record<string, string>>({});

  const classes = useMemo(() => {
    return Object.values(db.classes).sort((a, b) =>
      a.name.localeCompare(b.name, 'uk-UA', { numeric: true })
    );
  }, [db.classes]);

  const studentsByClass = useMemo(() => {
    const map = new Map<string, StudentRecord[]>();
    for (const cls of classes) map.set(cls.id, []);
    for (const user of Object.values(db.users)) {
      if (user.classId && map.has(user.classId)) {
        map.get(user.classId)!.push(user);
      }
    }
    return map;
  }, [db.users, classes]);

  const unassignedStudents = useMemo(() => {
    const classIds = new Set(classes.map((c) => c.id));
    return Object.values(db.users)
      .filter((u) => !u.classId || !classIds.has(u.classId))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk-UA'));
  }, [db.users, classes]);

  const totalStudents = Object.keys(db.users).length;
  const totalGrades = useMemo(
    () =>
      Object.values(db.history).reduce(
        (sum, h) => sum + Object.keys(h ?? {}).length,
        0
      ),
    [db.history]
  );

  const topStudents = useMemo(() => {
    return Object.values(db.users)
      .map((u) => ({
        user: u,
        stats: calculateStudentStats(db.history[u.login]),
        className: u.classId ? db.classes[u.classId]?.name : undefined,
      }))
      .filter((x) => x.stats.total > 0)
      .sort((a, b) => b.stats.avg - a.stats.avg || b.stats.total - a.stats.total)
      .slice(0, 3);
  }, [db.users, db.history, db.classes]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter((cls) => {
      if (cls.name.toLowerCase().includes(q)) return true;
      const roster = studentsByClass.get(cls.id) ?? [];
      return roster.some(
        (s) =>
          s.fullName.toLowerCase().includes(q) || s.login.toLowerCase().includes(q)
      );
    });
  }, [classes, studentsByClass, search]);

  const handleExportAllStudents = () => {
    const allUsers = Object.values(db.users).sort((a, b) =>
      a.fullName.localeCompare(b.fullName, 'uk-UA')
    );
    const rows = allUsers.map((u) => {
      const st = calculateStudentStats(db.history[u.login]);
      const clsName = u.classId ? db.classes[u.classId]?.name ?? 'Без класу' : 'Без класу';
      return [u.fullName, u.login, clsName, st.total, st.total > 0 ? st.avg.toFixed(1) : '—', st.perfect];
    });
    downloadCsv(
      'usi-uchni-zhurnal.csv',
      ['Учень', 'Логін', 'Клас', 'Оцінок', 'Середній бал', 'Оцінок 12'],
      rows
    );
  };

  return (
    <div className="space-y-6">
      {/* Page header matching reference screenshot */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Мої класи</h1>
          <p className="sd-text-muted mt-1 text-sm">
            Оберіть клас, щоб відкрити список учнів, журнал оцінок, розклад або додати завдання.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {totalStudents > 0 && (
            <button
              type="button"
              onClick={handleExportAllStudents}
              className="tc-btn-ghost shrink-0 whitespace-nowrap"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Експорт CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={onArchiveWeek}
            className="tc-btn-ghost shrink-0 whitespace-nowrap"
          >
            <Archive className="h-4 w-4" aria-hidden="true" />
            <span>Архівувати тиждень</span>
          </button>
          {classes.length > 0 && (
            <button
              type="button"
              onClick={onCreateClass}
              className="tc-btn-primary shrink-0 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Новий клас</span>
            </button>
          )}
        </div>
      </div>

      {/* Flat hairline KPI strip */}
      <div className="tc-stat-strip grid-cols-2 sm:grid-cols-4">
        <div className="py-4 pr-4">
          <div className="sd-text-muted text-xs font-medium">Класів</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{classes.length}</div>
        </div>
        <div className="py-4 pl-4 sm:px-4">
          <div className="sd-text-muted text-xs font-medium">Усього учнів</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{totalStudents}</div>
        </div>
        <div className="border-t sd-border py-4 pr-4 sm:border-t-0 sm:px-4">
          <div className="sd-text-muted text-xs font-medium">Виставлено оцінок</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{totalGrades}</div>
        </div>
        <div className="border-t sd-border py-4 pl-4 sm:border-t-0 sm:px-4">
          <div className="sd-text-muted text-xs font-medium">Без класу</div>
          <div
            className="mt-1 font-mono text-2xl font-bold tabular-nums"
            style={{ color: unassignedStudents.length > 0 ? 'var(--warning)' : undefined }}
          >
            {unassignedStudents.length}
          </div>
        </div>
      </div>

      {/* Search */}
      {classes.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search
              className="sd-text-muted pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Пошук класу або учня..."
              aria-label="Пошук класу або учня"
              className="tc-input !pl-9"
            />
          </div>
          <button
            type="button"
            onClick={onOpenThemes}
            className="tc-btn-ghost !py-1.5 text-xs"
          >
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Оформлення</span>
          </button>
        </div>
      )}

      {/* Classes grid or dashed empty state matching reference */}
      {classes.length === 0 ? (
        <div className="tc-empty-dashed px-6 py-14 text-center">
          <Users className="sd-text-muted mx-auto h-9 w-9 opacity-60" aria-hidden="true" />
          <h2 className="mt-4 text-base font-bold">Ще не створено жодного класу</h2>
          <p className="sd-text-muted mx-auto mt-1.5 max-w-md text-sm">
            Створіть перший клас (наприклад, 6-А чи 7-Б), щоб розподілити учнів, налаштувати
            розклад і зручно ставити оцінки.
          </p>
          <button type="button" onClick={onCreateClass} className="tc-btn-primary mt-5">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Створити перший клас</span>
          </button>
        </div>
      ) : filteredClasses.length === 0 ? (
        <div className="tc-panel p-8 text-center text-sm sd-text-muted">
          За запитом «{search}» класів чи учнів не знайдено.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredClasses.map((cls) => {
            const roster = studentsByClass.get(cls.id) ?? [];
            const sched = db.classSchedules[cls.id] ?? DEFAULT_SCHEDULE;
            const lessonsCount = DAYS_OF_WEEK.reduce(
              (sum, d) => sum + (sched[d]?.length ?? 0),
              0
            );
            const classStats = roster.map((s) => calculateStudentStats(db.history[s.login]));
            const withGrades = classStats.filter((st) => st.total > 0);
            const classAvg =
              withGrades.length > 0
                ? (
                    withGrades.reduce((sum, st) => sum + st.avg, 0) / withGrades.length
                  ).toFixed(1)
                : '—';

            return (
              <div
                key={cls.id}
                className="tc-panel tc-panel-interactive flex flex-col justify-between overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => onSelectClass(cls.id)}
                  className="flex flex-1 flex-col p-5 text-left"
                >
                  <div className="flex w-full items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="tc-avatar h-10 w-10 text-sm">
                        {cls.name.slice(0, 4)}
                      </span>
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-bold">Клас {cls.name}</h2>
                        <p className="sd-text-muted truncate text-xs">
                          {cls.teacherNote || `Середній бал: ${classAvg}`}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="sd-text-muted mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="tc-badge">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      <span className="font-mono tabular-nums">{roster.length}</span> учн.
                    </span>
                    <span className="tc-badge">
                      <CalendarDays className="h-3 w-3" aria-hidden="true" />
                      <span className="font-mono tabular-nums">{lessonsCount}</span> ур./тижд.
                    </span>
                    {cls.teacherNote && (
                      <span className="tc-badge font-mono tabular-nums">Сер. {classAvg}</span>
                    )}
                  </div>
                </button>

                <div className="sd-surface-muted flex items-center justify-between border-t sd-border px-4 py-2">
                  <button
                    type="button"
                    onClick={() => onSelectClass(cls.id)}
                    className="sd-text-accent text-xs font-semibold hover:underline"
                  >
                    Відкрити журнал
                  </button>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => onEditClass(cls)}
                      aria-label={`Редагувати клас ${cls.name}`}
                      className="sd-icon-btn !p-1.5"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onDeleteClass(
                          cls,
                          roster.map((r) => r.login)
                        )
                      }
                      aria-label={`Видалити клас ${cls.name}`}
                      className="sd-icon-btn !p-1.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Unassigned / registered students */}
      {unassignedStudents.length > 0 && (
        <section className="tc-panel overflow-hidden">
          <div className="tc-panel-header flex-col items-start gap-0.5 sm:flex-row sm:items-center">
            <div>
              <div className="text-sm font-semibold">
                Учні без призначеного класу ({unassignedStudents.length})
              </div>
              <div className="sd-text-muted text-xs font-normal">
                Натисніть на учня, щоб відкрити його оцінки, або призначте йому клас.
              </div>
            </div>
          </div>
          <div>
            {unassignedStudents.map((st) => {
              const selectedTarget = assignTarget[st.login] ?? classes[0]?.id ?? '';
              const stStats = calculateStudentStats(db.history[st.login]);
              return (
                <div
                  key={st.login}
                  className="sd-row sd-row-hover flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <button
                    type="button"
                    onClick={() => onOpenStudent(st.login)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold hover:underline">
                        {st.fullName}
                      </div>
                      <div className="sd-text-muted text-xs">
                        <span className="font-mono">{st.login}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="tabular-nums">Оцінок: {stStats.total}</span>
                        {stStats.total > 0 && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Сер. {stStats.avg.toFixed(1)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  {classes.length > 0 ? (
                    <div className="flex shrink-0 items-center gap-2">
                      <select
                        value={selectedTarget}
                        onChange={(e) =>
                          setAssignTarget((prev) => ({ ...prev, [st.login]: e.target.value }))
                        }
                        aria-label={`Оберіть клас для ${st.fullName}`}
                        className="tc-input !w-auto !py-1.5 text-xs"
                      >
                        {classes.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => onAssignStudent(st.login, selectedTarget)}
                        className="tc-btn-primary !px-3 !py-1.5 text-xs"
                      >
                        Додати
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenStudent(st.login)}
                      aria-label={`Відкрити ${st.fullName}`}
                      className="sd-icon-btn self-end sm:self-auto"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Top-3 ranking summary */}
      {topStudents.length > 0 && (
        <section className="tc-panel overflow-hidden">
          <div className="tc-panel-header">
            <div className="flex items-center gap-2">
              <Trophy className="sd-text-accent h-4 w-4" aria-hidden="true" />
              <span>Лідери успішності</span>
            </div>
          </div>
          <div
            className={`grid grid-cols-1 divide-y sd-border ${
              topStudents.length === 2
                ? 'sm:grid-cols-2 sm:divide-x sm:divide-y-0'
                : topStudents.length >= 3
                  ? 'sm:grid-cols-3 sm:divide-x sm:divide-y-0'
                  : ''
            }`}
          >
            {topStudents.map(({ user, stats, className }, idx) => (
              <button
                key={user.login}
                type="button"
                onClick={() => onOpenStudent(user.login)}
                className="sd-row-hover flex items-center justify-between gap-3 px-5 py-3.5 text-left"
              >
                <div className="min-w-0">
                  <div className="sd-text-muted text-[11px] font-semibold">
                    #{idx + 1} {className ? `· Клас ${className}` : ''}
                  </div>
                  <div className="truncate text-sm font-bold">{user.fullName}</div>
                  <div className="sd-text-muted text-xs tabular-nums">
                    Оцінок: {stats.total} · «12»: {stats.perfect}
                  </div>
                </div>
                <span className="sd-text-accent font-mono text-xl font-bold tabular-nums">
                  {stats.avg.toFixed(1)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
