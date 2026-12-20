import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_ID = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

// Lightweight in-memory rate limit per IP to protect API quota
const rateMap = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 35;

function checkRateLimit(req: Request, res: Response): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Забагато запитів до ШІ за хвилину. Зачекайте трохи та спробуйте ще раз.',
    });
    return false;
  }
  entry.count += 1;
  return true;
}

function clampText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function ensureApiKey(res: Response): boolean {
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
    res.status(503).json({
      error:
        'Ключ Gemini API не налаштовано. Додайте GEMINI_API_KEY у налаштуваннях Secrets проєкту.',
    });
    return false;
  }
  return true;
}

function handleGeminiError(res: Response, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(message)) {
    res.status(403).json({
      error:
        'Не вдалося авторизувати запит до ШІ. Перевірте GEMINI_API_KEY у панелі Settings > Secrets.',
    });
    return;
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(message)) {
    res.status(429).json({
      error: 'Перевищено ліміт запитів ШІ. Спробуйте за хвилину або перевірте тариф у Secrets.',
    });
    return;
  }
  res.status(502).json({
    error: `Помилка сервісу ШІ: ${message.slice(0, 220)}`,
  });
}

async function runWithRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const transient = /503|500|timeout|ECONNRESET|unavailable/i.test(msg);
      if (!transient || i === retries) throw err;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw lastError;
}

// ---------------------------------------------------------------------------
// POST /api/ai/analyze-grades
// ---------------------------------------------------------------------------
app.post('/api/ai/analyze-grades', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, res) || !ensureApiKey(res)) return;

  const studentName = clampText(req.body?.studentName, 120) || 'Учень';
  const className = clampText(req.body?.className, 60);
  const targetAvg = Number.isFinite(Number(req.body?.targetAvg))
    ? Math.max(1, Math.min(12, Number(req.body.targetAvg)))
    : 10;
  const rawSummaries = Array.isArray(req.body?.subjects) ? req.body.subjects.slice(0, 25) : [];

  const subjectsText = rawSummaries
    .map((s: Record<string, unknown>) => {
      const name = clampText(s?.subject, 80);
      const avg = Number(s?.avg);
      const count = Number(s?.count);
      const highest = Number(s?.highest);
      const lowest = Number(s?.lowest);
      const trend = clampText(s?.trend, 16);
      if (!name || !Number.isFinite(count) || count <= 0) return null;
      return `- ${name}: середній ${avg.toFixed(1)}, оцінок ${count}, мін ${lowest}, макс ${highest}, тренд ${trend}`;
    })
    .filter(Boolean)
    .join('\n');

  const overallAvg = Number(req.body?.overallAvg);
  const totalGrades = Number(req.body?.totalGrades);

  if (!Number.isFinite(totalGrades) || totalGrades <= 0 || !subjectsText) {
    res.status(400).json({
      error: 'Недостатньо оцінок для аналізу. Потрібна щонайменше одна оцінка у щоденнику.',
    });
    return;
  }

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_ID,
        system_instruction:
          'Ти — доброзичливий шкільний ШІ-наставник у системі «Розумний щоденник». Аналізуй лише надані реальні оцінки учня за 12-бальною українською шкалою (10-12 високий, 7-9 достатній, 4-6 середній, 1-3 початковий). Ніколи не вигадуй предметів або оцінок, яких немає у списку. Пиши чітко, мотивуюче, українською мовою, структуровано.',
        input: `Учень: ${studentName}${className ? ` (Клас ${className})` : ''}.
Загальний середній бал: ${Number.isFinite(overallAvg) ? overallAvg.toFixed(1) : '—'} (всього оцінок: ${totalGrades}).
Особиста ціль середнього бала: ${targetAvg}.
Оцінки по предметах:
${subjectsText}

Дай конкретний аналіз: короткий підсумок, сильні сторони, предмети для покращення та план дій на 7 днів.`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string', description: 'Короткий підсумок успішності (2-3 речення).' },
              strengths: {
                type: 'array',
                items: { type: 'string' },
                description: '2-4 конкретні сильні сторони на основі оцінок.',
              },
              focusAreas: {
                type: 'array',
                items: { type: 'string' },
                description: '1-4 предмети або напрями, які варто підтягнути.',
              },
              weeklyPlan: {
                type: 'array',
                items: { type: 'string' },
                description: '3-5 практичних кроків на найближчий тиждень.',
              },
              motivation: { type: 'string', description: 'Коротке підбадьорливе побажання.' },
            },
            required: ['summary', 'strengths', 'focusAreas', 'weeklyPlan', 'motivation'],
          },
        },
        store: false,
      })
    );

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/ai/chat  (Subject tutor for students)
// ---------------------------------------------------------------------------
app.post('/api/ai/chat', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, res) || !ensureApiKey(res)) return;

  const subject = clampText(req.body?.subject, 80) || 'Усі предмети';
  const message = clampText(req.body?.message, 1500);
  const studentContext = clampText(req.body?.studentContext, 600);
  const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];

  if (!message) {
    res.status(400).json({ error: 'Введіть запитання для ШІ-помічника.' });
    return;
  }

  const inputBlocks: Array<{
    type: 'user_input' | 'model_output';
    content: Array<{ type: 'text'; text: string }>;
  }> = [];

  for (const turn of rawHistory) {
    const role = turn?.role === 'assistant' ? 'model_output' : 'user_input';
    const text = clampText(turn?.text, 1500);
    if (!text) continue;
    inputBlocks.push({
      type: role,
      content: [{ type: 'text', text }],
    });
  }
  inputBlocks.push({
    type: 'user_input',
    content: [{ type: 'text', text: message }],
  });

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_ID,
        system_instruction: `Ти — розумний і терплячий шкільний репетитор українською мовою у додатку «Розумний щоденник». Обраний предмет: ${subject}. Пояснюй просто, крок за кроком, з наочними прикладами, без зайвої води. Заохочуй учня думати самостійно, перевіряй його міркування. Не використовуй складну Markdown-розмітку таблиць — пиши акуратні абзаци та списки з короткими рядками.${
          studentContext ? ` Контекст учня: ${studentContext}` : ''
        }`,
        input: inputBlocks,
        generation_config: { thinking_level: 'low' },
        store: false,
      })
    );

    const reply = interaction.output_text?.trim() || 'Не вдалося сформувати відповідь. Спробуйте ще раз.';
    res.json({ reply });
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/ai/generate-quiz  (Teacher quiz & worksheet generator, 1 or 2 variants)
// ---------------------------------------------------------------------------
app.post('/api/ai/generate-quiz', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, res) || !ensureApiKey(res)) return;

  const subject = clampText(req.body?.subject, 80);
  const topic = clampText(req.body?.topic, 220);
  const className = clampText(req.body?.className, 60) || '5-9';
  const kind = req.body?.kind === 'worksheet' ? 'worksheet' : 'test';
  const difficulty = clampText(req.body?.difficulty, 40) || 'Середній';
  const withVariants = Boolean(req.body?.withVariants);
  const rawCount = Number(req.body?.questionCount);
  const questionCount = Number.isInteger(rawCount) ? Math.max(3, Math.min(12, rawCount)) : 5;

  if (!subject || !topic) {
    res.status(400).json({ error: 'Вкажіть предмет і тему роботи для генерації.' });
    return;
  }

  const questionSchema = {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Текст запитання або умови завдання українською.' },
        options: {
          type: 'array',
          items: { type: 'string' },
          description: 'Рівно 4 чіткі варіанти відповіді для тесту (або порожній масив для відкритої роботи).',
        },
        correctIndex: {
          type: 'integer',
          description: 'Індекс правильної відповіді від 0 до 3 (для тесту).',
        },
        explanation: {
          type: 'string',
          description: 'Коротке пояснення правильної відповіді для вчителя і розбору після тесту.',
        },
        answerKey: {
          type: 'string',
          description: 'Короткий ключ відповіді для самостійної роботи.',
        },
      },
      required: ['prompt', 'options', 'correctIndex', 'explanation'],
    },
  };

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_ID,
        system_instruction:
          'Ти — досвідчений український учитель і методист. Створюй точні, методично грамотні тести та самостійні роботи за українською шкільною програмою. Всі запитання, варіанти відповідей, ключі й пояснення пиши українською мовою. У кожному тестовому питанні має бути рівно 4 різних варіанти відповіді, з яких рівно 1 правильний. Для 2 варіантів (Варіант 1 і Варіант 2) створюй абсолютно РІЗНІ, але рівноцінні за складністю запитання на ту саму тему.',
        input: `Створи ${kind === 'test' ? 'інтерактивний тест' : 'самостійну роботу'}.
Предмет: ${subject}
Клас: ${className}
Тема: ${topic}
Складність: ${difficulty}
Кількість запитань у кожному варіанті: ${questionCount}
Режим: ${
          withVariants
            ? 'Два окремі рівноцінні варіанти (Варіант 1 для непарних № у списку та Варіант 2 для парних № у списку). У полі questions продублюй Варіант 1, а в variant1 та variant2 запиши обидва різні варіанти.'
            : 'Один спільний варіант (заповни поле questions, а variant1 і variant2 залиш порожніми масивами).'
        }`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Коротка назва роботи.' },
              instructions: { type: 'string', description: 'Інструкція для учнів (1-2 речення).' },
              questions: questionSchema,
              variant1: questionSchema,
              variant2: questionSchema,
            },
            required: ['title', 'instructions', 'questions'],
          },
        },
        store: false,
      })
    );

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    const normalizeQuestions = (arr: unknown) => {
      if (!Array.isArray(arr)) return [];
      return arr
        .slice(0, 12)
        .map((q: Record<string, unknown>, idx: number) => {
          const prompt = clampText(q?.prompt, 600);
          const options = Array.isArray(q?.options)
            ? q.options.slice(0, 4).map((o) => clampText(o, 220)).filter(Boolean)
            : [];
          while (kind === 'test' && options.length < 4) {
            options.push(`Варіант ${options.length + 1}`);
          }
          const rawIdx = Number(q?.correctIndex);
          const correctIndex =
            Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < Math.max(options.length, 4)
              ? rawIdx
              : 0;
          return {
            id: `q${idx + 1}`,
            prompt,
            options,
            correctIndex,
            explanation: clampText(q?.explanation, 500),
            answerKey: clampText(q?.answerKey, 300),
          };
        })
        .filter((q) => q.prompt.length > 0);
    };

    const baseQuestions = normalizeQuestions(parsed.questions);
    const v1 = normalizeQuestions(parsed.variant1);
    const v2 = normalizeQuestions(parsed.variant2);

    res.json({
      title: clampText(parsed.title, 160) || `${subject}: ${topic}`,
      instructions:
        clampText(parsed.instructions, 320) ||
        (kind === 'test'
          ? 'Обери одну правильну відповідь у кожному запитанні.'
          : 'Виконай завдання письмово в зошиті або дай розгорнуту відповідь.'),
      questions: baseQuestions.length > 0 ? baseQuestions : v1,
      variant1: withVariants ? (v1.length > 0 ? v1 : baseQuestions) : [],
      variant2: withVariants ? (v2.length > 0 ? v2 : baseQuestions) : [],
    });
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/ai/quiz-hint  (Pedagogical hint during a quiz; never leaks answer)
// ---------------------------------------------------------------------------
app.post('/api/ai/quiz-hint', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, res) || !ensureApiKey(res)) return;

  const subject = clampText(req.body?.subject, 80);
  const question = clampText(req.body?.question, 600);
  const options = Array.isArray(req.body?.options)
    ? req.body.options.slice(0, 4).map((o: unknown) => clampText(o, 220)).filter(Boolean)
    : [];
  const studentQuestion = clampText(req.body?.studentQuestion, 400);

  if (!question) {
    res.status(400).json({ error: 'Не передано текст запитання.' });
    return;
  }

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_ID,
        system_instruction:
          'Ти — шкільний ШІ-наставник, який дає лише КОРОТКУ ПІДКАЗКУ під час тесту. СУВОРО ЗАБОРОНЕНО прямо називати правильну відповідь, літеру чи номер правильного варіанта. Дай 1-3 речення: нагадай правило, формулу або навідне питання, щоб учень сам дійшов висновку. Пиши українською мовою.',
        input: `Предмет: ${subject || 'Шкільний предмет'}
Запитання тесту: ${question}
${options.length > 0 ? `Варіанти:\n${options.map((o: string, i: number) => `${i + 1}) ${o}`).join('\n')}` : ''}
${studentQuestion ? `Уточнення учня: ${studentQuestion}` : ''}
Дай коротку підказку, НЕ розкриваючи готову відповідь.`,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      })
    );

    const hint =
      interaction.output_text?.trim() || 'Згадай основне правило з цієї теми та порівняй варіанти.';
    res.json({ hint });
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// ---------------------------------------------------------------------------
// Frontend serving (Vite middleware in dev, static dist in production)
// ---------------------------------------------------------------------------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
