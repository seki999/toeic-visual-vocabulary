import { useMemo, useState } from "react";
import type { List } from "../types";
import { useLearningProgress } from "./progress";
import { audioItem } from "./data";
import { PlayerPanel, useLearningPlayer } from "./Player";
import { LearnImage, WordHeading, WordActions } from "./components";
import { Practice } from "./Practice";

export function Speaking({ list }: { list: List }) {
  const { settings, data, position } = useLearningProgress();
  const [index, setIndex] = useState(() =>
    Math.min(
      data.positions[list.id + ":speaking-word"] ?? 0,
      list.items.length - 1,
    ),
  );
  const [level, setLevel] = useState<"word" | "collocation" | "example">(
    "word",
  );
  const word = list.items[index];
  const reference =
    level === "word"
      ? word.word
      : level === "collocation"
        ? word.collocation.en
        : word.example.en;
  const queue = useMemo(
    () => [
      audioItem(
        `${word.id}-model`,
        reference,
        settings.accent,
        level,
        settings,
        word.id,
      ),
    ],
    [word, reference, level, settings],
  );
  const control = useLearningPlayer(queue, list.id + ":speaking");
  const select = (n: number) => {
    control.stop();
    const next = Math.max(0, Math.min(list.items.length - 1, n));
    setIndex(next);
    position(list.id + ":speaking-word", next);
  };
  return (
    <>
      <div className="learn-grid two">
        <label>
          练习词条
          <select value={index} onChange={(e) => select(+e.target.value)}>
            {list.items.map((w, n) => (
              <option key={w.id} value={n}>
                {n + 1}. {w.word} · {w.meaning}
              </option>
            ))}
          </select>
        </label>
        <label>
          训练等级
          <select
            value={level}
            onChange={(e) => {
              control.stop();
              setLevel(e.target.value as typeof level);
            }}
          >
            <option value="word">单词跟读</option>
            <option value="collocation">固定搭配跟读</option>
            <option value="example">完整句子跟读</option>
          </select>
        </label>
      </div>
      <section className="learning-card">
        {!settings.hiddenText && (
          <div className="learn-grid two">
            <div>
              <WordHeading word={word} />
              <p
                id={`learning-${word.id}-model`}
                className={`practice-reference ${control.state === "playing" ? "reading" : ""}`}
              >
                {reference}
              </p>
              <p>
                {level === "example"
                  ? word.example.zh
                  : level === "collocation"
                    ? word.collocation.zh
                    : word.meaning}
              </p>
            </div>
            <LearnImage src={word.images[0]?.src} alt={word.word} />
          </div>
        )}
        <div className="learn-actions">
          <button disabled={index === 0} onClick={() => select(index - 1)}>
            上一单词
          </button>
          <span>
            {index + 1} / {list.items.length}
          </span>
          <button
            disabled={index === list.items.length - 1}
            onClick={() => select(index + 1)}
          >
            下一单词
          </button>
        </div>
        <Practice
          wordId={word.id}
          reference={reference}
          level={level}
          accent={settings.accent}
          onModel={() => control.play(0)}
          onResult={() => select((index + 1) % list.items.length)}
        />
        <WordActions word={word} mode="speaking" />
      </section>
      <PlayerPanel control={control} types={[level]} />
    </>
  );
}
