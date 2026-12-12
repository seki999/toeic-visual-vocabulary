import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueuePlayer, filterSpeech, prepareQueue } from "../src/learning/tts";
import {
  playbackDefaults,
  type AudioItem,
  type Question,
} from "../src/learning/types";
import { compareTranscript } from "../src/learning/assessment";
import { reviewResult, parseLearningBackup } from "../src/learning/progress";
import { parsePlaybackSettings } from "../src/learning/backup";
import { scoreExam, selectExamQuestions } from "../src/learning/Toeic";
import { SpeechPlayer } from "../src/speech";
import { defaults } from "../src/store";
import { learningFromList } from "../src/learning/studyContent";
import vocabulary from "../public/data/list01.json";
import type { List, Word } from "../src/types";
const pilot = learningFromList(vocabulary as List);

const item = (id: string, wordId = "v000301"): AudioItem => ({
  id,
  wordId,
  speaker: "1",
  language: "en-US",
  contentType: "word",
  displayText: "sheer /ʃɪə/",
  speechText: "sheer",
  repeatCount: 1,
  pauseAfterMs: 100,
});
function mock() {
  const spoken: SpeechSynthesisUtterance[] = [];
  const synth = {
    cancel: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    paused: false,
    getVoices: () => [],
    speak: (u: SpeechSynthesisUtterance) => spoken.push(u),
  };
  const changed = vi.fn(),
    focus = vi.fn(),
    practice = vi.fn();
  const player = new QueuePlayer(
    synth as unknown as SpeechSynthesis,
    changed,
    focus,
    practice,
    () => ({}) as SpeechSynthesisUtterance,
  );
  return { player, synth, spoken, changed, focus, practice };
}
function end(utterance: SpeechSynthesisUtterance) {
  utterance.onend?.({} as SpeechSynthesisEvent);
}
describe("structured speech queue", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("preserves a partially elapsed repetition delay across pause/resume", () => {
    const m = mock();
    m.player.play(
      [{ ...item("a"), repeatCount: 2 }, item("b", "v000302")],
      0,
      structuredClone(playbackDefaults),
    );
    end(m.spoken[0]);
    vi.advanceTimersByTime(40);
    m.player.pause();
    vi.advanceTimersByTime(500);
    expect(m.spoken).toHaveLength(1);
    m.player.resume();
    vi.advanceTimersByTime(59);
    expect(m.spoken).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(m.spoken).toHaveLength(2);
    end(m.spoken[1]);
    vi.advanceTimersByTime(100);
    expect(m.focus.mock.calls.map((call) => call[0].id)).toEqual(["a", "b"]);
    end(m.spoken[2]);
    vi.advanceTimersByTime(100);
    expect(m.player.state).toBe("completed");
  });
  it("invalidates cancelled callbacks and pending timers", () => {
    const m = mock();
    m.player.play([item("a"), item("b")], 0, structuredClone(playbackDefaults));
    const stale = m.spoken[0].onend!;
    m.player.stop();
    expect(m.spoken[0].onend).toBeNull();
    m.player.play([item("new")], 0, structuredClone(playbackDefaults));
    stale.call(m.spoken[0], {} as SpeechSynthesisEvent);
    vi.runAllTimers();
    expect(m.spoken).toHaveLength(2);
    expect(m.player.state).toBe("playing");
    m.player.stop();
  });
  it("loops a complete word group instead of just the final field", () => {
    const m = mock();
    m.player.play(
      [
        item("word"),
        { ...item("meaning"), language: "zh-CN" },
        item("next", "v000302"),
      ],
      0,
      { ...structuredClone(playbackDefaults), loop: "word" },
    );
    end(m.spoken[0]);
    vi.advanceTimersByTime(100);
    end(m.spoken[1]);
    vi.advanceTimersByTime(100);
    expect(m.focus.mock.calls.map((call) => call[0].id)).toEqual([
      "word",
      "meaning",
      "word",
    ]);
    m.player.stop();
  });
  it("loops a sentence without a wordId and pauses on a role-play turn", () => {
    const m = mock();
    m.player.play([{ ...item("line"), wordId: undefined }], 0, {
      ...structuredClone(playbackDefaults),
      loop: "word",
    });
    end(m.spoken[0]);
    vi.advanceTimersByTime(100);
    expect(m.spoken).toHaveLength(2);
    m.player.play(
      [{ ...item("my-turn"), practice: true }, item("other")],
      0,
      structuredClone(playbackDefaults),
    );
    expect(m.player.state).toBe("paused");
    expect(m.practice).toHaveBeenCalledWith(
      expect.objectContaining({ id: "my-turn" }),
      0,
    );
    expect(m.spoken).toHaveLength(2);
    m.player.play([item("other")], 0, structuredClone(playbackDefaults));
    expect(m.spoken).toHaveLength(3);
    m.player.stop();
  });
  it("excludes the legacy reader from simultaneous speech", () => {
    const m = mock();
    const legacy = new SpeechPlayer(
      m.synth as unknown as SpeechSynthesis,
      vi.fn(),
      vi.fn(),
      vi.fn(),
      () => ({}) as SpeechSynthesisUtterance,
    );
    legacy.play(vocabulary.items as Word[], 0, defaults);
    expect(legacy.status).toBe("playing");
    m.player.play([item("new-page")], 0, structuredClone(playbackDefaults));
    expect(legacy.status).toBe("stopped");
    m.player.stop();
  });
  it("reports browser errors and completes an empty queue", () => {
    const m = mock();
    m.player.play([item("a")], 0, structuredClone(playbackDefaults));
    m.spoken[0].onerror?.({ error: "network" } as SpeechSynthesisErrorEvent);
    expect(m.player.state).toBe("error");
    expect(m.changed).toHaveBeenLastCalledWith(
      "error",
      0,
      expect.stringContaining("network"),
    );
    m.player.play([], 0, structuredClone(playbackDefaults));
    expect(m.player.state).toBe("completed");
  });
});
describe("speech-only filters", () => {
  it("filters IPA, bracketed remarks, literal exclusions and symbols", () => {
    const filters = { ...playbackDefaults.filters, exclude: "skip.me" };
    expect(
      filterSpeech("sheer UK /ʃɪə/ (note) [extra] ★ skip.me", filters),
    ).toBe("sheer");
    expect(filterSpeech("/home/api/file", { ...filters, symbols: false })).toBe(
      "/home/api/file",
    );
    expect(filterSpeech("/fɑːm/", filters, "ipaUK")).toBe("");
  });
  it("keeps display text and source queue unchanged", () => {
    const queue = [
      { ...item("a"), speechText: "sheer (note)" },
      { ...item("b"), language: "zh-CN" as const },
      { ...item("pos"), contentType: "partOfSpeech" },
    ];
    const before = structuredClone(queue);
    const result = prepareQueue(queue, {
      ...structuredClone(playbackDefaults),
      chinese: false,
    });
    expect(result).toHaveLength(1);
    expect(result[0].speechText).toBe("sheer");
    expect(result[0].displayText).toBe(before[0].displayText);
    expect(queue).toEqual(before);
  });
});
describe("approximate transcript assessment and review", () => {
  it("scores word sequence and completeness without using recognition confidence", () => {
    const result = compareTranscript("The sheer curtain.", "the curtain");
    expect(result).toMatchObject({
      completeness: 2 / 3,
      matched: 2,
      expected: 3,
    });
    expect(result.similarity).toBeCloseTo(2 / 3);
    expect(compareTranscript("Don't stop!", "don't stop").similarity).toBe(1);
    expect(compareTranscript("sheer", "").similarity).toBe(0);
    expect(compareTranscript("", "").similarity).toBe(0);
  });
  it("schedules increasingly spaced reviews and resets after failure", () => {
    const first = reviewResult(undefined, "speaking", 1, 1000);
    const second = reviewResult(first, "toeic", 1, 2000);
    expect(first.due).toBe(1000 + 86400000);
    expect(second.due).toBe(2000 + 3 * 86400000);
    const failed = reviewResult(second, "speaking", 0.4, 3000);
    expect(failed.due).toBe(3000 + 86400000);
    expect(failed.mastery.toeic).toBe(1);
  });
  it("rejects corrupted progress and unsafe settings without rewriting input", () => {
    const data = {
      schemaVersion: 1,
      words: { v000301: reviewResult(undefined, "listening", 1, 1000) },
      positions: { "list07:listening": 2 },
      practice: [],
      exams: [],
    };
    expect(
      parseLearningBackup(JSON.stringify(data), new Set(["v000301"])),
    ).toEqual(data);
    expect(() =>
      parseLearningBackup(
        JSON.stringify({
          ...data,
          words: { v000301: { ...data.words.v000301, mastery: { roots: 9 } } },
        }),
        new Set(["v000301"]),
      ),
    ).toThrow("掌握度");
    expect(() =>
      parsePlaybackSettings({
        ...structuredClone(playbackDefaults),
        speakers: { "1": { voice: "", rate: 99, volume: 1 } },
      }),
    ).toThrow();
    expect(
      parsePlaybackSettings(structuredClone(playbackDefaults))?.repeat,
    ).toBe(1);
  });
});
describe("practice exams", () => {
  const questions = pilot.toeic as Question[];
  it("counts unanswered questions as wrong and attributes tested wordIds", () => {
    const result = scoreExam(questions, {
      [questions[0].id]: questions[0].answer,
    });
    expect(result.correct).toBe(1);
    expect(result.total).toBe(questions.length);
    expect(result.wrongQuestionIds).not.toContain(questions[0].id);
    expect(result.wrongWordIds).toContain("v000001");
  });
  it("includes selected parts before filling remaining slots and never duplicates", () => {
    const before = questions.map((q) => q.id);
    const selected = selectExamQuestions(questions, 7, false);
    expect(new Set(selected.map((q) => q.part)).size).toBe(7);
    expect(
      new Set(selectExamQuestions(questions, 9, true).map((q) => q.id)).size,
    ).toBe(9);
    expect(questions.map((q) => q.id)).toEqual(before);
  });
});
