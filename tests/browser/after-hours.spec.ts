import { expect,test,type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync,strFromU8 } from "fflate";

const click=(page:Page,name:string)=>page.getByRole("button",{name,exact:true}).first().click();
const image=(page:Page)=>page.locator(".ah-edition .sg-bx-stage");
const saved=async (page:Page,name:string)=>{
  const [file]=await Promise.all([page.waitForEvent("download"),click(page,name)]);
  const path=await file.path();
  expect(path).toBeTruthy();
  return readFile(path!);
};

test("a blind pick travels through a custom sleeve, PNG, .slvr and A4 zine",async({page})=>{
  test.setTimeout(150_000);
  const errors:string[]=[];
  page.on("pageerror",error=>errors.push(error.message));
  const requests:string[]=[];
  page.on("request",r=>{if(r.url().includes("/api/editions"))requests.push(r.url())});
  await page.addInitScript(()=>localStorage.setItem("silvergrain:interface:1",JSON.stringify("tactile")));
  await page.goto("/editor/?sample=1&press=1");
  await expect(image(page)).toBeVisible({timeout:40_000});
  await click(page,"Blind Date");
  await expect(page.getByRole("button",{name:"Choose print B"})).toBeVisible({timeout:40_000});
  await page.keyboard.press("a");
  await click(page,"Choose print B");
  await page.keyboard.press("b");
  await page.getByText("Put it on the box",{exact:false}).click();
  await expect(image(page)).toBeVisible({timeout:40_000});
  const title=page.getByLabel("Edition title");
  await title.fill("Good Trouble");
  await click(page,"Clover");
  await click(page,"Bloom");
  const print=await saved(page,"Save artwork");
  expect(print.toString("hex",0,8)).toEqual("89504e470d0a1a0a");
  await expect(page.locator(".sg-fresh-print")).toBeVisible();
  const archive=unzipSync(await saved(page,"Save recipe"));
  const {document,kind}=JSON.parse(strFromU8(archive["manifest.json"]));
  expect(kind).toBe("recipe");
  expect(document.source).toBeFalsy();
  expect(document.recipeBox).toEqual({design:{title:"Good Trouble",paper:4,variant:2},parent:null});
  expect(document.editorSettingsSnapshot.filmEmulation).not.toBe("none");
  await click(page,"Pocket Zine");
  await expect(page.locator(".ah-book canvas").first()).toBeVisible({timeout:45_000});
  await click(page,"Next spread");
  await expect(page.getByText("Pages 2 – 3",{exact:true})).toBeVisible();
  await click(page,"Print layout");
  expect((await saved(page,"Save PDF")).toString("ascii",0,5)).toBe("%PDF-");
  await click(page,"Recipe Press");
  await click(page,"Publish");
  await expect(page.locator(".sg-publish .sg-bx-stage")).toBeVisible({timeout:35_000});
  await expect(page.getByRole("button",{name:"Publish to Silvergrain"})).toBeDisabled();
  await click(page,"Back to Recipe Press");
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test("local Worker shares between independent sessions and credits a remix",async({browser,baseURL})=>{
  test.skip(process.env.SG_TEST_LOCAL_EDITIONS!=="1"||!baseURL||new URL(baseURL).hostname!=="127.0.0.1","Explicit loopback Worker only.");
  test.setTimeout(180_000);
  const sessions=await Promise.all([browser.newContext({baseURL}),browser.newContext({baseURL})]);
  const ids:{id:string;key:string}[]=[];
  const service=process.env.SG_TEST_LOCAL_ORIGIN==="1" && baseURL
    ? new URL("/api/editions",baseURL).href : "http://127.0.0.1:3457/api/editions";
  try{
    for(const context of sessions){
      await context.route("**/api/editions*",route=>route.request().url().startsWith(service)?route.continue():route.abort());
    }
    const first=await sessions[0].newPage();
    const second=await sessions[1].newPage();
    async function share(p:Page,title:string,artist:string){
      await expect(image(p)).toBeVisible({timeout:40_000});
      await p.getByLabel("Edition title").fill(title);
      await click(p,"Publish");
      const view=p.locator(".sg-publish");
      await expect(view.locator(".sg-bx-stage")).toBeVisible({timeout:40_000});
      await view.getByPlaceholder("Anonymous").fill(artist);
      await view.getByRole("checkbox").check();
      const [response]=await Promise.all([
        p.waitForResponse(r=>r.url()===service&&r.request().method()==="POST"),
        click(p,"Publish to Silvergrain")
      ]);
      expect(response.status()).toBe(201);
      const payload=response.request().postDataJSON();
      expect(Object.keys(payload).sort()).toEqual(["author","design","look","parent"]);
      expect(JSON.stringify(payload)).not.toMatch(/data:image|blob:|\.jpg|maskPlateId|lutTexture|watermark|exposure-|cameraMetadata/);
      const {edition,key}=await response.json();
      ids.push({id:edition.id,key});
      return edition;
    }
    await first.goto("/editor/?sample=1&press=1");
    const original=await share(first,"First box","Photographer");
    await first.close();
    await second.goto("/recipes?id="+original.id);
    await expect(second.getByRole("heading",{name:"First box"})).toBeVisible();
    const zip=unzipSync(await saved(second,"Save .slvr"));
    const portable=JSON.parse(strFromU8(zip["manifest.json"]));
    expect(portable.document.publicEdition).toBe(true);
    expect(portable.document.recipeBox.parent).toBe(original.id);
    expect(portable.document.source).toBeFalsy();
    expect(portable.assets).toEqual([]);
    await second.getByText("Remix on Firebird").click();
    await click(second,"Remix in Recipe Press");
    const child=await share(second,"New light","Second photographer");
    expect(child.parent).toBe(original.id);
    await click(second,"View edition");
    await click(second,"See the original edition");
    await expect(second.getByRole("heading",{name:"First box"})).toBeVisible();
    const shelf=second.locator(".ah-dialog .sg-shelf");
    await shelf.getByText("Open a shared recipe",{exact:true}).click();
    const link=shelf.getByLabel("Recipe link or ID");
    await link.fill("https://example.org/not-a-recipe");
    await click(second,"Open edition");
    await expect(shelf.getByRole("alert")).toContainText("edition ID");
    await link.fill("https://silvergrain.fatehalam.com/recipes?id="+child.id);
    await click(second,"Open edition");
    await expect(shelf.getByRole("heading",{name:"New light"})).toBeVisible();
  }finally{
    for(const {id,key} of ids.reverse()){
      const res=await sessions[0].request.delete(service+"?id="+id,{headers:{Authorization:"Bearer "+key}});
      expect(res.ok()).toBeTruthy();
    }
    for(const session of sessions)await session.close();
  }
});
