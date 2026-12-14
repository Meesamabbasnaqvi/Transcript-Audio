import { BookOpen, Copy, Download, Users } from "lucide-react";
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
          <h3 className="font-serif text-base font-semibold text-ink">
            Characters &amp; Scene Summary
          </h3>
          <p className="text-xs text-muted">
            Analyzes strictly your <strong className="font-medium text-ink">{keptCount}</strong>{" "}
            kept scenes ({totalCount - keptCount} discarded excluded).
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
            className="btn-primary text-xs"
          >
            <Users className="h-3.5 w-3.5" />
            {loading
              ? "Analyzing Kept Scenes..."
              : analysis
                ? "Regenerate Analysis"
                : "Generate Characters & Summary"}
          </button>
        </div>
      </div>

      {!analysis && !loading && (
        <div className="card p-8 text-center text-sm text-muted">
          Discard any unwanted scenes in the <strong className="font-medium text-ink">Transcript</strong>{" "}
          tab, then click <strong className="font-medium text-ink">Generate Characters &amp; Summary</strong>.
        </div>
      )}

      {analysis && (
        <div className="space-y-6">
          <div className="card p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-muted" />
                <h3 className="font-serif text-base font-semibold text-ink">Overall Summary</h3>
              </div>
              <span className="text-xs text-muted">
                {analysis.includedSceneCount} / {analysis.totalSceneCount} scenes
              </span>
            </div>
            <p className="text-sm leading-relaxed text-ink/90">{analysis.overallSummary}</p>
          </div>

          <div>
            <h3 className="mb-3 font-serif text-base font-semibold text-ink">
              Characters ({analysis.characters.length})
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {analysis.characters.map((char) => (
                <div key={char.name} className="card p-4">
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <h4 className="font-serif text-sm font-semibold text-ink">{char.name}</h4>
                    <span className="rounded border border-line bg-canvas px-2 py-0.5 text-[11px] font-medium text-muted">
                      {char.role}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-muted">{char.description}</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-3 font-serif text-base font-semibold text-ink">
              Scene-by-Scene Summary
            </h3>
            <div className="card divide-y divide-line">
              {analysis.sceneSummaries.map((item) => (
                <div key={item.sceneId} className="p-4">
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
