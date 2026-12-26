import { addNote, ask, expect, noteBox, openTab, saveBot, signIn, siteWith, test, turnOnWebsite } from "./helpers.mjs";

// The same app at a phone's size, with touch

const fitsAcross = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test("the preview is a tab, and a half-written note survives a visit to it", async ({ page }) => {
  await signIn(page);
  for (const name of ["Your bot", "Knowledge", "Stats", "Preview"]) {
    await openTab(page, name);
    expect(await fitsAcross(page), `${name} fits across the screen`).toBe(true);
  }
  await openTab(page, "Knowledge");
  await expect(page.getByRole("button", { name: /^Chat with/ })).toHaveCount(0);
  await noteBox(page).fill("Half a note");
  await openTab(page, "Preview");
  await expect(noteBox(page)).toBeHidden();
  await page.getByRole("button", { name: /^Chat with/ }).click();
  await ask(page, "Do you sell giftcards?", "I'm not sure about that.");
  await page.getByRole("dialog").getByRole("button", { name: "Close chat" }).click();
  await openTab(page, "Knowledge");
  await expect(noteBox(page)).toHaveValue("Half a note");
});

test("on a website, the chat fills the screen and gives it back when closed", async ({ page }, testInfo) => {
  await signIn(page);
  await saveBot(page, { name: "Pine Helper", identity: "The assistant of Pine Street Cafe." });
  await addNote(page, "Parking is free behind the shop.");
  await openTab(page, "Preview");
  const bot = await turnOnWebsite(page);

  await page.goto(siteWith(bot, testInfo));
  const frame = page.locator("iframe[title=Chat]");
  const chat = page.frameLocator("iframe[title=Chat]");
  await chat.getByRole("button", { name: "Chat with Pine Helper" }).click();
  await ask(chat, "Where is parking?", "Parking is free behind the shop.");
  const { width, height } = page.viewportSize();
  await expect.poll(async () => {
    const box = await frame.boundingBox();
    return [box.x, box.y, Math.round(box.width), Math.round(box.height)];
  }).toEqual([0, 0, width, height]);
  await chat.getByRole("button", { name: "Close chat" }).click();
  await expect.poll(async () => (await frame.boundingBox()).width).toBe(88);
});
