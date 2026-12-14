import { BookOpen, Copy, Download, Sparkles, Users } from "lucide-react";
import type { AnalysisResult } from "../types";

interface AnalysisPanelProps {
  analysis: AnalysisResult | null;
  loading: boolean;
  keptCount: number;
  totalCount: number;
  onGenerate: () => void;
  onCopy: () => void;
  onDownload: () => void;
}

export function AnalysisPanel({
  analysis,
  loading,
  keptCount,
  totalCount,
  onGenerate,
  onCopy,
  onDownload,
}: AnalysisPanelProps) {
  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
        <div>
          <h3 className="text-base font-semibold">Characters & Scene Summary</h3>
          <p className="text-xs text-muted">
            Analyzes strictly your <strong>{keptCount}</strong> kept scenes (
            {totalCount - keptCount} discarded scenes are excluded).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {analysis && (
            <>
              <button type="button" onClick={onCopy} className="btn-ghost text-xs">
                <Copy className="h-3.5 w-3.5" />
                Copy Markdown
              </button>
              <button type="button" onClick={onDownload} className="btn-ghost text-xs">
                <Download className="h-3.5 w-3.5" />
                Download .md
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onGenerate}
            disabled={loading || keptCount === 0}
            className="btn-primary"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? "Analyzing Kept Scenes..." : analysis ? "Regenerate Analysis" : "Generate Characters & Summary"}
          </button>
        </div>
      </div>

      {!analysis && !loading && (
        <div className="card p-8 text-center text-sm text-muted">
          Discard any unwanted scenes in the <strong>Transcript</strong> tab, then click{" "}
          <strong>Generate Characters & Summary</strong> to analyze only the scenes you kept.
        </div>
      )}

      {analysis && (
        <div className="space-y-6">
          <div className="card p-5">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-accent" />
                <h3 className="text-base font-semibold">Overall Summary</h3>
              </div>
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">
                {analysis.includedSceneCount} / {analysis.totalSceneCount} scenes
              </span>
            </div>
            <p className="text-sm leading-relaxed text-ink/90">{analysis.overallSummary}</p>
          </div>

          <div>
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-accent" />
              <h3 className="text-base font-semibold">
                Characters ({analysis.characters.length})
              </h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {analysis.characters.map((char) => (
                <div key={char.name} className="card p-4">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <h4 className="font-serif text-base font-semibold text-ink">{char.name}</h4>
                    <span className="rounded-full bg-canvas px-2.5 py-0.5 text-xs font-medium text-muted">
                      {char.role}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-muted">{char.description}</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-base font-semibold">Scene-by-Scene Summary</h3>
            <div className="space-y-3">
              {analysis.sceneSummaries.map((item) => (
                <div key={item.sceneId} className="card p-4">
                  <h4 dir="auto" className="mb-1 font-serif text-sm font-semibold text-ink">
                    {item.sceneTitle}
                  </h4>
                  <p className="text-sm leading-relaxed text-muted">{item.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
