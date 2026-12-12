import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { Manifest } from "../../src/types";

test("regenerated roots lessons cover all lists and can replace an older browser draft", async ({
  page,
}) => {
  const manifest = JSON.parse(
    readFileSync("public/data/manifest.json", "utf8"),
  ) as Manifest;
  await page.addInitScript(() => {
    localStorage.setItem(
      "toeic-custom-text:list01:roots",
      'Speaker 1: "abstain"\nSpeaker 2: My earlier custom lesson',
    );
  });
  await page.goto("/#/learn/list01/roots");
  const content = page.getByLabel("学习内容", { exact: true });
  await expect(content).toHaveValue(/My earlier custom lesson/);
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "恢复网站内容", exact: true }).click();
  await expect(content).toHaveValue(/abstinence/);
  for (const entry of manifest.lists) {
    await page.getByLabel("切换 List").selectOption(entry.id);
    await expect(
      page.getByRole("status").filter({ hasText: `已识别 ${entry.count} 组` }),
    ).toBeVisible();
    const text = await content.inputValue();
    expect(text).not.toMatch(/本条按整词|不强行拆解/);
    expect(text.match(/^Speaker 2:/gm)).toHaveLength(entry.count);
  }
});

const names = ["声音记忆", "朗读记忆", "词根词缀记忆", "对话记忆", "多场景记忆", "托业实战"];
const modes = ["listening", "speaking", "roots", "dialogue", "scenarios", "toeic"];

test("six training links belong to the current TOEIC list and preserve the reader route", async ({page}) => {
  await page.goto("/#/list/list01");
  const grid = page.getByRole("region", { name: "六维学习模式" });
  await expect(grid.getByRole("heading",{name:"六维记忆训练"})).toBeVisible();
  for (let i=0; i<names.length; i++) {
    const link = grid.getByRole("link",{name:new RegExp(names[i])});
    await expect(link).toHaveAttribute("href","#/learn/list01/" + modes[i]);
    await link.click();
    await expect(page.getByRole("heading",{level:1,name:names[i]})).toBeVisible();
    await expect(page.getByText("正在加载学习内容…")).toHaveCount(0);
    await page.getByRole("link",{name:"返回当前 List"}).click();
    await expect(grid).toBeVisible();
  }
});

test("TOEIC content, custom edits and learning backup are isolated from CET-4", async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem("cet4-custom-text:list01:listening", "CET4 user draft");
  });
  await page.goto("/#/learn/list01/listening");
  const text = page.getByLabel("学习内容", { exact: true });
  await expect(text).toHaveValue(/Speaker 1: "abstain","abstain","abstain"/);
  await expect(page.getByRole("status").filter({hasText:"已识别 50 组"})).toBeVisible();
  await text.fill("Speaker 1: My TOEIC practice");
  await page.reload();
  await expect(text).toHaveValue("Speaker 1: My TOEIC practice");
  page.once("dialog", d => d.accept());
  await page.getByRole("button",{name:"恢复网站内容"}).click();
  await expect(text).toHaveValue(/abstain/);
  expect(await page.evaluate(() => localStorage.getItem("cet4-custom-text:list01:listening"))).toBe("CET4 user draft");
  await page.getByLabel("切换 List").selectOption("list20");
  await expect(page).toHaveURL(/list20\/listening$/);
  await expect(text).not.toHaveValue(/My TOEIC practice/);
  await expect(text).toHaveValue(/^Speaker 1:/);

  await page.getByRole("link",{name:"学习报告",exact:true}).click();
  await expect(page.getByRole("heading",{name:"学习报告 · List 20"})).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button",{name:"导出学习备份 ZIP"}).click();
  expect((await downloadPromise).suggestedFilename()).toBe("toeic-learning-backup.zip");
});

test("mobile scenarios and TOEIC answer workflow work with real list content", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto("/#/learn/list01/scenarios");
  await expect(page.getByRole("navigation",{name:"场景选择"}).getByRole("button").first()).toBeVisible();
  await expect(page.getByRole("link",{name:/七场景脚本/})).toBeVisible();
  const layout = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: innerWidth }));
  expect(layout.scroll).toBeLessThanOrEqual(layout.width + 1);
  await page.getByRole("link",{name:/七场景脚本/}).click();
  await expect(page.getByLabel("学习内容",{exact:true})).toBeVisible();

  await page.goto("/#/learn/list01/speaking");
  await page.getByLabel("训练等级").selectOption("example");
  await expect(page.locator(".practice-reference")).toHaveText(/abstain from alcohol/);
  await page.getByLabel("实际识别结果 / 手动转写").fill("The doctor advised him to abstain from alcohol during treatment.");
  await page.getByRole("button",{name:"评价手动转写"}).click();
  await expect(page.getByText(/转写匹配度 100%/)).toBeVisible();

  await page.goto("/#/learn/list01/toeic");
  await expect(page.getByText("Part 7 · 1 题")).toBeVisible();
  await page.getByRole("button",{name:"开始模拟考试"}).click();
  const exam = page.getByRole("region",{name:"模拟考试"});
  await expect(exam).toBeVisible();
  await exam.getByRole("radio").first().check();
  await exam.getByRole("button",{name:"交卷"}).click();
  await expect(page.getByRole("heading",{name:/练习结果/})).toBeVisible();
});
