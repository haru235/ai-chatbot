import { test as base, expect } from "@playwright/test";

export { expect };

// Every test also fails if the page logs an error or throws, which includes
// anything the security headers block.
export const test = base.extend({
  page: async ({ page }, runTest) => {
    const problems = [];
    page.on("pageerror", (error) => problems.push(String(error)));
    page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
    await runTest(page);
    expect(problems, "errors in the browser's console").toEqual([]);
  },
});

const tab = (page, name) => page.getByRole("tab", { name });
export const openTab = (page, name) => tab(page, name).click();

// Signs in as a new user, with nothing set up yet
export async function signIn(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await expect(tab(page, "Your bot")).toBeVisible();
}

export async function saveBot(page, { name, identity }) {
  await openTab(page, "Your bot");
  await page.getByLabel("Bot name").fill(name);
  await page.getByLabel("Who is your bot?").fill(identity);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved\./)).toBeVisible();
}

export const noteBox = (page) => page.getByRole("textbox", { name: "Note" });

export async function addNote(page, text) {
  await openTab(page, "Knowledge");
  await noteBox(page).fill(text);
  await page.getByRole("button", { name: "Add to knowledge" }).click();
  await expect(page.getByText("Added. Your bot can use it now.")).toBeVisible();
  await expect(noteBox(page)).toHaveValue("");
}

// Asks a question in an open chat (on the page, or in a frame) and waits for
// the reply to be complete
export async function ask(chat, question, reply) {
  await chat.getByRole("textbox", { name: "Message", exact: true }).fill(question);
  await chat.getByRole("button", { name: "Send" }).click();
  const log = chat.getByRole("log");
  await expect(log.getByText(question)).toBeVisible();
  await expect(log.getByText(reply)).toBeVisible();
  await expect(chat.getByRole("button", { name: "Send" })).toBeVisible();
}

// Turns the bot on for the owner's website, returning its code
export async function turnOnWebsite(page) {
  await page.getByRole("button", { name: "Add to your website" }).click();
  await page.getByRole("button", { name: "Turn on" }).click();
  const code = await page.getByLabel("Code to paste into your site").textContent();
  expect(code).toMatch(/^<script src="http:\/\/localhost:\d+\/embed\.js" data-bot="[\w-]+" async><\/script>$/);
  return /data-bot="([^"]+)"/.exec(code)[1];
}

// The address of the made-up customer's website (site.mjs) with this bot on it
export const siteWith = (bot, testInfo) => `${testInfo.config.metadata.site}/?bot=${bot}`;
