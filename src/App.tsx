import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckSquare,
  ChevronRight,
  FolderPlus,
  LogOut,
  Menu,
  Moon,
  Palette,
  Settings,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {
  FullDatabaseSnapshot,
  GradeHistoryEntry,
  RadiusId,
  SchoolClass,
  StudentViewTab,
  TEACHER_CODE,
  TeacherViewTab,
  TextScaleId,
  UserPreferences,
  WeekSchedule,
} from './types/diary';
import {
  addGradeForStudent,
  archiveCurrentWeekAll,
  assignStudentToClass,
  createEmptySnapshot,
  createSchoolClass,
  deleteAllGradesForStudent,
  deleteClassQuiz,
  deleteHistoryGrade,
  deleteIndividualTaskForStudent,
  deleteSchoolClass,
  deleteTaskForWholeClass,
  deleteVariantTaskForClass,
  markSubmissionGradedInJournal,
  registerOrUpdateStudent,
  removeGradeFromCellAndHistory,
  removeStudentFromSystem,
  saveClassQuiz,
  saveClassSchedule,
  saveIndividualTaskForStudent,
  saveSemesterGrade,
  saveTaskForWholeClass,
  saveVariantTaskForClass,
  subscribeToDatabase,
  updateSchoolClass,
} from './services/diaryStore';
import {
  isLightTheme,
  isValidFontId,
  isValidThemeId,
  ThemeId,
  THEMES,
} from './constants/themes';
import { DEFAULT_SCHEDULE } from './utils/diaryLogic';
import { ParticlesLayer } from './components/ParticlesLayer';
import { LoginScreen } from './components/LoginScreen';
import { TeacherClassesOverview } from './components/teacher/TeacherClassesOverview';
import { TeacherClassWorkspace } from './components/teacher/TeacherClassWorkspace';
import { TeacherStudentProfile } from './components/teacher/TeacherStudentProfile';
import { ClassModal } from './components/teacher/ClassModal';
import { ThemePickerModal } from './components/teacher/ThemePickerModal';
import { StudentPortal } from './components/student/StudentPortal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ToastMessage, ToastStack, ToastTone } from './components/ToastStack';

const SESSION_KEY = 'diary-user';

const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  anim: false,
  privacyBlur: false,
  glass: false,
  particles: false,
  font: 'default',
  fontSize: 'normal',
  radius: 'normal',
  compact: false,
  targetAvg: 10,
};

function isValidTextScale(raw: string | null): raw is TextScaleId {
  return raw === 'compact' || raw === 'normal' || raw === 'large';
}

function isValidRadius(raw: string | null): raw is RadiusId {
  return raw === 'sharp' || raw === 'normal' || raw === 'soft';
}

function loadPrefs(): UserPreferences {
  try {
    const rawTheme = localStorage.getItem('diary-theme');
    const rawFont = localStorage.getItem('diary-font');
    const rawScale = localStorage.getItem('diary-font-size');
    const rawRadius = localStorage.getItem('diary-radius');
    const rawTarget = Number(localStorage.getItem('diary-target-avg'));
    return {
      theme: isValidThemeId(rawTheme) ? rawTheme : DEFAULT_PREFS.theme,
      anim: localStorage.getItem('diary-anim') === 'true',
      privacyBlur: localStorage.getItem('diary-blur') === 'true',
      glass: localStorage.getItem('diary-glass') === 'true',
      particles: localStorage.getItem('diary-particles') === 'true',
      font: isValidFontId(rawFont) ? rawFont : DEFAULT_PREFS.font,
      fontSize: isValidTextScale(rawScale) ? rawScale : DEFAULT_PREFS.fontSize,
      radius: isValidRadius(rawRadius) ? rawRadius : DEFAULT_PREFS.radius,
      compact: localStorage.getItem('diary-compact') === 'true',
      targetAvg:
        Number.isFinite(rawTarget) && rawTarget >= 1 && rawTarget <= 12
          ? Math.round(rawTarget * 2) / 2
          : DEFAULT_PREFS.targetAvg,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

export default function App() {
  const [db, setDb] = useState<FullDatabaseSnapshot>(createEmptySnapshot);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [prefs, setPrefs] = useState<UserPreferences>(loadPrefs);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Teacher navigation state
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [teacherTab, setTeacherTab] = useState<TeacherViewTab>('students');
  const [selectedStudentLogin, setSelectedStudentLogin] = useState<string | null>(null);
  const [themePickerOpen, setThemePickerOpen] = useState(false);

  // Student navigation state
  const [studentTab, setStudentTab] = useState<StudentViewTab>('diary');

  // Modals & notifications
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastSeq = useRef(0);

  const isTeacher = currentUser === TEACHER_CODE;
  const light = isLightTheme(prefs.theme);

  const notify = useCallback((text: string, tone: ToastTone = 'info') => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetPrefs = useCallback(() => {
    setPrefs({ ...DEFAULT_PREFS });
    notify('Налаштування оформлення скинуто до стандартних.', 'info');
  }, [notify]);

  // Sync active theme (all 50 themes) and visual preferences on <body> and <html>
  useEffect(() => {
    const body = document.body;
    body.className = '';
    if (prefs.theme !== 'dark') {
      body.classList.add(`${prefs.theme}-theme`);
    }
    if (prefs.anim) body.classList.add('anim-active');
    if (prefs.glass) body.classList.add('glass-active');
    if (prefs.font !== 'default') body.classList.add(`font-${prefs.font}`);
    if (prefs.radius !== 'normal') body.classList.add(`radius-${prefs.radius}`);
    if (prefs.compact) body.classList.add('compact-mode');

    const root = document.documentElement;
    root.classList.remove('text-compact', 'text-large');
    if (prefs.fontSize === 'compact') root.classList.add('text-compact');
    if (prefs.fontSize === 'large') root.classList.add('text-large');

    if (isLightTheme(prefs.theme)) {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }

    try {
      localStorage.setItem('diary-theme', prefs.theme);
      localStorage.setItem('diary-anim', String(prefs.anim));
      localStorage.setItem('diary-blur', String(prefs.privacyBlur));
      localStorage.setItem('diary-glass', String(prefs.glass));
      localStorage.setItem('diary-particles', String(prefs.particles));
      localStorage.setItem('diary-font', prefs.font);
      localStorage.setItem('diary-font-size', prefs.fontSize);
      localStorage.setItem('diary-radius', prefs.radius);
      localStorage.setItem('diary-compact', String(prefs.compact));
      localStorage.setItem('diary-target-avg', String(prefs.targetAvg));
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

  // Subscribe to Firebase RTDB
  useEffect(() => {
    const unsub = subscribeToDatabase(
      (snapshot) => {
        setDb(snapshot);
        setLoading(false);
        setDbError(null);
      },
      (err) => {
        setDbError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const allClasses = useMemo(
    () =>
      Object.values(db.classes).sort((a, b) =>
        a.name.localeCompare(b.name, 'uk-UA', { numeric: true })
      ),
    [db.classes]
  );

  const selectedClass = selectedClassId ? db.classes[selectedClassId] ?? null : null;
  const selectedStudent = selectedStudentLogin ? db.users[selectedStudentLogin] ?? null : null;

  const currentStudentRecord = useMemo(() => {
    if (!currentUser || isTeacher) return null;
    return (
      db.users[currentUser] ?? {
        login: currentUser,
        fullName: currentUser,
      }
    );
  }, [currentUser, isTeacher, db.users]);

  const currentStudentClass = currentStudentRecord?.classId
    ? db.classes[currentStudentRecord.classId] ?? null
    : null;

  const handleLoginTeacher = () => {
    try {
      localStorage.setItem(SESSION_KEY, TEACHER_CODE);
    } catch {
      // ignore
    }
    setCurrentUser(TEACHER_CODE);
    setSelectedClassId(null);
    setSelectedStudentLogin(null);
  };

  const handleLoginStudent = async (params: {
    login: string;
    fullName: string;
    classId?: string;
  }) => {
    const record = await registerOrUpdateStudent(
      params.login,
      params.fullName,
      params.classId
    );
    try {
      localStorage.setItem(SESSION_KEY, record.login);
    } catch {
      // ignore
    }
    setCurrentUser(record.login);
    setStudentTab('diary');
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    setCurrentUser(null);
    setSelectedClassId(null);
    setSelectedStudentLogin(null);
    setDrawerOpen(false);
    setThemePickerOpen(false);
  };

  const runAction = async (action: () => Promise<void>, successText?: string) => {
    try {
      await action();
      if (successText) notify(successText, 'success');
    } catch (err) {
      notify(
        err instanceof Error ? `Помилка: ${err.message}` : 'Не вдалося виконати дію.',
        'error'
      );
      throw err;
    }
  };

  // Theme picker + confirm + toasts shared across ALL screens (including login)
  const sharedOverlays = (
    <>
      <ClassModal
        open={classModalOpen}
        editingClass={editingClass}
        onClose={() => {
          setClassModalOpen(false);
          setEditingClass(null);
        }}
        onSave={async (name, note) => {
          if (editingClass) {
            await runAction(
              () => updateSchoolClass(editingClass.id, { name, teacherNote: note }),
              `Клас оновлено: ${name}.`
            );
          } else {
            await runAction(async () => {
              const created = await createSchoolClass(name, note);
              setSelectedClassId(created.id);
              setTeacherTab('students');
            }, `Клас ${name} створено!`);
          }
        }}
      />

      <ThemePickerModal
        open={themePickerOpen}
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        onResetPrefs={resetPrefs}
        onClose={() => setThemePickerOpen(false)}
      />

      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        confirmLabel={confirmState?.confirmLabel}
        destructive={confirmState?.destructive}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          const action = confirmState?.onConfirm;
          setConfirmState(null);
          if (action) {
            try {
              await action();
            } catch {
              // Error already notified via toast
            }
          }
        }}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );

  if (!currentUser) {
    return (
      <>
        <ParticlesLayer enabled={prefs.particles} />
        <LoginScreen
          classes={allClasses}
          theme={prefs.theme}
          onSelectTheme={(t: ThemeId) => updatePrefs({ theme: t })}
          onOpenThemes={() => setThemePickerOpen(true)}
          onLoginTeacher={handleLoginTeacher}
          onLoginStudent={handleLoginStudent}
          loading={loading}
          dbError={dbError}
        />
        {sharedOverlays}
      </>
    );
  }

  const activeThemeMeta = THEMES.find((t) => t.id === prefs.theme);

  /* =====================================================================
     UNIFIED MODERN TEACHER WORKSPACE SHELL
     ===================================================================== */
  if (isTeacher) {
    const teacherMain = loading ? (
      <div className="tc-panel p-10 text-center text-sm sd-text-muted">
        Завантаження електронного журналу...
      </div>
    ) : selectedStudent ? (
      <TeacherStudentProfile
        student={selectedStudent}
        currentClass={selectedClass}
        allClasses={allClasses}
        schedule={
          selectedClass
            ? (db.classSchedules[selectedClass.id] ?? DEFAULT_SCHEDULE)
            : DEFAULT_SCHEDULE
        }
        historyMap={db.history[selectedStudent.login] ?? {}}
        semesterMap={db.semesters[selectedStudent.login] ?? {}}
        onBack={() => setSelectedStudentLogin(null)}
        onAddGrade={(params) =>
          runAction(() => addGradeForStudent(params), 'Оцінку додано!')
        }
        onDeleteHistoryEntry={(key, entry: GradeHistoryEntry) =>
          runAction(
            () => deleteHistoryGrade(selectedStudent.login, key, entry),
            'Оцінку видалено!'
          )
        }
        onSaveSemester={(subject, grade) =>
          runAction(
            () => saveSemesterGrade(selectedStudent.login, subject, grade),
            grade === null
              ? 'Семестрову оцінку очищено.'
              : 'Семестрову оцінку збережено!'
          )
        }
        onTransferStudent={(nextClassId) =>
          runAction(async () => {
            await assignStudentToClass(selectedStudent.login, nextClassId);
            if (nextClassId) {
              setSelectedClassId(nextClassId);
            } else {
              setSelectedStudentLogin(null);
            }
          }, 'Клас учня оновлено!')
        }
        onClearAllGrades={() =>
          setConfirmState({
            title: 'Видалити всі оцінки учня?',
            description: `Усі оцінки та табель учня «${selectedStudent.fullName}» буде безповоротно видалено.`,
            confirmLabel: 'Видалити оцінки',
            destructive: true,
            onConfirm: async () => {
              await runAction(
                () => deleteAllGradesForStudent(selectedStudent.login),
                'Усі оцінки учня повністю видалено.'
              );
            },
          })
        }
        onRemoveStudent={() =>
          setConfirmState({
            title: 'Видалити учня зі школи?',
            description: `Профіль учня «${selectedStudent.fullName}» разом з усіма його оцінками буде повністю видалено.`,
            confirmLabel: 'Видалити учня',
            destructive: true,
            onConfirm: async () => {
              const targetLogin = selectedStudent.login;
              setSelectedStudentLogin(null);
              await runAction(
                () => removeStudentFromSystem(targetLogin),
                'Учня видалено.'
              );
            },
          })
        }
        onNotify={notify}
      />
    ) : selectedClass ? (
      <TeacherClassWorkspace
        db={db}
        currentClass={selectedClass}
        activeTab={teacherTab}
        onTabChange={setTeacherTab}
        onBackToClasses={() => {
          setSelectedClassId(null);
          setSelectedStudentLogin(null);
        }}
        onOpenStudent={(login) => setSelectedStudentLogin(login)}
        onAddStudentToClass={(login, fullName) =>
          runAction(async () => {
            await registerOrUpdateStudent(login, fullName, selectedClass.id);
          }, `Учня «${fullName}» додано до класу ${selectedClass.name}.`)
        }
        onAddGrade={(params) =>
          runAction(() => addGradeForStudent(params), 'Оцінку додано!')
        }
        onRemoveCellGrade={(params) =>
          runAction(
            () => removeGradeFromCellAndHistory(params),
            'Оцінку видалено!'
          )
        }
        onSaveTask={(params) =>
          runAction(
            () =>
              saveTaskForWholeClass({
                classId: selectedClass.id,
                studentLogins: params.studentLogins,
                weekKey: params.weekKey,
                day: params.day,
                subject: params.subject,
                classwork: params.classwork,
                homework: params.homework,
              }),
            `Завдання додано всім учням класу ${selectedClass.name}!`
          )
        }
        onDeleteTask={(params) =>
          runAction(
            () =>
              deleteTaskForWholeClass({
                classId: selectedClass.id,
                studentLogins: params.studentLogins,
                weekKey: params.weekKey,
                day: params.day,
                subject: params.subject,
              }),
            'Завдання видалено.'
          )
        }
        onSaveVariantTask={(params) =>
          runAction(
            () =>
              saveVariantTaskForClass({
                classId: selectedClass.id,
                ...params,
              }),
            `Завдання по варіантах (В1/В2) додано для класу ${selectedClass.name}!`
          )
        }
        onDeleteVariantTask={(params) =>
          runAction(
            () =>
              deleteVariantTaskForClass({
                classId: selectedClass.id,
                ...params,
              }),
            'Завдання по варіантах видалено.'
          )
        }
        onSaveIndividualTask={(params) =>
          runAction(
            () => saveIndividualTaskForStudent(params),
            'Індивідуальне завдання опубліковано!'
          )
        }
        onDeleteIndividualTask={(params) =>
          runAction(
            () => deleteIndividualTaskForStudent(params),
            'Індивідуальне завдання видалено.'
          )
        }
        onSaveQuiz={(quiz) =>
          runAction(
            () => saveClassQuiz(quiz),
            `Тест «${quiz.title}» опубліковано до уроку!`
          )
        }
        onDeleteQuiz={(quizId) =>
          setConfirmState({
            title: 'Видалити тест?',
            description: 'Тест і всі збережені результати учнів за нього буде видалено.',
            confirmLabel: 'Видалити тест',
            destructive: true,
            onConfirm: async () => {
              await runAction(() => deleteClassQuiz(quizId), 'Тест видалено.');
            },
          })
        }
        onRecordQuizGrade={async ({ quiz, submission }) => {
          await runAction(async () => {
            await addGradeForStudent({
              studentLogin: submission.studentLogin,
              weekKey: quiz.weekKey,
              day: quiz.day,
              subject: quiz.subject,
              grade: submission.grade12,
              comment: `Тест «${quiz.title}» (${submission.correctCount}/${submission.totalCount}, ШІ: ${submission.aiHelpCount})`,
            });
            await markSubmissionGradedInJournal(quiz.id, submission.studentLogin);
          }, `Оцінку ${submission.grade12} виставлено в журнал (${submission.studentName})!`);
        }}
        onSaveSchedule={(next: WeekSchedule) =>
          runAction(
            () => saveClassSchedule(selectedClass.id, next),
            `Розклад класу ${selectedClass.name} збережено!`
          )
        }
        onSaveSemester={(studentLogin, subject, grade) =>
          runAction(
            () => saveSemesterGrade(studentLogin, subject, grade),
            'Семестрову оцінку збережено!'
          )
        }
        onNotify={notify}
      />
    ) : (
      <TeacherClassesOverview
        db={db}
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        onOpenThemes={() => setThemePickerOpen(true)}
        onSelectClass={(id) => {
          setSelectedClassId(id);
          setSelectedStudentLogin(null);
          setTeacherTab('students');
        }}
        onOpenStudent={(login) => {
          setSelectedClassId(null);
          setSelectedStudentLogin(login);
        }}
        onCreateClass={() => {
          setEditingClass(null);
          setClassModalOpen(true);
        }}
        onEditClass={(cls) => {
          setEditingClass(cls);
          setClassModalOpen(true);
        }}
        onDeleteClass={(cls, studentLogins) =>
          setConfirmState({
            title: `Видалити клас ${cls.name}?`,
            description:
              studentLogins.length > 0
                ? `Розклад та класні завдання ${cls.name} буде видалено, а ${studentLogins.length} учнів залишаться без класу (їхні оцінки збережуться).`
                : `Клас «${cls.name}» та його розклад буде видалено.`,
            confirmLabel: 'Видалити клас',
            destructive: true,
            onConfirm: async () => {
              await runAction(
                () => deleteSchoolClass(cls.id, studentLogins),
                `Клас ${cls.name} видалено.`
              );
            },
          })
        }
        onAssignStudent={(login, classId) =>
          runAction(
            () => assignStudentToClass(login, classId),
            'Учня додано до класу!'
          )
        }
        onArchiveWeek={() =>
          setConfirmState({
            title: 'Архівувати поточний тиждень?',
            description:
              'Поточні тижневі оцінки будуть архівовані в історію, а сітка поточного тижня очиститься для нового тижня.',
            confirmLabel: 'Архівувати',
            onConfirm: async () => {
              await runAction(
                () => archiveCurrentWeekAll(db.scheduleByWeek),
                'Новий тиждень розпочато! Старі оцінки збережені в історії.'
              );
            },
          })
        }
      />
    );

    return (
      <div className="min-h-screen lg:flex">
        <ParticlesLayer enabled={prefs.particles} />

        {/* Mobile drawer backdrop */}
        {drawerOpen && (
          <div
            className="fixed inset-0 z-40 lg:hidden"
            style={{ background: 'rgba(2, 6, 23, 0.55)', backdropFilter: 'blur(4px)' }}
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* Persistent sidebar */}
        <aside
          className={`tc-shell-sidebar fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:z-20 lg:h-screen lg:translate-x-0 ${
            drawerOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          }`}
        >
          <div className="flex h-14 items-center justify-between border-b sd-border px-4">
            <button
              type="button"
              onClick={() => {
                setSelectedClassId(null);
                setSelectedStudentLogin(null);
                setDrawerOpen(false);
              }}
              className="flex min-w-0 items-center gap-2.5 text-left"
            >
              <BookOpen className="sd-text-accent h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="truncate text-sm font-bold tracking-tight">Розумний щоденник</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Закрити меню"
              className="sd-icon-btn lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto p-3 journal-scroll" aria-label="Навігація вчителя">
            <button
              type="button"
              onClick={() => {
                setSelectedClassId(null);
                setSelectedStudentLogin(null);
                setDrawerOpen(false);
              }}
              className={`tc-nav-item ${!selectedClassId && !selectedStudentLogin ? 'active' : ''}`}
            >
              <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Усі класи</span>
            </button>

            {allClasses.length > 0 && (
              <>
                <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider sd-text-muted">
                  Класи ({allClasses.length})
                </div>
                {allClasses.map((cls) => {
                  const count = Object.values(db.users).filter((u) => u.classId === cls.id).length;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => {
                        setSelectedClassId(cls.id);
                        setSelectedStudentLogin(null);
                        setTeacherTab('students');
                        setDrawerOpen(false);
                      }}
                      className={`tc-nav-item justify-between ${
                        selectedClassId === cls.id ? 'active' : ''
                      }`}
                    >
                      <span className="truncate font-medium">Клас {cls.name}</span>
                      <span className="sd-text-muted font-mono text-[11px] tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setEditingClass(null);
                setClassModalOpen(true);
                setDrawerOpen(false);
              }}
              className="tc-nav-item mt-1"
            >
              <FolderPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Новий клас</span>
            </button>

            <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider sd-text-muted">
              Оформлення
            </div>
            <button
              type="button"
              onClick={() => {
                setThemePickerOpen(true);
                setDrawerOpen(false);
              }}
              className="tc-nav-item justify-between"
            >
              <span className="flex items-center gap-2.5">
                <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Теми ({THEMES.length})</span>
              </span>
              {activeThemeMeta && (
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full border sd-border"
                  style={{ background: activeThemeMeta.accent }}
                  aria-hidden="true"
                />
              )}
            </button>
          </nav>

          <div className="border-t sd-border p-3">
            <div className="mb-2 px-3">
              <div className="text-xs font-bold">Вчитель</div>
              <div className="sd-text-muted text-[11px]">Електронний журнал</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="tc-nav-item"
              style={{ color: 'var(--danger)' }}
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Вийти</span>
            </button>
          </div>
        </aside>

        {/* Main area */}
        <div className="relative z-10 flex min-w-0 flex-1 flex-col">
          <header className="tc-shell-topbar sticky top-0 z-30 flex h-14 items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Відкрити меню"
                className="sd-icon-btn lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>

              <nav aria-label="Шлях" className="flex min-w-0 items-center gap-1.5 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClassId(null);
                    setSelectedStudentLogin(null);
                  }}
                  className={`truncate hover:underline ${
                    !selectedClass && !selectedStudent ? 'font-semibold' : 'sd-text-muted'
                  }`}
                >
                  Кабінет учителя
                </button>
                {selectedClass && (
                  <>
                    <ChevronRight className="sd-text-muted h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => setSelectedStudentLogin(null)}
                      className={`truncate hover:underline ${
                        !selectedStudent ? 'font-semibold' : 'sd-text-muted'
                      }`}
                    >
                      Клас {selectedClass.name}
                    </button>
                  </>
                )}
                {selectedStudent && (
                  <>
                    <ChevronRight className="sd-text-muted h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate font-semibold">{selectedStudent.fullName}</span>
                  </>
                )}
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setThemePickerOpen(true)}
                className="tc-btn-ghost !px-3 !py-1.5 text-xs"
              >
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Теми</span>
              </button>
              <button
                type="button"
                onClick={() => updatePrefs({ theme: light ? 'dark' : 'light' })}
                aria-label={light ? 'Увімкнути темну тему' : 'Увімкнути світлу тему'}
                className="tc-btn-ghost !p-1.5"
              >
                {light ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>
            </div>
          </header>

          <main
            className={`mx-auto w-full flex-1 px-4 py-6 sm:px-6 lg:px-8 ${
              selectedClass && (teacherTab === 'journal' || teacherTab === 'semester')
                ? 'max-w-[1320px]'
                : 'max-w-[1120px]'
            }`}
          >
            {dbError && (
              <div
                role="alert"
                className="tc-panel mb-5 px-4 py-3 text-sm"
                style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
              >
                Проблема зʼєднання з базою даних: {dbError}
              </div>
            )}
            {teacherMain}
          </main>
        </div>

        {sharedOverlays}
      </div>
    );
  }

  /* =====================================================================
     UNIFIED MODERN STUDENT PORTAL SHELL
     ===================================================================== */
  const studentMenuItems: Array<{
    id: StudentViewTab;
    label: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'diary', label: 'Розклад', icon: Calendar },
    { id: 'grades', label: 'Оцінки', icon: BookOpen },
    { id: 'ai', label: 'ШІ-помічник', icon: Sparkles },
    { id: 'stats', label: 'Статистика', icon: BarChart3 },
    { id: 'semester', label: 'Табель', icon: Award },
    { id: 'notes', label: 'Нотатки', icon: CheckSquare },
    { id: 'settings', label: 'Налаштування', icon: Settings },
  ];

  const activeStudentLabel =
    studentMenuItems.find((item) => item.id === studentTab)?.label ?? 'Розклад';

  return (
    <div className="min-h-screen lg:flex">
      <ParticlesLayer enabled={prefs.particles} />

      {/* Mobile drawer backdrop */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          style={{ background: 'rgba(2, 6, 23, 0.55)', backdropFilter: 'blur(4px)' }}
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Persistent sidebar matching reference design */}
      <aside
        className={`tc-shell-sidebar fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:z-20 lg:h-screen lg:translate-x-0 ${
          drawerOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b sd-border px-4">
          <button
            type="button"
            onClick={() => {
              setStudentTab('diary');
              setDrawerOpen(false);
            }}
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <BookOpen className="sd-text-accent h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="truncate text-sm font-bold tracking-tight">Розумний щоденник</span>
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Закрити меню"
            className="sd-icon-btn lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3 journal-scroll" aria-label="Навігація учня">
          {studentMenuItems.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setStudentTab(id);
                setDrawerOpen(false);
              }}
              className={`tc-nav-item ${studentTab === id ? 'active' : ''}`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}

          <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider sd-text-muted">
            Оформлення
          </div>
          <button
            type="button"
            onClick={() => {
              setThemePickerOpen(true);
              setDrawerOpen(false);
            }}
            className="tc-nav-item justify-between"
          >
            <span className="flex items-center gap-2.5">
              <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Теми ({THEMES.length})</span>
            </span>
            {activeThemeMeta && (
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-full border sd-border"
                style={{ background: activeThemeMeta.accent }}
                aria-hidden="true"
              />
            )}
          </button>
        </nav>

        <div className="border-t sd-border p-3">
          <div className="mb-2 px-3">
            <div className="truncate text-xs font-bold">{currentStudentRecord?.fullName}</div>
            <div className="sd-text-muted truncate text-[11px]">
              {currentStudentClass ? `Клас ${currentStudentClass.name}` : 'Клас не обрано'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="tc-nav-item"
            style={{ color: 'var(--danger)' }}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Вийти</span>
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="tc-shell-topbar sticky top-0 z-30 flex h-14 items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Відкрити меню"
              className="sd-icon-btn lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Шлях" className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="sd-text-muted truncate">{currentStudentRecord?.fullName}</span>
              <ChevronRight className="sd-text-muted h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate font-semibold">{activeStudentLabel}</span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setThemePickerOpen(true)}
              className="tc-btn-ghost !px-3 !py-1.5 text-xs"
            >
              <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Теми</span>
            </button>
            <button
              type="button"
              onClick={() => updatePrefs({ theme: light ? 'dark' : 'light' })}
              aria-label={light ? 'Увімкнути темну тему' : 'Увімкнути світлу тему'}
              className="tc-btn-ghost !p-1.5"
            >
              {light ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {dbError && (
            <div
              role="alert"
              className="tc-panel mb-5 px-4 py-3 text-sm"
              style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
            >
              Проблема зʼєднання з базою даних: {dbError}
            </div>
          )}

          {loading ? (
            <div className="tc-panel p-10 text-center text-sm sd-text-muted">
              Завантаження щоденника...
            </div>
          ) : currentStudentRecord ? (
            <StudentPortal
              student={currentStudentRecord}
              studentClass={currentStudentClass}
              allClasses={allClasses}
              db={db}
              activeTab={studentTab}
              prefs={prefs}
              onUpdatePrefs={updatePrefs}
              onResetPrefs={resetPrefs}
              onNotify={notify}
              onJoinClass={(classId) =>
                runAction(
                  () => assignStudentToClass(currentStudentRecord.login, classId),
                  'Ви приєдналися до класу!'
                )
              }
            />
          ) : null}
        </main>
      </div>

      {sharedOverlays}
    </div>
  );
}
