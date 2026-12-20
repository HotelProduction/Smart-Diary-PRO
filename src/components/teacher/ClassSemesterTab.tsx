import React, { useMemo, useState } from 'react';
import { SemesterGradesMap, StudentRecord, WeekSchedule } from '../../types/diary';
import {
  cleanSub,
  getAllSubjectsFromSchedule,
  getGradeColorClasses,
  validateGrade,
} from '../../utils/diaryLogic';

interface ClassSemesterTabProps {
  students: StudentRecord[];
  schedule: WeekSchedule;
  semesters: SemesterGradesMap;
  onSaveSemester: (studentLogin: string, subject: string, grade: number | null) => Promise<void>;
  onOpenStudent: (login: string) => void;
}

export function ClassSemesterTab({
  students,
  schedule,
  semesters,
  onSaveSemester,
  onOpenStudent,
}: ClassSemesterTabProps) {
  const subjects = useMemo(() => getAllSubjectsFromSchedule(schedule), [schedule]);
  const [editing, setEditing] = useState<{ login: string; subject: string } | null>(null);
  const [val, setVal] = useState('');
  const [error, setError] = useState('');

  if (students.length === 0) {
    return (
      <div className="tc-panel p-10 text-center text-sm sd-text-muted">
        Додайте учнів до класу, щоб виставляти семестрові оцінки.
      </div>
    );
  }

  const commitEdit = async (login: string, subject: string) => {
    const trimmed = val.trim();
    if (trimmed === '') {
      await onSaveSemester(login, subject, null);
      setEditing(null);
      setError('');
      return;
    }
    const check = validateGrade(trimmed);
    if (!check.valid || check.value === undefined) {
      setError(check.error ?? 'Оцінка має бути від 1 до 12.');
      return;
    }
    await onSaveSemester(login, subject, check.value);
    setEditing(null);
    setError('');
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="sd-text-muted text-xs">
          Натисніть на клітинку для виставлення семестрового бала (Enter — зберегти).
        </p>
        {error && <p role="alert" className="sd-text-danger text-xs font-medium">{error}</p>}
      </div>

      <div className="tc-panel overflow-x-auto journal-scroll">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="sd-surface-muted sd-row">
              <th className="sd-sticky-col-head min-w-48 px-4 py-3 text-[11px] font-semibold uppercase tracking-wider sd-text-muted">
                Учень
              </th>
              {subjects.map((sub) => (
                <th
                  key={sub}
                  className="min-w-24 border-r sd-border px-2.5 py-2.5 text-center text-xs font-semibold last:border-r-0"
                >
                  <span className="line-clamp-2" title={sub}>
                    {sub}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {students.map((st, idx) => (
              <tr key={st.login} className="sd-row sd-row-hover">
                <td className="sd-sticky-col px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenStudent(st.login)}
                    className="flex items-center gap-2 text-left hover:underline"
                  >
                    <span className="sd-text-muted w-5 font-mono text-xs tabular-nums">
                      {idx + 1}.
                    </span>
                    <span className="truncate font-semibold">{st.fullName}</span>
                  </button>
                </td>
                {subjects.map((sub) => {
                  const g = semesters[st.login]?.[cleanSub(sub)];
                  const isEditing =
                    editing?.login === st.login && editing?.subject === sub;
                  return (
                    <td key={sub} className="border-r sd-border p-1 text-center last:border-r-0">
                      {isEditing ? (
                        <input
                          type="number"
                          min={1}
                          max={12}
                          step={1}
                          value={val}
                          onChange={(e) => setVal(e.target.value)}
                          onBlur={() => commitEdit(st.login, sub)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(st.login, sub);
                            if (e.key === 'Escape') {
                              setEditing(null);
                              setError('');
                            }
                          }}
                          autoFocus
                          aria-label={`Семестрова оцінка ${st.fullName} з ${sub}`}
                          className="tc-input !w-14 !px-1 !py-1 text-center font-mono text-xs font-bold tabular-nums"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditing({ login: st.login, subject: sub });
                            setVal(g ? String(g) : '');
                            setError('');
                          }}
                          aria-label={`Змінити семестрову оцінку ${st.fullName} з ${sub}`}
                          className={`inline-flex h-8 w-12 items-center justify-center rounded-md font-mono text-xs font-bold tabular-nums ${
                            g ? getGradeColorClasses(g) : 'sd-text-muted opacity-50 hover:opacity-100'
                          }`}
                        >
                          {g ?? '—'}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
