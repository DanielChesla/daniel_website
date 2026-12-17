// Group: Mentoring/Training Labs — Atlantic Crossing (the game), walked through from title screen to the end of a voyage.
// The game is random, so the walk-through answers whatever comes up instead of expecting a fixed story.
const { test, expect } = require("@playwright/test");

const URL = "/atlantic-crossing/";

test.describe("Atlantic Crossing", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(URL);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test("title screen offers a new voyage, the guide, the history and the roll", async ({ page }) => {
    await expect(page.getByTestId("ac-atlantic-crossing-h1-1")).toHaveText("Atlantic Crossing");
    for (const id of ["ac-new-button-1", "ac-page-how-button-1", "ac-page-history-button-1", "ac-page-scores-button-1", "ac-back-to-site-link-1"]) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    await expect(page.getByTestId("ac-continue-button-1")).toHaveCount(0);
    await page.getByTestId("ac-page-how-button-1").click();
    await expect(page.getByTestId("ac-page-main-1")).toContainText("How to sail");
    await page.keyboard.press("1"); // number keys choose
    await expect(page.getByTestId("ac-title-main-1")).toBeVisible();
  });

  test("quick start fits out a ship at random and is ready to weigh anchor", async ({ page }) => {
    await page.getByTestId("ac-quick-button-1").click();
    await expect(page.getByTestId("ac-step-h2-1")).toHaveText("Muster");
    await expect(page.getByTestId("ac-quick-note-p-1")).toBeVisible();
    await expect(page.getByTestId("ac-problems-ul-1")).toHaveCount(0);
    await expect(page.getByTestId("ac-weigh-anchor-button-1")).toBeEnabled();
    // everything can still be changed
    await page.getByTestId("ac-back-button-1").click();
    await expect(page.getByTestId("ac-step-h2-1")).toHaveText("The chandler");
    await expect(page.getByTestId("ac-buy-biscuit-number-1")).not.toHaveValue("0");
    await page.getByTestId("ac-next-button-1").click();
    await page.getByTestId("ac-weigh-anchor-button-1").click();
    await expect(page.getByTestId("ac-voyage-main-1")).toBeVisible();
    await expect(page.getByTestId("ac-entry-div-1")).toContainText("Weighed anchor");
    // a second quick start asks before giving up the voyage in progress
    await page.keyboard.press("Escape");
    await page.getByTestId("ac-leave-button-1").click();
    await page.getByTestId("ac-quick-button-1").click();
    await expect(page.getByTestId("ac-modal-div-1")).toContainText("Begin a new voyage?");
    await page.getByTestId("ac-newyes-button-1").click();
    await expect(page.getByTestId("ac-step-h2-1")).toHaveText("Muster");
    await expect(page.getByTestId("ac-weigh-anchor-button-1")).toBeEnabled();
  });

  test("setup: the ship will not sail until the company, the money and the stores are in order", async ({ page }) => {
    await page.getByTestId("ac-new-button-1").click();
    await expect(page.getByTestId("ac-step-h2-1")).toHaveText("Yourself");
    await expect(page.getByTestId("ac-next-button-1")).toBeDisabled();
    await page.getByTestId("ac-your-name-text-1").fill("Test Leader");
    await page.getByTestId("ac-bg-merchant-button-1").click();
    await page.getByTestId("ac-next-button-1").click();

    await expect(page.getByTestId("ac-step-h2-1")).toHaveText("The voyage");
    await page.getByTestId("ac-port-plymouth-button-1").click();
    await page.getByTestId("ac-dest-newfoundland-button-1").click();
    await page.getByTestId("ac-route-north-button-1").click();
    await page.getByTestId("ac-month-may-button-1").click();
    await expect(page.getByTestId("ac-month-may-button-1")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("ac-next-button-1").click();

    await expect(page.getByTestId("ac-next-button-1")).toBeDisabled(); // no ship yet
    await page.getByTestId("ac-ship-merchantman-button-1").click();
    await expect(page.getByTestId("ac-balance-td-1")).toHaveText("£542"); // 800 - 210 charter - 24 seamen at £2
    await page.getByTestId("ac-next-button-1").click();

    await expect(page.getByTestId("ac-step-h2-1")).toHaveText("The company");
    await page.getByTestId("ac-next-button-1").click();
    await page.getByTestId("ac-next-button-1").click();
    await page.getByTestId("ac-next-button-1").click();
    await expect(page.getByTestId("ac-step-h2-1")).toHaveText("Muster");
    await expect(page.getByTestId("ac-problems-ul-1")).toContainText("fewer than 20");
    await expect(page.getByTestId("ac-problems-ul-1")).toContainText("victuals");
    await expect(page.getByTestId("ac-weigh-anchor-button-1")).toBeDisabled();

    // the unfinished setup is kept, and can be picked up from the title screen
    await page.reload();
    await page.getByTestId("ac-continue-button-1").click();
    await expect(page.getByTestId("ac-step-h2-1")).toHaveText("Muster");
  });

  test("a whole voyage: fit out, sail, answer what the sea sends, and reach an ending", async ({ page }) => {
    test.setTimeout(240_000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const t = (id) => page.getByTestId(id);

    await t("ac-new-button-1").click();
    await t("ac-your-name-text-1").fill("Test Leader");
    await t("ac-bg-merchant-button-1").click();
    await t("ac-next-button-1").click();
    await t("ac-dest-newfoundland-button-1").click(); // the shortest crossing
    await t("ac-month-may-button-1").click();
    await t("ac-next-button-1").click();
    await t("ac-ship-merchantman-button-1").click();
    await t("ac-next-button-1").click();

    // take companies aboard until the berths are full
    for (let i = 0; i < 12; i++) {
      const take = page.locator('tr.offered [data-act="gtake"]').first();
      if (!(await take.count())) break;
      await take.click();
      if (await t("ac-note-p-1").count()) break; // "no room for so many"
    }
    await t("ac-next-button-1").click(); // money: no loan, no freight
    await t("ac-next-button-1").click();
    await t("ac-ask-the-master-button-1").click();
    await t("ac-take-advice-button-1").click();
    await expect(t("ac-buy-biscuit-number-1")).not.toHaveValue("0");
    await t("ac-next-button-1").click();
    await expect(t("ac-problems-ul-1")).toHaveCount(0);
    await t("ac-weigh-anchor-button-1").click();

    await expect(t("ac-voyage-main-1")).toBeVisible();
    await expect(t("ac-day-span-1")).toHaveText("0");
    await expect(t("ac-log-ol-1")).toContainText("Weighed anchor");
    // the opening log entry is shown as a pop-up; Esc puts it away without sailing
    await expect(t("ac-entry-div-1")).toContainText("Weighed anchor");
    await page.keyboard.press("Escape");
    await expect(t("ac-entry-div-1")).toHaveCount(0);
    await expect(t("ac-day-span-1")).toHaveText("0");
    // fishing is greyed out before the ship is at sea, and says why
    await expect(t("ac-fish-button-1")).toBeDisabled();
    await expect(t("ac-fish-why-span-1")).toContainText("Not until the ship is at sea");
    const embarked = +(await t("ac-passengers-span-1").innerText());
    expect(embarked).toBeGreaterThanOrEqual(20);

    // controls
    await t("ac-setsail-easy-button-1").click();
    await expect(t("ac-setsail-easy-button-1")).toHaveAttribute("aria-pressed", "true");
    await t("ac-setsail-full-button-1").click();
    await t("ac-tab-stores-button-1").click();
    await expect(page.locator(".tabpane")).toContainText("Ship's biscuit");
    await t("ac-tab-ship-button-1").click();
    await expect(page.locator(".tabpane")).toContainText("Hull");

    // the space bar sails a day and shows that day's log entry; pressing it again sails the next
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Space");
    await expect(t("ac-day-span-1")).toHaveText("1");
    await expect(t("ac-modal-div-1")).toBeVisible(); // the day's log entry, or a decision if the day brought one

    // put away whatever the day brought (a decision or a port may come on any day) without sailing on
    const clearDeck = async () => {
      for (let i = 0; i < 12; i++) {
        if (await t("ac-entry-close-button-1").count()) { await t("ac-entry-close-button-1").click(); continue; }
        if (await t("ac-entry-next-button-1").count()) { await t("ac-entry-next-button-1").click(); continue; } // "Continue": something follows
        if (await t("ac-decision-h2-1").count()) { await t("ac-choice-1-button-1").click(); continue; }
        if (await t("ac-stop-h2-1").count()) { await t("ac-leave-port-button-1").click(); continue; }
        break;
      }
    };
    await clearDeck();
    await expect(t("ac-modal-div-1")).toHaveCount(0);
    const day = +(await t("ac-day-span-1").innerText());
    await t("ac-next-day-button-1").click();
    await expect(t("ac-day-span-1")).toHaveText(String(day + 1));
    await expect(t("ac-modal-div-1")).toBeVisible();

    let decisions = 0, stops = 0, entries = 0;
    for (let i = 0; i < 3000; i++) {
      if (await t("ac-end-main-1").count()) break;
      if (await t("ac-entry-h2-1").count()) { entries++; await page.keyboard.press("Space"); continue; }
      if (await t("ac-decision-h2-1").count()) {
        decisions++;
        const title = await t("ac-decision-h2-1").innerText();
        // lie to in storms, stand off at the landfall, decline detours, otherwise take the first choice
        const pick = /Azores|Bermuda/.test(title) ? "ac-choice-2-button-1" : "ac-choice-1-button-1";
        await t(pick).click();
        continue;
      }
      if (await t("ac-stop-h2-1").count()) { stops++; await t("ac-leave-port-button-1").click(); continue; }
      await page.keyboard.press("Space");
    }

    await expect(t("ac-end-main-1")).toBeVisible();
    await expect(t("ac-end-h1-1")).not.toBeEmpty();
    expect(+(await t("ac-score-td-1").innerText())).toBeGreaterThanOrEqual(0);
    await expect(t("ac-full-log-ol-1")).toContainText("Weighed anchor");
    expect(decisions).toBeGreaterThan(0);
    expect(entries).toBeGreaterThan(20);
    expect(errors).toEqual([]);

    // the finished voyage is on the roll, and a new one can be begun
    await t("ac-to-title-button-1").click();
    await expect(t("ac-continue-button-1")).toHaveCount(0);
    await t("ac-page-scores-button-1").click();
    await expect(t("ac-scores-table-1")).toContainText("Test Leader");
  });
});
