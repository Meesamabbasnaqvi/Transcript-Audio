import type {
  AnalysisResult,
  GeminiSettings,
  HealthInfo,
  Scene,
  TranscriptResponse,
} from "./types";

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchHealth(): Promise<HealthInfo> {
  const res = await fetch("/api/health");
  return parseJsonOrThrow<HealthInfo>(res);
}

export async function fetchSampleTranscript(): Promise<TranscriptResponse> {
  const res = await fetch("/api/sample");
  return parseJsonOrThrow<TranscriptResponse>(res);
}

export async function parseCustomText(title: string, text: string): Promise<TranscriptResponse> {
  const res = await fetch("/api/parse-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, text }),
  });
  return parseJsonOrThrow<TranscriptResponse>(res);
}

export async function transcribeYouTubeUrl(
  url: string,
  settings: GeminiSettings
): Promise<TranscriptResponse> {
  const res = await fetch("/api/transcribe-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url,
      ...(settings.apiKey ? { apiKey: settings.apiKey } : {}),
      ...(settings.model ? { model: settings.model } : {}),
      ...(settings.languageHint ? { languageHint: settings.languageHint } : {}),
    }),
  });
  return parseJsonOrThrow<TranscriptResponse>(res);
}

export async function transcribeUploadedFile(
  file: File,
  settings: GeminiSettings
): Promise<TranscriptResponse> {
  const form = new FormData();
  form.append("file", file);
  if (settings.apiKey) form.append("apiKey", settings.apiKey);
  if (settings.model) form.append("model", settings.model);
  if (settings.languageHint) form.append("languageHint", settings.languageHint);

  const res = await fetch("/api/transcribe-file", {
    method: "POST",
    body: form,
  });
  return parseJsonOrThrow<TranscriptResponse>(res);
}

export async function convertScenesToHinglish(
  scenes: Scene[],
  onlyIncluded: boolean,
  settings: GeminiSettings
): Promise<{ scenes: Scene[]; rawText: string }> {
  const res = await fetch("/api/hinglish", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      scenes,
      onlyIncluded,
      ...(settings.apiKey ? { apiKey: settings.apiKey } : {}),
      ...(settings.model ? { model: settings.model } : {}),
    }),
  });
  return parseJsonOrThrow<{ scenes: Scene[]; rawText: string }>(res);
}

export async function analyzeSelectedScenes(
  title: string,
  scenes: Scene[],
  settings: GeminiSettings
): Promise<AnalysisResult> {
  const res = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title,
      scenes,
      ...(settings.apiKey ? { apiKey: settings.apiKey } : {}),
      ...(settings.model ? { model: settings.model } : {}),
    }),
  });
  return parseJsonOrThrow<AnalysisResult>(res);
}
