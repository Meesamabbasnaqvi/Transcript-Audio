import assert from "node:assert/strict";
import test from "node:test";
import { getSampleTranscript } from "./sampleData.js";
import {
  extractYouTubeVideoId,
  formatScenesAsText,
  parseCaptionPayload,
  splitLinesIntoScenes,
} from "./youtube.js";

test("extractYouTubeVideoId handles standard, short, shorts, and live URLs", () => {
  assert.equal(
    extractYouTubeVideoId("https://www.youtube.com/watch?v=_yetuhCkZso"),
    "_yetuhCkZso"
  );
  assert.equal(extractYouTubeVideoId("https://youtu.be/_yetuhCkZso?t=30"), "_yetuhCkZso");
  assert.equal(extractYouTubeVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractYouTubeVideoId("https://www.youtube.com/live/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractYouTubeVideoId("https://example.com/watch?v=123"), null);
  assert.equal(extractYouTubeVideoId("not-a-url"), null);
});

test("parseCaptionPayload parses json3 and WebVTT captions cleanly", () => {
  const json3 = JSON.stringify({
    events: [
      { segs: [{ utf8: "Hello " }, { utf8: "world" }] },
      { segs: [{ utf8: "Hello world" }] },
      { segs: [{ utf8: "Second line" }] },
    ],
  });
  assert.deepEqual(parseCaptionPayload(json3, "json3"), ["Hello world", "Second line"]);

  const vtt = [
    "WEBVTT",
    "Kind: captions",
    "Language: ur",
    "",
    "00:00:01.000 --> 00:00:03.000",
    "<c>السلام علیکم</c>",
    "",
    "00:00:03.500 --> 00:00:05.000",
    "وعلیکم السلام",
  ].join("\n");
  assert.deepEqual(parseCaptionPayload(vtt, "vtt"), ["السلام علیکم", "وعلیکم السلام"]);
});

test("splitLinesIntoScenes preserves Manzar headings and dialogue speakers", () => {
  const scenes = splitLinesIntoScenes([
    "Manzar 1: Munqiz aur Aba Wahab",
    "Munqiz: Tum kab se aaye hue ho?",
    "Aba Wahab: Jab se tum bhaag rahe the.",
    "Manzar 2: Haris aur Batkha",
    "Batkha: Yeh kaun hai?",
  ]);

  assert.equal(scenes.length, 2);
  assert.equal(scenes[0]?.title, "Manzar 1: Munqiz aur Aba Wahab");
  assert.equal(scenes[0]?.lines.length, 2);
  assert.equal(scenes[0]?.lines[0]?.speaker, "Munqiz");
  assert.equal(scenes[1]?.title, "Manzar 2: Haris aur Batkha");
  assert.equal(scenes[1]?.included, true);
});

test("sample transcript formats cleanly into markdown scenes", () => {
  const sample = getSampleTranscript();
  assert.ok(sample.scenes.length >= 4);
  const formatted = formatScenesAsText(sample.scenes);
  assert.match(formatted, /## منظر 1/);
});
