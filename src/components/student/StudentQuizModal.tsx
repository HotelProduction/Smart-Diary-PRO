import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { LessonQuiz, QuizQuestion, QuizSubmission, StudentRecord } from '../../types/diary';
import { getGradeColorClasses, getGradeLevelLabel, gradeQuizAnswers } from '../../utils/diaryLogic';
import { askQuizHint } from '../../services/aiClient';

interface StudentQuizModalProps {
  quiz: LessonQuiz;
  questions: QuizQuestion[];
  variant: 0 | 1 | 2;
  student: StudentRecord;
  existingSubmission: QuizSubmission | null;
  onSubmit: (submission: QuizSubmission) => Promise<void>;
  onClose: () => void;
}

interface PersistedQuizProgress {
  answers: number[];
  aiHelpCount: number;
  aiHelpQuestions: number[];
  hints: Record<number, string>;
}

function readProgress(key: string): PersistedQuizProgress | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedQuizProgress;
  } catch {
    return null;
  }
}

export function StudentQuizModal({
  quiz,
  questions,
  variant,
  student,
  existingSubmission,
  onSubmit,
  onClose,
}: StudentQuizModalProps) {
  const progressKey = `diary-quiz-progress-${quiz.id}-${student.login}`;

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<number[]>(() => {
    const saved = readProgress(progressKey);
    if (saved && Array.isArray(saved.answers) && saved.answers.length === questions.length) {
      return saved.answers;
    }
    return new Array(questions.length).fill(-1);
  });
  const [aiHelpCount, setAiHelpCount] = useState<number>(() => {
    const saved = readProgress(progressKey);
    return saved && Number.isFinite(saved.aiHelpCount) ? saved.aiHelpCount : 0;
  });
  const [aiHelpQuestions, setAiHelpQuestions] = useState<number[]>(() => {
    const saved = readProgress(progressKey);
    return saved && Array.isArray(saved.aiHelpQuestions) ? saved.aiHelpQuestions : [];
  });
  const [hints, setHints] = useState<Record<number, string>>(() => {
    const saved = readProgress(progressKey);
    return saved?.hints ?? {};
  });

  const [hintDraft, setHintDraft] = useState('');
  const [hintLoading, setHintLoading] = useState(false);
  const [hintError, setHintError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Persist progress & AI help counter so reloading cannot reset the AI counter
  useEffect(() => {
    if (existingSubmission) return;
    try {
      const payload: PersistedQuizProgress = {
        answers,
        aiHelpCount,
        aiHelpQuestions,
        hints,
      };
      localStorage.setItem(progressKey, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }, [answers, aiHelpCount, aiHelpQuestions, hints, progressKey, existingSubmission]);

  const variantLabel =
    variant === 1
      ? 'Варіант 1 (непарний №)'
      : variant === 2
        ? 'Варіант 2 (парний №)'
        : quiz.targetMode === 'individual'
          ? 'Індивідуальне завдання'
          : 'Загальний';

  const currentQuestion = questions[currentIdx];
  const answeredCount = answers.filter((a) => a >= 0).length;

  const handleSelectOption = (optionIdx: number) => {
    setAnswers((prev) => {
      const next = [...prev];
      next[currentIdx] = optionIdx;
      return next;
    });
  };

  const handleAskHint = async () => {
    if (!currentQuestion || hintLoading) return;
    setHintError('');
    setHintLoading(true);

    try {
      const { hint } = await askQuizHint({
        subject: quiz.subject,
        question: currentQuestion.prompt,
        options: currentQuestion.options,
        studentQuestion: hintDraft.trim() || undefined,
      });
      setAiHelpCount((c) => c + 1);
      setAiHelpQuestions((prev) =>
        prev.includes(currentIdx) ? prev : [...prev, currentIdx]
      );
      setHints((prev) => ({
        ...prev,
        [currentIdx]: prev[currentIdx] ? `${prev[currentIdx]}\n\n${hint}` : hint,
      }));
      setHintDraft('');
    } catch (err) {
      setHintError(err instanceof Error ? err.message : 'Не вдалося отримати підказку ШІ.');
    } finally {
      setHintLoading(false);
    }
  };

  const handleFinish = async () => {
    if (submitting) return;
    setSubmitError('');
    setSubmitting(true);
    try {
      const graded = gradeQuizAnswers(questions, answers);
      const submission: QuizSubmission = {
        studentLogin: student.login,
        studentName: student.fullName,
        variant,
        answers,
        correctCount: graded.correctCount,
        totalCount: graded.totalCount,
        grade12: graded.grade12,
        aiHelpCount,
        aiHelpQuestions,
        completedAt: new Date().toISOString(),
      };
      await onSubmit(submission);
      try {
        localStorage.removeItem(progressKey);
      } catch {
        // ignore
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Не вдалося зберегти результат.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label={`Тест: ${quiz.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      style={{ background: 'rgba(2, 6, 23, 0.68)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <div
        className="tc-panel flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="tc-panel-header gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate font-bold">{quiz.title}</span>
              <span className="tc-badge text-[11px]">{variantLabel}</span>
            </div>
            <div className="sd-text-muted mt-0.5 text-xs font-normal">
              {quiz.subject} · {questions.length} запитань
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] font-semibold tabular-nums"
              style={{
                borderColor:
                  (existingSubmission ? existingSubmission.aiHelpCount : aiHelpCount) > 0
                    ? 'color-mix(in srgb, var(--warning) 45%, transparent)'
                    : 'var(--border)',
                color:
                  (existingSubmission ? existingSubmission.aiHelpCount : aiHelpCount) > 0
                    ? 'var(--warning)'
                    : 'var(--text-muted)',
              }}
              title="Кількість звернень по допомогу ШІ за цей тест"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span>
                ШІ: {existingSubmission ? existingSubmission.aiHelpCount : aiHelpCount}
              </span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрити тест"
              className="sd-icon-btn !p-1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Review Mode if already submitted */}
        {existingSubmission ? (
          <div className="flex-1 space-y-4 overflow-y-auto p-5 journal-scroll">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="sd-surface-muted rounded-lg border sd-border p-3.5">
                <div className="sd-text-muted text-[11px] font-medium">Правильних</div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums">
                  {existingSubmission.correctCount}/{existingSubmission.totalCount}
                </div>
              </div>
              <div className="sd-surface-muted rounded-lg border sd-border p-3.5">
                <div className="sd-text-muted text-[11px] font-medium">Оцінка</div>
                <div className="mt-1">
                  <span
                    className={`inline-flex rounded-md px-2.5 py-0.5 font-mono text-lg font-bold tabular-nums ${getGradeColorClasses(
                      existingSubmission.grade12
                    )}`}
                  >
                    {existingSubmission.grade12}
                  </span>
                </div>
                <div className="sd-text-muted mt-0.5 text-[10px]">
                  {getGradeLevelLabel(existingSubmission.grade12)}
                </div>
              </div>
              <div className="sd-surface-muted rounded-lg border sd-border p-3.5">
                <div className="sd-text-muted text-[11px] font-medium">Допомога ШІ</div>
                <div
                  className="mt-1 font-mono text-xl font-bold tabular-nums"
                  style={{
                    color:
                      existingSubmission.aiHelpCount === 0
                        ? 'var(--success)'
                        : existingSubmission.aiHelpCount <= 2
                          ? 'var(--warning)'
                          : 'var(--danger)',
                  }}
                >
                  {existingSubmission.aiHelpCount}
                </div>
                <div className="sd-text-muted mt-0.5 text-[10px]">разів</div>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold">Розбір відповідей</h3>
              {questions.map((q, idx) => {
                const chosen = existingSubmission.answers?.[idx] ?? -1;
                const isCorrect = chosen === q.correctIndex;
                const usedAi = existingSubmission.aiHelpQuestions?.includes(idx);
                return (
                  <div key={q.id || idx} className="sd-surface-muted rounded-lg border sd-border p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold">
                        {idx + 1}. {q.prompt}
                      </p>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {usedAi && (
                          <span className="tc-badge text-[10px]">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            <span>ШІ</span>
                          </span>
                        )}
                        {isCorrect ? (
                          <CheckCircle2 className="sd-text-success h-4 w-4" aria-label="Правильно" />
                        ) : (
                          <XCircle className="sd-text-danger h-4 w-4" aria-label="Неправильно" />
                        )}
                      </div>
                    </div>
                    <div className="mt-2 space-y-1 text-xs">
                      <div>
                        <span className="sd-text-muted">Твоя відповідь: </span>
                        <span className={isCorrect ? 'sd-text-success font-semibold' : 'sd-text-danger font-semibold'}>
                          {chosen >= 0 ? q.options[chosen] : 'Без відповіді'}
                        </span>
                      </div>
                      {!isCorrect && (
                        <div>
                          <span className="sd-text-muted">Правильно: </span>
                          <span className="sd-text-success font-semibold">
                            {q.options[q.correctIndex]}
                          </span>
                        </div>
                      )}
                      {q.explanation && (
                        <p className="sd-text-muted mt-1.5 border-t sd-border pt-1.5 leading-relaxed">
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Active Quiz Taker */
          <>
            <div className="border-b sd-border px-5 py-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="sd-text-muted">
                  Питання {currentIdx + 1} з {questions.length}
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  Відповідей: {answeredCount}/{questions.length}
                </span>
              </div>
              <div className="tc-progress">
                <div
                  className="tc-progress-fill"
                  style={{ width: `${Math.round(((currentIdx + 1) / Math.max(questions.length, 1)) * 100)}%` }}
                />
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {questions.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-6 w-6 rounded font-mono text-[11px] font-bold transition ${
                      idx === currentIdx
                        ? 'text-white'
                        : answers[idx] >= 0
                          ? 'sd-surface-muted border sd-border'
                          : 'border sd-border sd-text-muted opacity-70'
                    }`}
                    style={
                      idx === currentIdx
                        ? { background: 'var(--accent)' }
                        : answers[idx] >= 0
                          ? { borderColor: 'var(--accent)' }
                          : undefined
                    }
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 journal-scroll">
              {quiz.instructions && currentIdx === 0 && (
                <p className="sd-text-muted text-xs">{quiz.instructions}</p>
              )}

              {currentQuestion && (
                <>
                  <h3 className="text-base font-bold leading-snug">
                    {currentIdx + 1}. {currentQuestion.prompt}
                  </h3>

                  <div className="space-y-2">
                    {currentQuestion.options.map((opt, optIdx) => {
                      const selected = answers[currentIdx] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelectOption(optIdx)}
                          className="flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm transition"
                          style={{
                            borderColor: selected ? 'var(--accent)' : 'var(--border)',
                            background: selected
                              ? 'color-mix(in srgb, var(--accent) 12%, transparent)'
                              : 'var(--surface-muted)',
                          }}
                        >
                          <span
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold"
                            style={{
                              background: selected ? 'var(--accent)' : 'transparent',
                              color: selected ? '#fff' : 'var(--text-muted)',
                              border: selected ? 'none' : '1px solid var(--border)',
                            }}
                          >
                            {['А', 'Б', 'В', 'Г'][optIdx] ?? optIdx + 1}
                          </span>
                          <span className={selected ? 'font-semibold' : ''}>{opt}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* AI Hint block (tracked in aiHelpCount) */}
                  <div className="rounded-lg border sd-border p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold">
                        <Sparkles className="sd-text-accent h-3.5 w-3.5" aria-hidden="true" />
                        <span>Підказка ШІ</span>
                        <span className="sd-text-muted font-normal">
                          (вчитель побачить кількість використань)
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={handleAskHint}
                        disabled={hintLoading}
                        className="tc-btn-ghost !px-3 !py-1 text-xs"
                      >
                        {hintLoading ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            <span>Готую...</span>
                          </>
                        ) : (
                          <span>{hints[currentIdx] ? 'Ще підказка' : 'Отримати підказку'}</span>
                        )}
                      </button>
                    </div>

                    <input
                      type="text"
                      value={hintDraft}
                      onChange={(e) => setHintDraft(e.target.value)}
                      placeholder="Необовʼязково: уточни, що саме незрозуміло…"
                      className="tc-input mt-2 !py-1.5 !text-xs"
                    />

                    {hintError && (
                      <p role="alert" className="sd-text-danger mt-2 flex items-center gap-1.5 text-xs">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{hintError}</span>
                      </p>
                    )}

                    {hints[currentIdx] && (
                      <div className="sd-surface-muted mt-2.5 whitespace-pre-wrap rounded-lg border sd-border p-3 text-xs leading-relaxed">
                        {hints[currentIdx]}
                      </div>
                    )}
                  </div>
                </>
              )}

              {submitError && (
                <p role="alert" className="sd-text-danger text-xs font-medium">
                  {submitError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t sd-border px-5 py-3.5">
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                disabled={currentIdx === 0}
                className="tc-btn-ghost"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Назад</span>
              </button>

              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="tc-btn-primary"
                >
                  <span>Далі</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinish}
                  disabled={submitting}
                  className="tc-btn-primary"
                >
                  {submitting ? 'Збереження...' : 'Завершити тест'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
