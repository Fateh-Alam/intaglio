import { expect, test, type Locator, type Page } from "@playwright/test";

const desktop = process.env.ETCH_TARGET === "desktop";
const seen = "silvergrain:first-light:1";
const preference = "silvergrain:interface:1";

// Override the global "already seen" fixture for each fresh installation.
test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1280, height: 800 } });

const button = (root: Page | Locator, name: string) => root.getByRole("button", { name, exact: true });
const film = (page: Page) => page.getByRole("dialog", { name: "First Light", exact: true });
const stored = (page: Page, key: string) => page.evaluate(k => localStorage.getItem(k), key);
const exposure = (page: Page) => page.getByRole("slider", { name: "Exposure", exact: true });

async function expectFirebird(page: Page, ev: string) {
  await expect(page.getByText("Firebird", { exact: true })).toBeVisible();
  await expect(page.getByTestId("photo-frame")).toBeVisible();
  await expect(exposure(page)).toHaveAttribute("aria-valuenow", ev);
}

test.describe("Web editor", () => {
  test.skip(desktop, "These routes use the web build.");

  for (const url of ["/editor", "/editor?choose=1", "/editor?sample=1"]) {
    test(`a first visit to ${url} opens directly without First Light`, async ({ page }) => {
      await page.goto(url);
      if (url.includes("sample")) await expectFirebird(page, "0");
      else await expect(page.getByRole("heading", { name: "Bring in a photo" })).toBeVisible();
      await expect(button(page, "Interface · Deadass")).toBeVisible();
      await expect(page.locator('dialog[aria-label="First Light"], dialog[data-scene], .sg-trial, .fl-root')).toHaveCount(0);
      await expect(page.getByTestId("first-light-engine")).toHaveCount(0);
      await expect(page.locator(".op-clay")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Replay First Light", includeHidden: true })).toHaveCount(0);
      expect(await stored(page, seen)).toBeNull();
      expect(await stored(page, preference)).toBeNull();
    });
  }
});

test.describe("Desktop First Light", () => {
  test.skip(!desktop, "Serve the desktop export and set ETCH_TARGET=desktop.");

  async function open(page: Page) {
    await page.goto("/editor/");
    const intro = film(page);
    await expect(intro).toBeVisible();
    await expect(intro).toHaveAttribute("data-scene", "opening");
    await expect(button(intro, "Play film")).toBeVisible();
    await expect(button(intro, "Glitch")).toHaveCount(0);
    await expect(button(intro, "Deadass")).toHaveCount(0);
    return intro;
  }

  test("one play runs every reel and hands the finished Firebird to Develop", async ({ page }) => {
    test.setTimeout(330_000);
    const intro = await open(page);
    await button(intro, "Play film").click();
    await expect(intro).toHaveAttribute("data-scene", "light", { timeout: 15_000 });
    await expect(button(intro, "Glitch")).toHaveCount(0);
    const canvas = intro.getByTestId("first-light-engine");
    const first = await canvas.elementHandle();
    await expect(intro).toHaveAttribute("data-scene", "colour", { timeout: 20_000 });
    await expect(button(intro, "Deadass")).toHaveCount(0);
    await expect(intro).toHaveAttribute("data-frame", "raw", {timeout:20000});
    await expect(intro).toHaveAttribute("data-scene", "style", { timeout: 290_000 });
    await expect(canvas).toHaveAttribute("data-live", "true");
    expect(await canvas.evaluate((node, initial) => node === initial, first)).toBe(true);
    await expect(button(intro, "Glitch")).toHaveAttribute("aria-pressed", "true");
    await expect(button(intro, "Deadass")).toHaveAttribute("aria-pressed", "false");
    expect(await stored(page, preference)).toBeNull();
    expect(await stored(page, seen)).toBeNull();

    await button(intro, "Edit this photo").click();
    await expect(intro).toHaveCount(0);
    await expectFirebird(page, "0.65");
    await expect(button(page, "Interface · Glitch")).toBeVisible();
    expect(await stored(page, preference)).toBe(JSON.stringify("tactile"));
    expect(await stored(page, seen)).toBe("1");
    await exposure(page).press("ArrowRight");
    await expect(exposure(page)).toHaveAttribute("aria-valuetext", "+0.70");
    await button(page, "Undo").click();
    await expect(exposure(page)).toHaveAttribute("aria-valuenow", "0.65");
  });

  test("the opening develops Firebird with a seekable ten-second title", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const intro = await open(page);
    const clay = intro.locator(".op-clay canvas");
    await expect(clay).toBeAttached();
    const engine = intro.getByTestId("first-light-engine");
    const initial = await engine.elementHandle();
    await button(intro, "Play film").click();
    await expect(clay).toBeVisible();
    await button(intro, "Pause film").click();
    const seek = async (ms: number) => {
      const control = intro.getByRole("slider", {name:"Film position"});
      await control.evaluate((el, ms) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, String(ms));
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }, ms);
    };
    const frame = () => clay.evaluate((canvas: HTMLCanvasElement) => {
      const thumbnail = document.createElement("canvas");
      thumbnail.width = 72;
      thumbnail.height = 45;
      thumbnail.getContext("2d")!.drawImage(canvas, 0,0,72,45);
      return thumbnail.toDataURL();
    });
    await seek(-7900);
    const burst = await frame();
    await seek(-1200);
    const endCard = await frame();
    expect(endCard).not.toEqual(burst);
    await seek(-7900);
    expect(await frame()).toEqual(burst);
    await seek(-300);
    await button(intro, "Resume film").click();
    await expect(clay).toHaveCount(0);
    await expect(intro.locator(".fl-type")).toHaveAttribute("data-cue","first");
    expect(await engine.evaluate((el,start) => el === start, initial)).toBe(true);
    await button(intro,"Skip film").click();
    await button(intro,"Replay film").click();
    await expect(clay).toBeVisible();
    await button(intro,"Skip film").click();
    await expect(clay).toHaveCount(0);
    await expect(button(intro,"Glitch")).toBeVisible();
  });

  test("the new clock and replayable stamp keep the same editable print", async ({ page }) => {
    const intro = await open(page);
    await expect(button(intro, "Play film")).toContainText("4:01");
    await button(intro, "Play film").click();
    await button(intro, "Pause film").click();
    const playhead = intro.getByRole("slider", { name: "Film position" });
    // Seek just before the landing. Seeking to the exact end is a skip.
    await playhead.evaluate((input: HTMLInputElement) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, String(Number(input.max) - 700));
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await expect(playhead).toHaveAttribute("aria-valuetext", "4:00");
    await button(intro, "Resume film").click();
    const stamp = button(intro, "Celebrate again");
    await expect(stamp).toBeVisible();
    const print = await intro.getByTestId("first-light-engine").elementHandle();
    await stamp.press("Enter");
    await expect(stamp).toBeFocused();
    const compare = button(intro, "Hold for original");
    await compare.focus();
    await page.keyboard.down("Space");
    await expect(stamp).toBeHidden();
    await page.keyboard.up("Space");
    await expect(stamp).toBeVisible();
    expect(await intro.getByTestId("first-light-engine").evaluate((el, first) => el === first, print)).toBe(true);
    expect(await stored(page, preference)).toBeNull();
    await button(intro, "Edit this photo").click();
    await expectFirebird(page, "0.65");
  });

  test("sound can be muted before playback and the clock holds while paused", async ({ page }) => {
    const intro = await open(page);
    const sound = button(intro, "Sound");
    await expect(sound).toHaveAttribute("aria-pressed", "true");
    await sound.click();
    await expect(sound).toHaveAttribute("aria-pressed", "false");
    await button(intro, "Play film").click();
    const progress = () => intro.locator(".op-progress > i").evaluate(node =>
      new DOMMatrixReadOnly(getComputedStyle(node).transform).a);
    await expect.poll(progress).toBeGreaterThan(0);
    await button(intro, "Pause film").click();
    await expect(intro).toHaveAttribute("data-paused", "true");
    const frozen = await progress();
    await sound.click();
    await expect(sound).toHaveAttribute("aria-pressed", "true");
    // Observe several normal frame intervals without advancing the playhead.
    await page.waitForTimeout(350);
    expect(await progress()).toBe(frozen);
    await button(intro, "Resume film").click();
    await expect.poll(progress).toBeGreaterThan(frozen);
    await button(intro, "Skip film").click();
    await expect(intro).toHaveAttribute("data-scene", "style");
  });

  test("skipping, previewing styles and replaying leave the preference untouched until finish", async ({ page }) => {
    const intro = await open(page);
    await button(intro, "Skip film").click();
    await expect(intro).toHaveAttribute("data-scene", "style");
    await button(intro, "Replay film").click();
    await expect(intro).toHaveAttribute("data-scene", "light");
    await page.keyboard.press("Escape");
    await expect(intro).toHaveAttribute("data-scene", "style");
    await button(intro, "Deadass").click();
    await expect(button(intro, "Deadass")).toHaveAttribute("aria-pressed", "true");
    await expect(button(intro, "Glitch")).toHaveAttribute("aria-pressed", "false");
    expect(await stored(page, preference)).toBeNull();
    await button(intro, "Start empty").click();
    await expect(intro).toHaveCount(0);
    expect(await stored(page, preference)).toBe(JSON.stringify("classic"));
    expect(await stored(page, seen)).toBe("1");

    await page.reload();
    await expect(button(page, "Interface · Deadass")).toBeVisible();
    const replay = button(page, "Replay First Light");
    await expect(replay).toBeVisible();
    await expect(intro).toHaveCount(0);
    await replay.click();
    await expect(intro).toHaveAttribute("data-scene", "opening");
    await button(intro, "Skip film").click();
    await expect(button(intro, "Deadass")).toHaveAttribute("aria-pressed", "true");
    await button(intro, "Glitch").click();
    await expect(button(intro, "Glitch")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(intro).toHaveCount(0);
    expect(await stored(page, preference)).toBe(JSON.stringify("classic"));
    await expect(button(page, "Interface · Deadass")).toBeVisible();
  });

  test("Escape first reaches the choice, then dismisses it without setting an interface", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const intro = await open(page);
    await page.keyboard.press("Escape");
    await expect(intro).toHaveAttribute("data-scene", "style");
    await expect(button(intro, "Start empty")).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(intro).toHaveCount(0);
    expect(await stored(page, seen)).toBe("1");
    expect(await stored(page, preference)).toBeNull();
    await expect(button(page, "Replay First Light")).toBeVisible();
  });

  test("without WebGL the original is visible and Open a photo still opens the file picker", async ({ page }) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
        return type === "webgl" || type === "webgl2" ? null : Reflect.apply(getContext, this, [type, options]);
      } as typeof getContext;
    });
    const intro = await open(page);
    await button(intro, "Skip film").click();
    await expect(intro).toHaveAttribute("data-scene", "style");
    const still = intro.locator('[data-preview="still"]');
    await expect(still.getByRole("status")).toContainText("WebGL");
    const original = still.locator('img[src="/demo.jpg"]');
    await expect(original).toBeVisible();
    await expect(original).toHaveJSProperty("naturalWidth", 2000);
    const picker = page.waitForEvent("filechooser");
    await button(intro, "Open a photo").click();
    await (await picker).setFiles([]);
    await expect(intro).toHaveCount(0);
    await expect(button(page, "Interface · Glitch")).toBeVisible();
  });
});

test.describe("Feature reels", () => {
  test.skip(!desktop, "Serve the desktop export.");
  test("the shutter and paper use one live buffer through the silver and amber wipes", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/editor/");
    const intro = film(page);
    const negative = intro.getByTestId("first-light-engine");
    await expect(negative).toHaveAttribute("data-live", "true");
    const size = () => negative.evaluate((el: HTMLCanvasElement) => [el.width, el.height]);
    const initial = await size();
    await button(intro, "Play film").click();
    // Inspect a reduced copy only after the dissolve. The production path
    // never reads the entire print back into a 2D surface between shots.
    const chroma = () => negative.evaluate((el: HTMLCanvasElement) => {
      const sample = document.createElement("canvas");
      sample.width = 32;
      sample.height = 40;
      const g = sample.getContext("2d")!;
      g.drawImage(el, 0, 0, 32, 40);
      const pixels = g.getImageData(0, 0, 32, 40).data;
      let spread = 0;
      let light = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        light += pixels[i + 1];
        spread += Math.abs(pixels[i] - pixels[i + 2]);
      }
      return light > 32 * 40 * 10 ? spread / (32 * 40) : -1;
    });
    await expect(intro.locator(".fl-type")).toHaveAttribute("data-cue", "silver", { timeout: 23_000 });
    await expect.poll(async () => {
      const value = await chroma();
      return value >= 0 && value < 6;
    }).toBe(true);
    expect(await size()).toEqual(initial);
    await expect(intro.locator(".fl-type")).toHaveAttribute("data-cue", "amber");
    await expect.poll(chroma).toBeGreaterThan(12);
    await button(intro, "Skip film").click();
    await expect(button(intro, "Glitch")).toBeVisible();
    await expect(negative).toHaveAttribute("data-live", "true");
    expect(await size()).toEqual(initial);
    expect(await stored(page, preference)).toBeNull();
  });


  test("the tracking shot crosses the film ribbon, pauses for tools and leaves the canvas intact", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/editor/");
    const intro = film(page);
    const photo = intro.getByTestId("first-light-engine");
    const initial = await photo.elementHandle();
    await expect(photo).toHaveAttribute("data-live", "true");
    await button(intro, "Chapters").click();
    const menu = page.getByRole("dialog", { name: "Film chapters" });
    await menu.locator(".op-content button").filter({ hasText: "Try a stock" }).first().click();
    const ribbon = intro.locator(".op-stock-ribbon");
    const print = intro.locator(".op-photo");
    await expect(ribbon).toBeVisible();
    await expect.poll(() => ribbon.evaluate((el: HTMLCanvasElement) => el.width)).toBeGreaterThan(300);
    const strip = await ribbon.elementHandle();
    await page.keyboard.press("ArrowRight");
    await expect(intro).toHaveAttribute("data-frame", "recipe");
    expect(await ribbon.evaluate((el, start) => el === start, strip)).toBe(true);
    await page.keyboard.press("Space");
    await expect(intro.locator(".op-story h1")).toHaveText("Film recipes");
    await expect(ribbon).toBeHidden();
    await page.keyboard.press("Space");
    await expect(ribbon).toBeVisible();
    expect(await ribbon.evaluate((el, start) => el === start, strip)).toBe(true);
    await button(intro, "Chapters").click();
    await menu.locator(".op-content button").filter({ hasText: "Set the exposure" }).first().click();
    await expect(ribbon).toHaveCount(0);
    const transform = () => print.evaluate(el => getComputedStyle(el).transform);
    const before = await transform();
    await expect.poll(transform).not.toBe(before);
    expect(await photo.evaluate((node, start) => node === start, initial)).toBe(true);
    expect(await stored(page, preference)).toBeNull();
  });

  test("the signed proof survives seeking, pausing and export without altering the sample", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/editor/");
    const intro = film(page);
    await button(intro, "Play film").click();
    const image = intro.getByTestId("first-light-engine");
    const before = await image.elementHandle();
    const playhead = intro.getByRole("slider", {name:"Film position"});
    const lettering = intro.locator(".op-photo svg defs g[id$='-mast'] path");
    for (const [ms, frame] of [[197500, "watermark"], [203000, "proofs"], [207000, "history"], [232500, "draft"], [237000, "export"]] as const) {
      await playhead.evaluate((el, ms) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, String(ms));
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }, ms);
      await expect(intro).toHaveAttribute("data-frame", frame);
      await expect(lettering).toHaveCount(8);
      await button(intro, "Resume film").click();
      await expect(intro.locator(".fl-type")).toHaveAttribute("data-cue", frame);
      await expect(lettering).toHaveCount(8);
      expect(await image.evaluate((el, old) => el === old, before)).toBe(true);
    }
    await button(intro, "Skip film").click();
    await expect(lettering).toHaveCount(0);
    await expect(button(intro, "Glitch")).toBeVisible();
    expect(await stored(page, preference)).toBeNull();
  });

  test("reduced motion keeps the film lab stationary and the style choice last", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/editor/");
    const intro = film(page);
    await button(intro, "Chapters").click();
    const menu = page.getByRole("dialog", { name: "Film chapters" });
    await menu.locator(".op-content button").filter({ hasText: "Film recipes" }).first().click();
    await expect(intro.locator(".op-story h1")).toHaveText("Film recipes");
    await expect(intro.locator(".op-stock-ribbon,.mv-table")).toHaveCount(0);
    await expect(button(intro, "Glitch")).toHaveCount(0);
    await button(intro, "Skip film").click();
    await expect(button(intro, "Deadass")).toBeVisible();
    await expect(intro.locator(".sg-pop,.op-sticker")).toHaveCount(0);
  });

  test("search and audition each library on the original engine without saving an interface", async ({page}) => {
    await page.goto("/editor/");
    const intro = film(page);
    await expect(intro).toBeVisible();
    const canvas = intro.getByTestId("first-light-engine");
    await expect(canvas).toHaveAttribute("data-live","true");
    const first = await canvas.elementHandle();
    await button(intro,"Chapters").click();
    const contents = page.getByRole("dialog",{name:"Film chapters"});
    await contents.getByRole("searchbox").fill("halation");
    await contents.locator(".op-content button").filter({ hasText:"Halation and bloom" }).click();
    await expect(intro).toHaveAttribute("data-frame","glow");
    await button(intro,"Pause film").click();
    await expect(intro.getByText("Separate brightness thresholds")).toBeVisible();
    for(const section of ["Film stocks","Effects","Presets","Studio looks"]){
      await button(intro,"Chapters").click();
      await button(contents,section).click();
      const options = contents.locator(".op-content button");
      expect(await options.count()).toBeGreaterThan(1);
      await options.first().click();
      await expect(intro).toHaveAttribute("data-extra","true");
      await expect(intro.locator(".op-story h1")).toBeVisible();
      await expect(canvas).toHaveAttribute("data-live","true");
      expect(await canvas.evaluate((node, initial) => node === initial, first)).toBe(true);
    }
    await button(intro,"Resume film").click();
    await expect(intro).toHaveAttribute("data-frame","glow");
    expect(await stored(page,preference)).toBeNull();
    await button(intro,"Skip film").click();
    await expect(button(intro,"Glitch")).toBeVisible();
  });

  test("advanced shots are searchable, readable at minimum size and leave the photo untouched", async ({page}) => {
    await page.setViewportSize({ width: 1024, height: 680 });
    // Inspect a fixed beat of each shot even if loading the film ribbon takes
    // longer than the shot itself. The uninterrupted run uses the real clock.
    const start = Date.now();
    await page.clock.install({ time: new Date(start) });
    await page.goto("/editor/");
    const intro = film(page);
    await expect(intro.getByTestId("first-light-engine")).toHaveAttribute("data-live", "true");
    await page.clock.pauseAt(new Date(start + 60_000));
    const frames = [
      ["Object mask", "Object mask", "Edge snap"],
      ["Depth mask", "Depth mask", "Depth falloff"],
      ["Grunge", "Grunge", "Stain and paper"],
      ["Gaussian", "Halation", "Red channel threshold"],
      ["Film recipes", "Film recipes", "Blockbuster"],
      [".slvr", "Save a recipe", "Undo on import"],
      [".silvergrain", "Save as Project", "History and versions"],
      ["WebGL", "On your GPU", "Metal"],
      ["One stop", "One stop", "Linear RGB"],
      ["No AI", "No AI", "No cloud rendering"],
    ];
    for (const [query, title, tool] of frames) {
      await button(intro, "Chapters").click();
      const index = page.getByRole("dialog", { name: "Film chapters" });
      await index.getByRole("searchbox").fill(query);
      await index.locator(".op-content button").filter({ hasText:title }).first().click();
      await page.clock.runFor(100);
      await button(intro, "Pause film").click();
      const story = intro.locator(".op-story");
      await expect(story.locator("h1")).toHaveText(title);
      await expect(story.getByText(tool, {exact:true})).toBeVisible();
      expect(await story.evaluate(el => {
        const box = el.getBoundingClientRect();
        return box.top >= 60 && box.bottom < innerHeight - 60 && el.scrollWidth <= el.clientWidth + 1;
      })).toBe(true);
      await expect(intro.getByTestId("first-light-engine")).toHaveAttribute("data-live", "true");
    }
    expect(await stored(page,preference)).toBeNull();
    await expect(button(intro,"Glitch")).toHaveCount(0);
  });
});
