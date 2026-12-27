import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { defaults } from "../../src/store";
import type { List } from "../../src/types";

const source: List = JSON.parse(
  readFileSync("public/data/list01.json", "utf8"),
);

for (const [name, saved, reading, overlaySize, ratio] of [
  ["a new visitor", null, "30", "30px", "60"],
  [
    "saved former defaults",
    { font: 18, overlaySize: 24, ratio: 55 },
    "30",
    "30px",
    "60",
  ],
  [
    "saved custom sizes",
    { font: 22, overlaySize: 36, ratio: 45 },
    "22",
    "36px",
    "45",
  ],
] as const)
  test(`display defaults apply and custom sizes are kept: ${name}`, async ({
    page,
  }) => {
    await page.addInitScript((settings) => {
      if (settings && !localStorage.getItem("toeic-settings-v1"))
        localStorage.setItem(
          "toeic-settings-v1",
          JSON.stringify({ version: 7, state: { settings } }),
        );
    }, saved);
    await page.goto("/");
    await page.getByRole("button", { name: "显示设置", exact: true }).click();
    await expect(page.getByRole("slider", { name: /字体大小/ })).toHaveValue(
      reading,
    );
    await expect(page.getByRole("slider", { name: /文字区域/ })).toHaveValue(
      ratio,
    );
    await page.getByRole("button", { name: "纯图片", exact: true }).click();
    await expect(page.locator(".card .overlay").first()).toHaveCSS(
      "font-size",
      overlaySize,
    );
  });

test("edited font sizes take effect in real fullscreen without leaving the input", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "显示设置", exact: true }).click();
  await page.getByRole("slider", { name: /字体大小/ }).fill("28");
  await page.getByRole("button", { name: "纯图片", exact: true }).click();
  const overlay = page.locator(".card .overlay").first();
  await expect(overlay).toHaveCSS("font-size", "28px");
  await page.getByRole("button", { name: "进入全屏", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => !!document.fullscreenElement))
    .toBe(true);
  await expect(overlay).toHaveCSS("font-size", "28px");
  const size = page.getByLabel("覆盖文字大小", { exact: true });
  await size.fill("42");
  await expect(size).toBeFocused();
  await expect(overlay).toHaveCSS("font-size", "42px");
  await expect(page.getByRole("slider", { name: /字体大小/ })).toHaveValue(
    "42",
  );
  await size.fill("");
  await expect(overlay).toHaveCSS("font-size", "42px");
  await size.fill("36");
  await expect(overlay).toHaveCSS("font-size", "36px");
  await page
    .getByRole("button", { name: "退出全屏", exact: true })
    .first()
    .click();
  await expect(overlay).toHaveCSS("font-size", "36px");
  await page.reload();
  await expect(page.locator(".card .overlay").first()).toHaveCSS(
    "font-size",
    "36px",
  );
});

test("CET4 overlay options preserve fullscreen size and independently toggle list positions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 300 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "toeic-settings-v1",
      JSON.stringify({
        version: 6,
        state: {
          listId: "list01",
          positions: {},
          settings: {
            mode: "image",
            overlaySize: 38,
            overlay: [],
            imageIpa: false,
            enRate: 1.1,
            wake: false,
          },
        },
      }),
    );
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        getVoices: () => [],
        addEventListener() {},
        removeEventListener() {},
        speak() {},
        cancel() {},
        pause() {},
        resume() {},
      },
    });
  });
  await page.goto("/");
  const overlay = page.locator(".card .overlay").first();
  await expect(overlay.locator(".image-position")).toHaveText("list01(1)");
  await expect(overlay.locator("[data-field]")).toHaveCount(0);
  await page.getByRole("button", { name: "播放", exact: true }).click();
  await expect(page.locator(".app")).toHaveClass(/image-focus/);
  await expect(overlay).toHaveCSS("font-size", "38px");
  await page.getByRole("button", { name: "停止", exact: true }).click();
  await page.getByRole("button", { name: "显示设置", exact: true }).click();
  await page.getByLabel("List 与单词序号（不朗读）", { exact: true }).uncheck();
  await expect(page.locator(".image-position")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".image-position")).toHaveCount(0);
  await page.getByRole("button", { name: "朗读设置", exact: true }).click();
  await expect(page.getByLabel("跨 List 连续播放")).toBeChecked();
  await expect(page.getByLabel("循环播放", { exact: true })).toBeChecked();
});
const words = ["alpha", "beta", "gamma", "delta", "epsilon", "zeta"];
const lists = [0, 1, 2].map((n) => ({
  ...source,
  id: `list0${n + 1}`,
  title: `List 0${n + 1}`,
  items: words.slice(n * 2, n * 2 + 2).map((word, index) => ({
    ...source.items[0],
    id: `test-${n}-${index}`,
    word,
    images: [],
  })),
}));

async function setup(
  page: Page,
  loop = true,
  allLists = true,
  currentOnly = false,
) {
  await page.route("**/data/manifest.json", (route) =>
    route.fulfill({
      json: {
        total: 6,
        lists: lists.map((list) => ({
          id: list.id,
          title: list.title,
          count: 2,
          file: `data/${list.id}.json`,
        })),
      },
    }),
  );
  for (const list of lists) {
    await page.route(`**/data/${list.id}.json`, (route) =>
      route.fulfill({ json: list }),
    );
  }
  await page.addInitScript(
    (settings) => {
      if (!localStorage.getItem("toeic-settings-v1"))
        localStorage.setItem(
          "toeic-settings-v1",
          JSON.stringify({
            version: 5,
            state: { listId: "list02", positions: { list02: 1 }, settings },
          }),
        );
      let last: SpeechSynthesisUtterance | undefined;
      const state = window as unknown as {
        SpeechSynthesisUtterance: typeof SpeechSynthesisUtterance;
        spoken: string[];
        endWord: () => void;
      };
      state.SpeechSynthesisUtterance =
        class {} as typeof SpeechSynthesisUtterance;
      state.spoken = [];
      state.endWord = () => last?.onend?.({} as SpeechSynthesisEvent);
      Object.defineProperty(window, "speechSynthesis", {
        value: {
          getVoices: () => [],
          addEventListener: () => {},
          removeEventListener: () => {},
          cancel: () => {
            last = undefined;
          },
          pause: () => {},
          resume: () => {},
          speak: (utterance: SpeechSynthesisUtterance) => {
            last = utterance;
            state.spoken.push(utterance.text);
          },
        },
      });
    },
    {
      ...defaults,
      order: ["word"],
      gap: 0,
      itemGap: 0,
      loop,
      allLists,
      currentOnly,
      wake: false,
    },
  );
  await page.goto("/#/list/list02");
  await expect(page.locator(".card")).toHaveCount(2);
  await page.getByRole("button", { name: "播放", exact: true }).click();
  await expect(page.locator(".player-word strong")).toHaveText("delta");
}

async function advance(page: Page, word: string) {
  await page.evaluate(() =>
    (window as unknown as { endWord: () => void }).endWord(),
  );
  await expect(page.locator(".player-word strong")).toHaveText(word);
  await expect(page.getByRole("status")).toHaveText("正在播放");
}

test("continues across lists, wraps, follows the word, and stops on manual navigation", async ({
  page,
}) => {
  await setup(page);
  await advance(page, "epsilon");
  await expect(page).toHaveURL(/list03$/);
  await expect(page.locator(".card.current h2")).toContainText("epsilon");
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("已暂停，可继续");
  await page.getByRole("button", { name: "恢复播放", exact: true }).click();
  await advance(page, "zeta");
  await advance(page, "alpha");
  await expect(page).toHaveURL(/list01$/);
  await advance(page, "beta");
  await advance(page, "gamma");
  await expect(page).toHaveURL(/list02$/);
  await page.getByRole("button", { name: /List 03/ }).click();
  await expect(page.getByRole("status")).toHaveText("已停止");
});

test("plays through the final list and stops when looping is off", async ({
  page,
}) => {
  await setup(page, false);
  await advance(page, "epsilon");
  await advance(page, "zeta");
  await page.evaluate(() =>
    (window as unknown as { endWord: () => void }).endWord(),
  );
  await expect(page.getByRole("status")).toHaveText("已停止");
  await expect(page).toHaveURL(/list03$/);
});

test("keeps single-list looping when cross-list playback is off", async ({
  page,
}) => {
  await setup(page, true, false);
  await advance(page, "gamma");
  await expect(page).toHaveURL(/list02$/);
});

test("current-word playback takes priority and preserves the cross-list preference", async ({
  page,
}) => {
  await setup(page, true, true, true);
  await page.evaluate(() =>
    (window as unknown as { endWord: () => void }).endWord(),
  );
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { spoken: string[] }).spoken),
    )
    .toEqual(["delta", "delta"]);
  await expect(page).toHaveURL(/list02$/);
  await page.getByRole("button", { name: "朗读设置", exact: true }).click();
  await expect(page.getByLabel("跨 List 连续播放")).toBeChecked();
  await expect(page.getByLabel("跨 List 连续播放")).toBeDisabled();
  await page.getByLabel("只播放当前词汇").uncheck();
  await expect(page.getByLabel("跨 List 连续播放")).toBeEnabled();
  await page.reload();
  await page.getByRole("button", { name: "朗读设置", exact: true }).click();
  await expect(page.getByLabel("跨 List 连续播放")).toBeChecked();
});
