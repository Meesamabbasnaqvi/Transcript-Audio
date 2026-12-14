import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Router, type Response } from "express";
import multer from "multer";
import { z } from "zod";
import {
  GeminiServiceError,
  analyzeScenesWithGemini,
  convertToHinglishWithGemini,
  hasGeminiKey,
  structureCaptionsWithGemini,
  transcribeAudioWithGemini,
  transcribeYouTubeUrlWithGemini,
  translateScenesWithGemini,
} from "../lib/gemini.js";
import { getSampleTranscript } from "../lib/sampleData.js";
import {
  downloadYouTubeAudio,
  extractYouTubeVideoId,
  formatScenesAsText,
  inspectYouTubeVideo,
  parseCaptionPayload,
  splitLinesIntoScenes,
} from "../lib/youtube.js";
import type { TranscriptResponse } from "../types.js";

const ALLOWED_MEDIA_EXTS = new Set([
  ".m4a",
  ".mp3",
  ".wav",
  ".mp4",
  ".webm",
  ".ogg",
  ".opus",
  ".aac",
  ".flac",
  ".mov",
]);

const upload = multer({
  dest: path.join(os.tmpdir(), "transcript-studio-uploads"),
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const isMediaMime = file.mimetype.startsWith("audio/") || file.mimetype.startsWith("video/");
    if (isMediaMime || ALLOWED_MEDIA_EXTS.has(ext)) {
      cb(null, true);
      return;
    }
    cb(new Error("Unsupported media type. Please upload an audio or video file."));
  },
});

const sceneSchema = z.object({
  id: z.string().max(100),
  title: z.string().max(300),
  included: z.boolean().default(true),
  lines: z
    .array(
      z.object({
        id: z.string().max(100),
        speaker: z.string().max(120),
        stageNote: z.string().max(200).optional(),
        text: z.string().max(20_000),
      })
    )
    .max(5000),
});

const transcribeUrlSchema = z.object({
  url: z.string().trim().min(1, "YouTube URL is required").max(500),
  apiKey: z.string().max(300).optional(),
  model: z.string().max(100).optional(),
  languageHint: z.string().max(80).optional(),
});

const hinglishSchema = z.object({
  scenes: z.array(sceneSchema).min(1, "At least one scene is required").max(500),
  onlyIncluded: z.boolean().optional(),
  apiKey: z.string().max(300).optional(),
  model: z.string().max(100).optional(),
});

const translateSchema = z.object({
  scenes: z.array(sceneSchema).min(1, "At least one scene is required").max(500),
  targetLanguage: z.string().trim().min(1, "Target language is required").max(60),
  onlyIncluded: z.boolean().optional(),
  apiKey: z.string().max(300).optional(),
  model: z.string().max(100).optional(),
});

const analyzeSchema = z.object({
  title: z.string().max(300).optional(),
  scenes: z.array(sceneSchema).min(1, "At least one scene is required").max(500),
  apiKey: z.string().max(300).optional(),
  model: z.string().max(100).optional(),
});

const parseTextSchema = z.object({
  title: z.string().max(300).optional(),
  text: z.string().min(1, "Transcript text is required").max(500_000),
});

async function fetchYouTubeOEmbedTitle(videoId: string): Promise<string | null> {
  try {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string };
    return data.title?.trim() || null;
  } catch {
    return null;
  }
}

function sanitizeErrorMessage(raw: string): string {
  return raw
    .replace(/[A-Za-z]:\\[^\s"']+/g, "[path]")
    .replace(/\/(?:opt|tmp|home|var|usr)\/[^\s"']+/g, "[path]");
}

function sendApiError(res: Response, err: unknown, fallbackMessage: string): void {
  if (err instanceof GeminiServiceError) {
    res.status(err.status).json({ error: sanitizeErrorMessage(err.message), code: err.code });
    return;
  }
  const message = err instanceof Error ? sanitizeErrorMessage(err.message) : fallbackMessage;
  res.status(500).json({ error: message });
}

export function createApiRouter(): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({
      ok: true,
      hasServerGeminiKey: hasGeminiKey(),
      defaultModel: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    });
  });

  router.get("/sample", (_req, res) => {
    res.json(getSampleTranscript());
  });

  router.post("/parse-text", (req, res) => {
    const parsed = parseTextSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input" });
      return;
    }

    const lines = parsed.data.text.split(/\r?\n/);
    const title = parsed.data.title?.trim() || "Custom Transcript";
    const scenes = splitLinesIntoScenes(lines, title);
    const payload: TranscriptResponse = {
      source: "sample",
      title,
      detectedLanguage: "Custom",
      scenes,
      rawText: formatScenesAsText(scenes),
    };
    res.json(payload);
  });

  router.post("/transcribe-url", async (req, res) => {
    const parsed = transcribeUrlSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid request" });
      return;
    }

    const { url, apiKey, model, languageHint } = parsed.data;
    const videoId = extractYouTubeVideoId(url);
    if (!videoId) {
      res.status(400).json({ error: "Please provide a valid YouTube video URL." });
      return;
    }

    const canonicalWatchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    let tmpDir: string | null = null;
    try {
      let inspected: Awaited<ReturnType<typeof inspectYouTubeVideo>> | null = null;
      let ytInspectError: unknown = null;

      try {
        inspected = await inspectYouTubeVideo(canonicalWatchUrl);
      } catch (err) {
        ytInspectError = err;
      }

      if (inspected?.hasCaptions && inspected.captionPayload) {
        const captionLines = parseCaptionPayload(inspected.captionPayload, inspected.captionFormat);
        if (captionLines.length > 0) {
          let scenes = splitLinesIntoScenes(captionLines, inspected.title);
          let detectedLanguage = inspected.captionLanguage || "Unknown";

          if (hasGeminiKey(apiKey)) {
            try {
              const structured = await structureCaptionsWithGemini(
                captionLines,
                inspected.title,
                detectedLanguage,
                { apiKey, model }
              );
              if (structured.scenes.length > 0) {
                scenes = structured.scenes;
                detectedLanguage = structured.detectedLanguage;
              }
            } catch {
              // Keep deterministic caption scenes if structuring fails
            }
          }

          const payload: TranscriptResponse = {
            source: "youtube_captions",
            videoId: inspected.videoId || videoId,
            title: inspected.title,
            durationSeconds: inspected.durationSeconds,
            detectedLanguage,
            ...(inspected.captionLanguage ? { captionLanguage: inspected.captionLanguage } : {}),
            isAutoGeneratedCaptions: inspected.isAutoGenerated,
            scenes,
            rawText: formatScenesAsText(scenes),
          };
          res.json(payload);
          return;
        }
      }

      if (!hasGeminiKey(apiKey)) {
        const message = ytInspectError
          ? "YouTube caption lookup is currently restricted from this server. Add your Gemini API key in Settings to extract directly without delay."
          : "This video has no YouTube captions. Add your Gemini API key in Settings to transcribe the audio.";
        res.status(400).json({ error: message, code: "AI_KEY_REQUIRED" });
        return;
      }

      const fallbackTitle =
        inspected?.title || (await fetchYouTubeOEmbedTitle(videoId)) || `YouTube Video ${videoId}`;

      let downloaded: Awaited<ReturnType<typeof downloadYouTubeAudio>> | null = null;
      if (!ytInspectError) {
        try {
          tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "ts-audio-"));
          downloaded = await downloadYouTubeAudio(canonicalWatchUrl, tmpDir);
        } catch {
          // Fall back to Gemini's direct YouTube URL handling when yt-dlp download is blocked
          downloaded = null;
        }
      }

      const result = downloaded
        ? await transcribeAudioWithGemini(
            downloaded.path,
            downloaded.mimeType,
            downloaded.title || fallbackTitle,
            { apiKey, model, languageHint }
          )
        : await transcribeYouTubeUrlWithGemini(canonicalWatchUrl, fallbackTitle, {
            apiKey,
            model,
            languageHint,
          });
      const resolvedDuration = downloaded?.durationSeconds || inspected?.durationSeconds || 0;

      const payload: TranscriptResponse = {
        source: "gemini_audio",
        videoId: inspected?.videoId || videoId,
        title: result.title || fallbackTitle,
        ...(resolvedDuration ? { durationSeconds: resolvedDuration } : {}),
        detectedLanguage: result.detectedLanguage,
        scenes: result.scenes,
        rawText: formatScenesAsText(result.scenes),
      };
      res.json(payload);
    } catch (err) {
      sendApiError(res, err, "Failed to transcribe YouTube URL");
    } finally {
      if (tmpDir) {
        await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
      }
    }
  });

  router.post("/transcribe-file", upload.single("file"), async (req, res) => {
    const uploadedFile = req.file;
    if (!uploadedFile) {
      res.status(400).json({ error: "No audio or video file uploaded." });
      return;
    }

    const apiKey = typeof req.body?.apiKey === "string" ? req.body.apiKey : undefined;
    const model = typeof req.body?.model === "string" ? req.body.model : undefined;
    const languageHint =
      typeof req.body?.languageHint === "string" ? req.body.languageHint : undefined;

    try {
      if (!hasGeminiKey(apiKey)) {
        res.status(400).json({
          error: "Add your Gemini API key in Settings to transcribe uploaded media.",
          code: "AI_KEY_REQUIRED",
        });
        return;
      }

      const title = path.parse(uploadedFile.originalname).name || "Uploaded Media";
      const result = await transcribeAudioWithGemini(
        uploadedFile.path,
        uploadedFile.mimetype || "audio/mp4",
        title,
        { apiKey, model, languageHint }
      );

      const payload: TranscriptResponse = {
        source: "uploaded_file",
        title: result.title || title,
        detectedLanguage: result.detectedLanguage,
        scenes: result.scenes,
        rawText: formatScenesAsText(result.scenes),
      };
      res.json(payload);
    } catch (err) {
      sendApiError(res, err, "Failed to transcribe uploaded file");
    } finally {
      await fs.rm(uploadedFile.path, { force: true }).catch(() => undefined);
    }
  });

  router.post("/hinglish", async (req, res) => {
    const parsed = hinglishSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid scenes payload" });
      return;
    }

    const { scenes, onlyIncluded, apiKey, model } = parsed.data;
    const targetScenes = onlyIncluded ? scenes.filter((s) => s.included !== false) : scenes;

    if (targetScenes.length === 0) {
      res.status(400).json({ error: "Select at least one scene to convert to Hinglish." });
      return;
    }

    try {
      const converted = await convertToHinglishWithGemini(targetScenes, { apiKey, model });
      res.json({
        scenes: converted,
        rawText: formatScenesAsText(converted),
      });
    } catch (err) {
      sendApiError(res, err, "Hinglish conversion failed");
    }
  });

  router.post("/translate", async (req, res) => {
    const parsed = translateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid scenes payload" });
      return;
    }

    const { scenes, targetLanguage, onlyIncluded, apiKey, model } = parsed.data;
    const targetScenes = onlyIncluded ? scenes.filter((s) => s.included !== false) : scenes;

    if (targetScenes.length === 0) {
      res.status(400).json({ error: "Select at least one scene to translate." });
      return;
    }

    try {
      const translated = await translateScenesWithGemini(targetScenes, targetLanguage, {
        apiKey,
        model,
      });
      res.json({
        scenes: translated,
        targetLanguage: targetLanguage.trim(),
        rawText: formatScenesAsText(translated),
      });
    } catch (err) {
      sendApiError(res, err, "Translation failed");
    }
  });

  router.post("/analyze", async (req, res) => {
    const parsed = analyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid scenes payload" });
      return;
    }

    const { scenes, title, apiKey, model } = parsed.data;
    try {
      const result = await analyzeScenesWithGemini(scenes, title || "Transcript", {
        apiKey,
        model,
      });
      res.json(result);
    } catch (err) {
      sendApiError(res, err, "Analysis failed");
    }
  });

  return router;
}
