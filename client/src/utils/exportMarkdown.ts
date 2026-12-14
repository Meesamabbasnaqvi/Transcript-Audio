import type { AnalysisResult, Scene } from "../types";

export function scenesToMarkdown(title: string, scenes: Scene[], onlyIncluded = true): string {
  const active = onlyIncluded ? scenes.filter((s) => s.included) : scenes;
  const header = `# ${title}\n\n`;
  const body = active
    .map((scene) => {
      const lines = scene.lines
        .map((line) => {
          const note = line.stageNote ? ` *(${line.stageNote})*` : "";
          const prefix =
            line.speaker && line.speaker !== "Caption" ? `**${line.speaker}**${note}: ` : "";
          return `${prefix}${line.text}`;
        })
        .join("\n\n");
      return `## ${scene.title}\n\n${lines}`;
    })
    .join("\n\n---\n\n");
  return `${header}${body}`.trim() + "\n";
}

export function analysisToMarkdown(title: string, analysis: AnalysisResult): string {
  const chars = analysis.characters
    .map((c, idx) => `${idx + 1}. **${c.name}** *(${c.role})* — ${c.description}`)
    .join("\n");

  const scenes = analysis.sceneSummaries
    .map((s) => `- **${s.sceneTitle}:** ${s.summary}`)
    .join("\n");

  return [
    `# ${title} — Characters & Summary`,
    `*Generated from ${analysis.includedSceneCount} of ${analysis.totalSceneCount} kept scenes.*`,
    `## Overall Summary\n\n${analysis.overallSummary}`,
    `## Characters\n\n${chars}`,
    `## Scene-by-Scene Summary\n\n${scenes}`,
  ].join("\n\n") + "\n";
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return "";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
