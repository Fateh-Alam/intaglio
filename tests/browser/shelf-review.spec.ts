import { expect, test } from "@playwright/test";

test.use({serviceWorkers:"block"});

test("compare an edition on Firebird and send only a review category",async({page})=>{
  test.setTimeout(100_000);
  const id="0".repeat(32);
  const item={id,design:{title:"New moon",paper:2,variant:0},author:"A. Vale",parent:null,
    look:{filmEmulation:"none",brightness:.7},published:100000};
  const reports:string[]=[];
  await page.route("**/api/editions*",async route=>{
    const request=route.request();
    const url=new URL(request.url());
    const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET, POST, OPTIONS"};
    if(request.method()==="OPTIONS")return route.fulfill({status:204,headers});
    if(request.method()==="GET")return route.fulfill({json:{items:[item],before:null},headers});
    reports.push(url.search+"|"+(request.postData()??""));
    await route.fulfill({json:{reported:true},headers});
  });
  await page.goto("/recipes");
  await expect(page.getByRole("heading",{name:"New moon"})).toBeVisible();
  await page.getByRole("button",{name:"Compare on Firebird"}).click({timeout:35_000});
  const comparison=page.getByRole("slider",{name:"Compare original and recipe"});
  await expect(comparison).toBeVisible({timeout:35_000});
  const print=page.locator(".shelf-compare canvas");
  const pixels=()=>print.evaluate((canvas:HTMLCanvasElement)=>{
    const image=canvas.getContext("2d")!.getImageData(0,0,canvas.width,canvas.height).data;
    let sum=0;
    for(let i=0;i<image.length;i+=160)sum+=image[i]+image[i+1]+image[i+2];
    return sum;
  });
  await comparison.press("Home");
  await expect(comparison).toHaveValue("0");
  await expect.poll(pixels).toBeGreaterThan(0);
  const after=await pixels();
  await comparison.press("End");
  await expect(comparison).toHaveValue("100");
  await expect.poll(pixels).toBeLessThan(after);
  await page.getByRole("button",{name:"Back to box"}).click();
  await expect(page.locator(".sg-bx-stage")).toBeVisible();
  await page.getByRole("button",{name:"Report",exact:true}).click();
  await page.getByLabel("What should we review?").selectOption("rights");
  expect(reports).toEqual([]);
  await page.getByRole("button",{name:"Send report"}).click();
  await expect(page.getByText("Flagged for review.")).toBeVisible();
  expect(reports).toEqual(["?id="+id+"&reason=rights|"]);
  await expect(page.getByRole("button",{name:"Reported",exact:true})).toBeDisabled();
});

test("changing a byline clears permission and nothing is published while reviewing",async({page})=>{
  test.setTimeout(90_000);
  const requests:string[]=[];
  await page.route("**/api/editions*",route=>{
    requests.push(route.request().method());
    return route.abort();
  });
  await page.goto("/editor/?sample=1&press=1");
  await expect(page.locator(".ah-edition .sg-bx-stage")).toBeVisible({timeout:40_000});
  await page.getByRole("button",{name:"Publish",exact:true}).click();
  const view=page.locator(".sg-publish");
  await expect(view.locator(".sg-bx-stage")).toBeVisible({timeout:35_000});
  const submit=view.getByRole("button",{name:"Publish to Silvergrain"});
  const consent=view.getByRole("checkbox");
  await expect(consent).toHaveAccessibleName(/Anonymous/);
  await consent.check();
  await expect(submit).toBeEnabled();
  await view.getByPlaceholder("Anonymous").fill("A. Vale");
  await expect(consent).toHaveAccessibleName(/A\. Vale/);
  await expect(consent).not.toBeChecked();
  await expect(submit).toBeDisabled();
  expect(requests).toEqual([]);
});
