import { QuizKind, QuizQuestion, SubjectSummary } from '../types/diary';

export interface GradeAnalysisResult {
  summary: string;
  strengths: string[];
  focusAreas: string[];
  weeklyPlan: string[];
  motivation: string;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface GeneratedQuizResult {
  title: string;
  instructions: string;
  questions: QuizQuestion[];
  variant1: QuizQuestion[];
  variant2: QuizQuestion[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response fallback
  }
  if (!res.ok) {
    const errMsg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Помилка запиту до ШІ (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export function analyzeStudentGrades(params: {
  studentName: string;
  className?: string;
  overallAvg: number;
  totalGrades: number;
  targetAvg: number;
  subjects: SubjectSummary[];
}): Promise<GradeAnalysisResult> {
  return postJson<GradeAnalysisResult>('/api/ai/analyze-grades', {
    studentName: params.studentName,
    className: params.className ?? '',
    overallAvg: params.overallAvg,
    totalGrades: params.totalGrades,
    targetAvg: params.targetAvg,
    subjects: params.subjects
      .filter((s) => s.count > 0)
      .map((s) => ({
        subject: s.subject,
        avg: s.avg,
        count: s.count,
        highest: s.highest,
        lowest: s.lowest,
        trend: s.trend,
      })),
  });
}

export function sendTutorMessage(params: {
  subject: string;
  message: string;
  history: ChatTurn[];
  studentContext?: string;
}): Promise<{ reply: string }> {
  return postJson<{ reply: string }>('/api/ai/chat', params);
}

export function generateQuizWithAi(params: {
  subject: string;
  topic: string;
  className: string;
  kind: QuizKind;
  difficulty: string;
  questionCount: number;
  withVariants: boolean;
}): Promise<GeneratedQuizResult> {
  return postJson<GeneratedQuizResult>('/api/ai/generate-quiz', params);
}

export function askQuizHint(params: {
  subject: string;
  question: string;
  options: string[];
  studentQuestion?: string;
}): Promise<{ hint: string }> {
  return postJson<{ hint: string }>('/api/ai/quiz-hint', params);
}
