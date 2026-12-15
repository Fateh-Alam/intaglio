import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const preview = "/editor?sample=1";
const key = "silvergrain:interface:1";
const personalize = async (page: Page) => {
  await page.addInitScript(k => {
    if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify("tactile"));
  }, key);
  await page.goto(preview);
};
const change = async (page: Page, current: "Deadass" | "Glitch") => {
  await page.getByRole("button", {name: "Interface · " + current}).click();
  await page.getByRole("menuitemradio", {name: current === "Deadass" ? /Glitch/ : /Deadass/}).click();
};
const exposure = (page: Page) => page.getByRole("slider", { name: "Exposure", exact: true });

test("tactile Develop preserves precision, undo, reset and the rocker", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await personalize(page);
  const ev = exposure(page);
  await expect(ev).toHaveAttribute("aria-valuenow", "0");
  await expect(ev.locator("[data-thumb]")).toHaveCSS("width", "46px");
  const protect = page.getByRole("switch", { name: "Protect highlights" });
  await expect(protect).toBeDisabled();
  await page.getByRole("button", { name: "Edit Exposure value" }).click();
  const input = page.getByRole("textbox", { name: "Exposure value" });
  await input.fill("0.03");
  await input.press("Enter");
  await expect(ev).toHaveAttribute("aria-valuenow", "0.03");
  await ev.press("ArrowRight");
  await expect(ev).toHaveAttribute("aria-valuetext", "+0.08");
  await ev.press("Backspace");
  await expect(ev).toHaveAttribute("aria-valuenow", "0");
  const thumb = ev.locator("[data-thumb]");
  const box = (await thumb.boundingBox())!;
  const start = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const width = (await ev.boundingBox())!.width;
  await page.mouse.move(start, y);
  await page.mouse.down();
  await page.mouse.move(start + 50, y, { steps: 5 });
  await expect(page.locator(".sg-slider[data-held]")).toHaveCount(1);
  const beforeFine = Number(await ev.getAttribute("aria-valuenow"));
  await page.keyboard.down("Alt");
  await page.mouse.move(start + 50, y);
  await page.mouse.move(start + 70, y, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up("Alt");
  expect(Number(await ev.getAttribute("aria-valuenow")) - beforeFine).toBeCloseTo(20 / width, 2);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(ev).toHaveAttribute("aria-valuenow", "0");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await protect.click();
  await expect(protect).toBeChecked();
  await protect.click();
  await ev.dblclick();
  await expect(ev).toHaveAttribute("aria-valuenow", "0");
  await expect(protect).toBeDisabled();
  await page.getByRole("button", { name: "Look", exact: true }).click();
  await expect(page.getByText("Import LUT", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

for (const mode of ["classic", "tactile"]) {
  test(mode + " keeps the last fine Exposure moves in one undo step", async ({ page }) => {
    await page.addInitScript(({ key, mode }) => {
      localStorage.setItem(key, JSON.stringify(mode));
      // Finish several moves in the same task as the real release, before the
      // editor's capture listener commits the gesture. No render can intervene.
      window.addEventListener("pointerup", (event) => {
        const track = event.target;
        if (!(track instanceof Element) || !track.matches('[role="slider"][aria-label="Exposure"]')) return;
        for (const dx of [5, 10, 15, 20]) {
          track.dispatchEvent(new PointerEvent("pointermove", {
            bubbles: true, pointerId: event.pointerId, pointerType: event.pointerType,
            clientX: event.clientX + dx, clientY: event.clientY, buttons: 1, altKey: true,
          }));
        }
      }, { capture: true, once: true });
    }, { key, mode });
    await page.goto(preview);
    const ev = exposure(page);
    const undo = page.getByRole("button", { name: "Undo", exact: true });
    const redo = page.getByRole("button", { name: "Redo", exact: true });
    await expect(ev).toHaveAttribute("aria-valuenow", "0");
    await ev.locator("[data-thumb]").hover();
    const width = (await ev.boundingBox())!.width;
    await page.mouse.down();
    await expect(page.locator(".sg-slider[data-held]")).toHaveCount(1);
    await page.mouse.up();
    await expect.poll(async () => Number(await ev.getAttribute("aria-valuenow"))).toBeCloseTo(20 / width, 5);
    const finalValue = await ev.getAttribute("aria-valuenow");
    await undo.click();
    await expect(ev).toHaveAttribute("aria-valuenow", "0");
    await expect(undo).toBeDisabled();
    await redo.click();
    await expect(ev).toHaveAttribute("aria-valuenow", finalValue!);
    await expect(redo).toBeDisabled();
  });
}

test("sound is opt-in and stays local, regular editing keeps its original controls", async ({ page }) => {
  await personalize(page);
  const feedback = page.getByRole("button", { name: "Interface · Glitch" });
  const sound = page.getByRole("menuitemcheckbox", { name: "Control sounds" });
  await feedback.click();
  await expect(sound).not.toBeChecked();
  await expect(page.getByText("Trackpad haptics")).toHaveCount(0);
  await sound.click();
  await expect(sound).toBeChecked();
  await page.goto(preview);
  await feedback.click();
  await expect(sound).toBeChecked();
  await sound.click();
  await page.keyboard.press("Escape");
  await expect(sound).toHaveCount(0);
  await change(page, "Glitch");
  await expect(exposure(page)).toBeVisible();
  await expect(page.locator("[data-personality]")).toHaveCount(0);
  await expect(feedback).toHaveCount(0);
});

test("compact tactile controls fit, maintain a visible photo and support reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await personalize(page);
  await expect(exposure(page)).toBeInViewport();
  await expect(page.getByTestId("photo-frame")).toBeInViewport();
  await expect(page.locator(".sg-cap").first()).toHaveCSS("transition-duration", "0s");
  await page.getByRole("button", { name: "Continue anyway" }).click();
  const toggle = page.getByRole("button", { name: "View controls" });
  await expect(page.locator(".sg-view")).toBeHidden();
  await toggle.click();
  await expect(page.getByRole("button", { name: "Show before" })).toBeVisible();
  await expect.poll(async () => {
    const photo = await page.getByTestId("photo-frame").boundingBox();
    const tools = await page.locator(".sg-view").boundingBox();
    return !!photo && !!tools && photo.y + photo.height <= tools.y;
  }).toBe(true);
  await page.getByRole("button", { name: "Zoom level Fit" }).click();
  await expect(page.getByRole("menu")).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.locator(".sg-view")).toBeVisible();
  const file = page.getByRole("button", { name: "File", exact: true });
  await file.click();
  await expect(page.getByRole("menuitem", { name: "Silvergrain guide" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  for (const width of [320, 375, 390, 512, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 680 });
    for (const row of [".sg-top", ".sg-view", ".sg-tasks"]) {
      const collisions = () => page.locator(row).evaluate(element => {
        const boxes = Array.from(element.querySelectorAll("button")).map(button => button.getBoundingClientRect())
          .filter(box => box.width > 0).sort((a, b) => a.left - b.left);
        return boxes.filter((box, i) => box.left < 0 || box.right > innerWidth ||
          (i > 0 && boxes[i - 1].right > box.left + 0.5)).length;
      });
      await expect.poll(collisions, {message: row + " at " + width}).toBe(0);
    }
  }
});

test("trial shares its real sample value, receives a thumbprint, and remembers only the interface", async ({ browser,baseURL }) => {
  const context = await browser.newContext({baseURL, storageState: { cookies: [], origins: [] }});
  try {
    const page = await context.newPage();
    // A returning user can compare the controls separately from First Light.
    await page.addInitScript(() => localStorage.setItem("silvergrain:first-light:1", "1"));
    await page.goto("/editor/");
    await page.getByRole("button", {name:/^Interface ·/}).click();
    await page.getByRole("menuitem", {name:/Compare interfaces/}).click();
    const trial = page.getByRole("dialog", {name:"Choose an interface"});
    await expect(trial.locator("canvas")).toHaveAttribute("data-live","true");
    await trial.getByRole("button",{name:"Glitch"}).click();
    const ev = exposure(page);
    const cap = (await ev.locator("[data-thumb]").boundingBox())!;
    await page.mouse.move(cap.x+cap.width/2, cap.y+cap.height/2);
    await page.mouse.down();
    await page.mouse.move(cap.x+cap.width/2+41, cap.y+cap.height/2, {steps:5});
    await page.mouse.up();
    await expect(trial.getByText("noice.")).toBeVisible();
    const value = await ev.getAttribute("aria-valuenow");
    expect(Number(value)).toBeGreaterThan(0);
    await trial.getByRole("button",{name:"Deadass"}).click();
    await expect(ev).toHaveAttribute("aria-valuenow",value!);
    await trial.getByRole("button",{name:"Use Deadass"}).click();
    await expect(trial).toHaveCount(0);
    await page.goto(preview);
    await expect(exposure(page)).toHaveAttribute("aria-valuenow","0");
    await expect(page.getByRole("button",{name:"Interface · Deadass"})).toBeVisible();
  } finally {await context.close();}
});

test("interface changes keep one live document, one canvas, and one adjustment to undo", async ({page})=>{
  await personalize(page);
  const ev = exposure(page);
  const canvas = page.locator("#main-editor-canvas canvas").first();
  await expect(canvas).toBeVisible();
  const original = await canvas.elementHandle();
  await ev.press("Shift+ArrowRight");
  await change(page,"Glitch");
  await expect(ev).toHaveAttribute("aria-valuenow","0.5");
  await change(page,"Deadass");
  await expect(ev).toHaveAttribute("aria-valuenow","0.5");
  expect(await canvas.evaluate((node, initial) => node === initial,original)).toBe(true);
  await page.getByRole("button",{name:"Undo",exact:true}).click();
  await expect(ev).toHaveAttribute("aria-valuenow","0");
  await expect(page.getByRole("button",{name:"Undo",exact:true})).toBeDisabled();
});

test("the proof fold renders five real previews without saving an audition",async ({page})=>{
  await personalize(page);
  await page.getByRole("button",{name:"Proofs",exact:true}).click();
  const proofs=page.getByRole("radiogroup",{name:"Exposure proofs"});
  await expect(proofs).toHaveAttribute("aria-busy","false",{timeout:30000});
  await expect(proofs.locator("img")).toHaveCount(5);
  await proofs.getByRole("radio").last().click();
  await expect(exposure(page)).toHaveAttribute("aria-valuenow","0");
  await page.locator(".sg-proof-fold").getByRole("button",{name:"Apply",exact:true}).click();
  await expect(exposure(page)).toHaveAttribute("aria-valuenow","0.15");
  await page.getByRole("button",{name:"Undo",exact:true}).click();
  await expect(exposure(page)).toHaveAttribute("aria-valuenow","0");
});

test("switching tasks and keyboard navigation keep the photograph fixed", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await personalize(page);
  const frame = page.getByTestId("photo-frame");
  await expect(frame).toBeVisible();
  const original = await frame.boundingBox();
  const tasks = page.getByRole("navigation", {name:"Workspace tools"});
  for (const name of ["Looks", "Masks", "Text", "Grade", "Effects", "Edit"]) {
    const button = tasks.getByRole("button", { name, exact:true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed","true");
    await expect.poll(() => frame.boundingBox()).toEqual(original);
  }
  await tasks.getByRole("button", { name:"Looks", exact:true }).click();
  await page.keyboard.press("m");
  await expect(tasks.getByRole("button", {name:"Masks"})).toHaveAttribute("aria-pressed","true");
  await expect(page.getByRole("complementary", {name:"Editor library"})).toBeHidden();
  await expect(frame).toBeVisible();
});

test("the same developed photo exports as an identical lossless PNG from either interface", async ({page}) => {
  test.setTimeout(100_000);
  await personalize(page);
  await page.getByRole("button", {name:"Edit Exposure value"}).click();
  const field = page.getByRole("textbox", { name:"Exposure value" });
  await field.fill("0.35");
  await field.press("Enter");
  const exportPhoto = async () => {
    await expect(exposure(page)).toHaveAttribute("aria-valuenow","0.35");
    await page.getByRole("button",{name:"Export",exact:true}).click();
    await page.getByRole("button",{name:"PNG",exact:true}).click();
    const pending = page.waitForEvent("download");
    await page.getByRole("button",{name:"Export Single",exact:true}).click();
    const png = await readFile((await (await pending).path())!);
    expect(png.subarray(0,8).toString("hex")).toBe("89504e470d0a1a0a");
    expect([png.readUInt32BE(16),png.readUInt32BE(20)]).toEqual([2000,2500]);
    return createHash("sha256").update(png).digest("hex");
  };
  const personality = await exportPhoto();
  await change(page,"Glitch");
  expect(await exportPhoto()).toEqual(personality);
});

test("the task menu opens Photo tools with readable labels and leaves the developed image intact", async ({page}) => {
  await personalize(page);
  const ev = exposure(page);
  await ev.press("Shift+ArrowRight");
  await page.getByRole("button", {name:"More tools"}).click();
  await page.getByRole("menuitem", {name:"Photo tools"}).click();
  const modal = page.getByRole("dialog", {name:"Photo tools"});
  await modal.getByLabel("Photo tool", {exact:true}).selectOption("separate");
  const labels = modal.locator(".sg-legend label");
  await expect(labels).toHaveCount(4);
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({width,height:820});
    expect(await labels.evaluateAll(list => list.filter(el=>el.scrollWidth > el.clientWidth + 1).map(el=>el.textContent))).toEqual([]);
    expect(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await page.setViewportSize({width:1280, height:820});
  await expect(ev).toHaveAttribute("aria-valuenow","0.5");
});
