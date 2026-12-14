import { KeyRound, X } from "lucide-react";
import type { GeminiSettings } from "../types";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: GeminiSettings;
  onChange: (next: GeminiSettings) => void;
  hasServerKey: boolean;
}

const MODEL_OPTIONS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-2.0-flash",
];

export function SettingsModal({
  open,
  onClose,
  settings,
  onChange,
  hasServerKey,
}: SettingsModalProps) {
  if (!open) return null;

  const isKnownOption = MODEL_OPTIONS.includes(settings.model);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]">
      <div className="card w-full max-w-lg p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-accent" />
            <h2 className="text-lg font-semibold">Gemini & Transcription Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-canvas hover:text-ink"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="rounded-lg border border-line bg-canvas p-3 text-xs text-muted">
            {hasServerKey
              ? "Server has GEMINI_API_KEY configured in server/.env. You can leave the key blank below or override it."
              : "No key found in server/.env. Paste your Google AI Studio Gemini API key below (saved in your browser's localStorage) or add it to server/.env."}
          </div>

          <div>
            <label className="label mb-1.5 block">Gemini API Key (optional override)</label>
            <input
              type="password"
              value={settings.apiKey}
              onChange={(e) => onChange({ ...settings, apiKey: e.target.value })}
              placeholder="AIza..."
              className="field"
            />
          </div>

          <div>
            <label className="label mb-1.5 block">Gemini Model</label>
            <select
              value={isKnownOption ? settings.model : "__custom__"}
              onChange={(e) => {
                const val = e.target.value;
                onChange({
                  ...settings,
                  model: val === "__custom__" ? "" : val,
                });
              }}
              className="field"
            >
              {MODEL_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
              <option value="__custom__">Custom model ID...</option>
            </select>
            {!isKnownOption && (
              <input
                type="text"
                value={settings.model}
                onChange={(e) => onChange({ ...settings, model: e.target.value })}
                placeholder="Enter Gemini model ID (e.g. gemini-3.8-flash)"
                className="field mt-2"
              />
            )}
            <p className="mt-1 text-xs text-muted">
              Recommended: <code>gemini-3.8-flash</code> (older 2.x models may only work on existing keys).
            </p>
          </div>

          <div>
            <label className="label mb-1.5 block">Spoken Language Hint (optional)</label>
            <input
              type="text"
              value={settings.languageHint}
              onChange={(e) => onChange({ ...settings, languageHint: e.target.value })}
              placeholder="e.g. Urdu, Hindi, English (leave blank for auto-detect)"
              className="field"
            />
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button type="button" onClick={onClose} className="btn-primary">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
