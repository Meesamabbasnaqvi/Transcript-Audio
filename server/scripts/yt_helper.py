"""Helper CLI for inspecting YouTube captions and downloading audio via yt_dlp."""

from __future__ import annotations

import base64
from contextlib import redirect_stdout
import json
import os
from pathlib import Path
import sys
import tempfile
from typing import Any
from urllib.parse import urlparse

import yt_dlp


class _QuietLogger:
    def __init__(self) -> None:
        self.warnings: list[str] = []

    def debug(self, msg: str) -> None:
        pass

    def info(self, msg: str) -> None:
        pass

    def warning(self, msg: str) -> None:
        self.warnings.append(msg)

    def error(self, msg: str) -> None:
        sys.stderr.write(f"{msg}\n")


PREFERRED_LANGS = ("ur", "hi", "en", "ar")
PREFERRED_EXTS = ("json3", "vtt", "srv3", "ttml")
CLIENT_STRATEGIES: tuple[list[str] | None, ...] = (
    None,
    ["tv", "mweb", "android_vr"],
    ["android_vr", "ios", "web"],
)


def _resolve_cookiefile() -> tuple[str | None, str | None]:
    """Return (cookiefile_path, temp_path_to_cleanup) from env if configured."""
    file_env = os.environ.get("YOUTUBE_COOKIES_FILE", "").strip()
    if file_env and Path(file_env).exists():
        return file_env, None

    raw_cookies = os.environ.get("YOUTUBE_COOKIES", "").strip()
    b64_cookies = os.environ.get("YOUTUBE_COOKIES_BASE64", "").strip()
    if not raw_cookies and b64_cookies:
        raw_cookies = base64.b64decode(b64_cookies).decode("utf-8")

    if not raw_cookies:
        return None, None

    fd, tmp_path = tempfile.mkstemp(prefix="yt-cookies-", suffix=".txt")
    with os.fdopen(fd, "w", encoding="utf-8") as handle:
        handle.write(raw_cookies)
    return tmp_path, tmp_path


def _base_ydl_opts(
    logger: _QuietLogger,
    cookiefile: str | None,
    player_clients: list[str] | None,
) -> dict[str, Any]:
    opts: dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "logger": logger,
        "noplaylist": True,
        "js_runtimes": {"node": {}, "deno": {}},
        "remote_components": {"ejs:github"},
    }
    if cookiefile:
        opts["cookiefile"] = cookiefile
    if player_clients:
        opts["extractor_args"] = {"youtube": {"player_client": player_clients}}
    return opts


def _extract_with_fallbacks(
    url: str,
    build_opts: Any,
    download: bool,
) -> tuple[yt_dlp.YoutubeDL, dict[str, Any]]:
    cookiefile, tmp_cookie = _resolve_cookiefile()
    last_exc: Exception | None = None
    last_warnings: list[str] = []

    try:
        for clients in CLIENT_STRATEGIES:
            logger = _QuietLogger()
            opts = _base_ydl_opts(logger, cookiefile, clients)
            opts.update(build_opts)
            try:
                ydl = yt_dlp.YoutubeDL(opts)
                info = ydl.extract_info(url, download=download)
                return ydl, info
            except Exception as exc:  # noqa: BLE001
                last_exc = exc
                last_warnings = logger.warnings
                continue

        detail = str(last_exc) if last_exc else "YouTube extraction failed"
        relevant_warnings = [w for w in last_warnings if "ffmpeg not found" not in w.lower()]
        if relevant_warnings:
            detail = f"{detail} ({relevant_warnings[-1]})"
        raise RuntimeError(detail)
    finally:
        if tmp_cookie and Path(tmp_cookie).exists():
            try:
                Path(tmp_cookie).unlink()
            except OSError:
                pass


def _pick_track(
    tracks_by_lang: dict[str, list[dict[str, Any]]], video_lang: str | None
) -> tuple[str, dict[str, Any]] | None:
    if not tracks_by_lang:
        return None

    lang_order: list[str] = []
    if video_lang:
        lang_order.append(video_lang)
    for lang in PREFERRED_LANGS:
        if lang not in lang_order:
            lang_order.append(lang)
    for lang in tracks_by_lang:
        if lang not in lang_order:
            lang_order.append(lang)

    for lang in lang_order:
        formats = tracks_by_lang.get(lang)
        if not formats:
            continue
        by_ext = {fmt.get("ext"): fmt for fmt in formats if fmt.get("url")}
        for ext in PREFERRED_EXTS:
            if ext in by_ext:
                return lang, by_ext[ext]
        first_valid = next((fmt for fmt in formats if fmt.get("url")), None)
        if first_valid:
            return lang, first_valid

    return None


def inspect_video(url: str) -> dict[str, Any]:
    ydl, info = _extract_with_fallbacks(url, {"skip_download": True}, download=False)
    with ydl:
        video_id = info.get("id", "")
        title = info.get("title") or f"YouTube Video {video_id}"
        duration = int(info.get("duration") or 0)
        video_lang = info.get("language")

        manual = info.get("subtitles") or {}
        auto = info.get("automatic_captions") or {}

        chosen = _pick_track(manual, video_lang)
        is_auto = False
        if not chosen:
            chosen = _pick_track(auto, video_lang)
            is_auto = chosen is not None

        if chosen:
            lang, fmt = chosen
            caption_url = fmt["url"]
            parsed_caption = urlparse(caption_url)
            if parsed_caption.scheme != "https" or not parsed_caption.netloc.endswith(
                ("youtube.com", "googlevideo.com")
            ):
                raise ValueError("Unexpected caption URL origin")
            ext = fmt.get("ext", "vtt")
            raw_caption = ydl.urlopen(caption_url).read().decode("utf-8", errors="replace")
            return {
                "hasCaptions": True,
                "isAutoGenerated": is_auto,
                "captionLanguage": lang,
                "captionFormat": ext,
                "captionPayload": raw_caption,
                "videoId": video_id,
                "title": title,
                "durationSeconds": duration,
            }

        return {
            "hasCaptions": False,
            "isAutoGenerated": False,
            "captionLanguage": None,
            "captionFormat": None,
            "captionPayload": None,
            "videoId": video_id,
            "title": title,
            "durationSeconds": duration,
        }


def download_audio(url: str, out_dir: str) -> dict[str, Any]:
    target_dir = Path(out_dir)
    target_dir.mkdir(parents=True, exist_ok=True)
    out_tmpl = str(target_dir / "audio.%(ext)s")

    ydl, info = _extract_with_fallbacks(
        url,
        {
            "format": "bestaudio[ext=m4a]/bestaudio/best",
            "outtmpl": out_tmpl,
        },
        download=True,
    )
    with ydl:
        prepared = ydl.prepare_filename(info)

    audio_path = Path(prepared)
    if not audio_path.exists():
        matches = list(target_dir.glob("audio.*"))
        if not matches:
            raise FileNotFoundError("yt-dlp completed but no audio file was created")
        audio_path = matches[0]

    ext = audio_path.suffix.lower().lstrip(".")
    mime_map = {
        "m4a": "audio/mp4",
        "mp4": "audio/mp4",
        "mp3": "audio/mpeg",
        "webm": "audio/webm",
        "ogg": "audio/ogg",
        "opus": "audio/opus",
        "wav": "audio/wav",
    }

    return {
        "path": str(audio_path),
        "mimeType": mime_map.get(ext, "audio/mp4"),
        "videoId": info.get("id", ""),
        "title": info.get("title") or "YouTube Audio",
        "durationSeconds": int(info.get("duration") or 0),
    }


def main() -> int:
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Usage: yt_helper.py <inspect|download> <url> [out_dir]"}))
        return 1

    action = sys.argv[1]
    url = sys.argv[2]

    try:
        with redirect_stdout(sys.stderr):
            if action == "inspect":
                result = inspect_video(url)
            elif action == "download":
                if len(sys.argv) < 4:
                    raise ValueError("Missing out_dir for download action")
                result = download_audio(url, sys.argv[3])
            else:
                raise ValueError(f"Unknown action: {action}")

        sys.stdout.buffer.write(json.dumps(result, ensure_ascii=False).encode("utf-8"))
        return 0
    except Exception as exc:  # noqa: BLE001
        sys.stderr.buffer.write(json.dumps({"error": str(exc)}, ensure_ascii=False).encode("utf-8"))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
