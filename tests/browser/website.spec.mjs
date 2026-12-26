import { addNote, ask, expect, saveBot, signIn, siteWith, test, turnOnWebsite } from "./helpers.mjs";

// The bubble on an owner's own website

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await saveBot(page, { name: "Pine Helper", identity: "The assistant of Pine Street Cafe." });
});

const frameSize = async (page) => {
  const { width, height } = await page.locator("iframe[title=Chat]").boundingBox();
  return { width, height };
};

test("a visitor can open the bubble, get an answer, and close it", async ({ page }, testInfo) => {
  await addNote(page, "Parking is free behind the shop.");
  const bot = await turnOnWebsite(page);
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "On your website" })).toBeVisible();

  await page.goto(siteWith(bot, testInfo));
  const chat = page.frameLocator("iframe[title=Chat]");
  const bubble = chat.getByRole("button", { name: "Chat with Pine Helper" });
  await expect(bubble).toBeVisible();
  expect(await frameSize(page)).toEqual({ width: 88, height: 88 }); // doesn't cover the page
  await bubble.click();
  await ask(chat, "Where is parking?", "Parking is free behind the shop.");
  await expect(chat.getByRole("button", { name: "Why this answer?" })).toHaveCount(0); // for the owner only

  // The chat is still there on the site's next page
  await page.reload();
  await expect(chat.getByText("Where is parking?")).toBeVisible();
  await chat.getByRole("button", { name: "Close chat" }).click();
  await expect(bubble).toBeVisible();
  await expect.poll(() => frameSize(page)).toEqual({ width: 88, height: 88 });
});

test("a link to the same site scrolls the page instead of opening a tab", async ({ page, context }, testInfo) => {
  await addNote(page, `Reach us on the [contact form](${testInfo.config.metadata.site}/#contact).`);
  const bot = await turnOnWebsite(page);
  await page.goto(siteWith(bot, testInfo));
  const chat = page.frameLocator("iframe[title=Chat]");
  await chat.getByRole("button", { name: "Chat with Pine Helper" }).click();
  await ask(chat, "Is there a contact form?", "contact form.");
  await chat.getByRole("link", { name: "contact form" }).click();
  await expect(page.getByRole("heading", { name: "Contact us" })).toBeInViewport();
  expect(context.pages()).toHaveLength(1);
});

test("the bubble doesn't show once it's turned off", async ({ page }, testInfo) => {
  const bot = await turnOnWebsite(page);
  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText(/^Turned off\./)).toBeVisible();

  // Turned off, no site may frame it, which the browser reports as an error
  const refused = page.context().waitForEvent("console", (message) => /frame-ancestors/.test(message.text()));
  const visitor = await page.context().newPage();
  await visitor.goto(siteWith(bot, testInfo));
  await refused;
  await expect(visitor.frameLocator("iframe[title=Chat]").getByRole("button")).toHaveCount(0);
});

test("only the sites the owner lists can show the bubble", async ({ page }, testInfo) => {
  const bot = await turnOnWebsite(page);
  await page.getByLabel("Websites that can show your bot").fill("pinestreet.example");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();

  const refused = page.context().waitForEvent("console", (message) => /frame-ancestors/.test(message.text()));
  const visitor = await page.context().newPage();
  await visitor.goto(siteWith(bot, testInfo));
  await refused;
  await expect(visitor.frameLocator("iframe[title=Chat]").getByRole("button")).toHaveCount(0);
});
