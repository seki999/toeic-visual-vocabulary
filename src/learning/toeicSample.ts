import type { Question } from "./types";

function sample(part: Question["part"], wordId: string, prompt: string, options: string[], answer: number,
  translation: string, explanation: string, audio: string[] = [], passage = "", image?: string): Question {
  return {
    id: "intro-toeic-part-" + part, part, prompt, options, answer, translation, explanation, passage, image,
    transcript: audio.map((en, i) => ({ id: "intro-" + part + "-line-" + i, speaker: i % 2 ? "2" : "1", en, zh: "", wordIds: [wordId] })),
    wordIds: [wordId], testedWordIds: [wordId], difficulty: "B1", application: "原创 TOEIC 风格入门样题", reviewed: true,
  };
}
export const toeicSample = [
  sample(1, "v000005", "Look at the picture and choose the best description.",
    ["A bag is hanging under a clock.", "A round ornament is hanging from a branch.", "A cup is sitting on the table.", "The lights have been turned off."], 1,
    "看图并选择最符合画面的描述。", "图中是挂在树枝上的球形装饰品。ornament 是装饰品。", [], "", "data/learning/ornament.svg"),
  sample(2, "v000012", "When will the film premiere?",
    ["In a larger auditorium.", "I bought two tickets.", "On Friday evening."], 2,
    "这部影片什么时候首映？", "When 问的是时间，Friday evening 回答了这个问题。"),
  sample(3, "v000002", "Why will the speaker abstain from voting?",
    ["She will be out of town.", "A relative works for a bidder.", "She did not receive the ballot.", "The vote has been canceled."], 1,
    "说话者为什么会弃权？", "她姐姐为一家投标公司工作，所以她选择回避投票。",
    ["Maya, will you be voting on the catering contract?", "No, I'll abstain. My sister works for one of the bidders."]),
  sample(4, "v000009", "What should employees do if they suspect goods are counterfeit?",
    ["Return them to the shelf.", "Close the checkout desk.", "Set them aside and inform a manager.", "Call each customer directly."], 2,
    "员工怀疑商品是假货时应该怎么做？", "通知要求先将货品单独放置，再告知当班主管。",
    ["Attention, store employees. Please set aside any suspected counterfeit items and inform the duty manager. Do not return the items to the shelf."]),
  sample(6, "v000008", "Choose the best word to complete the email.",
    ["Rarely", "Previously", "Separately", "Simultaneously"], 3,
    "选择最适合填入邮件空格的词。", "两个小组需在同一时间开始，因此选 simultaneously。",
    [], "To: Support Team\nSubject: Thursday system check\n\nThe Tokyo and Osaka teams will start the test at exactly 9:00 a.m. local time. Both teams must begin ____. Please share any issues in the operations channel."),
  sample(7, "v000003", "Which event marks the opening of a new series?",
    ["A routine budget review.", "The annual film awards.", "The inaugural screening.", "A volunteer training session."], 2,
    "哪个活动标志着一个新系列的开始？", "Inaugural 表示首次举行，首场放映开启新的纪录片系列。",
    [], "Riverside Cinema is launching a monthly documentary series. Its inaugural screening will take place on January 15. A short discussion with the director will follow."),
];
