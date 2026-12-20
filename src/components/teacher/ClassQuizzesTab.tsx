import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Loader2,
  Printer,
  Send,
  Sparkles,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import {
  DayKey,
  DAYS_OF_WEEK,
  DAY_FULL_NAMES,
  LessonQuiz,
  QuizKind,
  QuizQuestion,
  QuizSubmission,
  SchoolClass,
  StudentRecord,
  TaskTargetMode,
  WeekSchedule,
} from '../../types/diary';
import {
  formatWeekRange,
  getDateForWeekDay,
  getGradeColorClasses,
  getWeekKey,
} from '../../utils/diaryLogic';
import { generateQuizWithAi } from '../../services/aiClient';
import { ToastTone } from '../ToastStack';

interface ClassQuizzesTabProps {
  currentClass: SchoolClass;
  students: StudentRecord[];
  schedule: WeekSchedule;
  quizzes: LessonQuiz[];
  submissionsMap: Record<string, Record<string, QuizSubmission>>;
  weekOffset: number;
  onChangeWeek: (delta: number) => void;
  onSaveQuiz: (quiz: LessonQuiz) => Promise<void>;
  onDeleteQuiz: (quizId: string) => void;
  onRecordGradeToJournal: (params: {
    quiz: LessonQuiz;
    submission: QuizSubmission;
  }) => Promise<void>;
  onNotify: (text: string, tone?: ToastTone) => void;
}

export function ClassQuizzesTab({
  currentClass,
  students,
  schedule,
  quizzes,
  submissionsMap,
  weekOffset,
  onChangeWeek,
  onSaveQuiz,
  onDeleteQuiz,
  onRecordGradeToJournal,
  onNotify,
}: ClassQuizzesTabProps) {
  const weekKey = getWeekKey(weekOffset);
  const [day, setDay] = useState<DayKey>('Пн');
  const daySubjects = schedule[day] ?? [];
  const [subject, setSubject] = useState<string>(daySubjects[0] ?? '');
  const effectiveSubject = daySubjects.includes(subject)
    ? subject
    : (daySubjects[0] ?? '');

  // Generator controls
  const [kind, setKind] = useState<QuizKind>('test');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('Середній');
  const [questionCount, setQuestionCount] = useState(5);
  const [targetMode, setTargetMode] = useState<TaskTargetMode>('all');
  const [targetStudentLogin, setTargetStudentLogin] = useState<string>(
    students[0]?.login ?? ''
  );

  // Generated draft preview
  const [draftTitle, setDraftTitle] = useState('');
  const [draftInstructions, setDraftInstructions] = useState('');
  const [draftQuestions, setDraftQuestions] = useState<QuizQuestion[]>([]);
  const [draftV1, setDraftV1] = useState<QuizQuestion[]>([]);
  const [draftV2, setDraftV2] = useState<QuizQuestion[]>([]);
  const [previewVariant, setPreviewVariant] = useState<1 | 2>(1);

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [genError, setGenError] = useState('');
  const [expandedQuizId, setExpandedQuizId] = useState<string | null>(null);
  const [recordingKey, setRecordingKey] = useState<string | null>(null);

  const oddStudents = useMemo(
    () => students.filter((_, i) => (i + 1) % 2 === 1),
    [students]
  );
  const evenStudents = useMemo(
    () => students.filter((_, i) => (i + 1) % 2 === 0),
    [students]
  );

  const classQuizzes = useMemo(
    () =>
      [...quizzes].sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      ),
    [quizzes]
  );

  const handleGenerate = async () => {
    if (!effectiveSubject) {
      setGenError('На обраний день у розкладі немає уроків.');
      return;
    }
    if (!topic.trim()) {
      setGenError('Вкажіть тему для тесту або самостійної роботи.');
      return;
    }
    setGenError('');
    setGenerating(true);
    try {
      const res = await generateQuizWithAi({
        subject: effectiveSubject,
        topic: topic.trim(),
        className: currentClass.name,
        kind,
        difficulty,
        questionCount,
        withVariants: targetMode === 'variants',
      });
      setDraftTitle(res.title);
      setDraftInstructions(res.instructions);
      setDraftQuestions(res.questions);
      setDraftV1(res.variant1);
      setDraftV2(res.variant2);
      setPreviewVariant(1);
      onNotify('ШІ згенерував роботу! Перегляньте та опублікуйте.', 'success');
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Не вдалося згенерувати роботу.');
    } finally {
      setGenerating(false);
    }
  };

  const hasDraft =
    targetMode === 'variants'
      ? draftV1.length > 0 || draftV2.length > 0
      : draftQuestions.length > 0;

  const activeDraftList =
    targetMode === 'variants'
      ? previewVariant === 1
        ? draftV1
        : draftV2
      : draftQuestions;

  const updateDraftQuestionPrompt = (idx: number, nextPrompt: string) => {
    const updater = (arr: QuizQuestion[]) =>
      arr.map((q, i) => (i === idx ? { ...q, prompt: nextPrompt } : q));
    if (targetMode === 'variants') {
      if (previewVariant === 1) setDraftV1(updater);
      else setDraftV2(updater);
    } else {
      setDraftQuestions(updater);
    }
  };

  const updateDraftCorrectIndex = (idx: number, correctIndex: number) => {
    const updater = (arr: QuizQuestion[]) =>
      arr.map((q, i) => (i === idx ? { ...q, correctIndex } : q));
    if (targetMode === 'variants') {
      if (previewVariant === 1) setDraftV1(updater);
      else setDraftV2(updater);
    } else {
      setDraftQuestions(updater);
    }
  };

  const handlePublish = async () => {
    if (!hasDraft || !effectiveSubject) return;
    if (targetMode === 'individual' && !targetStudentLogin) {
      setGenError('Оберіть учня для індивідуального тесту.');
      return;
    }
    setSaving(true);
    setGenError('');
    try {
      const quizId = `qz_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const quiz: LessonQuiz = {
        id: quizId,
        classId: currentClass.id,
        weekKey,
        day,
        subject: effectiveSubject,
        title: draftTitle.trim() || `${effectiveSubject}: ${topic.trim()}`,
        instructions: draftInstructions.trim(),
        kind,
        difficulty,
        targetMode,
        ...(targetMode === 'individual' ? { targetStudentLogin } : {}),
        questions: targetMode === 'variants' ? draftV1 : draftQuestions,
        ...(targetMode === 'variants'
          ? { variant1Questions: draftV1, variant2Questions: draftV2 }
          : {}),
        createdAt: new Date().toISOString(),
      };
      await onSaveQuiz(quiz);
      setTopic('');
      setDraftTitle('');
      setDraftInstructions('');
      setDraftQuestions([]);
      setDraftV1([]);
      setDraftV2([]);
      setExpandedQuizId(quizId);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Не вдалося опублікувати тест.');
    } finally {
      setSaving(false);
    }
  };

  const getTargetLabel = (quiz: LessonQuiz): string => {
    if (quiz.targetMode === 'variants') return 'Варіант 1 / 2 (непарні / парні)';
    if (quiz.targetMode === 'individual') {
      const st = students.find((s) => s.login === quiz.targetStudentLogin);
      return `Особистий: ${st?.fullName ?? quiz.targetStudentLogin ?? 'Учень'}`;
    }
    return 'Увесь клас';
  };

  return (
    <div className="space-y-5">
      {/* Week switcher */}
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
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>ШІ-генератор тестів і самостійних робіт</span>
        </span>
      </div>

      {/* Generator panel */}
      <section className="tc-panel overflow-hidden">
        <div className="tc-panel-header">
          <span className="flex items-center gap-2">
            <Sparkles className="sd-text-accent h-4 w-4" aria-hidden="true" />
            <span>Створити тест або самостійну роботу</span>
          </span>
        </div>

        <div className="space-y-4 p-5">
          {/* Type & Target Mode selectors */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <div className="sd-text-muted mb-1.5 text-xs font-medium">Тип роботи</div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setKind('test')}
                  className={
                    kind === 'test'
                      ? 'tc-btn-primary !px-3 !py-1.5 text-xs'
                      : 'tc-btn-ghost !px-3 !py-1.5 text-xs'
                  }
                >
                  Інтерактивний тест (у щоденнику)
                </button>
                <button
                  type="button"
                  onClick={() => setKind('worksheet')}
                  className={
                    kind === 'worksheet'
                      ? 'tc-btn-primary !px-3 !py-1.5 text-xs'
                      : 'tc-btn-ghost !px-3 !py-1.5 text-xs'
                  }
                >
                  Самостійна робота (друк)
                </button>
              </div>
            </div>

            <div>
              <div className="sd-text-muted mb-1.5 text-xs font-medium">Кому призначити</div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setTargetMode('all')}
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
                  onClick={() => setTargetMode('variants')}
                  className={
                    targetMode === 'variants'
                      ? 'tc-btn-primary !px-3 !py-1.5 text-xs'
                      : 'tc-btn-ghost !px-3 !py-1.5 text-xs'
                  }
                >
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>По варіантах (парні/непарні)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTargetMode('individual')}
                  className={
                    targetMode === 'individual'
                      ? 'tc-btn-primary !px-3 !py-1.5 text-xs'
                      : 'tc-btn-ghost !px-3 !py-1.5 text-xs'
                  }
                >
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Окремому учню</span>
                </button>
              </div>
            </div>
          </div>

          {targetMode === 'variants' && students.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sd-surface-muted rounded-lg border sd-border p-3 text-xs">
                <div className="font-bold">Варіант 1 — непарні № ({oddStudents.length})</div>
                <div className="sd-text-muted mt-1 line-clamp-2">
                  {oddStudents.map((s) => s.fullName).join(', ') || 'Немає учнів'}
                </div>
              </div>
              <div className="sd-surface-muted rounded-lg border sd-border p-3 text-xs">
                <div className="font-bold">Варіант 2 — парні № ({evenStudents.length})</div>
                <div className="sd-text-muted mt-1 line-clamp-2">
                  {evenStudents.map((s) => s.fullName).join(', ') || 'Немає учнів'}
                </div>
              </div>
            </div>
          )}

          {targetMode === 'individual' && (
            <div>
              <label htmlFor="quiz-target-student" className="sd-text-muted mb-1 block text-xs font-medium">
                Оберіть учня
              </label>
              <select
                id="quiz-target-student"
                value={targetStudentLogin}
                onChange={(e) => setTargetStudentLogin(e.target.value)}
                className="tc-input max-w-sm"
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="quiz-day" className="sd-text-muted mb-1 block text-xs font-medium">
                День уроку
              </label>
              <select
                id="quiz-day"
                value={day}
                onChange={(e) => setDay(e.target.value as DayKey)}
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
              <label htmlFor="quiz-subject" className="sd-text-muted mb-1 block text-xs font-medium">
                Предмет
              </label>
              <select
                id="quiz-subject"
                value={effectiveSubject}
                onChange={(e) => setSubject(e.target.value)}
                className="tc-input"
              >
                {daySubjects.length === 0 ? (
                  <option value="">Немає уроків</option>
                ) : (
                  daySubjects.map((s, i) => (
                    <option key={`${s}-${i}`} value={s}>
                      {i + 1}. {s}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label htmlFor="quiz-difficulty" className="sd-text-muted mb-1 block text-xs font-medium">
                Складність
              </label>
              <select
                id="quiz-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="tc-input"
              >
                <option value="Легкий">Легкий</option>
                <option value="Середній">Середній</option>
                <option value="Підвищений">Підвищений</option>
              </select>
            </div>
            <div>
              <label htmlFor="quiz-count" className="sd-text-muted mb-1 block text-xs font-medium">
                Питань у варіанті
              </label>
              <select
                id="quiz-count"
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="tc-input"
              >
                {[3, 4, 5, 6, 8, 10, 12].map((n) => (
                  <option key={n} value={n}>
                    {n} запитань
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                if (genError) setGenError('');
              }}
              placeholder="Тема (наприклад: Звичайні дроби, Київська Русь, Present Simple)…"
              aria-label="Тема тесту або самостійної роботи"
              className="tc-input flex-1"
            />
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="tc-btn-primary shrink-0"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Генерую з ШІ...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Згенерувати з ШІ</span>
                </>
              )}
            </button>
          </div>

          {genError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-sm"
              style={{
                borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)',
                background: 'color-mix(in srgb, var(--danger) 8%, transparent)',
                color: 'var(--danger)',
              }}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{genError}</span>
            </div>
          )}

          {/* Editable Draft Preview */}
          {hasDraft && (
            <div className="space-y-4 rounded-xl border sd-border p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  aria-label="Назва роботи"
                  className="tc-input font-semibold sm:max-w-md"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="tc-btn-ghost !py-1.5 text-xs print:hidden"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Друк / PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePublish}
                    disabled={saving}
                    className="tc-btn-primary !py-1.5 text-xs print:hidden"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {saving
                        ? 'Публікація...'
                        : 'Опублікувати до уроку'}
                    </span>
                  </button>
                </div>
              </div>

              {targetMode === 'variants' && (
                <div className="flex gap-1.5 print:hidden">
                  <button
                    type="button"
                    onClick={() => setPreviewVariant(1)}
                    className={
                      previewVariant === 1
                        ? 'tc-btn-primary !px-3 !py-1 text-xs'
                        : 'tc-btn-ghost !px-3 !py-1 text-xs'
                    }
                  >
                    Варіант 1 (непарні №)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewVariant(2)}
                    className={
                      previewVariant === 2
                        ? 'tc-btn-primary !px-3 !py-1 text-xs'
                        : 'tc-btn-ghost !px-3 !py-1 text-xs'
                    }
                  >
                    Варіант 2 (парні №)
                  </button>
                </div>
              )}

              <div className="space-y-3">
                {activeDraftList.map((q, idx) => (
                  <div key={q.id || idx} className="sd-surface-muted rounded-lg border sd-border p-3.5">
                    <label className="sd-text-muted mb-1 block text-[11px] font-bold">
                      Запитання {idx + 1}
                    </label>
                    <input
                      type="text"
                      value={q.prompt}
                      onChange={(e) => updateDraftQuestionPrompt(idx, e.target.value)}
                      className="tc-input !text-sm"
                    />
                    {q.options.length > 0 && (
                      <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {q.options.map((opt, oi) => (
                          <button
                            key={oi}
                            type="button"
                            onClick={() => updateDraftCorrectIndex(idx, oi)}
                            className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition"
                            style={{
                              borderColor:
                                q.correctIndex === oi ? 'var(--success)' : 'var(--border)',
                              background:
                                q.correctIndex === oi
                                  ? 'color-mix(in srgb, var(--success) 12%, transparent)'
                                  : 'transparent',
                            }}
                          >
                            <span className="font-mono font-bold">
                              {['А', 'Б', 'В', 'Г'][oi] ?? oi + 1}.
                            </span>
                            <span className="flex-1">{opt}</span>
                            {q.correctIndex === oi && (
                              <CheckCircle2 className="sd-text-success h-3.5 w-3.5 shrink-0" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                    {(q.answerKey || q.explanation) && (
                      <p className="sd-text-muted mt-2 text-xs">
                        <strong>Ключ / пояснення:</strong> {q.answerKey || q.explanation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Published Quizzes & Results */}
      <section className="tc-panel overflow-hidden">
        <div className="tc-panel-header">
          <span>Опубліковані тести класу</span>
          <span className="tc-badge font-mono tabular-nums">{classQuizzes.length}</span>
        </div>

        {classQuizzes.length === 0 ? (
          <p className="sd-text-muted p-10 text-center text-sm">
            Ще не опубліковано жодного тесту. Згенеруйте перший тест за допомогою ШІ вище!
          </p>
        ) : (
          <div>
            {classQuizzes.map((qz) => {
              const subs = Object.values(submissionsMap[qz.id] ?? {}).sort((a, b) =>
                (b.completedAt || '').localeCompare(a.completedAt || '')
              );
              const isOpen = expandedQuizId === qz.id;

              return (
                <div key={qz.id} className="sd-row">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <button
                      type="button"
                      onClick={() => setExpandedQuizId(isOpen ? null : qz.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold">{qz.title}</span>
                        <span className="tc-badge text-[10px]">{getTargetLabel(qz)}</span>
                        <span className="tc-badge text-[10px]">
                          {qz.kind === 'worksheet' ? 'Самостійна' : 'Тест'}
                        </span>
                      </div>
                      <div className="sd-text-muted mt-1 text-xs">
                        {qz.subject} · {DAY_FULL_NAMES[qz.day]} ({getDateForWeekDay(qz.weekKey, qz.day)}) ·{' '}
                        {qz.questions.length} запитань · Здали: {subs.length}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setExpandedQuizId(isOpen ? null : qz.id)}
                        className="tc-btn-ghost !px-2.5 !py-1 text-xs"
                      >
                        <span>Результати ({subs.length})</span>
                        {isOpen ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteQuiz(qz.id)}
                        aria-label={`Видалити тест ${qz.title}`}
                        className="sd-icon-btn"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="border-t sd-border sd-surface-muted px-4 py-3">
                      {subs.length === 0 ? (
                        <p className="sd-text-muted py-3 text-center text-xs">
                          Ще жоден учень не пройшов цей тест.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-left text-xs">
                            <thead>
                              <tr className="sd-text-muted border-b sd-border uppercase tracking-wider">
                                <th className="py-2 pr-3">Учень</th>
                                <th className="px-3 py-2">Варіант</th>
                                <th className="px-3 py-2 text-right">Бал</th>
                                <th className="px-3 py-2 text-right">Оцінка</th>
                                <th className="px-3 py-2 text-center">Допомога ШІ</th>
                                <th className="py-2 pl-3 text-right">Журнал</th>
                              </tr>
                            </thead>
                            <tbody>
                              {subs.map((sub) => {
                                const recKey = `${qz.id}-${sub.studentLogin}`;
                                const aiColor =
                                  sub.aiHelpCount === 0
                                    ? 'var(--success)'
                                    : sub.aiHelpCount <= 2
                                      ? 'var(--warning)'
                                      : 'var(--danger)';
                                return (
                                  <tr key={sub.studentLogin} className="border-b sd-border last:border-b-0">
                                    <td className="py-2.5 pr-3 font-semibold">{sub.studentName}</td>
                                    <td className="px-3 py-2.5">
                                      {sub.variant > 0 ? `Варіант ${sub.variant}` : '—'}
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                      {sub.correctCount}/{sub.totalCount}
                                    </td>
                                    <td className="px-3 py-2.5 text-right">
                                      <span
                                        className={`inline-flex rounded px-2 py-0.5 font-mono font-bold tabular-nums ${getGradeColorClasses(
                                          sub.grade12
                                        )}`}
                                      >
                                        {sub.grade12}
                                      </span>
                                    </td>
                                    <td className="px-3 py-2.5 text-center">
                                      <span
                                        className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono font-semibold tabular-nums"
                                        style={{
                                          color: aiColor,
                                          background: `color-mix(in srgb, ${aiColor} 14%, transparent)`,
                                        }}
                                      >
                                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                                        <span>
                                          {sub.aiHelpCount === 0
                                            ? '0 (сам)'
                                            : `${sub.aiHelpCount} раз.`}
                                        </span>
                                      </span>
                                    </td>
                                    <td className="py-2.5 pl-3 text-right">
                                      {sub.gradedInJournal ? (
                                        <span className="sd-text-success inline-flex items-center gap-1 font-semibold">
                                          <CheckCircle2 className="h-3.5 w-3.5" />
                                          <span>Виставлено</span>
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={recordingKey === recKey}
                                          onClick={async () => {
                                            setRecordingKey(recKey);
                                            try {
                                              await onRecordGradeToJournal({ quiz: qz, submission: sub });
                                            } finally {
                                              setRecordingKey(null);
                                            }
                                          }}
                                          className="tc-btn-primary !px-2.5 !py-1 text-[11px]"
                                        >
                                          {recordingKey === recKey ? '...' : 'В журнал'}
                                        </button>
                                      )}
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
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
