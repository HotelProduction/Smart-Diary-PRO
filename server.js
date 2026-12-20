// server.ts
import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var MODEL_ID = "gemini-helium";
var ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } }
});
var app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "256kb" }));
var rateMap = /* @__PURE__ */ new Map();
var RATE_WINDOW_MS = 6e4;
var RATE_MAX_REQUESTS = 35;
function checkRateLimit(req, res) {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: "\u0417\u0430\u0431\u0430\u0433\u0430\u0442\u043E \u0437\u0430\u043F\u0438\u0442\u0456\u0432 \u0434\u043E \u0428\u0406 \u0437\u0430 \u0445\u0432\u0438\u043B\u0438\u043D\u0443. \u0417\u0430\u0447\u0435\u043A\u0430\u0439\u0442\u0435 \u0442\u0440\u043E\u0445\u0438 \u0442\u0430 \u0441\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0449\u0435 \u0440\u0430\u0437."
    });
    return false;
  }
  entry.count += 1;
  return true;
}
function clampText(val, maxLen) {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}
function ensureApiKey(res) {
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
    res.status(503).json({
      error: "\u041A\u043B\u044E\u0447 Gemini API \u043D\u0435 \u043D\u0430\u043B\u0430\u0448\u0442\u043E\u0432\u0430\u043D\u043E. \u0414\u043E\u0434\u0430\u0439\u0442\u0435 GEMINI_API_KEY \u0443 \u043D\u0430\u043B\u0430\u0448\u0442\u0443\u0432\u0430\u043D\u043D\u044F\u0445 Secrets \u043F\u0440\u043E\u0454\u043A\u0442\u0443."
    });
    return false;
  }
  return true;
}
function handleGeminiError(res, err) {
  const message = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(message)) {
    res.status(403).json({
      error: "\u041D\u0435 \u0432\u0434\u0430\u043B\u043E\u0441\u044F \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0443\u0432\u0430\u0442\u0438 \u0437\u0430\u043F\u0438\u0442 \u0434\u043E \u0428\u0406. \u041F\u0435\u0440\u0435\u0432\u0456\u0440\u0442\u0435 GEMINI_API_KEY \u0443 \u043F\u0430\u043D\u0435\u043B\u0456 Settings > Secrets."
    });
    return;
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(message)) {
    res.status(429).json({
      error: "\u041F\u0435\u0440\u0435\u0432\u0438\u0449\u0435\u043D\u043E \u043B\u0456\u043C\u0456\u0442 \u0437\u0430\u043F\u0438\u0442\u0456\u0432 \u0428\u0406. \u0421\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0437\u0430 \u0445\u0432\u0438\u043B\u0438\u043D\u0443 \u0430\u0431\u043E \u043F\u0435\u0440\u0435\u0432\u0456\u0440\u0442\u0435 \u0442\u0430\u0440\u0438\u0444 \u0443 Secrets."
    });
    return;
  }
  res.status(502).json({
    error: `\u041F\u043E\u043C\u0438\u043B\u043A\u0430 \u0441\u0435\u0440\u0432\u0456\u0441\u0443 \u0428\u0406: ${message.slice(0, 220)}`
  });
}
async function runWithRetry(fn, retries = 2) {
  let lastError;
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
app.post("/api/ai/analyze-grades", async (req, res) => {
  if (!checkRateLimit(req, res) || !ensureApiKey(res)) return;
  const studentName = clampText(req.body?.studentName, 120) || "\u0423\u0447\u0435\u043D\u044C";
  const className = clampText(req.body?.className, 60);
  const targetAvg = Number.isFinite(Number(req.body?.targetAvg)) ? Math.max(1, Math.min(12, Number(req.body.targetAvg))) : 10;
  const rawSummaries = Array.isArray(req.body?.subjects) ? req.body.subjects.slice(0, 25) : [];
  const subjectsText = rawSummaries.map((s) => {
    const name = clampText(s?.subject, 80);
    const avg = Number(s?.avg);
    const count = Number(s?.count);
    const highest = Number(s?.highest);
    const lowest = Number(s?.lowest);
    const trend = clampText(s?.trend, 16);
    if (!name || !Number.isFinite(count) || count <= 0) return null;
    return `- ${name}: \u0441\u0435\u0440\u0435\u0434\u043D\u0456\u0439 ${avg.toFixed(1)}, \u043E\u0446\u0456\u043D\u043E\u043A ${count}, \u043C\u0456\u043D ${lowest}, \u043C\u0430\u043A\u0441 ${highest}, \u0442\u0440\u0435\u043D\u0434 ${trend}`;
  }).filter(Boolean).join("\n");
  const overallAvg = Number(req.body?.overallAvg);
  const totalGrades = Number(req.body?.totalGrades);
  if (!Number.isFinite(totalGrades) || totalGrades <= 0 || !subjectsText) {
    res.status(400).json({
      error: "\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043D\u044C\u043E \u043E\u0446\u0456\u043D\u043E\u043A \u0434\u043B\u044F \u0430\u043D\u0430\u043B\u0456\u0437\u0443. \u041F\u043E\u0442\u0440\u0456\u0431\u043D\u0430 \u0449\u043E\u043D\u0430\u0439\u043C\u0435\u043D\u0448\u0435 \u043E\u0434\u043D\u0430 \u043E\u0446\u0456\u043D\u043A\u0430 \u0443 \u0449\u043E\u0434\u0435\u043D\u043D\u0438\u043A\u0443."
    });
    return;
  }
  try {
    const interaction = await runWithRetry(
      () => ai.interactions.create({
        model: MODEL_ID,
        system_instruction: "\u0422\u0438 \u2014 \u0434\u043E\u0431\u0440\u043E\u0437\u0438\u0447\u043B\u0438\u0432\u0438\u0439 \u0448\u043A\u0456\u043B\u044C\u043D\u0438\u0439 \u0428\u0406-\u043D\u0430\u0441\u0442\u0430\u0432\u043D\u0438\u043A \u0443 \u0441\u0438\u0441\u0442\u0435\u043C\u0456 \xAB\u0420\u043E\u0437\u0443\u043C\u043D\u0438\u0439 \u0449\u043E\u0434\u0435\u043D\u043D\u0438\u043A\xBB. \u0410\u043D\u0430\u043B\u0456\u0437\u0443\u0439 \u043B\u0438\u0448\u0435 \u043D\u0430\u0434\u0430\u043D\u0456 \u0440\u0435\u0430\u043B\u044C\u043D\u0456 \u043E\u0446\u0456\u043D\u043A\u0438 \u0443\u0447\u043D\u044F \u0437\u0430 12-\u0431\u0430\u043B\u044C\u043D\u043E\u044E \u0443\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u043E\u044E \u0448\u043A\u0430\u043B\u043E\u044E (10-12 \u0432\u0438\u0441\u043E\u043A\u0438\u0439, 7-9 \u0434\u043E\u0441\u0442\u0430\u0442\u043D\u0456\u0439, 4-6 \u0441\u0435\u0440\u0435\u0434\u043D\u0456\u0439, 1-3 \u043F\u043E\u0447\u0430\u0442\u043A\u043E\u0432\u0438\u0439). \u041D\u0456\u043A\u043E\u043B\u0438 \u043D\u0435 \u0432\u0438\u0433\u0430\u0434\u0443\u0439 \u043F\u0440\u0435\u0434\u043C\u0435\u0442\u0456\u0432 \u0430\u0431\u043E \u043E\u0446\u0456\u043D\u043E\u043A, \u044F\u043A\u0438\u0445 \u043D\u0435\u043C\u0430\u0454 \u0443 \u0441\u043F\u0438\u0441\u043A\u0443. \u041F\u0438\u0448\u0438 \u0447\u0456\u0442\u043A\u043E, \u043C\u043E\u0442\u0438\u0432\u0443\u044E\u0447\u0435, \u0443\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u043E\u044E \u043C\u043E\u0432\u043E\u044E, \u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u043E\u0432\u0430\u043D\u043E.",
        input: `\u0423\u0447\u0435\u043D\u044C: ${studentName}${className ? ` (\u041A\u043B\u0430\u0441 ${className})` : ""}.
\u0417\u0430\u0433\u0430\u043B\u044C\u043D\u0438\u0439 \u0441\u0435\u0440\u0435\u0434\u043D\u0456\u0439 \u0431\u0430\u043B: ${Number.isFinite(overallAvg) ? overallAvg.toFixed(1) : "\u2014"} (\u0432\u0441\u044C\u043E\u0433\u043E \u043E\u0446\u0456\u043D\u043E\u043A: ${totalGrades}).
\u041E\u0441\u043E\u0431\u0438\u0441\u0442\u0430 \u0446\u0456\u043B\u044C \u0441\u0435\u0440\u0435\u0434\u043D\u044C\u043E\u0433\u043E \u0431\u0430\u043B\u0430: ${targetAvg}.
\u041E\u0446\u0456\u043D\u043A\u0438 \u043F\u043E \u043F\u0440\u0435\u0434\u043C\u0435\u0442\u0430\u0445:
${subjectsText}

\u0414\u0430\u0439 \u043A\u043E\u043D\u043A\u0440\u0435\u0442\u043D\u0438\u0439 \u0430\u043D\u0430\u043B\u0456\u0437: \u043A\u043E\u0440\u043E\u0442\u043A\u0438\u0439 \u043F\u0456\u0434\u0441\u0443\u043C\u043E\u043A, \u0441\u0438\u043B\u044C\u043D\u0456 \u0441\u0442\u043E\u0440\u043E\u043D\u0438, \u043F\u0440\u0435\u0434\u043C\u0435\u0442\u0438 \u0434\u043B\u044F \u043F\u043E\u043A\u0440\u0430\u0449\u0435\u043D\u043D\u044F \u0442\u0430 \u043F\u043B\u0430\u043D \u0434\u0456\u0439 \u043D\u0430 7 \u0434\u043D\u0456\u0432.`,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: { type: "string", description: "\u041A\u043E\u0440\u043E\u0442\u043A\u0438\u0439 \u043F\u0456\u0434\u0441\u0443\u043C\u043E\u043A \u0443\u0441\u043F\u0456\u0448\u043D\u043E\u0441\u0442\u0456 (2-3 \u0440\u0435\u0447\u0435\u043D\u043D\u044F)." },
              strengths: {
                type: "array",
                items: { type: "string" },
                description: "2-4 \u043A\u043E\u043D\u043A\u0440\u0435\u0442\u043D\u0456 \u0441\u0438\u043B\u044C\u043D\u0456 \u0441\u0442\u043E\u0440\u043E\u043D\u0438 \u043D\u0430 \u043E\u0441\u043D\u043E\u0432\u0456 \u043E\u0446\u0456\u043D\u043E\u043A."
              },
              focusAreas: {
                type: "array",
                items: { type: "string" },
                description: "1-4 \u043F\u0440\u0435\u0434\u043C\u0435\u0442\u0438 \u0430\u0431\u043E \u043D\u0430\u043F\u0440\u044F\u043C\u0438, \u044F\u043A\u0456 \u0432\u0430\u0440\u0442\u043E \u043F\u0456\u0434\u0442\u044F\u0433\u043D\u0443\u0442\u0438."
              },
              weeklyPlan: {
                type: "array",
                items: { type: "string" },
                description: "3-5 \u043F\u0440\u0430\u043A\u0442\u0438\u0447\u043D\u0438\u0445 \u043A\u0440\u043E\u043A\u0456\u0432 \u043D\u0430 \u043D\u0430\u0439\u0431\u043B\u0438\u0436\u0447\u0438\u0439 \u0442\u0438\u0436\u0434\u0435\u043D\u044C."
              },
              motivation: { type: "string", description: "\u041A\u043E\u0440\u043E\u0442\u043A\u0435 \u043F\u0456\u0434\u0431\u0430\u0434\u044C\u043E\u0440\u043B\u0438\u0432\u0435 \u043F\u043E\u0431\u0430\u0436\u0430\u043D\u043D\u044F." }
            },
            required: ["summary", "strengths", "focusAreas", "weeklyPlan", "motivation"]
          }
        },
        store: false
      })
    );
    const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
    res.json(parsed);
  } catch (err) {
    handleGeminiError(res, err);
  }
});
app.post("/api/ai/chat", async (req, res) => {
  if (!checkRateLimit(req, res) || !ensureApiKey(res)) return;
  const subject = clampText(req.body?.subject, 80) || "\u0423\u0441\u0456 \u043F\u0440\u0435\u0434\u043C\u0435\u0442\u0438";
  const message = clampText(req.body?.message, 1500);
  const studentContext = clampText(req.body?.studentContext, 600);
  const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
  if (!message) {
    res.status(400).json({ error: "\u0412\u0432\u0435\u0434\u0456\u0442\u044C \u0437\u0430\u043F\u0438\u0442\u0430\u043D\u043D\u044F \u0434\u043B\u044F \u0428\u0406-\u043F\u043E\u043C\u0456\u0447\u043D\u0438\u043A\u0430." });
    return;
  }
  const inputBlocks = [];
  for (const turn of rawHistory) {
    const role = turn?.role === "assistant" ? "model_output" : "user_input";
    const text = clampText(turn?.text, 1500);
    if (!text) continue;
    inputBlocks.push({
      type: role,
      content: [{ type: "text", text }]
    });
  }
  inputBlocks.push({
    type: "user_input",
    content: [{ type: "text", text: message }]
  });
  try {
    const interaction = await runWithRetry(
      () => ai.interactions.create({
        model: MODEL_ID,
        system_instruction: `\u0422\u0438 \u2014 \u0440\u043E\u0437\u0443\u043C\u043D\u0438\u0439 \u0456 \u0442\u0435\u0440\u043F\u043B\u044F\u0447\u0438\u0439 \u0448\u043A\u0456\u043B\u044C\u043D\u0438\u0439 \u0440\u0435\u043F\u0435\u0442\u0438\u0442\u043E\u0440 \u0443\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u043E\u044E \u043C\u043E\u0432\u043E\u044E \u0443 \u0434\u043E\u0434\u0430\u0442\u043A\u0443 \xAB\u0420\u043E\u0437\u0443\u043C\u043D\u0438\u0439 \u0449\u043E\u0434\u0435\u043D\u043D\u0438\u043A\xBB. \u041E\u0431\u0440\u0430\u043D\u0438\u0439 \u043F\u0440\u0435\u0434\u043C\u0435\u0442: ${subject}. \u041F\u043E\u044F\u0441\u043D\u044E\u0439 \u043F\u0440\u043E\u0441\u0442\u043E, \u043A\u0440\u043E\u043A \u0437\u0430 \u043A\u0440\u043E\u043A\u043E\u043C, \u0437 \u043D\u0430\u043E\u0447\u043D\u0438\u043C\u0438 \u043F\u0440\u0438\u043A\u043B\u0430\u0434\u0430\u043C\u0438, \u0431\u0435\u0437 \u0437\u0430\u0439\u0432\u043E\u0457 \u0432\u043E\u0434\u0438. \u0417\u0430\u043E\u0445\u043E\u0447\u0443\u0439 \u0443\u0447\u043D\u044F \u0434\u0443\u043C\u0430\u0442\u0438 \u0441\u0430\u043C\u043E\u0441\u0442\u0456\u0439\u043D\u043E, \u043F\u0435\u0440\u0435\u0432\u0456\u0440\u044F\u0439 \u0439\u043E\u0433\u043E \u043C\u0456\u0440\u043A\u0443\u0432\u0430\u043D\u043D\u044F. \u041D\u0435 \u0432\u0438\u043A\u043E\u0440\u0438\u0441\u0442\u043E\u0432\u0443\u0439 \u0441\u043A\u043B\u0430\u0434\u043D\u0443 Markdown-\u0440\u043E\u0437\u043C\u0456\u0442\u043A\u0443 \u0442\u0430\u0431\u043B\u0438\u0446\u044C \u2014 \u043F\u0438\u0448\u0438 \u0430\u043A\u0443\u0440\u0430\u0442\u043D\u0456 \u0430\u0431\u0437\u0430\u0446\u0438 \u0442\u0430 \u0441\u043F\u0438\u0441\u043A\u0438 \u0437 \u043A\u043E\u0440\u043E\u0442\u043A\u0438\u043C\u0438 \u0440\u044F\u0434\u043A\u0430\u043C\u0438.${studentContext ? ` \u041A\u043E\u043D\u0442\u0435\u043A\u0441\u0442 \u0443\u0447\u043D\u044F: ${studentContext}` : ""}`,
        input: inputBlocks,
        generation_config: { thinking_level: "low" },
        store: false
      })
    );
    const reply = interaction.output_text?.trim() || "\u041D\u0435 \u0432\u0434\u0430\u043B\u043E\u0441\u044F \u0441\u0444\u043E\u0440\u043C\u0443\u0432\u0430\u0442\u0438 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u044C. \u0421\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0449\u0435 \u0440\u0430\u0437.";
    res.json({ reply });
  } catch (err) {
    handleGeminiError(res, err);
  }
});
app.post("/api/ai/generate-quiz", async (req, res) => {
  if (!checkRateLimit(req, res) || !ensureApiKey(res)) return;
  const subject = clampText(req.body?.subject, 80);
  const topic = clampText(req.body?.topic, 220);
  const className = clampText(req.body?.className, 60) || "5-9";
  const kind = req.body?.kind === "worksheet" ? "worksheet" : "test";
  const difficulty = clampText(req.body?.difficulty, 40) || "\u0421\u0435\u0440\u0435\u0434\u043D\u0456\u0439";
  const withVariants = Boolean(req.body?.withVariants);
  const rawCount = Number(req.body?.questionCount);
  const questionCount = Number.isInteger(rawCount) ? Math.max(3, Math.min(12, rawCount)) : 5;
  if (!subject || !topic) {
    res.status(400).json({ error: "\u0412\u043A\u0430\u0436\u0456\u0442\u044C \u043F\u0440\u0435\u0434\u043C\u0435\u0442 \u0456 \u0442\u0435\u043C\u0443 \u0440\u043E\u0431\u043E\u0442\u0438 \u0434\u043B\u044F \u0433\u0435\u043D\u0435\u0440\u0430\u0446\u0456\u0457." });
    return;
  }
  const questionSchema = {
    type: "array",
    items: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "\u0422\u0435\u043A\u0441\u0442 \u0437\u0430\u043F\u0438\u0442\u0430\u043D\u043D\u044F \u0430\u0431\u043E \u0443\u043C\u043E\u0432\u0438 \u0437\u0430\u0432\u0434\u0430\u043D\u043D\u044F \u0443\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u043E\u044E." },
        options: {
          type: "array",
          items: { type: "string" },
          description: "\u0420\u0456\u0432\u043D\u043E 4 \u0447\u0456\u0442\u043A\u0456 \u0432\u0430\u0440\u0456\u0430\u043D\u0442\u0438 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u0456 \u0434\u043B\u044F \u0442\u0435\u0441\u0442\u0443 (\u0430\u0431\u043E \u043F\u043E\u0440\u043E\u0436\u043D\u0456\u0439 \u043C\u0430\u0441\u0438\u0432 \u0434\u043B\u044F \u0432\u0456\u0434\u043A\u0440\u0438\u0442\u043E\u0457 \u0440\u043E\u0431\u043E\u0442\u0438)."
        },
        correctIndex: {
          type: "integer",
          description: "\u0406\u043D\u0434\u0435\u043A\u0441 \u043F\u0440\u0430\u0432\u0438\u043B\u044C\u043D\u043E\u0457 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u0456 \u0432\u0456\u0434 0 \u0434\u043E 3 (\u0434\u043B\u044F \u0442\u0435\u0441\u0442\u0443)."
        },
        explanation: {
          type: "string",
          description: "\u041A\u043E\u0440\u043E\u0442\u043A\u0435 \u043F\u043E\u044F\u0441\u043D\u0435\u043D\u043D\u044F \u043F\u0440\u0430\u0432\u0438\u043B\u044C\u043D\u043E\u0457 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u0456 \u0434\u043B\u044F \u0432\u0447\u0438\u0442\u0435\u043B\u044F \u0456 \u0440\u043E\u0437\u0431\u043E\u0440\u0443 \u043F\u0456\u0441\u043B\u044F \u0442\u0435\u0441\u0442\u0443."
        },
        answerKey: {
          type: "string",
          description: "\u041A\u043E\u0440\u043E\u0442\u043A\u0438\u0439 \u043A\u043B\u044E\u0447 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u0456 \u0434\u043B\u044F \u0441\u0430\u043C\u043E\u0441\u0442\u0456\u0439\u043D\u043E\u0457 \u0440\u043E\u0431\u043E\u0442\u0438."
        }
      },
      required: ["prompt", "options", "correctIndex", "explanation"]
    }
  };
  try {
    const interaction = await runWithRetry(
      () => ai.interactions.create({
        model: MODEL_ID,
        system_instruction: "\u0422\u0438 \u2014 \u0434\u043E\u0441\u0432\u0456\u0434\u0447\u0435\u043D\u0438\u0439 \u0443\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u0438\u0439 \u0443\u0447\u0438\u0442\u0435\u043B\u044C \u0456 \u043C\u0435\u0442\u043E\u0434\u0438\u0441\u0442. \u0421\u0442\u0432\u043E\u0440\u044E\u0439 \u0442\u043E\u0447\u043D\u0456, \u043C\u0435\u0442\u043E\u0434\u0438\u0447\u043D\u043E \u0433\u0440\u0430\u043C\u043E\u0442\u043D\u0456 \u0442\u0435\u0441\u0442\u0438 \u0442\u0430 \u0441\u0430\u043C\u043E\u0441\u0442\u0456\u0439\u043D\u0456 \u0440\u043E\u0431\u043E\u0442\u0438 \u0437\u0430 \u0443\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u043E\u044E \u0448\u043A\u0456\u043B\u044C\u043D\u043E\u044E \u043F\u0440\u043E\u0433\u0440\u0430\u043C\u043E\u044E. \u0412\u0441\u0456 \u0437\u0430\u043F\u0438\u0442\u0430\u043D\u043D\u044F, \u0432\u0430\u0440\u0456\u0430\u043D\u0442\u0438 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u0435\u0439, \u043A\u043B\u044E\u0447\u0456 \u0439 \u043F\u043E\u044F\u0441\u043D\u0435\u043D\u043D\u044F \u043F\u0438\u0448\u0438 \u0443\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u043E\u044E \u043C\u043E\u0432\u043E\u044E. \u0423 \u043A\u043E\u0436\u043D\u043E\u043C\u0443 \u0442\u0435\u0441\u0442\u043E\u0432\u043E\u043C\u0443 \u043F\u0438\u0442\u0430\u043D\u043D\u0456 \u043C\u0430\u0454 \u0431\u0443\u0442\u0438 \u0440\u0456\u0432\u043D\u043E 4 \u0440\u0456\u0437\u043D\u0438\u0445 \u0432\u0430\u0440\u0456\u0430\u043D\u0442\u0438 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u0456, \u0437 \u044F\u043A\u0438\u0445 \u0440\u0456\u0432\u043D\u043E 1 \u043F\u0440\u0430\u0432\u0438\u043B\u044C\u043D\u0438\u0439. \u0414\u043B\u044F 2 \u0432\u0430\u0440\u0456\u0430\u043D\u0442\u0456\u0432 (\u0412\u0430\u0440\u0456\u0430\u043D\u0442 1 \u0456 \u0412\u0430\u0440\u0456\u0430\u043D\u0442 2) \u0441\u0442\u0432\u043E\u0440\u044E\u0439 \u0430\u0431\u0441\u043E\u043B\u044E\u0442\u043D\u043E \u0420\u0406\u0417\u041D\u0406, \u0430\u043B\u0435 \u0440\u0456\u0432\u043D\u043E\u0446\u0456\u043D\u043D\u0456 \u0437\u0430 \u0441\u043A\u043B\u0430\u0434\u043D\u0456\u0441\u0442\u044E \u0437\u0430\u043F\u0438\u0442\u0430\u043D\u043D\u044F \u043D\u0430 \u0442\u0443 \u0441\u0430\u043C\u0443 \u0442\u0435\u043C\u0443.",
        input: `\u0421\u0442\u0432\u043E\u0440\u0438 ${kind === "test" ? "\u0456\u043D\u0442\u0435\u0440\u0430\u043A\u0442\u0438\u0432\u043D\u0438\u0439 \u0442\u0435\u0441\u0442" : "\u0441\u0430\u043C\u043E\u0441\u0442\u0456\u0439\u043D\u0443 \u0440\u043E\u0431\u043E\u0442\u0443"}.
\u041F\u0440\u0435\u0434\u043C\u0435\u0442: ${subject}
\u041A\u043B\u0430\u0441: ${className}
\u0422\u0435\u043C\u0430: ${topic}
\u0421\u043A\u043B\u0430\u0434\u043D\u0456\u0441\u0442\u044C: ${difficulty}
\u041A\u0456\u043B\u044C\u043A\u0456\u0441\u0442\u044C \u0437\u0430\u043F\u0438\u0442\u0430\u043D\u044C \u0443 \u043A\u043E\u0436\u043D\u043E\u043C\u0443 \u0432\u0430\u0440\u0456\u0430\u043D\u0442\u0456: ${questionCount}
\u0420\u0435\u0436\u0438\u043C: ${withVariants ? "\u0414\u0432\u0430 \u043E\u043A\u0440\u0435\u043C\u0456 \u0440\u0456\u0432\u043D\u043E\u0446\u0456\u043D\u043D\u0456 \u0432\u0430\u0440\u0456\u0430\u043D\u0442\u0438 (\u0412\u0430\u0440\u0456\u0430\u043D\u0442 1 \u0434\u043B\u044F \u043D\u0435\u043F\u0430\u0440\u043D\u0438\u0445 \u2116 \u0443 \u0441\u043F\u0438\u0441\u043A\u0443 \u0442\u0430 \u0412\u0430\u0440\u0456\u0430\u043D\u0442 2 \u0434\u043B\u044F \u043F\u0430\u0440\u043D\u0438\u0445 \u2116 \u0443 \u0441\u043F\u0438\u0441\u043A\u0443). \u0423 \u043F\u043E\u043B\u0456 questions \u043F\u0440\u043E\u0434\u0443\u0431\u043B\u044E\u0439 \u0412\u0430\u0440\u0456\u0430\u043D\u0442 1, \u0430 \u0432 variant1 \u0442\u0430 variant2 \u0437\u0430\u043F\u0438\u0448\u0438 \u043E\u0431\u0438\u0434\u0432\u0430 \u0440\u0456\u0437\u043D\u0456 \u0432\u0430\u0440\u0456\u0430\u043D\u0442\u0438." : "\u041E\u0434\u0438\u043D \u0441\u043F\u0456\u043B\u044C\u043D\u0438\u0439 \u0432\u0430\u0440\u0456\u0430\u043D\u0442 (\u0437\u0430\u043F\u043E\u0432\u043D\u0438 \u043F\u043E\u043B\u0435 questions, \u0430 variant1 \u0456 variant2 \u0437\u0430\u043B\u0438\u0448 \u043F\u043E\u0440\u043E\u0436\u043D\u0456\u043C\u0438 \u043C\u0430\u0441\u0438\u0432\u0430\u043C\u0438)."}`,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string", description: "\u041A\u043E\u0440\u043E\u0442\u043A\u0430 \u043D\u0430\u0437\u0432\u0430 \u0440\u043E\u0431\u043E\u0442\u0438." },
              instructions: { type: "string", description: "\u0406\u043D\u0441\u0442\u0440\u0443\u043A\u0446\u0456\u044F \u0434\u043B\u044F \u0443\u0447\u043D\u0456\u0432 (1-2 \u0440\u0435\u0447\u0435\u043D\u043D\u044F)." },
              questions: questionSchema,
              variant1: questionSchema,
              variant2: questionSchema
            },
            required: ["title", "instructions", "questions"]
          }
        },
        store: false
      })
    );
    const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
    const normalizeQuestions = (arr) => {
      if (!Array.isArray(arr)) return [];
      return arr.slice(0, 12).map((q, idx) => {
        const prompt = clampText(q?.prompt, 600);
        const options = Array.isArray(q?.options) ? q.options.slice(0, 4).map((o) => clampText(o, 220)).filter(Boolean) : [];
        while (kind === "test" && options.length < 4) {
          options.push(`\u0412\u0430\u0440\u0456\u0430\u043D\u0442 ${options.length + 1}`);
        }
        const rawIdx = Number(q?.correctIndex);
        const correctIndex = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < Math.max(options.length, 4) ? rawIdx : 0;
        return {
          id: `q${idx + 1}`,
          prompt,
          options,
          correctIndex,
          explanation: clampText(q?.explanation, 500),
          answerKey: clampText(q?.answerKey, 300)
        };
      }).filter((q) => q.prompt.length > 0);
    };
    const baseQuestions = normalizeQuestions(parsed.questions);
    const v1 = normalizeQuestions(parsed.variant1);
    const v2 = normalizeQuestions(parsed.variant2);
    res.json({
      title: clampText(parsed.title, 160) || `${subject}: ${topic}`,
      instructions: clampText(parsed.instructions, 320) || (kind === "test" ? "\u041E\u0431\u0435\u0440\u0438 \u043E\u0434\u043D\u0443 \u043F\u0440\u0430\u0432\u0438\u043B\u044C\u043D\u0443 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u044C \u0443 \u043A\u043E\u0436\u043D\u043E\u043C\u0443 \u0437\u0430\u043F\u0438\u0442\u0430\u043D\u043D\u0456." : "\u0412\u0438\u043A\u043E\u043D\u0430\u0439 \u0437\u0430\u0432\u0434\u0430\u043D\u043D\u044F \u043F\u0438\u0441\u044C\u043C\u043E\u0432\u043E \u0432 \u0437\u043E\u0448\u0438\u0442\u0456 \u0430\u0431\u043E \u0434\u0430\u0439 \u0440\u043E\u0437\u0433\u043E\u0440\u043D\u0443\u0442\u0443 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u044C."),
      questions: baseQuestions.length > 0 ? baseQuestions : v1,
      variant1: withVariants ? v1.length > 0 ? v1 : baseQuestions : [],
      variant2: withVariants ? v2.length > 0 ? v2 : baseQuestions : []
    });
  } catch (err) {
    handleGeminiError(res, err);
  }
});
app.post("/api/ai/quiz-hint", async (req, res) => {
  if (!checkRateLimit(req, res) || !ensureApiKey(res)) return;
  const subject = clampText(req.body?.subject, 80);
  const question = clampText(req.body?.question, 600);
  const options = Array.isArray(req.body?.options) ? req.body.options.slice(0, 4).map((o) => clampText(o, 220)).filter(Boolean) : [];
  const studentQuestion = clampText(req.body?.studentQuestion, 400);
  if (!question) {
    res.status(400).json({ error: "\u041D\u0435 \u043F\u0435\u0440\u0435\u0434\u0430\u043D\u043E \u0442\u0435\u043A\u0441\u0442 \u0437\u0430\u043F\u0438\u0442\u0430\u043D\u043D\u044F." });
    return;
  }
  try {
    const interaction = await runWithRetry(
      () => ai.interactions.create({
        model: MODEL_ID,
        system_instruction: "\u0422\u0438 \u2014 \u0448\u043A\u0456\u043B\u044C\u043D\u0438\u0439 \u0428\u0406-\u043D\u0430\u0441\u0442\u0430\u0432\u043D\u0438\u043A, \u044F\u043A\u0438\u0439 \u0434\u0430\u0454 \u043B\u0438\u0448\u0435 \u041A\u041E\u0420\u041E\u0422\u041A\u0423 \u041F\u0406\u0414\u041A\u0410\u0417\u041A\u0423 \u043F\u0456\u0434 \u0447\u0430\u0441 \u0442\u0435\u0441\u0442\u0443. \u0421\u0423\u0412\u041E\u0420\u041E \u0417\u0410\u0411\u041E\u0420\u041E\u041D\u0415\u041D\u041E \u043F\u0440\u044F\u043C\u043E \u043D\u0430\u0437\u0438\u0432\u0430\u0442\u0438 \u043F\u0440\u0430\u0432\u0438\u043B\u044C\u043D\u0443 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u044C, \u043B\u0456\u0442\u0435\u0440\u0443 \u0447\u0438 \u043D\u043E\u043C\u0435\u0440 \u043F\u0440\u0430\u0432\u0438\u043B\u044C\u043D\u043E\u0433\u043E \u0432\u0430\u0440\u0456\u0430\u043D\u0442\u0430. \u0414\u0430\u0439 1-3 \u0440\u0435\u0447\u0435\u043D\u043D\u044F: \u043D\u0430\u0433\u0430\u0434\u0430\u0439 \u043F\u0440\u0430\u0432\u0438\u043B\u043E, \u0444\u043E\u0440\u043C\u0443\u043B\u0443 \u0430\u0431\u043E \u043D\u0430\u0432\u0456\u0434\u043D\u0435 \u043F\u0438\u0442\u0430\u043D\u043D\u044F, \u0449\u043E\u0431 \u0443\u0447\u0435\u043D\u044C \u0441\u0430\u043C \u0434\u0456\u0439\u0448\u043E\u0432 \u0432\u0438\u0441\u043D\u043E\u0432\u043A\u0443. \u041F\u0438\u0448\u0438 \u0443\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u043E\u044E \u043C\u043E\u0432\u043E\u044E.",
        input: `\u041F\u0440\u0435\u0434\u043C\u0435\u0442: ${subject || "\u0428\u043A\u0456\u043B\u044C\u043D\u0438\u0439 \u043F\u0440\u0435\u0434\u043C\u0435\u0442"}
\u0417\u0430\u043F\u0438\u0442\u0430\u043D\u043D\u044F \u0442\u0435\u0441\u0442\u0443: ${question}
${options.length > 0 ? `\u0412\u0430\u0440\u0456\u0430\u043D\u0442\u0438:
${options.map((o, i) => `${i + 1}) ${o}`).join("\n")}` : ""}
${studentQuestion ? `\u0423\u0442\u043E\u0447\u043D\u0435\u043D\u043D\u044F \u0443\u0447\u043D\u044F: ${studentQuestion}` : ""}
\u0414\u0430\u0439 \u043A\u043E\u0440\u043E\u0442\u043A\u0443 \u043F\u0456\u0434\u043A\u0430\u0437\u043A\u0443, \u041D\u0415 \u0440\u043E\u0437\u043A\u0440\u0438\u0432\u0430\u044E\u0447\u0438 \u0433\u043E\u0442\u043E\u0432\u0443 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u044C.`,
        generation_config: { thinking_level: "minimal" },
        store: false
      })
    );
    const hint = interaction.output_text?.trim() || "\u0417\u0433\u0430\u0434\u0430\u0439 \u043E\u0441\u043D\u043E\u0432\u043D\u0435 \u043F\u0440\u0430\u0432\u0438\u043B\u043E \u0437 \u0446\u0456\u0454\u0457 \u0442\u0435\u043C\u0438 \u0442\u0430 \u043F\u043E\u0440\u0456\u0432\u043D\u044F\u0439 \u0432\u0430\u0440\u0456\u0430\u043D\u0442\u0438.";
    res.json({ hint });
  } catch (err) {
    handleGeminiError(res, err);
  }
});
async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
