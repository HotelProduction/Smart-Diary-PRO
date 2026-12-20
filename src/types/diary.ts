import { FontId, ThemeId } from '../constants/themes';

export type DayKey = 'Пн' | 'Вт' | 'Ср' | 'Чт' | 'Пт';

export const DAYS_OF_WEEK: readonly DayKey[] = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт'];

export const DAY_FULL_NAMES: Record<DayKey, string> = {
  Пн: 'Понеділок',
  Вт: 'Вівторок',
  Ср: 'Середа',
  Чт: 'Четвер',
  Пт: 'Пʼятниця',
};

export const TEACHER_CODE = '858';

export type WeekSchedule = Record<DayKey, string[]>;

export interface SchoolClass {
  id: string;
  name: string;
  teacherNote?: string;
  createdAt?: string;
}

export interface StudentRecord {
  login: string;
  fullName: string;
  classId?: string;
}

export interface GradeHistoryEntry {
  id?: string;
  subject: string;
  grade: number;
  date: string; // localized or ISO YYYY-MM-DD
  isoDate?: string;
  week?: string;
  day?: DayKey;
  comment?: string;
}

export interface LessonTask {
  classwork: string;
  homework: string;
  updatedAt?: string;
  author?: string;
  targetMode?: TaskTargetMode;
  variant?: 1 | 2;
}

export type TaskTargetMode = 'all' | 'variants' | 'individual';

export interface VariantTaskEntry {
  variant1: LessonTask;
  variant2: LessonTask;
  updatedAt?: string;
  author?: string;
}

export type QuizKind = 'test' | 'worksheet';

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  answerKey?: string;
}

export interface LessonQuiz {
  id: string;
  classId: string;
  weekKey: string;
  day: DayKey;
  subject: string;
  title: string;
  instructions?: string;
  kind: QuizKind;
  difficulty?: string;
  targetMode: TaskTargetMode;
  targetStudentLogin?: string;
  questions: QuizQuestion[];
  variant1Questions?: QuizQuestion[];
  variant2Questions?: QuizQuestion[];
  createdAt: string;
}

export interface QuizSubmission {
  studentLogin: string;
  studentName: string;
  variant: 0 | 1 | 2;
  answers: number[];
  correctCount: number;
  totalCount: number;
  grade12: number;
  aiHelpCount: number;
  aiHelpQuestions: number[];
  completedAt: string;
  gradedInJournal?: boolean;
}

// scheduleByWeek[studentLogin][weekKey][dayKey][cleanSubject] = "10, 12"
export type ScheduleGradesMap = Record<
  string,
  Record<string, Partial<Record<DayKey, Record<string, string>>>>
>;

// tasks[weekKey][dayKey][cleanSubject] = LessonTask
export type WeekTasksMap = Record<
  string,
  Partial<Record<DayKey, Record<string, LessonTask>>>
>;

// classTaskVariants[classId][weekKey][dayKey][cleanSubject] = VariantTaskEntry
export type WeekVariantTasksMap = Record<
  string,
  Partial<Record<DayKey, Record<string, VariantTaskEntry>>>
>;

// semesters[studentLogin][cleanSubject] = 1..12
export type SemesterGradesMap = Record<string, Record<string, number>>;

export type HistoryMap = Record<string, Record<string, GradeHistoryEntry>>;

export type GradeLevel = 'high' | 'sufficient' | 'average' | 'initial';

export interface StudentStats {
  total: number;
  avg: number;
  perfect: number;
  streak: number;
  activeDates: string[]; // YYYY-MM-DD
}

export interface SubjectSummary {
  subject: string;
  key: string;
  grades: GradeHistoryEntry[];
  count: number;
  avg: number;
  highest: number;
  lowest: number;
  trend: 'up' | 'down' | 'flat' | 'none';
}

export type TextScaleId = 'compact' | 'normal' | 'large';
export type RadiusId = 'sharp' | 'normal' | 'soft';

export interface UserPreferences {
  theme: ThemeId;
  anim: boolean;
  privacyBlur: boolean;
  glass: boolean;
  particles: boolean;
  font: FontId;
  fontSize: TextScaleId;
  radius: RadiusId;
  compact: boolean;
  targetAvg: number;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressText: string;
}

export interface FullDatabaseSnapshot {
  users: Record<string, StudentRecord>;
  classes: Record<string, SchoolClass>;
  classSchedules: Record<string, WeekSchedule>;
  classTasks: Record<string, WeekTasksMap>;
  classTaskVariants: Record<string, WeekVariantTasksMap>;
  individualTasks: Record<string, WeekTasksMap>;
  classQuizzes: Record<string, LessonQuiz>;
  quizSubmissions: Record<string, Record<string, QuizSubmission>>;
  tasks: Record<string, WeekTasksMap>; // legacy per-student tasks
  scheduleByWeek: ScheduleGradesMap;
  history: HistoryMap;
  semesters: SemesterGradesMap;
  weekHistory: Record<string, Record<string, { date: string; schedule: unknown }>>;
}

export type TeacherViewTab = 'students' | 'journal' | 'tasks' | 'quizzes' | 'schedule' | 'semester';
export type StudentViewTab = 'diary' | 'grades' | 'ai' | 'stats' | 'semester' | 'notes' | 'settings';
