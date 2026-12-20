import React, { useState } from 'react';
import { ArrowRight, BookOpen, Moon, Palette, Sun } from 'lucide-react';
import { SchoolClass, TEACHER_CODE } from '../types/diary';
import { isLightTheme, ThemeId } from '../constants/themes';

interface LoginScreenProps {
  classes: SchoolClass[];
  theme: ThemeId;
  onSelectTheme: (theme: ThemeId) => void;
  onOpenThemes: () => void;
  onLoginTeacher: () => void;
  onLoginStudent: (params: {
    login: string;
    fullName: string;
    classId?: string;
  }) => Promise<void>;
  loading: boolean;
  dbError?: string | null;
}

export function LoginScreen({
  classes,
  theme,
  onSelectTheme,
  onOpenThemes,
  onLoginTeacher,
  onLoginStudent,
  loading,
  dbError,
}: LoginScreenProps) {
  const [login, setLogin] = useState('');
  const [fullName, setFullName] = useState('');
  const [classId, setClassId] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const light = isLightTheme(theme);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = login.trim();
    if (!trimmed) {
      setError('Будь ласка, введіть логін!');
      return;
    }
    setError('');

    if (trimmed === TEACHER_CODE) {
      onLoginTeacher();
      return;
    }

    try {
      setSubmitting(true);
      await onLoginStudent({
        login: trimmed,
        fullName: fullName.trim(),
        classId: classId || undefined,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? `Не вдалося увійти: ${err.message}`
          : 'Не вдалося увійти. Перевірте підключення.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      <header className="tc-shell-topbar sticky top-0 z-30 flex h-14 items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <BookOpen className="sd-text-accent h-5 w-5" aria-hidden="true" />
          <span className="text-sm font-bold tracking-tight">Розумний щоденник</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenThemes}
            className="tc-btn-ghost !px-3 !py-1.5 text-xs"
          >
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Теми</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTheme(light ? 'dark' : 'light')}
            aria-label={light ? 'Увімкнути темну тему' : 'Увімкнути світлу тему'}
            className="tc-btn-ghost !p-1.5"
          >
            {light ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[960px] flex-1 items-center px-5 py-12">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left hero column */}
          <div className="lg:col-span-6">
            <p className="sd-text-accent text-xs font-semibold">Електронний журнал і щоденник</p>
            <h1 className="mt-2.5 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Оцінки, розклад і домашні завдання в одному місці
            </h1>
            <p className="sd-text-muted mt-4 text-sm leading-relaxed">
              Зручний кабінет учителя для ведення журналів по класах, редагування розкладу та
              публікації завдань одразу всім учням класу.
            </p>

            <div className="mt-8 grid grid-cols-2 gap-6 border-t sd-border pt-6">
              <div>
                <h2 className="text-xs font-bold">Для вчителя</h2>
                <p className="sd-text-muted mt-1 text-xs leading-relaxed">
                  Класи, журнал оцінок, редактор розкладу та завдання на весь клас.
                </p>
              </div>
              <div>
                <h2 className="text-xs font-bold">Для учнів</h2>
                <p className="sd-text-muted mt-1 text-xs leading-relaxed">
                  Розклад на тиждень, оцінки за предметами, статистика, нотатки та табель.
                </p>
              </div>
            </div>
          </div>

          {/* Right login panel */}
          <div className="lg:col-span-6 lg:flex lg:justify-end">
            <div className="tc-panel w-full max-w-md p-6 sm:p-7">
              <h2 className="text-lg font-bold tracking-tight">Вхід до системи</h2>
              <p className="sd-text-muted mt-1 text-xs">
                Введіть свій логін або код доступу для початку роботи.
              </p>

              {dbError && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border px-3.5 py-2.5 text-xs"
                  style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
                >
                  Помилка підключення до бази даних: {dbError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                <div>
                  <label htmlFor="login-field" className="mb-1.5 block text-xs font-semibold">
                    Логін або код доступу
                  </label>
                  <input
                    id="login-field"
                    type="text"
                    autoComplete="username"
                    value={login}
                    onChange={(e) => {
                      setLogin(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Наприклад, olena2026"
                    className="tc-input h-10"
                  />
                </div>

                <div>
                  <label htmlFor="fullname-field" className="mb-1.5 block text-xs font-semibold">
                    Ім&apos;я та прізвище{' '}
                    <span className="sd-text-muted font-normal">(для нових учнів)</span>
                  </label>
                  <input
                    id="fullname-field"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Наприклад, Іван Петренко"
                    className="tc-input h-10"
                  />
                </div>

                {classes.length > 0 && (
                  <div>
                    <label htmlFor="class-field" className="mb-1.5 block text-xs font-semibold">
                      Клас <span className="sd-text-muted font-normal">(необовʼязково)</span>
                    </label>
                    <select
                      id="class-field"
                      value={classId}
                      onChange={(e) => setClassId(e.target.value)}
                      className="tc-input h-10"
                    >
                      <option value="">Не змінювати / обрати пізніше</option>
                      {classes.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {error && (
                  <p role="alert" className="sd-text-danger text-xs font-medium">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || loading}
                  className="tc-btn-primary mt-1 h-10 w-full"
                >
                  <span>{submitting ? 'Вхід...' : 'Увійти до щоденника'}</span>
                  {!submitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                </button>
              </form>

              <p className="sd-text-muted mt-5 border-t sd-border pt-4 text-[11px] leading-relaxed">
                Учні використовують свій особистий логін. Якщо ви входите вперше — вкажіть ім&apos;я
                та прізвище, щоб створити профіль.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
