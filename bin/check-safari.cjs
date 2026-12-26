// Run against a disposable room on the deployed site. Requires Playwright WebKit.
const assert = require("node:assert/strict");
const path = require("node:path");
const { webkit, devices } = require("playwright");

async function check(browser) {
  const base = process.argv[2] || "https://quizzical-instrument.com/ogres/";
  const host = await browser.newPage();
  const player = await browser.newPage(devices["iPhone 13"]);
  const errors = [];
  for (const page of [host, player]) {
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(15000);
  }

  await host.goto(new URL("play", base).href);
  await host.locator('label[aria-label="Scene options"]').click();
  await host.locator('.form-scenes input[type=file]').setInputFiles(
    path.resolve(__dirname, "../site/web/media/ogres-desert-catacombs-combat.webp")
  );
  await host.locator('.scene-gallery-thumbnail[data-type=image] label').first().click();
  const map = '#scene-image[href^="blob:"]';
  await host.locator(map).waitFor({ state: "attached" });
  await host.getByText("Start online game", { exact: true }).first().click();
  const status = host.getByText(/Connected \/ /).first();
  const code = (await status.innerText()).split("/")[1].trim();
  const invite = new URL("play?join=" + code, base).href;
  console.log("Invite", invite);

  async function checkScene() {
    const scene = player.locator(".layout[data-user=conn] .layout-scene");
    await scene.waitFor();
    await player.locator(map).waitFor({ state: "attached" });
    const box = await scene.boundingBox();
    assert.ok(box.width > 200 && box.height > 100);
    assert.ok(box.x >= 0 && box.x + box.width <= player.viewportSize().width);
    assert.deepEqual(errors, []);
  }

  await player.goto(base, { waitUntil: "domcontentloaded" });
  await player.locator("[name=join]").fill(code);
  await player.locator("[type=submit]").tap();
  await checkScene();
  // Drive the same pointer sequence as a symmetric two-finger pinch.
  const board = player.locator("svg.scene");
  const camera = board.locator('g[transform^="scale("]').first();
  async function pinch(from, to) {
    await board.evaluate((svg, [from, to]) => {
      const rect = svg.getBoundingClientRect();
      for (const [phase, radius] of [["down", from], ["move", to], ["up", to]]) {
        for (const id of [1, 2]) {
          svg.dispatchEvent(new PointerEvent("pointer" + phase, {
            bubbles: true, cancelable: true, pointerType: "touch",
            pointerId: id, isPrimary: id === 1,
            clientX: rect.left + rect.width / 2 + (id === 1 ? -radius : radius),
            clientY: rect.top + rect.height / 2
          }));
        }
      }
    }, [from, to]);
  }
  await pinch(50, 100);
  await board.locator('g[transform^="scale(2)"]').first().waitFor({ state: "attached" });
  assert.match(await camera.getAttribute("transform"), /^scale\(2\)/);
  await pinch(100, 50);
  await board.locator('g[transform^="scale(1)"]').first().waitFor({ state: "attached" });
  await player.reload();
  await checkScene();
  await player.goto(invite);
  await checkScene();
  console.log("Player joined via form, reload and direct invite with a shared map.");
  if (process.env.CHECK_RETRY) {
    const stalled = await browser.newPage(devices["iPhone 13"]);
    let attempts = 0;
    await stalled.routeWebSocket("**/ogres/ws?join=*", () => { attempts++; });
    await stalled.goto(new URL("play?join=TEST", base).href);
    await stalled.getByText("Joining the room…").waitFor();
    await stalled.getByText(/Connection to the room could not be started/).waitFor({ timeout: 35000 });
    await stalled.getByText("Joining the room…").waitFor({ timeout: 7500 });
    assert.ok(attempts >= 2);
    await stalled.close();
    console.log("Retried a stalled join.");
  }
  if (process.env.HOLD_SECONDS) {
    await player.close();
  }
}

(async () => {
  const browser = await webkit.launch();
  try {
    await check(browser);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
