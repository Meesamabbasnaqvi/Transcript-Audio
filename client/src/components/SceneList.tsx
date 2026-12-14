import { CheckSquare, ChevronDown, ChevronRight, Edit3, Plus, Square, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Scene } from "../types";

interface SceneListProps {
  scenes: Scene[];
  onChange: (next: Scene[]) => void;
  allowSelection?: boolean;
}

export function SceneList({ scenes, onChange, allowSelection = true }: SceneListProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [editingSceneId, setEditingSceneId] = useState<string | null>(null);

  const toggleInclude = (sceneId: string) => {
    onChange(scenes.map((s) => (s.id === sceneId ? { ...s, included: !s.included } : s)));
  };

  const toggleCollapse = (sceneId: string) => {
    setCollapsed((prev) => ({ ...prev, [sceneId]: !prev[sceneId] }));
  };

  const updateTitle = (sceneId: string, title: string) => {
    onChange(scenes.map((s) => (s.id === sceneId ? { ...s, title } : s)));
  };

  const updateLine = (
    sceneId: string,
    lineId: string,
    patch: { speaker?: string; stageNote?: string; text?: string }
  ) => {
    onChange(
      scenes.map((s) =>
        s.id === sceneId
          ? {
              ...s,
              lines: s.lines.map((l) => (l.id === lineId ? { ...l, ...patch } : l)),
            }
          : s
      )
    );
  };

  const deleteLine = (sceneId: string, lineId: string) => {
    onChange(
      scenes.map((s) =>
        s.id === sceneId ? { ...s, lines: s.lines.filter((l) => l.id !== lineId) } : s
      )
    );
  };

  const addLine = (sceneId: string) => {
    onChange(
      scenes.map((s) =>
        s.id === sceneId
          ? {
              ...s,
              lines: [
                ...s.lines,
                {
                  id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  speaker: "Speaker",
                  text: "",
                },
              ],
            }
          : s
      )
    );
  };

  if (scenes.length === 0) {
    return (
      <div className="card p-8 text-center text-sm text-muted">
        No scenes loaded yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {scenes.map((scene) => {
        const isCollapsed = Boolean(collapsed[scene.id]);
        const isEditing = editingSceneId === scene.id;

        return (
          <div
            key={scene.id}
            className={`card overflow-hidden transition-opacity ${
              allowSelection && !scene.included ? "opacity-55" : "opacity-100"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-4 py-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                {allowSelection && (
                  <button
                    type="button"
                    onClick={() => toggleInclude(scene.id)}
                    className="shrink-0 text-ink hover:text-muted"
                    title={scene.included ? "Discard this scene" : "Keep this scene"}
                  >
                    {scene.included ? (
                      <CheckSquare className="h-4 w-4" />
                    ) : (
                      <Square className="h-4 w-4 text-subtle" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleCollapse(scene.id)}
                  className="shrink-0 text-muted hover:text-ink"
                  aria-label="Toggle scene"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>

                {isEditing ? (
                  <input
                    type="text"
                    value={scene.title}
                    onChange={(e) => updateTitle(scene.id, e.target.value)}
                    dir="auto"
                    className="field max-w-xl font-serif font-semibold"
                  />
                ) : (
                  <h3
                    dir="auto"
                    className="truncate font-serif text-sm font-semibold text-ink"
                  >
                    {scene.title}
                  </h3>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {allowSelection && (
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                      scene.included
                        ? "border-emerald-200 bg-emerald-50 text-success"
                        : "border-line bg-surface text-muted line-through"
                    }`}
                  >
                    {scene.included ? "Kept" : "Discarded"}
                  </span>
                )}
                <span className="text-xs text-muted">{scene.lines.length} lines</span>
                <button
                  type="button"
                  onClick={() => setEditingSceneId(isEditing ? null : scene.id)}
                  className={`btn-ghost px-2.5 py-1 text-xs ${
                    isEditing ? "border-ink bg-accent-soft text-ink" : ""
                  }`}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  {isEditing ? "Done" : "Edit"}
                </button>
              </div>
            </div>

            {!isCollapsed && (
              <div className="divide-y divide-line/60 px-4 py-2">
                {scene.lines.map((line) =>
                  isEditing ? (
                    <div key={line.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
                      <div className="flex gap-2 sm:w-56 sm:shrink-0 sm:flex-col">
                        <input
                          type="text"
                          value={line.speaker}
                          onChange={(e) => updateLine(scene.id, line.id, { speaker: e.target.value })}
                          dir="auto"
                          placeholder="Speaker"
                          className="field text-xs font-semibold"
                        />
                        <input
                          type="text"
                          value={line.stageNote || ""}
                          onChange={(e) =>
                            updateLine(scene.id, line.id, { stageNote: e.target.value })
                          }
                          dir="auto"
                          placeholder="Stage note (optional)"
                          className="field text-xs"
                        />
                      </div>
                      <textarea
                        value={line.text}
                        onChange={(e) => updateLine(scene.id, line.id, { text: e.target.value })}
                        dir="auto"
                        rows={2}
                        className="field flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => deleteLine(scene.id, line.id)}
                        className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-critical"
                        title="Delete line"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div key={line.id} dir="auto" className="py-2.5 text-[15px] leading-relaxed">
                      {line.speaker && line.speaker !== "Caption" && (
                        <span className="font-semibold text-ink">{line.speaker}</span>
                      )}
                      {line.stageNote && (
                        <span className="mx-1.5 text-xs italic text-muted">
                          ({line.stageNote})
                        </span>
                      )}
                      {line.speaker && line.speaker !== "Caption" && <span>: </span>}
                      <span className="text-ink/90">{line.text}</span>
                    </div>
                  )
                )}

                {isEditing && (
                  <div className="pt-3 pb-1">
                    <button
                      type="button"
                      onClick={() => addLine(scene.id)}
                      className="btn-ghost px-3 py-1.5 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Line
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
