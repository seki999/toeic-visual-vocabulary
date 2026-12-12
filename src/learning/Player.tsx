import { useEffect, useMemo, useRef, useState } from "react";
import { QueuePlayer, prepareQueue } from "./tts";
import { useLearningProgress } from "./progress";
import type { AudioItem, PlaybackSettings, PlayerState } from "./types";

export const contentLabels: Record<string, string> = {
  sceneWord: "场景目标单词",
  sceneMeaning: "基础中文释义",
  sceneContext: "中文场景描述",
  sceneFirstEn: "英文例句第一次",
  sceneTranslation: "例句中文翻译",
  sceneSecondEn: "英文例句第二次",
  dialogueWord3: "对话单词 × 1",
  dialogueMeaning: "中文核心词义",
  dialogueCollocationZh: "中文搭配",
  dialogueCollocationEn: "英文搭配",
  dialogueContextZh: "中文问答",
  dialogueQuestionEn: "英文提问",
  dialogueAnswerEn: "英文回答",
  rootsWord3: "词根单词 × 1",
  rootsExplanation: "中文词根词缀与词源讲解",
  listenWord3: "单词 × 3",
  listenMeaning: "中文词义解释",
  listenWord6: "单词 × 6",
  listenExampleZh: "中文例句",
  listenExampleEn: "英文例句",
  customEn: "输入的英文内容",
  customZh: "输入的中文内容",
  word: "英语单词",
  ipaUK: "英式音标",
  ipaUS: "美式音标",
  partOfSpeech: "词性",
  meaning: "中文释义",
  collocation: "英语搭配",
  collocationZh: "搭配翻译",
  example: "英文例句",
  exampleZh: "例句翻译",
  etymology: "词源",
  parts: "构词成分",
  mnemonic: "联想技巧",
  relatives: "同源词",
  synonyms: "同义词",
  antonyms: "反义词",
  dialogue: "英文台词",
  dialogueZh: "台词翻译",
  story: "英文场景",
  storyZh: "场景翻译",
  notes: "重点讲解",
  question: "题目",
  transcript: "听力原文",
  option: "选项",
  answer: "答案",
  translation: "中文翻译",
  explanation: "解析",
  passage: "阅读材料",
};
function shuffleGroups(queue: AudioItem[]) {
  const groups = new Map<string, AudioItem[]>();
  for (const item of queue) {
    const key = item.wordId ?? item.id;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const rows = [...groups.values()];
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return rows.flat();
}
export function useLearningPlayer(baseQueue: AudioItem[], key: string) {
  const settings = useLearningProgress((state) => state.settings);
  const [state, setState] = useState<PlayerState>("idle");
  const [cursor, setCursor] = useState(
    () => useLearningProgress.getState().data.positions[key] ?? 0,
  );
  const [active, setActive] = useState<AudioItem>();
  const [error, setError] = useState("");
  const [turn, setTurn] = useState<{ item: AudioItem; index: number }>();
  const customQueue = useRef(false);
  const [player] = useState(() =>
    "speechSynthesis" in window
      ? new QueuePlayer(
          window.speechSynthesis,
          (status, index, message) => {
            setState(status);
            if (!customQueue.current) setCursor(index);
            if (message) setError(message);
          },
          (item, index) => {
            setActive(item);
            if (!customQueue.current) {
              setCursor(index);
              useLearningProgress.getState().position(key, index);
            }
          },
          (item, index) => setTurn({ item, index }),
        )
      : undefined,
  );
  const ordered = useMemo(
    () => (settings.shuffle ? shuffleGroups(baseQueue) : baseQueue),
    [baseQueue, settings.shuffle],
  );
  const queue = useMemo(
    () => prepareQueue(ordered, settings),
    [ordered, settings],
  );
  useEffect(() => () => player?.stop(), [player]);
  useEffect(() => {
    if (!active || settings.hiddenText) return;
    const line = document.getElementById(`learning-${active.id}`);
    if (!line) return;
    const footer = document.querySelector<HTMLElement>(".learning-player");
    let frame = 0;
    const center = () => {
      frame = 0;
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0;
      const bottom = Math.min(
        top + (viewport?.height ?? window.innerHeight),
        footer?.getBoundingClientRect().top ?? window.innerHeight,
      );
      const rect = line.getBoundingClientRect();
      const delta = rect.top + rect.height / 2 - (top + bottom) / 2;
      if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: "instant" });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(center);
    };
    schedule();
    // Keep the spoken line centered after scrolling, image loads or resizing.
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    observer.observe(line);
    if (footer) observer.observe(footer);
    window.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("resize", schedule);
    if (state === "playing") window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
    };
  }, [active, settings.hiddenText, state]);
  useEffect(() => {
    const resume = player?.state === "playing";
    const id = active?.id;
    player?.stop();
    setTurn(undefined);
    customQueue.current = false;
    const nextIndex = Math.max(
      0,
      queue.findIndex((item) => item.id === id),
    );
    if (resume) player?.play(queue, nextIndex, settings);
    else setCursor(nextIndex);
    // Queue/settings changes restart at the current item with the new filters.
  }, [queue, settings, player]);
  const play = (index = cursor) => {
    setError("");
    setTurn(undefined);
    customQueue.current = false;
    player?.play(
      queue,
      Math.min(index, Math.max(0, queue.length - 1)),
      settings,
    );
  };
  const stop = () => {
    player?.stop();
    customQueue.current = false;
    setTurn(undefined);
    setActive(undefined);
  };
  const toggle = () => {
    if (state === "playing") player?.pause();
    else if (state === "paused" && !turn) player?.resume();
    else play();
  };
  const step = (direction: number) => {
    const starts = queue
      .map((item, index) => ({ item, index }))
      .filter(
        ({ item, index }) =>
          index === 0 ||
          item.wordId !== queue[index - 1].wordId ||
          !item.wordId,
      );
    const group = Math.max(
      0,
      starts.filter((row) => row.index <= cursor).length - 1,
    );
    const next =
      starts[Math.max(0, Math.min(starts.length - 1, group + direction))];
    if (next) play(next.index);
  };
  const finishTurn = () => {
    if (!turn) return;
    const next = turn.index + 1;
    setTurn(undefined);
    if (next >= queue.length) {
      if (settings.loop === "list") play(0);
      else player?.stop("completed");
    } else play(next);
  };
  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (
        (event.target as HTMLElement)?.closest(
          "input,textarea,select,button,a,[contenteditable]",
        )
      )
        return;
      if (event.code === "Space") {
        event.preventDefault();
        toggle();
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        step(1);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        step(-1);
      }
      if (event.key === "Escape") stop();
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  });
  const playCustom = (items: AudioItem[], override = settings) => {
    setError("");
    customQueue.current = true;
    player?.play(items, 0, override);
  };
  return {
    queue,
    state,
    cursor,
    active,
    error,
    turn,
    play,
    playCustom,
    stop,
    toggle,
    step,
    finishTurn,
    supported: !!player,
  };
}
export type LearningPlayer = ReturnType<typeof useLearningPlayer>;
const stateLabels: Record<PlayerState, string> = {
  idle: "待播放",
  playing: "正在播放",
  paused: "已暂停",
  completed: "已完成",
  error: "朗读异常",
};
export function PlayerPanel({
  control,
  types,
  locked = false,
}: {
  control: LearningPlayer;
  types: string[];
  locked?: boolean;
}) {
  const { settings, configure } = useLearningProgress();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const update = () => setVoices(window.speechSynthesis.getVoices());
    update();
    window.speechSynthesis.addEventListener("voiceschanged", update);
    return () =>
      window.speechSynthesis.removeEventListener("voiceschanged", update);
  }, []);
  const change = (patch: Partial<PlaybackSettings>) =>
    configure({ ...settings, ...patch });
  return (
    <>
      <details className="learn-settings" hidden={locked}>
        <summary>朗读与过滤设置</summary>
        <div className="learn-grid two">
          {(["1", "2"] as const).map((speaker) => (
            <fieldset key={speaker}>
              <legend>Speaker {speaker}</legend>
              <label>
                语音
                <select
                  value={settings.speakers[speaker].voice}
                  onChange={(e) =>
                    change({
                      speakers: {
                        ...settings.speakers,
                        [speaker]: {
                          ...settings.speakers[speaker],
                          voice: e.target.value,
                        },
                      },
                    })
                  }
                >
                  <option value="">按语言自动选择</option>
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                语速 {settings.speakers[speaker].rate}×
                <input
                  type="range"
                  min=".5"
                  max="2"
                  step=".1"
                  value={settings.speakers[speaker].rate}
                  onChange={(e) =>
                    change({
                      speakers: {
                        ...settings.speakers,
                        [speaker]: {
                          ...settings.speakers[speaker],
                          rate: Math.max(
                            0.5,
                            Math.min(2, +e.target.value || 0.5),
                          ),
                        },
                      },
                    })
                  }
                />
              </label>
              <label>
                音量
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".05"
                  value={settings.speakers[speaker].volume}
                  onChange={(e) =>
                    change({
                      speakers: {
                        ...settings.speakers,
                        [speaker]: {
                          ...settings.speakers[speaker],
                          volume: +e.target.value,
                        },
                      },
                    })
                  }
                />
              </label>
            </fieldset>
          ))}
        </div>
        <p>指定语音时采用该语音的口音，自动选择时按下方英美发音设置匹配。</p>
        <div className="learn-grid three">
          <label>
            发音
            <select
              value={settings.accent}
              onChange={(e) =>
                change({ accent: e.target.value as PlaybackSettings["accent"] })
              }
            >
              <option value="en-US">美式</option>
              <option value="en-GB">英式</option>
            </select>
          </label>
          <label>
            重复次数
            <input
              type="number"
              min="1"
              max="10"
              value={settings.repeat}
              onChange={(e) =>
                change({
                  repeat: Math.max(1, Math.min(10, +e.target.value || 1)),
                })
              }
            />
          </label>
          <label>
            循环
            <select
              value={settings.loop}
              onChange={(e) =>
                change({ loop: e.target.value as PlaybackSettings["loop"] })
              }
            >
              <option value="none">不循环</option>
              <option value="word">当前词 / 当前条</option>
              <option value="list">当前 List / 队列</option>
            </select>
          </label>
          <label>
            句子间隔 ms
            <input
              type="number"
              min="0"
              max="10000"
              step="100"
              value={settings.gap}
              onChange={(e) =>
                change({
                  gap: Math.max(0, Math.min(10000, +e.target.value || 0)),
                })
              }
            />
          </label>
          <label>
            单词间隔 ms
            <input
              type="number"
              min="0"
              max="10000"
              step="100"
              value={settings.wordGap}
              onChange={(e) =>
                change({
                  wordGap: Math.max(0, Math.min(10000, +e.target.value || 0)),
                })
              }
            />
          </label>
          <label>
            朗读角色
            <select
              value={settings.role}
              onChange={(e) =>
                change({ role: e.target.value as PlaybackSettings["role"] })
              }
            >
              <option value="all">全部角色</option>
              <option value="1">仅 Speaker 1</option>
              <option value="2">仅 Speaker 2</option>
            </select>
          </label>
        </div>
        <div className="learn-checks">
          <label>
            <input
              type="checkbox"
              checked={settings.english}
              onChange={(e) => change({ english: e.target.checked })}
            />
            朗读英文
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.chinese}
              onChange={(e) => change({ chinese: e.target.checked })}
            />
            朗读中文
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.shuffle}
              onChange={(e) => change({ shuffle: e.target.checked })}
            />
            随机单词 / 条目顺序
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.hiddenText}
              onChange={(e) => change({ hiddenText: e.target.checked })}
            />
            隐藏学习文本 · 纯听力
          </label>
        </div>
        <fieldset>
          <legend>选择朗读内容</legend>
          <div className="learn-checks">
            {types.map((type) => (
              <label key={type}>
                <input
                  type="checkbox"
                  checked={settings.enabled[type] !== false}
                  onChange={(e) =>
                    change({
                      enabled: {
                        ...settings.enabled,
                        [type]: e.target.checked,
                      },
                    })
                  }
                />
                {contentLabels[type] ?? type}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>仅过滤朗读文本</legend>
          <div className="learn-checks">
            {(["ipa", "brackets", "symbols"] as const).map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={settings.filters[key]}
                  onChange={(e) =>
                    change({
                      filters: { ...settings.filters, [key]: e.target.checked },
                    })
                  }
                />
                {
                  {
                    ipa: "跳过国际音标",
                    brackets: "跳过括号内容",
                    symbols: "跳过特殊符号",
                  }[key]
                }
              </label>
            ))}
          </div>
          <label>
            指定不读内容，每行一项
            <textarea
              value={settings.filters.exclude}
              onChange={(e) =>
                change({
                  filters: { ...settings.filters, exclude: e.target.value },
                })
              }
            />
          </label>
        </fieldset>
        {!settings.hiddenText && (
          <details>
            <summary>
              查看过滤后的实际朗读文本（{control.queue.length} 条）
            </summary>
            <ol className="speech-preview">
              {control.queue.map((item) => (
                <li key={item.id}>
                  Speaker {item.speaker} · {item.speechText}
                </li>
              ))}
            </ol>
          </details>
        )}
      </details>
      {!control.supported && (
        <p role="alert">浏览器不支持系统朗读，可以继续阅读和做题。</p>
      )}
      {control.error && <p role="alert">{control.error}</p>}
      {!locked && (
        <footer className="learning-player" aria-label="统一学习播放器">
          <div>
            <strong>
              {settings.hiddenText
                ? "纯听力模式"
                : (control.active?.displayText ?? "准备学习")}
            </strong>
            <small role="status">
              {stateLabels[control.state]} ·{" "}
              {Math.min(control.cursor + 1, control.queue.length)} /{" "}
              {control.queue.length}
            </small>
          </div>
          <div className="learn-actions">
            <button
              onClick={() => control.step(-1)}
              disabled={!control.queue.length}
            >
              上一条
            </button>
            <button
              className="primary"
              onClick={control.toggle}
              disabled={
                !control.supported || !control.queue.length || !!control.turn
              }
            >
              {control.state === "playing"
                ? "暂停"
                : control.state === "paused"
                  ? "继续"
                  : "播放"}
            </button>
            <button onClick={control.stop}>停止</button>
            <button
              onClick={() => control.step(1)}
              disabled={!control.queue.length}
            >
              下一条
            </button>
          </div>
        </footer>
      )}
    </>
  );
}
