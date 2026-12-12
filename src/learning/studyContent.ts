import type { List, Word } from "../types";
import { wordPattern } from "./data";
import type { BilingualLine, LearningData, Question, RootEntry, Scenario } from "./types";
import { toeicSample } from "./toeicSample";
import rootLessons from "./rootLessons.json";

const lessons: Record<string, string> = rootLessons;
const partOfSpeechNames: Record<string, string> = {
  "n.": "名词",
  "v.": "动词",
  "adj.": "形容词",
  "adv.": "副词",
  "prep.": "介词",
};
const clean = (value: string) => value.replace(/\s+/g, " ").trim();
const current = (word: Word) => clean(word.meaning);
const ipa = (value: string) => value.replace(/^[/[]|[/\]]$/g, "").trim();
const usable = (value: string) => !!clean(value).replace(/[—–-]/g, "");

interface Formation { parts: RootEntry["parts"]; mnemonic: string; }
const suffix = (base: string, ending: string, meaning: string, mnemonic: string): Formation => ({
  parts: [{ text: base, kind: "root", meaning: "基础词形" }, { text: ending, kind: "suffix", meaning }],
  mnemonic,
});
const formations: Record<string, Formation> = {
  simultaneously: suffix("simultaneous", "-ly", "构成副词", "simultaneous 是‘同时发生的’，加 -ly 表示‘同时地’。"),
  monetary: { parts: [{text:"monet-",kind:"root",meaning:"与金钱有关"},{text:"-ary",kind:"suffix",meaning:"形容词构词成分"}], mnemonic: "把 monetary 和 money 放在一起记：monetary policy 是货币政策。"},
  counterfeiting: suffix("counterfeit", "-ing", "动名词或现在分词", "先记 counterfeit 是仿造；counterfeiting 说的是仿造这一行为。"),
  unusable: { parts: [{text:"un-",kind:"prefix",meaning:"不"},{text:"use",kind:"root",meaning:"使用"},{text:"-able",kind:"suffix",meaning:"可以……的"}], mnemonic:"先记 usable（可用），前面加 un- 就是不可用。"},
  autonomous: { parts: [{text:"auto-",kind:"prefix",meaning:"自己"},{text:"-nom-",kind:"root",meaning:"规则、治理"},{text:"-ous",kind:"suffix",meaning:"形容词构词成分"}], mnemonic:"自己制定规则，联想到自主或自治；名词是 autonomy。"},
  recoverable: suffix("recover", "-able", "可以……的", "recover 是找回、恢复；recoverable 指可找回或可恢复。"),
  applicant: suffix("apply", "-ant", "做某事的人", "apply 是申请，applicant 是提出申请的人。构词时 y 变成 i。"),
  agreement: suffix("agree", "-ment", "行为或结果", "agree 是同意；agreement 是达成的协议或一致意见。"),
  measurable: suffix("measure", "-able", "可以……的", "measure 是测量，measurable 是可测量的。"),
  reconsider: {parts:[{text:"re-",kind:"prefix",meaning:"再次"},{text:"consider",kind:"root",meaning:"考虑"}], mnemonic:"已经考虑过，再考虑一次就是 reconsider。"},
  misinterpret: {parts:[{text:"mis-",kind:"prefix",meaning:"错误地"},{text:"interpret",kind:"root",meaning:"理解、解释"}], mnemonic:"理解错了就是 misinterpret。"},
  inappropriate: {parts:[{text:"in-",kind:"prefix",meaning:"不"},{text:"appropriate",kind:"root",meaning:"合适的"}], mnemonic:"合适是 appropriate，不合适是 inappropriate。"},
  unreliable: {parts:[{text:"un-",kind:"prefix",meaning:"不"},{text:"reliable",kind:"root",meaning:"可靠的"}], mnemonic:"rely on 是依靠，reliable 是可靠，加 un- 就是不可靠。"},
  indecisive: {parts:[{text:"in-",kind:"prefix",meaning:"不"},{text:"decisive",kind:"root",meaning:"果断的"}], mnemonic:"想象做不了决定的人：indecisive。"},
  presumably: suffix("presumable", "-ly", "构成副词", "联想 presume（推测），presumably 表示‘据推测’。"),
  preoccupy: {parts:[{text:"pre-",kind:"prefix",meaning:"在先"},{text:"occupy",kind:"root",meaning:"占据"}], mnemonic:"想象一件事先占据了脑子，注意力总在这件事上。"},
  nonrefundable: {parts:[{text:"non-",kind:"prefix",meaning:"不"},{text:"refund",kind:"root",meaning:"退款"},{text:"-able",kind:"suffix",meaning:"可……的"}], mnemonic:"订票时看到 nonrefundable，就是不能退钱。"},
  replenish: {parts:[{text:"re-",kind:"prefix",meaning:"重新"},{text:"plen-",kind:"root",meaning:"满"}], mnemonic:"把用掉的东西补回来，让库存重新变满。"},
  destabilize: {parts:[{text:"de-",kind:"prefix",meaning:"去掉、使离开"},{text:"stable",kind:"root",meaning:"稳定的"},{text:"-ize",kind:"suffix",meaning:"使变成"}], mnemonic:"让原来稳定的东西失去稳定。"},
  confidence: suffix("confident", "-ence", "表示状态的名词形式", "confident 是有信心的；confidence 是信心。把两者作为词族记忆。"),
  readership: suffix("reader", "-ship", "表示群体或状态", "读者是 reader，readership 是一份报刊或网站的读者群。"),
  noteworthy: {parts:[{text:"note",kind:"root",meaning:"注意"},{text:"worthy",kind:"root",meaning:"值得的"}], mnemonic:"值得留意的就是 noteworthy。"},
};

function formation(word: Word) {
  if (Object.hasOwn(formations, word.word.toLowerCase()))
    return formations[word.word.toLowerCase()];
}
function rootMemo(word: Word) {
  const lesson = lessons[word.word.toLowerCase()];
  const collocation = usable(word.collocation.en) && usable(word.collocation.zh)
    ? `本条搭配 ${clean(word.collocation.en)}，表示${clean(word.collocation.zh)}。`
    : "";
  return [lesson ?? formation(word)?.mnemonic, collocation].filter(Boolean).join(" ");
}
type EditableMode = "listening" | "roots" | "dialogue" | "scenarios";
function promptPair(word: Word) {
  return {
    q: `Could you give an example of “${word.word}”?`,
    zh: `能举个体现“${current(word)}”的例子吗？`,
  };
}
export function builtInScript(list: List, mode: EditableMode) {
  if (mode === "scenarios") return null;
  return list.items.map((w) => {
    const word = clean(w.word), us = ipa(w.ipa.us), uk = ipa(w.ipa.uk);
    const example = [clean(w.example.zh), clean(w.example.en)];
    if (mode === "listening") return [
      `Speaker 1: /${uk}/ ,/${us}/`,
      `Speaker 1: "${word}","${word}","${word}"`,
      `Speaker 2: ${w.partOfSpeech} ${current(w)}`,
      "Speaker 2: " + example[0], "Speaker 1: " + example[1],
    ].join("\n");
    if (mode === "roots") return [
      `Speaker 1: /${us}/`, `Speaker 1: "${word}"`,
      `Speaker 2: ${partOfSpeechNames[w.partOfSpeech] ?? w.partOfSpeech}，${current(w)}。 ${rootMemo(w)}`,
    ].join("\n");
    const pair = promptPair(w);
    return [
      `Speaker 1: [${us}]`, `Speaker 1: ${word}`,
      `Speaker 2: ${current(w)}`, `Speaker 2: ${clean(w.collocation.zh)}`,
      `Speaker 1: ${clean(w.collocation.en)}`, `Speaker 2: ${pair.zh} / ${example[0]}`,
      `Speaker 1: ${pair.q}`, "Speaker 1: " + example[1],
    ].join("\n");
  }).join("\n\n");
}
function line(word: Word, prefix: string, speaker: "1" | "2", en: string, zh: string): BilingualLine {
  return { id: prefix + "-" + word.id, speaker, en, zh, wordIds: [word.id] };
}

const settings = [
  ["职场与商务", /company|manager|office|business|employee|board|sales|committee|report|client|customer|contract|market|project|staff|supplier|bank|workplace|meeting/i],
  ["出行与公共场所", /hotel|airport|train|tour|flight|trip|city|journey|travel|station|passenger|bus|museum|park/i],
  ["健康与日常服务", /doctor|hospital|patient|medical|therapy|clinic|treatment|health|operation|diet/i],
  ["技术与研究", /system|research|software|digital|network|data|study|scientist|engineer|experiment|technology/i],
  ["新闻与公共事务", /government|court|politic|law|police|president|official|military|council|election|investigat/i],
  ["校园、文化与社交", /student|school|university|film|teacher|festival|artist|classroom|book|friend|party|performance/i],
] as const;

function makeScenes(list: List): Scenario[] {
  const grouped = new Map<string, Word[]>();
  for (const word of list.items) {
    const name = settings.find(([, regex]) => regex.test(word.example.en))?.[0] ?? "日常表达与阅读";
    grouped.set(name, [...(grouped.get(name) ?? []), word]);
  }
  return [...grouped].map(([title, words], i) => {
    const first = words.find(w => wordPattern(w.word).test(w.example.en)) ?? words[0];
    const unique = [...new Map(list.items.filter(w => current(w) !== current(first)).map(w => [current(w),w])).values()];
    const others = unique.slice(i, i + 3).map(current);
    const opts = [...others, current(first)];
    return {
      id: list.id + "-context-" + i, title, kind: "按语境归类的词库原例句（各句独立）", image: first.images[0]?.src ?? "",
      lines: words.map((w, n) => line(w, "scene", n % 2 ? "2" : "1", w.example.en, w.example.zh)),
      notes: words.map(w => ({wordId:w.id, text: `${w.partOfSpeech} ${current(w)} · ${w.collocation.en}（${w.collocation.zh}）` })),
      questions: opts.length === 4 ? [{ prompt: `第一条例句中，“${first.word}”接近下面哪一个意思？`, options: opts,
        answer: opts.length - 1, explanation: first.example.zh, wordIds: [first.id] }] : [],
    };
  });
}

const alternatives = ["promptly", "regarding", "whereas", "guideline", "reliable", "amend", "indicate"];
function makeCloze(word: Word, index: number): Question {
  const example = clean(word.example.en);
  const match = wordPattern(word.word).exec(example);
  const correct = match?.[0] ?? word.word;
  const base = [...alternatives.slice(index % 4), ...alternatives].filter(v => v.toLowerCase() !== correct.toLowerCase());
  const options = [correct, ...new Set(base)].slice(0, 4);
  const shift = index % 4;
  const arranged = [...options.slice(shift), ...options.slice(0, shift)];
  return {
    id: word.id + "-p5", part: 5,
    prompt: match ? example.slice(0, match.index) + "____" + example.slice(match.index + correct.length)
      : `Which word matches this meaning? ${current(word)}`,
    options: arranged, answer: arranged.indexOf(correct), translation: word.example.zh,
    explanation: `${correct} → ${word.word}（${current(word)}）；${match ? "填回原例句中的词。" : "此题按释义选词。"}`,
    passage: "", transcript: [], wordIds:[word.id], testedWordIds:[word.id],
    difficulty: "B1", application: "根据词库原句与释义自动生成的词汇填空或释义练习。", reviewed: false,
  };
}
export function learningFromList(list: List): LearningData {
  const roots = list.items.map((word): RootEntry => {
    const known = formation(word);
    return {
      wordId: word.id, reviewed: Object.hasOwn(rootLessons, word.word.toLowerCase()) || !!known,
      parts: known?.parts ?? [{text:word.word,kind:"whole",meaning:current(word)}],
      etymology:"", mnemonic:rootMemo(word), relatives:[], synonyms:[], antonyms:[], sources:[],
    };
  });
  return {
    schemaVersion:1, listId:list.id, reviewed:false, roots,
    dialogues: list.items.map((word) => {
      const pair = promptPair(word);
      return {id:"dialogue-"+word.id,title:word.word,setting:"词库例句问答",
        characters:[{speaker:"1",name:"Learner",role:"提问"},{speaker:"2",name:"Partner",role:"举例"}],
        lines:[line(word,"q","1",pair.q,pair.zh),line(word,"a","2",word.example.en,word.example.zh)]};
    }),
    scenarios:makeScenes(list),
    toeic:[...(list.id === "list01" ? toeicSample : []), ...list.items.map(makeCloze)],
    notes:[
      "默认学习材料来自当前 TOEIC List 的音标、词义、搭配与双语例句，不混入 CET-4 词库。",
      "有明确依据时讲构词，其余用词库搭配或整词联想。例句问答保留原句长度。",
      "多场景按各词条例句的语境组织；可在七场景脚本页粘贴每词七段的扩展内容。",
      "各 List 均有 Part 5 风格词汇练习；List 01 另含 Parts 1–7 入门样题。并非官方真题。"
    ],
  };
}
