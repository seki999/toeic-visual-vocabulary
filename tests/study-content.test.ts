import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { builtInScript, learningFromList } from "../src/learning/studyContent";
import { parseListening } from "../src/learning/listeningFormat";
import { parseRoots } from "../src/learning/rootsFormat";
import { parseDialogue } from "../src/learning/dialogueFormat";
import { parseScenarios } from "../src/learning/scenarioFormat";
import { playbackDefaults } from "../src/learning/types";
import type { List } from "../src/types";

const paths = readdirSync("public/data").filter(f => /^list\d+\.json$/.test(f)).sort();
const lists: List[] = paths.map(f => JSON.parse(readFileSync("public/data/" + f, "utf8")));

describe("TOEIC six-mode content", () => {
  it("fills every list using the original vocabulary and keeps distinct sense IDs", () => {
    expect(lists.length).toBeGreaterThanOrEqual(20);
    for (const list of lists) {
      const expected = list.items.map(w => w.id);
      const content = learningFromList(list);
      expect(content.roots.map(w => w.wordId), list.id).toEqual(expected);
      expect(content.dialogues.map(d => d.lines[1].wordIds[0]), list.id).toEqual(expected);
      expect(content.scenarios.flatMap(s => s.lines.map(l => l.wordIds[0])).sort(), list.id).toEqual([...expected].sort());
      expect(content.toeic.filter(q => q.part === 5).map(q => q.testedWordIds[0]), list.id).toEqual(expected);
      for (const q of content.toeic) {
        expect(q.answer, q.id).toBeGreaterThanOrEqual(0);
        expect(q.answer, q.id).toBeLessThan(q.options.length);
        expect(new Set(q.options).size, q.id).toBe(q.options.length);
        expect(q.testedWordIds.every(id => expected.includes(id)), q.id).toBe(true);
      }
      const listening = parseListening(builtInScript(list, "listening")!, playbackDefaults);
      const roots = parseRoots(builtInScript(list, "roots")!, playbackDefaults);
      const dialogue = parseDialogue(builtInScript(list, "dialogue")!, playbackDefaults);
      for (const output of [listening, roots, dialogue]) {
        expect(output.groups, list.id).toBe(expected.length);
        expect(output.unmatched, list.id).toBe(0);
        expect(output.items.filter(x => x.contentType.startsWith("ipa")).every(x => x.speechText === ""), list.id).toBe(true);
      }
    }
    expect(new Set(learningFromList(lists[0]).toeic.map(q => q.part))).toEqual(new Set([1,2,3,4,5,6,7]));
  });
  it("supports the CET-4 seven-scene speaker format for custom TOEIC scripts", () => {
    const script = ['Speaker 1: "abstain"', "Speaker 2: 动词，弃权。", ...Array.from({length: 7}, (_, i) =>
      [`Speaker 2: 场景${i + 1}：${i === 6 ? "TOEIC" : "会议"}`, "Speaker 1: I plan to abstain from voting.",
       "Speaker 2: 我打算弃权。", "Speaker 1: I plan to abstain from voting."].join("\n"))].join("\n");
    const output = parseScenarios(script, playbackDefaults);
    expect(output.groups).toBe(1);
    expect(output.words[0].scenes).toHaveLength(7);
    expect(output.missingToeic).toBe(0);
    expect(output.mismatches).toBe(0);
  });
});
