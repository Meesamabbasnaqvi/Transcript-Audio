import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCheck,
  Copy,
  Download,
  FileAudio,
  FileText,
  Languages,
  Loader2,
  Settings,
  Upload,
  Users,
  Youtube,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  analyzeSelectedScenes,
  convertScenesToHinglish,
  fetchHealth,
  parseCustomText,
  transcribeUploadedFile,
  transcribeYouTubeUrl,
} from "./api";
import { AnalysisPanel } from "./components/AnalysisPanel";
import { SceneList } from "./components/SceneList";
import { SettingsModal } from "./components/SettingsModal";
import type {
  AnalysisResult,
  GeminiSettings,
  HealthInfo,
  Scene,
  TranscriptResponse,
} from "./types";
import {
  analysisToMarkdown,
  downloadTextFile,
  formatDuration,
  scenesToMarkdown,
} from "./utils/exportMarkdown";

type InputMode = "youtube" | "upload" | "paste";
type WorkspaceTab = "transcript" | "hinglish" | "analysis";

const SETTINGS_STORAGE_KEY = "transcript-studio-settings-v1";

const DEFAULT_MODEL = "gemini-3.8-flash";

function loadInitialSettings(): GeminiSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GeminiSettings>;
      return {
        apiKey: parsed.apiKey || "",
        model: parsed.model || DEFAULT_MODEL,
        languageHint: parsed.languageHint || "",
      };
    }
  } catch {
    // ignore storage errors
  }
  return { apiKey: "", model: DEFAULT_MODEL, languageHint: "" };
}

const SOURCE_LABELS: Record<TranscriptResponse["source"], string> = {
  youtube_captions: "YouTube Captions",
  gemini_audio: "Gemini Audio",
  uploaded_file: "Uploaded Media",
  sample: "Sample / Script",
};

export default function App() {
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [settings, setSettings] = useState<GeminiSettings>(loadInitialSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [inputMode, setInputMode] = useState<InputMode>("youtube");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pasteTitle, setPasteTitle] = useState("Custom Script");
  const [pasteBody, setPasteBody] = useState("");

  const [transcriptMeta, setTranscriptMeta] = useState<Omit<TranscriptResponse, "scenes" | "rawText"> | null>(
    null
  );
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [hinglishScenes, setHinglishScenes] = useState<Scene[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("transcript");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  const keptScenes = useMemo(() => scenes.filter((s) => s.included), [scenes]);

  const showCopied = (label: string) => {
    setCopiedBanner(label);
    setTimeout(() => setCopiedBanner(null), 2200);
  };

  const loadTranscriptResult = (result: TranscriptResponse) => {
    const { scenes: nextScenes, rawText: _raw, ...meta } = result;
    setTranscriptMeta(meta);
    setScenes(nextScenes);
    setHinglishScenes([]);
    setAnalysis(null);
    setActiveTab("transcript");
    setError(null);
  };

  const handleExtractYouTube = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!youtubeUrl.trim()) return;
    setError(null);
    setBusyAction("Checking YouTube captions & transcribing (this may take a moment for long videos)...");
    try {
      const result = await transcribeYouTubeUrl(youtubeUrl.trim(), settings);
      loadTranscriptResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to transcribe YouTube video.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleTranscribeFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    setError(null);
    setBusyAction(`Uploading and transcribing "${selectedFile.name}" via Gemini...`);
    try {
      const result = await transcribeUploadedFile(selectedFile, settings);
      loadTranscriptResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to transcribe uploaded file.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleParseText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteBody.trim()) return;
    setError(null);
    setBusyAction("Parsing script into scenes...");
    try {
      const result = await parseCustomText(pasteTitle, pasteBody);
      loadTranscriptResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse script.");
    } finally {
      setBusyAction(null);
    }
  };



  const handleConvertHinglish = async () => {
    if (keptScenes.length === 0) {
      setError("Please keep at least one scene before converting to Hinglish.");
      return;
    }
    setError(null);
    setBusyAction(`Converting ${keptScenes.length} kept scene(s) into Hinglish...`);
    try {
      const res = await convertScenesToHinglish(scenes, true, settings);
      setHinglishScenes(res.scenes);
      setActiveTab("hinglish");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hinglish conversion failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleAnalyze = async () => {
    if (keptScenes.length === 0) {
      setError("Please keep at least one scene before generating Characters & Summary.");
      return;
    }
    setError(null);
    setBusyAction(`Analyzing ${keptScenes.length} kept scene(s)...`);
    try {
      // Sync inclusion state cleanly; prefer Hinglish text if already converted for the same scene count, else original scenes
      const result = await analyzeSelectedScenes(
        transcriptMeta?.title || "Transcript",
        scenes,
        settings
      );
      setAnalysis(result);
      setActiveTab("analysis");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const setAllIncluded = (included: boolean) => {
    setScenes((prev) => prev.map((s) => ({ ...s, included })));
  };

  const copyMarkdown = async (content: string, label: string) => {
    await navigator.clipboard.writeText(content);
    showCopied(label);
  };

  const slugTitle = (transcriptMeta?.title || "transcript")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "transcript";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-baseline gap-3">
            <h1 className="font-serif text-lg font-semibold tracking-tight text-ink">
              Transcript Studio
            </h1>
            <span className="hidden text-xs text-muted sm:inline">
              YouTube, audio &amp; Hinglish script workspace
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="btn-ghost text-xs"
          >
            <Settings className="h-3.5 w-3.5 text-muted" />
            Settings
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {/* Source Input */}
        <section className="card">
          <div className="flex border-b border-line px-4">
            <button
              type="button"
              onClick={() => setInputMode("youtube")}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors ${
                inputMode === "youtube"
                  ? "border-ink text-ink"
                  : "border-transparent text-muted hover:text-ink"
              }`}
            >
              <Youtube className="h-3.5 w-3.5" />
              YouTube URL
            </button>
            <button
              type="button"
              onClick={() => setInputMode("upload")}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors ${
                inputMode === "upload"
                  ? "border-ink text-ink"
                  : "border-transparent text-muted hover:text-ink"
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Media
            </button>
            <button
              type="button"
              onClick={() => setInputMode("paste")}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors ${
                inputMode === "paste"
                  ? "border-ink text-ink"
                  : "border-transparent text-muted hover:text-ink"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Paste Script
            </button>
          </div>

          <div className="p-4 sm:p-5">
            {inputMode === "youtube" && (
              <form onSubmit={handleExtractYouTube} className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="field flex-1"
                  required
                />
                <button
                  type="submit"
                  disabled={Boolean(busyAction) || !youtubeUrl.trim()}
                  className="btn-primary shrink-0"
                >
                  {busyAction ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )}
                  Extract Transcript
                </button>
              </form>
            )}

            {inputMode === "upload" && (
              <form
                onSubmit={handleTranscribeFile}
                className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
              >
                <label className="flex flex-1 cursor-pointer items-center gap-3 rounded-md border border-dashed border-line bg-canvas px-3.5 py-2.5 text-sm text-muted transition-colors hover:border-ink/40 hover:text-ink">
                  <FileAudio className="h-4 w-4 shrink-0 text-muted" />
                  <span className="truncate">
                    {selectedFile
                      ? `${selectedFile.name} (${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB)`
                      : "Choose .m4a, .mp3, .wav, .mp4, .webm, or .ogg file..."}
                  </span>
                  <input
                    type="file"
                    accept="audio/*,video/*"
                    className="hidden"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                </label>
                <button
                  type="submit"
                  disabled={Boolean(busyAction) || !selectedFile}
                  className="btn-primary shrink-0"
                >
                  {busyAction ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )}
                  Transcribe File
                </button>
              </form>
            )}

            {inputMode === "paste" && (
              <form onSubmit={handleParseText} className="space-y-3">
                <input
                  type="text"
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  placeholder="Episode / Script Title"
                  className="field max-w-md"
                />
                <textarea
                  value={pasteBody}
                  onChange={(e) => setPasteBody(e.target.value)}
                  rows={5}
                  dir="auto"
                  placeholder={"Paste Urdu or Hinglish script here (e.g.\nManzar 1: ...\nMunqiz: ...\n)"}
                  className="field"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={Boolean(busyAction) || !pasteBody.trim()}
                    className="btn-primary"
                  >
                    Load into Scenes
                  </button>
                </div>
              </form>
            )}

            {busyAction && (
              <div className="mt-3 flex items-center gap-2.5 rounded-md border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted" />
                <span>{busyAction}</span>
              </div>
            )}

            {error && (
              <div className="mt-3 flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-critical">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>
        </section>

        {/* Active Workspace */}
        {scenes.length > 0 && transcriptMeta && (
          <section className="space-y-4">
            {/* Metadata & Primary Actions */}
            <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="min-w-0">
                <h2 className="truncate font-serif text-lg font-semibold text-ink">
                  {transcriptMeta.title}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span>{SOURCE_LABELS[transcriptMeta.source]}</span>
                  <span>&middot;</span>
                  <span>{transcriptMeta.detectedLanguage}</span>
                  {transcriptMeta.durationSeconds ? (
                    <>
                      <span>&middot;</span>
                      <span>{formatDuration(transcriptMeta.durationSeconds)}</span>
                    </>
                  ) : null}
                  <span>&middot;</span>
                  <span>
                    <strong className="font-medium text-ink">{keptScenes.length}</strong> of{" "}
                    {scenes.length} scenes kept
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {copiedBanner && (
                  <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-success">
                    <Check className="h-3.5 w-3.5" />
                    {copiedBanner}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleConvertHinglish}
                  disabled={Boolean(busyAction) || keptScenes.length === 0}
                  className="btn-ghost text-xs"
                >
                  <Languages className="h-3.5 w-3.5 text-muted" />
                  Convert to Hinglish
                </button>
                <button
                  type="button"
                  onClick={handleAnalyze}
                  disabled={Boolean(busyAction) || keptScenes.length === 0}
                  className="btn-primary text-xs"
                >
                  <Users className="h-3.5 w-3.5" />
                  Characters &amp; Summary
                </button>
              </div>
            </div>

            {/* Workspace Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("transcript")}
                  className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                    activeTab === "transcript"
                      ? "border-ink text-ink"
                      : "border-transparent text-muted hover:text-ink"
                  }`}
                >
                  <FileText className="h-4 w-4" />
                  Transcript ({keptScenes.length}/{scenes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("hinglish")}
                  className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                    activeTab === "hinglish"
                      ? "border-ink text-ink"
                      : "border-transparent text-muted hover:text-ink"
                  }`}
                >
                  <Languages className="h-4 w-4" />
                  Hinglish ({hinglishScenes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("analysis")}
                  className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                    activeTab === "analysis"
                      ? "border-ink text-ink"
                      : "border-transparent text-muted hover:text-ink"
                  }`}
                >
                  <Users className="h-4 w-4" />
                  Characters &amp; Summary
                </button>
              </div>

              {activeTab === "transcript" && (
                <div className="flex flex-wrap items-center gap-1.5 pb-2 sm:pb-0">
                  <button
                    type="button"
                    onClick={() => setAllIncluded(true)}
                    className="btn-ghost px-2.5 py-1 text-xs"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Keep All
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllIncluded(false)}
                    className="btn-ghost px-2.5 py-1 text-xs"
                  >
                    Deselect All
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copyMarkdown(
                        scenesToMarkdown(transcriptMeta.title, scenes, true),
                        "Transcript copied"
                      )
                    }
                    className="btn-ghost px-2.5 py-1 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy .md
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${slugTitle}-transcript.md`,
                        scenesToMarkdown(transcriptMeta.title, scenes, true)
                      )
                    }
                    className="btn-ghost px-2.5 py-1 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                </div>
              )}

              {activeTab === "hinglish" && hinglishScenes.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pb-2 sm:pb-0">
                  <button
                    type="button"
                    onClick={() =>
                      copyMarkdown(
                        scenesToMarkdown(`${transcriptMeta.title} (Hinglish)`, hinglishScenes, false),
                        "Hinglish copied"
                      )
                    }
                    className="btn-ghost px-2.5 py-1 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Hinglish
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${slugTitle}-hinglish.md`,
                        scenesToMarkdown(`${transcriptMeta.title} (Hinglish)`, hinglishScenes, false)
                      )
                    }
                    className="btn-ghost px-2.5 py-1 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                </div>
              )}
            </div>

            {activeTab === "transcript" && (
              <SceneList scenes={scenes} onChange={setScenes} allowSelection />
            )}

            {activeTab === "hinglish" &&
              (hinglishScenes.length > 0 ? (
                <SceneList
                  scenes={hinglishScenes}
                  onChange={setHinglishScenes}
                  allowSelection={false}
                />
              ) : (
                <div className="card space-y-3 p-8 text-center">
                  <p className="text-sm text-muted">
                    Convert your <strong>{keptScenes.length}</strong> kept scenes into Roman
                    Hinglish using Gemini.
                  </p>
                  <div>
                    <button
                      type="button"
                      onClick={handleConvertHinglish}
                      disabled={Boolean(busyAction) || keptScenes.length === 0}
                      className="btn-primary"
                    >
                      <Languages className="h-4 w-4" />
                      Convert Kept Scenes to Hinglish
                    </button>
                  </div>
                </div>
              ))}

            {activeTab === "analysis" && (
              <AnalysisPanel
                analysis={analysis}
                loading={Boolean(busyAction)}
                keptCount={keptScenes.length}
                totalCount={scenes.length}
                onGenerate={handleAnalyze}
                onCopy={() =>
                  analysis &&
                  copyMarkdown(
                    analysisToMarkdown(transcriptMeta.title, analysis),
                    "Analysis copied"
                  )
                }
                onDownload={() =>
                  analysis &&
                  downloadTextFile(
                    `${slugTitle}-summary.md`,
                    analysisToMarkdown(transcriptMeta.title, analysis)
                  )
                }
              />
            )}
          </section>
        )}
      </main>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={setSettings}
        hasServerKey={Boolean(health?.hasServerGeminiKey)}
      />
    </div>
  );
}
