import { type Page, expect, test } from "@playwright/test";

const click = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

async function expectSettled(page: Page, from: string, search: string) {
  await expect(page.getByTestId("from")).toHaveText(from);
  await expect(page.getByTestId("from-skeleton")).toHaveCount(0);
  await expect(page.getByTestId("kept")).toHaveText(from);
  await expect(page.getByTestId("kept-pending")).toHaveText("no");
  await expect(page.getByTestId("selected")).toHaveText(from);
  await expect
    .poll(() => decodeURIComponent(new URL(page.url()).search))
    .toBe(search);
}

const getRender = (page: Page) =>
  page.getByTestId("from").getAttribute("data-render");

function countRequests(page: Page) {
  const requests = { count: 0 };
  page.on("request", (request) => {
    if (request.headers()["rsc"]) requests.count++;
  });
  return requests;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/filters?from=a");
  await expectSettled(page, "a", "?from=a");
  await page.waitForLoadState("networkidle");
});

test("shows the skeleton for a new filter and updates the selection instantly", async ({
  page,
}) => {
  await click(page, "from b");
  await expect(page.getByTestId("selected")).toHaveText("b", { timeout: 200 });
  await expect(page.getByTestId("from-skeleton")).toBeVisible();
  await expectSettled(page, "b", "?from=b");
});

test("shows visited filters without a request, including the first one", async ({
  page,
}) => {
  await click(page, "from b");
  await expectSettled(page, "b", "?from=b");

  const requests = countRequests(page);
  await click(page, "from a");
  await expectSettled(page, "a", "?from=a");
  await click(page, "from b");
  await expectSettled(page, "b", "?from=b");
  expect(requests.count).toBe(0);
});

test("clears a filter", async ({ page }) => {
  await click(page, "no from");
  await expect(page.getByTestId("from-skeleton")).toBeVisible();
  await expectSettled(page, "none", "");
  await click(page, "from a");
  await expectSettled(page, "a", "?from=a");
  await click(page, "no from");
  await expectSettled(page, "none", "");
});

test("replaces array values instead of appending to them", async ({ page }) => {
  await page.goto("/filters?tag=x");
  await click(page, "tags x y");
  await expect(page.getByTestId("tab")).toHaveText(",x,y");
  expect(new URL(page.url()).search).toBe("?tag=x&tag=y");
});

test("follows browser back and forward", async ({ page }) => {
  await click(page, "from b");
  await expectSettled(page, "b", "?from=b");
  await click(page, "from a");
  await expectSettled(page, "a", "?from=a");
  await click(page, "from c");
  await expectSettled(page, "c", "?from=c");

  for (const from of ["a", "b", "a"]) {
    await page.goBack();
    await expectSettled(page, from, `?from=${from}`);
  }
  for (const from of ["b", "a", "c"]) {
    await page.goForward();
    await expectSettled(page, from, `?from=${from}`);
  }
});

test("shows the right content when going back from another page", async ({
  page,
}) => {
  await click(page, "from b");
  await expectSettled(page, "b", "?from=b");
  await click(page, "from a");
  await expectSettled(page, "a", "?from=a");
  await page.getByRole("link", { name: "other page" }).click();
  await expect(page.getByRole("heading")).toHaveText("Other page");

  await page.goBack();
  await expectSettled(page, "a", "?from=a");
  await page.goBack();
  await expectSettled(page, "b", "?from=b");
});

for (const button of ["refresh", "revalidate"]) {
  test(`${button} updates the page and drops everything cached`, async ({
    page,
  }) => {
    const oldRenderA = await getRender(page);
    await click(page, "from b");
    await expectSettled(page, "b", "?from=b");
    const oldRenderB = await getRender(page);
    await click(page, "from a");
    await expectSettled(page, "a", "?from=a");

    await click(page, button);
    await expect.poll(() => getRender(page)).not.toBe(oldRenderA);
    await expectSettled(page, "a", "?from=a");

    await click(page, "from b");
    await expectSettled(page, "b", "?from=b");
    expect(await getRender(page)).not.toBe(oldRenderB);
  });
}

test("goes back to the right content after a refresh", async ({ page }) => {
  await click(page, "from b");
  await expectSettled(page, "b", "?from=b");
  await click(page, "from a");
  await expectSettled(page, "a", "?from=a");
  await click(page, "from c");
  await expectSettled(page, "c", "?from=c");
  const render = await getRender(page);
  await click(page, "refresh");
  await expect.poll(() => getRender(page)).not.toBe(render);

  for (const from of ["a", "b", "a"]) {
    await page.goBack();
    await expectSettled(page, from, `?from=${from}`);
  }
});

test("handles a filter change while another one is loading", async ({
  page,
}) => {
  await click(page, "from b");
  await click(page, "from c");
  await expectSettled(page, "c", "?from=c");
  await click(page, "from b");
  await expectSettled(page, "b", "?from=b");
});

test("returns to a visited filter while another one is loading", async ({
  page,
}) => {
  await click(page, "from b");
  await click(page, "from a");
  await expectSettled(page, "a", "?from=a");
  // long enough for the abandoned navigation to finish
  await page.waitForTimeout(800);
  await expectSettled(page, "a", "?from=a");
  await click(page, "from b");
  await expectSettled(page, "b", "?from=b");
});

test("keeps sections whose search params did not change", async ({ page }) => {
  const render = await getRender(page);
  await click(page, "tab 1");
  await expect(page.getByTestId("tab-skeleton")).toBeVisible();
  await expect(page.getByTestId("from")).toBeVisible();
  await expect(page.getByTestId("tab")).toHaveText("1,");
  await expectSettled(page, "a", "?from=a&tab=1");
  expect(await getRender(page)).toBe(render);
});

test("keeps the previous content when suspendOnTransition is false", async ({
  page,
}) => {
  await click(page, "from b");
  await expectSettled(page, "b", "?from=b");
  await click(page, "from a");
  await expectSettled(page, "a", "?from=a");
  await click(page, "from c");
  await expect(page.getByTestId("kept-pending")).toHaveText("yes");
  await expect(page.getByTestId("kept")).toHaveText("a");
  await expectSettled(page, "c", "?from=c");
});
