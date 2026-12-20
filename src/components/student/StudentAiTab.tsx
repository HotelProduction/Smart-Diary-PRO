import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { SchoolClass, StudentRecord, StudentStats, SubjectSummary } from '../../types/diary';
import {
  analyzeStudentGrades,
  ChatTurn,
  GradeAnalysisResult,
  sendTutorMessage,
} from '../../services/aiClient';

interface StudentAiTabProps {
  student: StudentRecord;
  studentClass: SchoolClass | null;
  stats: StudentStats;
  subjectSummaries: SubjectSummary[];
  allSubjects: string[];
  targetAvg: number;
}

const QUICK_PROMPTS = [
  'Поясни тему простими словами',
  'Дай 3 приклади для тренування',
  'Як підготуватися до контрольної?',
  'Перевір, чи я правильно розумію правило',
];

export function StudentAiTab({
  student,
  studentClass,
  stats,
  subjectSummaries,
  allSubjects,
  targetAvg,
}: StudentAiTabProps) {
  const [mode, setMode] = useState<'analysis' | 'tutor'>('analysis');

  // Grade analysis state
  const [analysis, setAnalysis] = useState<GradeAnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');

  // Tutor chat state
  const [subject, setSubject] = useState<string>(allSubjects[0] ?? 'Усі предмети');
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleAnalyze = async () => {
    setAnalysisError('');
    setAnalyzing(true);
    try {
      const result = await analyzeStudentGrades({
        studentName: student.fullName,
        className: studentClass?.name,
        overallAvg: stats.avg,
        totalGrades: stats.total,
        targetAvg,
        subjects: subjectSummaries,
      });
      setAnalysis(result);
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Не вдалося виконати аналіз.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSend = async (customText?: string) => {
    const text = (customText ?? draft).trim();
    if (!text || sending) return;
    setChatError('');
    setDraft('');

    const nextHistory: ChatTurn[] = [...messages, { role: 'user', text }];
    setMessages(nextHistory);
    setSending(true);

    try {
      const summaryLine =
        stats.total > 0
          ? `Учень ${student.fullName}, середній бал ${stats.avg.toFixed(1)} (${stats.total} оцінок).`
          : `Учень ${student.fullName}.`;
      const { reply } = await sendTutorMessage({
        subject,
        message: text,
        history: messages.slice(-8),
        studentContext: summaryLine,
      });
      setMessages([...nextHistory, { role: 'assistant', text: reply }]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Не вдалося отримати відповідь від ШІ.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Sparkles className="sd-text-accent h-6 w-6" aria-hidden="true" />
            <span>ШІ-помічник</span>
          </h1>
          <p className="sd-text-muted mt-1 text-sm">
            Аналіз реальних оцінок та зрозумілі пояснення з будь-якого шкільного предмета.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('analysis')}
            className={
              mode === 'analysis'
                ? 'tc-btn-primary !px-3.5 !py-2 text-xs'
                : 'tc-btn-ghost !px-3.5 !py-2 text-xs'
            }
          >
            <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Аналіз оцінок</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('tutor')}
            className={
              mode === 'tutor'
                ? 'tc-btn-primary !px-3.5 !py-2 text-xs'
                : 'tc-btn-ghost !px-3.5 !py-2 text-xs'
            }
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Допомога з предметами</span>
          </button>
        </div>
      </div>

      {mode === 'analysis' && (
        <div className="space-y-5">
          <section className="tc-panel p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold">Персональний розбір успішності</h2>
                <p className="sd-text-muted mt-1 text-sm">
                  {stats.total > 0
                    ? `Оцінок враховано: ${stats.total} (середній бал ${stats.avg.toFixed(1)}, ціль ${targetAvg}).`
                    : 'Щойно зʼявляться перші оцінки у щоденнику, ШІ зможе їх проаналізувати.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={analyzing || stats.total === 0}
                className="tc-btn-primary shrink-0"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Аналізую...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>{analysis ? 'Оновити аналіз' : 'Проаналізувати оцінки'}</span>
                  </>
                )}
              </button>
            </div>

            {analysisError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-sm"
                style={{
                  borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)',
                  background: 'color-mix(in srgb, var(--danger) 8%, transparent)',
                  color: 'var(--danger)',
                }}
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{analysisError}</span>
              </div>
            )}
          </section>

          {analysis && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <section className="tc-panel p-5 lg:col-span-2">
                <h3 className="text-sm font-bold">Короткий підсумок</h3>
                <p className="mt-2 text-sm leading-relaxed">{analysis.summary}</p>
              </section>

              <section className="tc-panel p-5">
                <h3 className="flex items-center gap-2 text-sm font-bold">
                  <CheckCircle2 className="sd-text-success h-4 w-4" aria-hidden="true" />
                  <span>Сильні сторони</span>
                </h3>
                <ul className="mt-3 space-y-2 text-sm">
                  {analysis.strengths.map((item, i) => (
                    <li key={i} className="sd-surface-muted rounded-lg border sd-border px-3 py-2">
                      {item}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="tc-panel p-5">
                <h3 className="flex items-center gap-2 text-sm font-bold">
                  <Target className="sd-text-accent h-4 w-4" aria-hidden="true" />
                  <span>Що варто підтягнути</span>
                </h3>
                <ul className="mt-3 space-y-2 text-sm">
                  {analysis.focusAreas.map((item, i) => (
                    <li key={i} className="sd-surface-muted rounded-lg border sd-border px-3 py-2">
                      {item}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="tc-panel p-5 lg:col-span-2">
                <h3 className="text-sm font-bold">План на 7 днів</h3>
                <ol className="mt-3 space-y-2 text-sm">
                  {analysis.weeklyPlan.map((step, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span
                        className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold"
                        style={{
                          background: 'color-mix(in srgb, var(--accent) 16%, transparent)',
                          color: 'var(--accent)',
                        }}
                      >
                        {i + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
                {analysis.motivation && (
                  <p className="sd-text-accent mt-4 border-t sd-border pt-3 text-sm font-medium">
                    {analysis.motivation}
                  </p>
                )}
              </section>
            </div>
          )}

          {!analysis && !analyzing && stats.total > 0 && (
            <div className="tc-empty-dashed px-6 py-10 text-center">
              <Sparkles className="sd-text-accent mx-auto h-7 w-7 opacity-80" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold">Готово до аналізу</p>
              <p className="sd-text-muted mx-auto mt-1 max-w-md text-xs">
                Натисни «Проаналізувати оцінки», щоб отримати персональні поради щодо кожного предмета.
              </p>
            </div>
          )}
        </div>
      )}

      {mode === 'tutor' && (
        <section className="tc-panel flex min-h-[520px] flex-col overflow-hidden">
          <div className="tc-panel-header flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold">Репетитор з предметів</span>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                aria-label="Оберіть предмет"
                className="tc-input !w-auto !py-1 !text-xs"
              >
                <option value="Усі предмети">Усі предмети</option>
                {allSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setChatError('');
                }}
                className="tc-btn-ghost !px-2.5 !py-1 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Новий діалог</span>
              </button>
            )}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-5 journal-scroll">
            {messages.length === 0 ? (
              <div className="py-6 text-center">
                <Sparkles className="sd-text-accent mx-auto h-7 w-7 opacity-80" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-bold">Запитай про будь-яку тему: {subject}</h3>
                <p className="sd-text-muted mx-auto mt-1 max-w-md text-xs">
                  Поясню правило простими словами, розберу приклад по кроках або допоможу підготуватися до уроку.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {QUICK_PROMPTS.map((qp) => (
                    <button
                      key={qp}
                      type="button"
                      onClick={() => handleSend(qp)}
                      className="tc-btn-ghost !px-3 !py-1.5 text-xs"
                    >
                      {qp}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed ${
                      m.role === 'user' ? 'border-transparent text-white' : 'sd-surface-muted sd-border'
                    }`}
                    style={
                      m.role === 'user' ? { background: 'var(--accent)' } : undefined
                    }
                  >
                    {m.text}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="sd-surface-muted sd-border inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sd-text-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Думаю над відповіддю...</span>
                </div>
              </div>
            )}

            {chatError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)',
                  background: 'color-mix(in srgb, var(--danger) 8%, transparent)',
                  color: 'var(--danger)',
                }}
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{chatError}</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex items-end gap-2 border-t sd-border p-3.5"
          >
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={`Напиши запитання з предмета «${subject}»…`}
              aria-label="Запитання для ШІ-помічника"
              className="tc-input flex-1 resize-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Надіслати запитання"
              className="tc-btn-primary shrink-0 !px-4 !py-3"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
