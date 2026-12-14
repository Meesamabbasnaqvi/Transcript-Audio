import { GoogleGenAI, createPartFromUri, createUserContent, type Part } from "@google/genai";
import { z } from "zod";
import type { AnalysisResult, Scene } from "../types.js";

const DEFAULT_MODEL = "gemini-3.8-flash";

export interface GeminiOptions {
  apiKey?: string;
  model?: string;
  languageHint?: string;
}

const rawSceneSchema = z.object({
  detectedLanguage: z.string().default("Unknown"),
  title: z.string().optional(),
  scenes: z.array(
    z.object({
      title: z.string(),
      lines: z.array(
        z.object({
          speaker: z.string().default("Speaker"),
          stageNote: z.string().optional(),
          text: z.string(),
        })
      ),
    })
  ),
});

const analysisSchema = z.object({
  characters: z.array(
    z.object({
      name: z.string(),
      role: z.string(),
      description: z.string(),
    })
  ),
  sceneSummaries: z.array(
    z.object({
      sceneId: z.string(),
      sceneTitle: z.string(),
      summary: z.string(),
    })
  ),
  overallSummary: z.string(),
});

const transcriptJsonSchema = {
  type: "object",
  properties: {
    detectedLanguage: { type: "string" },
    title: { type: "string" },
    scenes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          lines: {
            type: "array",
            items: {
              type: "object",
              properties: {
                speaker: { type: "string" },
                stageNote: { type: "string" },
                text: { type: "string" },
              },
              required: ["speaker", "text"],
            },
          },
        },
        required: ["title", "lines"],
      },
    },
  },
  required: ["detectedLanguage", "scenes"],
};

const analysisJsonSchema = {
  type: "object",
  properties: {
    characters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          role: { type: "string" },
          description: { type: "string" },
        },
        required: ["name", "role", "description"],
      },
    },
    sceneSummaries: {
      type: "array",
      items: {
        type: "object",
        properties: {
          sceneId: { type: "string" },
          sceneTitle: { type: "string" },
          summary: { type: "string" },
        },
        required: ["sceneId", "sceneTitle", "summary"],
      },
    },
    overallSummary: { type: "string" },
  },
  required: ["characters", "sceneSummaries", "overallSummary"],
};

export function resolveGeminiConfig(options?: GeminiOptions): { apiKey: string; model: string } {
  const apiKey = (options?.apiKey || process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error(
      "Missing Gemini API key. Add GEMINI_API_KEY in server/.env or paste your key in Settings."
    );
  }
  const model = (options?.model || process.env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  return { apiKey, model };
}

export function hasGeminiKey(overrideKey?: string): boolean {
  return Boolean((overrideKey || process.env.GEMINI_API_KEY || "").trim());
}

function parseJsonResponse<T>(rawText: string | undefined, schema: z.ZodType<T>): T {
  if (!rawText) throw new Error("Gemini returned an empty response.");
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] ?? rawText).trim();
  return schema.parse(JSON.parse(candidate));
}

function normalizeScenes(
  parsed: z.infer<typeof rawSceneSchema>["scenes"],
  preserveSelectionFrom?: Scene[]
): Scene[] {
  let lineCounter = 1;
  return parsed.map((scene, idx) => {
    const existing = preserveSelectionFrom?.[idx];
    return {
      id: existing?.id ?? `scene-${idx + 1}`,
      title: scene.title.trim() || `Scene ${idx + 1}`,
      included: existing?.included ?? true,
      lines: scene.lines
        .filter((l) => l.text.trim().length > 0)
        .map((l) => ({
          id: `line-${lineCounter++}`,
          speaker: l.speaker.trim() || "Speaker",
          ...(l.stageNote?.trim() ? { stageNote: l.stageNote.trim() } : {}),
          text: l.text.trim(),
        })),
    };
  });
}

async function waitForFileActive(ai: GoogleGenAI, fileName: string, timeoutMs = 120_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const file = await ai.files.get({ name: fileName });
    if (file.state === "ACTIVE") return file;
    if (file.state === "FAILED") {
      throw new Error(`Gemini file processing failed: ${file.error?.message || "unknown error"}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error("Timed out waiting for Gemini to process uploaded audio.");
}

function buildTranscriptionPrompt(videoTitle: string, languageHint?: string): string {
  const langHint = languageHint?.trim()
    ? `The expected primary spoken language is: ${languageHint.trim()}.`
    : "Detect the spoken language automatically (e.g., Urdu, Hindi, English, Arabic).";

  return [
    `You are an accurate verbatim audio transcriber.`,
    `Transcribe the ENTIRE audio/video from start to finish without summarizing or skipping dialogue.`,
    langHint,
    `Video/File title context: "${videoTitle}".`,
    `Rules:`,
    `1. Write every spoken line in its original spoken language and native script (e.g., Urdu in Urdu script; Arabic prayers/verses in Arabic script; English in English). Do NOT translate.`,
    `2. Group the transcript chronologically into clear, logical scenes (e.g. "منظر 1: ..." for Urdu dramas or "Scene 1: ..." / "Section 1: ...").`,
    `3. Identify speakers consistently whenever discernible (or use "Speaker" / "Narrator"). Put brief non-verbal cues like "(laughing)" or "(instrumental music)" in stageNote.`,
    `4. Never invent lines that were not spoken.`,
  ].join("\n");
}

async function transcribeMediaPartWithGemini(
  ai: GoogleGenAI,
  model: string,
  mediaPart: Part,
  videoTitle: string,
  languageHint?: string
): Promise<{ title: string; detectedLanguage: string; scenes: Scene[] }> {
  const prompt = buildTranscriptionPrompt(videoTitle, languageHint);
  const response = await ai.models.generateContent({
    model,
    contents: createUserContent([mediaPart, prompt]),
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: transcriptJsonSchema,
    },
  });

  const parsed = parseJsonResponse(response.text, rawSceneSchema);
  return {
    title: parsed.title?.trim() || videoTitle,
    detectedLanguage: parsed.detectedLanguage,
    scenes: normalizeScenes(parsed.scenes),
  };
}

export async function transcribeAudioWithGemini(
  filePath: string,
  mimeType: string,
  videoTitle: string,
  options?: GeminiOptions
): Promise<{ title: string; detectedLanguage: string; scenes: Scene[] }> {
  const { apiKey, model } = resolveGeminiConfig(options);
  const ai = new GoogleGenAI({ apiKey });

  const uploaded = await ai.files.upload({
    file: filePath,
    config: { mimeType },
  });

  if (!uploaded.name) {
    throw new Error("Gemini file upload did not return a file name.");
  }

  try {
    const ready = await waitForFileActive(ai, uploaded.name);
    if (!ready.uri) {
      throw new Error("Gemini active file missing URI.");
    }

    return await transcribeMediaPartWithGemini(
      ai,
      model,
      createPartFromUri(ready.uri, ready.mimeType || mimeType),
      videoTitle,
      options?.languageHint
    );
  } catch (err) {
    throw normalizeGeminiError(err);
  } finally {
    await ai.files.delete({ name: uploaded.name }).catch(() => undefined);
  }
}

export async function transcribeYouTubeUrlWithGemini(
  youtubeUrl: string,
  videoTitle: string,
  options?: GeminiOptions
): Promise<{ title: string; detectedLanguage: string; scenes: Scene[] }> {
  const { apiKey, model } = resolveGeminiConfig(options);
  const ai = new GoogleGenAI({ apiKey });

  try {
    return await transcribeMediaPartWithGemini(
      ai,
      model,
      createPartFromUri(youtubeUrl, "video/mp4"),
      videoTitle,
      options?.languageHint
    );
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

function normalizeGeminiError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed.error?.message) return new Error(parsed.error.message);
  } catch {
    // not raw JSON
  }
  return err instanceof Error ? err : new Error(raw);
}

export async function structureCaptionsWithGemini(
  rawLines: string[],
  videoTitle: string,
  captionLang: string,
  options?: GeminiOptions
): Promise<{ detectedLanguage: string; scenes: Scene[] }> {
  const { apiKey, model } = resolveGeminiConfig(options);
  const ai = new GoogleGenAI({ apiKey });

  const prompt = [
    `Organize these raw YouTube caption lines for "${videoTitle}" (caption language: ${captionLang}) into clean, readable scenes and paragraphs.`,
    `Do NOT translate, omit, or invent content—preserve the exact original words and language.`,
    `Raw captions:`,
    rawLines.join("\n"),
  ].join("\n\n");

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: transcriptJsonSchema,
    },
  });

  const parsed = parseJsonResponse(response.text, rawSceneSchema);
  return {
    detectedLanguage: parsed.detectedLanguage || captionLang,
    scenes: normalizeScenes(parsed.scenes),
  };
}

export async function convertToHinglishWithGemini(
  scenes: Scene[],
  options?: GeminiOptions
): Promise<Scene[]> {
  const { apiKey, model } = resolveGeminiConfig(options);
  const ai = new GoogleGenAI({ apiKey });

  const payload = scenes.map((s) => ({
    title: s.title,
    lines: s.lines.map((l) => ({
      speaker: l.speaker,
      ...(l.stageNote ? { stageNote: l.stageNote } : {}),
      text: l.text,
    })),
  }));

  const prompt = [
    `Transliterate the following scenes and dialogue verbatim into clear, natural Hinglish (Roman Urdu / Roman Hindi script in Latin letters).`,
    `Rules:`,
    `1. Keep the EXACT same number of scenes and lines in the same order.`,
    `2. Transliterate scene titles (e.g., "منظر 1:" -> "Manzar 1:"), speaker names, stage notes, Urdu/Hindi dialogue, and Arabic prayers/verses into natural Roman script.`,
    `3. Do NOT translate to English and do NOT summarize or drop any lines.`,
    `Input JSON:`,
    JSON.stringify({ scenes: payload }),
  ].join("\n\n");

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: transcriptJsonSchema,
    },
  });

  const parsed = parseJsonResponse(response.text, rawSceneSchema);
  return normalizeScenes(parsed.scenes, scenes);
}

export async function analyzeScenesWithGemini(
  allScenes: Scene[],
  title: string,
  options?: GeminiOptions
): Promise<AnalysisResult> {
  const keptScenes = allScenes.filter((s) => s.included !== false);
  if (keptScenes.length === 0) {
    throw new Error("At least one scene must be selected to generate Characters and Summary.");
  }

  const { apiKey, model } = resolveGeminiConfig(options);
  const ai = new GoogleGenAI({ apiKey });

  const compactInput = keptScenes.map((s) => ({
    sceneId: s.id,
    sceneTitle: s.title,
    dialogue: s.lines.map((l) => {
      const note = l.stageNote ? ` (${l.stageNote})` : "";
      return `${l.speaker}${note}: ${l.text}`;
    }),
  }));

  const prompt = [
    `Analyze ONLY the kept scenes provided below for "${title}".`,
    `CRITICAL RULE: Some scenes from the original work may have been discarded by the user. Do NOT mention characters, events, or subplots that do not appear in these provided scenes.`,
    `Return clear, accurate English descriptions for:`,
    `1. characters: every character who appears or is directly active in the kept scenes, with their name, role, and a concise description of what they do in these kept scenes.`,
    `2. sceneSummaries: one concise summary per kept scene (preserving exact sceneId and sceneTitle).`,
    `3. overallSummary: a cohesive short overview covering only the kept scenes.`,
    `Kept scenes JSON:`,
    JSON.stringify(compactInput),
  ].join("\n\n");

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: analysisJsonSchema,
    },
  });

  const parsed = parseJsonResponse(response.text, analysisSchema);
  return {
    ...parsed,
    includedSceneCount: keptScenes.length,
    totalSceneCount: allScenes.length,
  };
}
