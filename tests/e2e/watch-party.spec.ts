import { expect, test } from "@playwright/test";

test.describe("Swipeflix multiplayer watch party", () => {
  test("host and guest create, join, configure rules, swipe TMDB deck, and reach match results", async ({
    browser,
  }) => {
    const hostContext = await browser.newContext();
    const guestContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    const guestPage = await guestContext.newPage();

    try {
      // 1. Host creates a room
      await hostPage.goto("/join-room");
      await hostPage.fill("#nickname-input", "HostAlex");
      await hostPage.getByRole("button", { name: "Create a Room" }).click();

      const codeText = await hostPage
        .locator('[role="dialog"] span.tracking-widest')
        .innerText();
      const roomCode = codeText.trim();
      expect(roomCode).toMatch(/^FLIX-\d{4}$/);

      await hostPage
        .getByRole("button", { name: "Launch Watch Party Room" })
        .click();
      await hostPage.waitForURL(/\/lobby\?/);
      await expect(hostPage.getByText(roomCode).first()).toBeVisible();

      // 2. Host configures rules (10 movies, Unanimous Sprint)
      await hostPage.getByRole("button", { name: "Host Controls" }).click();
      await hostPage.waitForURL(/\/rules\?/);
      await hostPage.getByRole("button", { name: "Set limit to 10 Quick" }).click();
      await hostPage.getByRole("button", { name: /Save & Back to Lobby/i }).click();
      await hostPage.waitForURL(/\/lobby\?/);
      await expect(hostPage.getByText("10 Movies")).toBeVisible();

      // 3. Guest joins the same room
      await guestPage.goto("/join-room");
      await guestPage.fill("#room-code-input", roomCode);
      await guestPage.fill("#nickname-input", "GuestSam");
      await guestPage.getByRole("button", { name: "Join Room" }).click();
      await guestPage.waitForURL(/\/guest-lobby\?/);

      // Both lobbies should reflect 2/8 players via polling
      await expect(hostPage.getByText("2 of 8 Ready")).toBeVisible({
        timeout: 10_000,
      });
      await expect(guestPage.getByText("2 of 8 Ready")).toBeVisible({
        timeout: 10_000,
      });

      // 4. Host starts the game -> TMDB trending deck is fetched and both enter /swiping
      await hostPage.getByRole("button", { name: "START SWIPING" }).click();
      await hostPage.waitForURL(/\/swiping\?/, { timeout: 20_000 });
      await guestPage.waitForURL(/\/swiping\?/, { timeout: 20_000 });

      // Wait for TMDB poster image to render on both clients
      await expect(hostPage.locator("img").first()).toBeVisible({
        timeout: 15_000,
      });
      await expect(guestPage.locator("img").first()).toBeVisible({
        timeout: 15_000,
      });

      // 5. Both players swipe right through cards until unanimous match triggers /results
      const swipeUntilResults = async (page: typeof hostPage) => {
        for (let i = 0; i < 10; i++) {
          if (page.url().includes("/results")) return;
          const watchBtn = page.getByRole("button", {
            name: /Want to Watch/i,
          });
          if (await watchBtn.isVisible().catch(() => false)) {
            await watchBtn.click();
          }
          await page.waitForTimeout(450);
          if (page.url().includes("/results")) return;
        }
      };

      await Promise.all([
        swipeUntilResults(hostPage),
        swipeUntilResults(guestPage),
      ]);

      await hostPage.waitForURL(/\/results\?/, { timeout: 15_000 });
      await guestPage.waitForURL(/\/results\?/, { timeout: 15_000 });

      // 6. Verify real TMDB results screen
      await expect(hostPage.getByText("#1 WINNER")).toBeVisible({
        timeout: 10_000,
      });
      await expect(guestPage.getByText("#1 WINNER")).toBeVisible({
        timeout: 10_000,
      });
      await expect(hostPage.getByText("2 of 2 Swiped Right")).toBeVisible({
        timeout: 10_000,
      });
    } finally {
      await hostContext.close();
      await guestContext.close();
    }
  });
});
