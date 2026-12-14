# Transcript Studio

A local web application to extract transcripts from YouTube videos or uploaded audio/video files, convert Urdu/Hindi transcripts into Hinglish (Roman script), discard or edit individual scenes (`Manzar`), and generate Characters & Summaries grounded strictly in the kept scenes.

## Features

1. **YouTube Captions First, Gemini Audio Fallback**
   - Checks YouTube caption tracks first (fast, no AI quota needed when captions exist).
   - If captions are missing, downloads the audio track via `python -m yt_dlp` and transcribes it using the **Gemini API** (so it works smoothly on Windows even when local Whisper DLLs are blocked by Application Control).
   - Also supports direct audio/video file upload (`.m4a`, `.mp3`, `.wav`, `.mp4`, `.webm`, `.ogg`).
2. **Scene Selection (Keep / Discard)**
   - Edit lines or toggle scenes on/off before converting or summarizing.
3. **Hinglish Conversion**
   - Converts Urdu/Hindi/Arabic dialogue into readable Roman Hinglish while preserving speaker labels and scene headers.
4. **Characters & Summary**
   - Extracts characters and a scene-by-scene summary strictly from the **selected/kept scenes only**.

## Prerequisites

- **Node.js 20+**
- **Python 3** with `yt-dlp` installed (`python -m pip install --user yt-dlp`)
- **Google AI Studio Gemini API key** (can be set in `server/.env` or entered directly in the web UI Settings)

## Running Locally

```powershell
# Terminal 1: Start backend API (http://localhost:5000)
cd server
npm run dev

# Terminal 2: Start frontend UI (http://localhost:5173)
cd client
npm run dev
```

Open `http://localhost:5173` in your browser.

## Environment Variables (`server/.env`)

```env
PORT=5000
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.8-flash
PYTHON_BIN=python
CLIENT_URL=http://localhost:5173
```

## Tests & Typecheck

```powershell
npm test
npm run typecheck
```
