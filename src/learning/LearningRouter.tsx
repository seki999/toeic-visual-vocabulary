import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { asset, type List, type Manifest } from "../types";
import { loadWords } from "../drafts";
import { modes, type LearningData } from "./types";
import { useLearningProgress } from "./progress";
import { audioItem } from "./data";
import { builtInScript, learningFromList } from "./studyContent";
import { PlayerPanel, useLearningPlayer } from "./Player";
import { listeningPrompt, listeningTypes, parseListening } from "./listeningFormat";
import { rootsPrompt, rootsTypes, parseRoots, normalizeRootsText } from "./rootsFormat";
import { dialoguePrompt, dialogueTypes, parseDialogue, normalizeDialogueText } from "./dialogueFormat";
import { Dashboard, LearningReport } from "./Dashboard";
import { Speaking } from "./Speaking";
import { ScenarioLearning } from "./Scenarios";
import { parseScenarios, scenarioPrompt, scenarioTypes } from "./scenarioFormat";
import { ToeicPractice } from "./Toeic";
import "./learning.css";

async function resources(listId: string) {
  const response = await fetch(asset("data/manifest.json"));
  if (!response.ok) throw Error("无法加载词汇清单。");
  const manifest = (await response.json()) as Manifest;
  if (!manifest.lists.some((entry) => entry.id === listId))
    throw Error("此 List 不存在。");
  const [lists, drafts] = await Promise.all([
    Promise.all(
      manifest.lists.map(async (entry) => {
        const result = await fetch(asset(entry.file));
        if (!result.ok) throw Error("无法加载 " + entry.title);
        return result.json() as Promise<List>;
      }),
    ),
    loadWords().catch(() => []),
  ]);
  const merged = lists.map((list) => ({
    ...list,
    items: list.items.map((word) => {
      const draft = drafts.find((row) => row.id === word.id);
      return draft
        ? { ...draft, images: draft.images.length ? draft.images : word.images }
        : word;
    }),
  }));
  return { lists: merged, data: learningFromList(merged.find(list => list.id === listId)!) };
}

type MemoryMode = "listening" | "roots" | "dialogue" | "scenarios";
function CustomText({ list, mode, words = [], phonetics }: { list: List; mode: MemoryMode; words?: string[]; phonetics?: Record<string, string> }) {
  const listId = list.id;
  const key = "toeic-custom-text:" + listId + ":" + mode;
  const [draft, setDraft] = useState<string | null>(() => {
    try { return localStorage.getItem(key); } catch { return null; }
  });
  const published = useMemo(() => builtInScript(list, mode), [list, mode]);
  const sourceText = draft ?? published ?? "";
  const text = mode === "dialogue" ? normalizeDialogueText(sourceText) : mode === "roots" ? normalizeRootsText(sourceText) : sourceText;
  const [error, setError] = useState("");
  const settings = useLearningProgress((state) => state.settings);
  const scenes = useMemo(() => mode === "scenarios" ? parseScenarios(text, settings) : undefined, [mode, text, settings]);
  const [sceneFilter, setSceneFilter] = useState(0);
  const parsed = useMemo(() => mode === "listening" ? parseListening(text, settings) : mode === "roots" ? parseRoots(text, settings, phonetics) : mode === "dialogue" ? parseDialogue(text, settings) : scenes, [mode, text, settings, scenes, phonetics]);
  const queue = useMemo(() => {
    if (scenes && sceneFilter) {
      const ids = new Set(scenes.words.flatMap(word => word.scenes.filter(scene => scene.number === sceneFilter).flatMap(scene => scene.ids)));
      return scenes.items.filter(item => ids.has(item.id));
    }
    if (parsed) return parsed.items;
    let speaker: "1" | "2" = "1";
    return text.split(/\r?\n/).flatMap((raw, index) => {
      const match = raw.match(/^\s*Speaker\s*([12])\s*[:：]\s*/i);
      if (match) speaker = match[1] === "2" ? "2" : "1";
      const body = raw.slice(match?.[0].length ?? 0).trim();
      if (!body) return [];
      const ipa = /^(?:(?:UK|US)\s*)?\/[^/]+\/(?:\s*[,，·]?\s*(?:(?:UK|US)\s*)?\/[^/]+\/)*\s*$/i.test(body);
      const zh = /\p{Script=Han}/u.test(body);
      return [audioItem("custom-" + index, body, zh ? "zh-CN" : settings.accent,
        ipa ? "ipaUK" : zh ? "customZh" : "customEn", settings, undefined,
        match || /^\s*Speaker/i.test(text) ? speaker : zh ? "2" : "1")];
    });
  }, [text, settings, parsed, scenes, sceneFilter]);
  const control = useLearningPlayer(queue, listId + ":" + mode);
  function change(value: string) {
    control.stop();
    setDraft(value);
    try { localStorage.setItem(key, value); setError(""); }
    catch { setError("浏览器存储失败，请复制内容自行备份。"); }
  }
  function restorePublished() {
    if (draft !== null && !window.confirm("恢复网站内容并删除此浏览器的当前修改？")) return;
    control.stop();
    try { localStorage.removeItem(key); setDraft(null); setError(""); }
    catch { setError("浏览器存储失败，不能删除本地修改。"); }
  }
  const queueIndex = new Map(control.queue.map((item, index) => [item.id, index]));
  return <>
    <section className="learning-card" hidden={settings.hiddenText}>
      {(mode === "listening" || mode === "roots" || mode === "dialogue" || mode === "scenarios") && <details>
        <summary>{mode === "roots" ? "词根词缀记忆" : mode === "dialogue" ? "对话记忆" : mode === "scenarios" ? "七场景记忆" : "声音背单词"} · AI 内容生成提示词</summary>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{mode === "roots" ? rootsPrompt : mode === "dialogue" ? dialoguePrompt : mode === "scenarios" ? scenarioPrompt : listeningPrompt}</pre>
        <button onClick={async () => {
          try { await navigator.clipboard.writeText((mode === "roots" ? rootsPrompt : mode === "dialogue" ? dialoguePrompt : mode === "scenarios" ? scenarioPrompt : listeningPrompt) + "\n\n本次单词：\n" + words.join("\n")); setError(""); }
          catch { setError("复制失败，请手动复制提示词。"); }
        }}>复制提示词和当前 List 单词</button>
      </details>}
      <label htmlFor="custom-learning-text">学习内容</label>
      <p>{draft !== null ? "正在使用此浏览器中的自定义内容。" : published !== null ? "正在使用当前 TOEIC 词库内置内容。" : "可粘贴自定义七场景脚本；词库例句可在图文场景中训练。"}</p>
      <textarea id="custom-learning-text" value={text} rows={12}
        onChange={(event) => change(event.target.value)}
        style={{ width: "100%", boxSizing: "border-box", resize: "vertical" }} />
      <div className="learn-actions">
        <button disabled={!text} onClick={() => {
          if (window.confirm("清空当前页面的学习内容？")) change("");
        }}>清空</button>
        {published !== null && draft !== null && <button onClick={restorePublished}>恢复网站内容</button>}
        <small>支持 Speaker 1 / Speaker 2 格式；修改仅保存在当前浏览器，不影响网站内容。</small>
      </div>
      {parsed && text.trim() && <p role="status">已识别 {parsed.groups} 组{mode === "roots" ? "三行（兼容原两行）" : mode === "dialogue" ? "八行" : mode === "scenarios" ? "30行" : "五行"}内容；{parsed.unmatched} 行非标准格式（按普通文本朗读）。{mode === "roots" ? "音标仅显示，单词和中文讲解各朗读1次。" : mode === "dialogue" ? "音标仅显示，单词朗读1次；搭配和问答分别播放。" : mode === "scenarios" ? "每组7个场景，英文例句前后各朗读1次。" : "音标仅显示，单词朗读3次，不再进行第二组重复。"}</p>}
      {draft !== null && parsed && "longAnswers" in parsed && Number(parsed.longAnswers) > 0 && <p role="status">有 {Number(parsed.longAnswers)} 组英文回答超过7词，请检查生成内容。</p>}
      {scenes && <p><Link to={"/learn/" + listId + "/scenarios-legacy"}>返回词库图文场景与理解测试</Link></p>}
      {scenes && text.trim() && <>
        <p>完整场景：{scenes.groups * 7}；英文重复不一致：{scenes.mismatches}；未标注 TOEIC 的单词组：{scenes.missingToeic}。</p>
        <p>当前 List 完整覆盖：{new Set(scenes.words.map(w => w.word.toLowerCase()).filter(w => words.some(target => target.toLowerCase() === w))).size} / {new Set(words.map(w => w.toLowerCase())).size}</p>
        <label>场景播放范围
          <select value={sceneFilter} onChange={event => { control.stop(); setSceneFilter(Number(event.target.value)); }}>
            <option value={0}>全部场景与基础讲解</option>
            {Array.from({ length: 7 }, (_, i) => <option key={i} value={i + 1}>仅各单词的场景 {i + 1}</option>)}
          </select>
        </label>
        {scenes.words.length > 0 && <details><summary>按单词和场景快速定位</summary>
          {scenes.words.map(word => <section key={word.group}>
            <h3>{word.word}</h3>
            {word.scenes.map(scene => <button key={scene.number} disabled={!control.queue.some(item => scene.ids.includes(item.id))}
              onClick={() => { const i = control.queue.findIndex(item => scene.ids.includes(item.id)); if (i >= 0) control.play(i); }}>
              {scene.name}
            </button>)}
          </section>)}
        </details>}
      </>}
      {error && <p role="alert">{error}</p>}
      {queue.map((item) => <p key={item.id} id={"learning-" + item.id}
        className={control.state !== "idle" && control.active?.id === item.id ? "reading" : ""}>
        <button onClick={() => {
          const index = queueIndex.get(item.id);
          if (index !== undefined) control.play(index);
        }} disabled={!queueIndex.has(item.id)}>▶</button>
        {" Speaker " + item.speaker + ": " + item.displayText}
      </p>)}
    </section>
    <PlayerPanel control={control} types={mode === "listening" ? listeningTypes : mode === "roots" ? rootsTypes : mode === "dialogue" ? dialogueTypes : mode === "scenarios" ? scenarioTypes : ["customEn", "customZh", "ipaUK"]} />
  </>;
}

function Workspace({ listId, mode }: { listId: string; mode: string }) {
  const navigate = useNavigate();
  const { theme, setTheme } = useLearningProgress();
  const [loaded, setLoaded] = useState<{ lists: List[]; data: LearningData }>();
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void resources(listId)
      .then((value) => {
        if (alive) setLoaded(value);
      })
      .catch((reason) => {
        if (alive) setError(String(reason));
      });
    return () => {
      alive = false;
    };
  }, [listId]);
  const list = loaded?.lists.find((row) => row.id === listId);
  const phonetics = useMemo(() => Object.fromEntries((list?.items ?? []).map(word => [word.word.toLowerCase(), word.ipa.us])), [list]);
  const selected = modes.find((row) => row.id === (mode === "scenario-script" || mode === "scenarios-legacy" ? "scenarios" : mode));
  const index = loaded?.lists.findIndex((row) => row.id === listId) ?? -1;
  const route = (id: string) => `/learn/${id}${mode ? "/" + mode : ""}`;
  return (
    <div className="learning-shell" data-theme={theme}>
      <header className="learning-topbar">
        <Link to={`/learn/${listId}`} className="learning-brand">
          TOEIC <span>STUDIO</span>
        </Link>
        <nav aria-label="学习导航">
          <Link to={`/list/${listId}`}>返回当前 List</Link>
          <Link to={`/learn/${listId}`}>学习首页</Link>
          <Link to={`/learn/${listId}/report`}>学习报告</Link>
        </nav>
        <button
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          aria-label="切换深浅主题"
        >
          {theme === "light" ? "深色模式" : "浅色模式"}
        </button>
      </header>
      <main className="learning-main">
        <div className="learning-breadcrumb">
          <span>
            {list?.title ?? listId} {selected ? " / " + selected.zh : ""}
          </span>
          {loaded && (
            <div className="learn-actions">
              <button
                disabled={index <= 0}
                onClick={() => navigate(route(loaded.lists[index - 1].id))}
              >
                上一个 List
              </button>
              <label>
                切换 List
                <select
                  value={listId}
                  onChange={(e) => navigate(route(e.target.value))}
                >
                  {loaded.lists.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.title}
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={index >= loaded.lists.length - 1}
                onClick={() => navigate(route(loaded.lists[index + 1].id))}
              >
                下一个 List
              </button>
            </div>
          )}
        </div>
        {mode && (
          <nav className="learning-mode-nav" aria-label="切换学习模式">
            {modes.map((row) => (
              <Link
                key={row.id}
                className={mode === row.id ? "selected" : ""}
                to={`/learn/${listId}/${row.id}`}
              >
                {row.zh}
              </Link>
            ))}
          </nav>
        )}
        {selected && (
          <header className="mode-heading">
            <p>{selected.title}</p>
            <h1>{selected.zh}</h1>
          </header>
        )}
        {error ? (
          <p role="alert">{error}</p>
        ) : !list || !loaded ? (
          <p role="status">正在加载学习内容…</p>
        ) : mode === "" ? (
          <Dashboard list={list} data={loaded.data} />
        ) : mode === "report" ? (
          <LearningReport list={list} lists={loaded.lists} data={loaded.data} />
        ) : mode === "listening" ? (
          <CustomText list={list} mode="listening" words={list.items.map(word => word.word)} />
        ) : mode === "speaking" ? (
          <Speaking list={list} />
        ) : mode === "roots" ? (
          <CustomText list={list} mode="roots" words={list.items.map(word => word.word)} phonetics={phonetics} />
        ) : mode === "dialogue" ? (
          <CustomText list={list} mode="dialogue" words={list.items.map(word => word.word)} />
        ) : mode === "scenarios" || mode === "scenarios-legacy" ? (
          <>
            <p><Link to={`/learn/${list.id}/scenario-script`}>七场景脚本 · 生成提示词与自定义朗读 ↗</Link></p>
            <ScenarioLearning list={list} data={loaded.data} />
          </>
        ) : mode === "scenario-script" ? (
          <CustomText list={list} mode="scenarios" words={[...new Set(list.items.map(word => word.word))]} />
        ) : mode === "toeic" ? (
          <ToeicPractice list={list} data={loaded.data} />
        ) : (
          <p role="alert">学习模式不存在，请使用上方入口。</p>
        )}
      </main>
    </div>
  );
}
export default function LearningRouter() {
  const { listId = "list01", mode = "" } = useParams();
  return <Workspace key={listId + ":" + mode} listId={listId} mode={mode} />;
}
