import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { GeminiSettings } from "../types";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: GeminiSettings;
  onChange: (next: GeminiSettings) => void;
  hasServerKey: boolean;
  focusKeyOnOpen?: boolean;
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
  focusKeyOnOpen = false,
}: SettingsModalProps) {
  const keyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && focusKeyOnOpen) {
      keyInputRef.current?.focus();
    }
  }, [open, focusKeyOnOpen]);

  if (!open) return null;

  const isKnownOption = MODEL_OPTIONS.includes(settings.model);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 p-4">
      <div className="card w-full max-w-lg p-6">
        <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
          <h2 className="font-serif text-base font-semibold text-ink">
            Gemini &amp; Transcription Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted hover:bg-canvas hover:text-ink"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="rounded-md border border-line bg-canvas p-3 text-xs leading-relaxed text-muted">
            {hasServerKey
              ? "Server has a shared Gemini key configured. You can leave the field below blank or paste your own key to avoid shared rate limits."
              : "No shared Gemini key is active on this server. Paste your free Google AI Studio key below (stored only in your browser) to unlock full access without delay."}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="label">Gemini API Key</label>
              <div className="flex items-center gap-3">
                {settings.apiKey && (
                  <button
                    type="button"
                    onClick={() => onChange({ ...settings, apiKey: "" })}
                    className="text-xs text-muted underline underline-offset-2 hover:text-ink"
                  >
                    Clear key
                  </button>
                )}
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-ink underline underline-offset-2 hover:text-muted"
                >
                  Get free key
                </a>
              </div>
            </div>
            <input
              ref={keyInputRef}
              type="password"
              value={settings.apiKey}
              onChange={(e) => onChange({ ...settings, apiKey: e.target.value })}
              autoComplete="off"
              spellCheck={false}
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
                placeholder="Enter Gemini model ID (e.g. gemini-2.5-flash)"
                className="field mt-2"
              />
            )}
            <p className="mt-1 text-xs text-muted">
              Recommended: <code>gemini-2.5-flash</code> or <code>gemini-3.8-flash</code>.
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
