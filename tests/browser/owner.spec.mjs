import { addNote, ask, expect, noteBox, openTab, saveBot, signIn, test } from "./helpers.mjs";

test("signed-out visitors see what it does, and signing in opens the builder", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "A support chatbot that knows your business" })).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(0);
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await expect(page.getByRole("tab")).toHaveText(["Your bot", "Knowledge", "Stats"]);
  await expect(page.getByText("Get started · 0 of 3 done")).toBeVisible();
});

test("the bot's setup is still there after a reload, and the preview uses it", async ({ page }) => {
  await signIn(page);
  await saveBot(page, { name: "Pine Helper", identity: "The assistant of Pine Street Cafe." });
  await page.reload();
  await expect(page.getByLabel("Bot name")).toHaveValue("Pine Helper");
  await expect(page.getByLabel("Who is your bot?")).toHaveValue("The assistant of Pine Street Cafe.");
  await page.getByRole("button", { name: "Chat with Pine Helper" }).click();
  await expect(page.getByRole("dialog", { name: "Chat with Pine Helper" })).toBeVisible();
});

test("the bot answers from a note, says why, and forgets it once deleted", async ({ page }) => {
  await signIn(page);
  await addNote(page, "Parking is free behind the shop.");
  await page.getByRole("button", { name: /^Chat with/ }).click();
  await ask(page, "Where is parking?", "Parking is free behind the shop.");

  await page.getByRole("button", { name: "Why this answer?" }).click();
  const why = page.getByRole("dialog", { name: "Why this answer?" });
  await expect(why.getByText("Parking is free behind the shop.")).toBeVisible();
  await why.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog", { name: "Delete this note?" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Nothing added yet.")).toBeVisible();
  await ask(page, "Is parking expensive?", "I'm not sure about that.");
});

test("a slow first load doesn't hide a note added meanwhile", async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let first = true;
  await page.route("**/api/contexts", async (route) => {
    if (!first) return route.continue();
    first = false;
    const response = await route.fetch(); // the list before the note
    await held;
    await route.fulfill({ response });
  });
  await signIn(page);
  await addNote(page, "Parking is free behind the shop.");
  const note = page.locator("#setup-panel").getByText("Parking is free behind the shop.");
  await expect(note).toBeVisible();
  const late = page.waitForResponse("**/api/contexts");
  release();
  await (await late).finished();
  await page.waitForTimeout(300);
  await expect(note).toBeVisible();
});

test("Find gaps lists what isn't covered, and an answer closes the gap", async ({ page }) => {
  await signIn(page);
  await saveBot(page, { name: "Pine Helper", identity: "The assistant of Pine Street Cafe." });
  await addNote(page, "Parking is free behind the shop.");
  await page.getByRole("button", { name: "Find gaps" }).click();
  await expect(page.getByText("1 of 2 covered")).toBeVisible();
  await expect(page.getByText("Are dogs welcome?")).toBeVisible();

  await noteBox(page).fill("Half a note");
  await page.getByRole("button", { name: "Add an answer" }).click();
  await expect(noteBox(page)).toHaveValue("Half a note\n\nQ: Are dogs welcome?\nA: ");
  await expect(noteBox(page)).toBeFocused();
  await page.keyboard.type("Yes, dogs are welcome.");
  await page.getByRole("button", { name: "Add to knowledge" }).click();
  await expect(page.getByText("2 of 2 covered")).toBeVisible();
});

test("a question it couldn't answer shows in Stats until its knowledge covers it", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: /^Chat with/ }).click();
  await ask(page, "Do you sell giftcards?", "I'm not sure about that.");

  // It's recorded just after the reply
  await openTab(page, "Stats");
  const uncovered = page.getByText("Do you sell giftcards?").and(page.locator("#setup-panel *"));
  await expect(async () => {
    await page.getByRole("button", { name: "Refresh stats" }).click();
    await expect(uncovered).toBeVisible({ timeout: 1000 });
  }).toPass();

  await page.getByRole("button", { name: "Add an answer" }).click();
  await expect(noteBox(page)).toHaveValue("Q: Do you sell giftcards?\nA: ");
  await page.keyboard.type("Yes, at the counter.");
  await page.getByRole("button", { name: "Add to knowledge" }).click();
  await expect(page.getByText("Added. Your bot can use it now.")).toBeVisible();
  await openTab(page, "Stats");
  await expect(page.getByText("None left. Its knowledge now covers every question.")).toBeVisible();
});

test("signing out leaves nothing behind for the next person", async ({ page }) => {
  await signIn(page);
  await addNote(page, "Parking is free behind the shop.");
  await page.getByRole("button", { name: /^Chat with/ }).click();
  await ask(page, "Do you sell giftcards?", "I'm not sure about that.");
  await page.getByRole("textbox", { name: "Message", exact: true }).fill("Half a message");
  await openTab(page, "Stats");
  await expect(async () => {
    await page.getByRole("button", { name: "Refresh stats" }).click();
    await expect(page.getByRole("button", { name: "Add an answer" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByRole("button", { name: "Add an answer" }).click();
  await expect(noteBox(page)).not.toHaveValue("");

  await page.getByRole("button", { name: /Test Owner/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await openTab(page, "Knowledge");
  await expect(page.getByText("Nothing added yet.")).toBeVisible();
  await expect(noteBox(page)).toHaveValue("");
  await page.getByRole("button", { name: /^Chat with/ }).click();
  await expect(page.getByRole("textbox", { name: "Message", exact: true })).toHaveValue("");
  await expect(page.getByRole("log").getByText("Do you sell giftcards?")).toHaveCount(0);
});

test("the list says when web pages were checked, and if one can't be read", async ({ page }) => {
  const entry = { kind: "url", title: null, content: null, pieces: 2, updated_at: "2026-12-20T12:00:00Z" };
  await page.route("**/api/contexts", (route) => route.fulfill({ json: { contexts: [
    { ...entry, id: "1", source: "https://pine.example/menu", checked_at: new Date().toISOString(), failing_since: null },
    { ...entry, id: "2", source: "https://pine.example/hours", checked_at: new Date().toISOString(), failing_since: "2026-12-24T12:00:00Z" },
  ] } }));
  await signIn(page);
  await openTab(page, "Knowledge");
  await expect(page.getByText("Web page · 2 pieces · checked today")).toBeVisible();
  await expect(page.getByText(/^Couldn't be read since .*24.*Your bot uses the copy from .*20/)).toBeVisible();
});

test("the setup panel never scrolls sideways", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Look", exact: true }).click();
  const panel = page.locator("#setup-panel");
  for (const width of [1366, 1130, 900]) {
    await page.setViewportSize({ width, height: 850 });
    for (const name of ["Your bot", "Knowledge", "Stats"]) {
      await openTab(page, name);
      const extra = await panel.evaluate((element) => element.scrollWidth - element.clientWidth);
      expect(extra, `${name} at ${width} pixels`).toBe(0);
    }
  }
});
