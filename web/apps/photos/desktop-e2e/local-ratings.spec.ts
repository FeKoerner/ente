import type { Locator, Page, TestInfo } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createAccount, signUp } from "../../../e2e/fixtures/account";
import { expect, rendererURL, test } from "../../../e2e/fixtures/desktop";

test.describe.configure({ mode: "serial" });
test.use({ actionTimeout: 15_000 });
test.skip(
    process.platform != "darwin" && !process.env.ENTE_E2E_LOCAL_RATINGS,
    "Local ratings are available only on macOS",
);

const colors = ["royalblue", "seagreen", "tomato", "goldenrod"];

let page: Page;
let thumbnails: Locator;

/** The rating shown on each thumbnail, in the order that they appear. */
const expectRatings = (ratings: number[]) =>
    expect
        .poll(() =>
            thumbnails.evaluateAll((elements) =>
                elements.map((element) =>
                    Number(
                        /(\d) star/.exec(
                            element
                                .querySelector('[role="img"]')
                                ?.getAttribute("aria-label") ?? "",
                        )?.[1] ?? 0,
                    ),
                ),
            ),
        )
        .toEqual(ratings);

/** The flag shown on each thumbnail, in the order that they appear. */
const expectFlags = (flags: (string | undefined)[]) =>
    expect
        .poll(() =>
            thumbnails.evaluateAll((elements) =>
                elements.map(
                    (element) =>
                        /Picked|Rejected/.exec(
                            element
                                .querySelector('[role="img"]')
                                ?.getAttribute("aria-label") ?? "",
                        )?.[0],
                ),
            ),
        )
        .toEqual(flags);

const toggleSelection = async (index: number) => {
    const thumbnail = thumbnails.nth(index);
    await thumbnail.hover();
    await thumbnail.getByRole("checkbox").click();
};

const chip = (name: string, group = "Filter by rating") =>
    page
        .getByRole("group", { name: group })
        .getByRole("button", { name, exact: true });

const sortBy = async (name: string) => {
    await page.getByRole("button", { name: "Sort by rating" }).click();
    await page.getByRole("menuitemradio", { name }).click();
};

const createPhotos = async (testInfo: TestInfo) => {
    const images = await page.evaluate(
        (colors) =>
            colors.map((color) => {
                const canvas = document.createElement("canvas");
                canvas.width = 1200;
                canvas.height = 900;
                const context = canvas.getContext("2d")!;
                context.fillStyle = color;
                context.fillRect(0, 0, canvas.width, canvas.height);
                return canvas.toDataURL().split(",")[1]!;
            }),
        colors,
    );
    return Promise.all(
        images.map(async (image, i) => {
            const photo = testInfo.outputPath(`IMG-2020010${4 - i}-WA0000.png`);
            await writeFile(photo, Buffer.from(image, "base64"));
            return photo;
        }),
    );
};

test("sets up an account with photos", async ({ desktopPage }, testInfo) => {
    page = desktopPage;
    thumbnails = page
        .locator('.photo-list input[type="checkbox"] + img')
        .locator("..");
    await signUp(page, createAccount(), rendererURL("/signup"));
    await page
        .getByRole("button", { name: "Continue with 10 GB plan" })
        .click();
    await expect(page).toHaveURL(/\/gallery$/);

    await page.getByRole("button", { name: "Upload", exact: true }).click();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Files", exact: true }).click();
    await (await chooser).setFiles(await createPhotos(testInfo));
    await page
        .getByRole("dialog")
        .filter({ has: page.getByText("Upload to album", { exact: true }) })
        .getByRole("button", { name: /^Uncategorized\b/ })
        .click();
    await page
        .getByRole("button", { name: "Start upload", exact: true })
        .click();
    const uploadComplete = page.getByText("Upload complete", { exact: true });
    await expect(uploadComplete).toBeVisible({ timeout: 60_000 });
    await uploadComplete
        .locator("../..")
        .getByRole("button", { name: "Close", exact: true })
        .click();
    await expect(thumbnails).toHaveCount(colors.length);
});

test("rates selected photos with number keys, without using the network", async () => {
    const requests: string[] = [];
    let lastRequestTime = Date.now();
    page.on("request", (request) => {
        if (!/^https?:/.test(request.url())) return;
        requests.push(request.url());
        lastRequestTime = Date.now();
    });
    // Let the sync that follows the upload finish.
    await expect
        .poll(() => Date.now() - lastRequestTime, { timeout: 30_000 })
        .toBeGreaterThan(3000);
    requests.length = 0;

    await page.keyboard.press("2");
    await expectRatings([0, 0, 0, 0]);

    await toggleSelection(0);
    await page.keyboard.press("5");
    await expectRatings([5, 0, 0, 0]);
    await toggleSelection(0);
    await toggleSelection(1);
    await toggleSelection(2);
    await page.keyboard.press("3");
    await expectRatings([5, 3, 3, 0]);
    await toggleSelection(2);
    await page.keyboard.press("0");
    await page.keyboard.press("Alt+4");
    await expectRatings([5, 0, 3, 0]);
    await page.keyboard.press("3");
    await page.keyboard.press("Escape");
    await expectRatings([5, 3, 3, 0]);

    expect(requests).toEqual([]);
});

test("rates from the context menu", async () => {
    await thumbnails.nth(3).click({ button: "right" });
    const menu = page.getByRole("menu");
    await menu.getByRole("button", { name: "Rate 1 star" }).click();
    await expect(menu).toBeHidden();
    await expectRatings([5, 3, 3, 1]);

    await thumbnails.nth(3).click({ button: "right" });
    await menu.getByRole("button", { name: "Rate 1 star" }).click();
    await expectRatings([5, 3, 3, 0]);
});

test("ignores number keys typed in a text field", async () => {
    await toggleSelection(3);
    const search = page.getByRole("combobox", { name: "Search" });
    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.type("4");
    await expect(search).toHaveValue("4");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expectRatings([5, 3, 3, 0]);
    await page.keyboard.press("Escape");
});

/** The ratings that are switched on in the filter. */
const expectFilter = async (ratings: string[]) => {
    const pressed = page
        .getByRole("group", { name: "Filter by rating" })
        .locator('[aria-pressed="true"]')
        .filter({ hasNotText: "Include higher" });
    await expect(pressed).toHaveText(ratings);
};

test("filtering by a rating includes the higher ones", async () => {
    await expect(chip("Include higher")).toHaveAttribute(
        "aria-pressed",
        "true",
    );
    await chip("1 star").click();
    await expectFilter(["1", "2", "3", "4", "5"]);
    await expectRatings([5, 3, 3]);
    await chip("3 stars").click();
    await expectFilter(["1", "2", "4", "5"]);
    await expectRatings([5]);

    await chip("Include higher").click();
    await expectFilter(["1", "2", "4", "5"]);
    await page.getByRole("button", { name: "Clear filter" }).click();
    await chip("1 star").click();
    await expectFilter(["1"]);

    // The choice is kept, unlike the filter.
    await page.reload();
    await expect(thumbnails).toHaveCount(4);
    await expect(chip("Include higher")).toHaveAttribute(
        "aria-pressed",
        "false",
    );
    await expectFilter([]);
});

test("inverts the rating filter", async () => {
    await expect(chip("Invert stars")).toBeDisabled();
    await chip("3 stars").click();
    await chip("Invert stars").click();
    await expectFilter(["Unrated", "1", "2", "4", "5"]);
    await expectRatings([5, 0]);
    await chip("Invert stars").click();
    await expectFilter(["3"]);
    await expectRatings([3, 3]);
    await page.getByRole("button", { name: "Clear filter" }).click();
    await expectRatings([5, 3, 3, 0]);
});

test("filters, and selects only the matching photos", async () => {
    await chip("3 stars").click();
    await expectRatings([3, 3]);
    await expect(page.getByText("2 of 4", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Select filtered" }).click();
    await expect(
        page.getByRole("toolbar", { name: "2 selected" }),
    ).toBeVisible();

    await chip("3 stars").click();
    await expect(thumbnails).toHaveCount(4);
    await expect(
        page.getByRole("toolbar", { name: "2 selected" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");

    await chip("4 stars").click();
    await expect(
        page.getByText("No items here match the filter"),
    ).toBeVisible();
    await chip("Unrated").click();
    await expectRatings([0]);
    await page.getByRole("button", { name: "Clear filter" }).click();
    await expectRatings([5, 3, 3, 0]);
});

test("sorts by rating", async () => {
    await sortBy("Lowest rated first");
    await expectRatings([0, 3, 3, 5]);
    await sortBy("Highest rated first");
    await expectRatings([5, 3, 3, 0]);
});

test("rates in the viewer without moving the photo", async () => {
    await thumbnails.first().click();
    const viewer = page.locator(".pswp");
    const counter = viewer.locator(".pswp__counter");
    await expect(counter).toHaveText("1 / 4");
    const star = (count: number) =>
        viewer.getByRole("button", {
            name: `Rate ${count} star${count == 1 ? "" : "s"}`,
        });
    await expect(star(5)).toHaveAttribute("aria-pressed", "true");

    // The viewer ignores shortcuts until its opening animation ends.
    await expect(async () => {
        await page.keyboard.press("1");
        await expect(star(1)).toHaveAttribute("aria-pressed", "true", {
            timeout: 500,
        });
    }).toPass();
    await expect(counter).toHaveText("1 / 4");

    await page.keyboard.press("ArrowRight");
    await expect(counter).toHaveText("2 / 4");
    await expect(star(3)).toHaveAttribute("aria-pressed", "true");
    await star(4).click();
    await expect(star(4)).toHaveAttribute("aria-pressed", "true");

    await page.keyboard.press("Escape");
    await expect(viewer).toBeHidden();
    await expectRatings([4, 3, 1, 0]);
    await sortBy("Default order");
    await expectRatings([1, 4, 3, 0]);
});

test("flags selected photos with P, R and U, keeping their ratings", async () => {
    await page.keyboard.press("p");
    await expectFlags([undefined, undefined, undefined, undefined]);

    await toggleSelection(0);
    await toggleSelection(3);
    await page.keyboard.press("p");
    await toggleSelection(0);
    await toggleSelection(1);
    await page.keyboard.press("r");
    await expectFlags(["Picked", "Rejected", undefined, "Rejected"]);
    await toggleSelection(1);
    await page.keyboard.press("u");
    await page.keyboard.press("Escape");
    await expectFlags(["Picked", "Rejected", undefined, undefined]);
    await expectRatings([1, 4, 3, 0]);
});

test("flags from the context menu", async () => {
    await thumbnails.nth(3).click({ button: "right" });
    const menu = page.getByRole("menu");
    await menu.getByRole("button", { name: "Pick", exact: true }).click();
    await expect(menu).toBeHidden();
    await page.keyboard.press("Escape");
    await expectFlags(["Picked", "Rejected", undefined, "Picked"]);
});

test("filters by flag along with rating, and selects the matches", async () => {
    await chip("Picked", "Filter by flag").click();
    await expectRatings([1, 0]);
    await chip("1 star").click();
    await expectRatings([1]);
    await expect(page.getByText("1 of 4", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Clear filter" }).click();
    await expect(thumbnails).toHaveCount(4);

    await chip("Rejected", "Filter by flag").click();
    await page.getByRole("button", { name: "Select filtered" }).click();
    await expect(
        page.getByRole("toolbar", { name: "1 selected" }),
    ).toBeVisible();
    // Selecting is all that it does.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Clear filter" }).click();
    await expect(thumbnails).toHaveCount(4);
});

test("filters by Ente's favorites along with rating", async () => {
    const favorites = page.getByRole("button", {
        name: "Favorites",
        pressed: false,
    });
    await toggleSelection(0);
    await toggleSelection(1);
    await page
        .getByRole("toolbar", { name: "2 selected" })
        .getByRole("button", { name: "Favorite", exact: true })
        .click();
    await expect(page.getByRole("toolbar", { name: "selected" })).toBeHidden();

    await favorites.click();
    await expectRatings([1, 4]);
    await chip("4 stars").click();
    await expectRatings([4]);
    await chip("4 stars").click();
    await expectRatings([1, 4]);

    // A photo that is no longer a favorite stays until the viewer is closed.
    await thumbnails.first().click();
    const viewer = page.locator(".pswp");
    const counter = viewer.locator(".pswp__counter");
    const unfavorite = viewer.locator("#pswp__icn-favorite-fill");
    await expect(counter).toHaveText("1 / 2");
    await expect(async () => {
        await page.keyboard.press("l");
        await expect(unfavorite).toBeHidden({ timeout: 2000 });
    }).toPass();
    await expect(counter).toHaveText("1 / 2");
    await page.keyboard.press("Escape");
    await expect(viewer).toBeHidden();
    await expectRatings([4]);
    await page.getByRole("button", { name: "Clear filter" }).click();
    await expectRatings([1, 4, 3, 0]);
});

test("flags in the viewer", async () => {
    await thumbnails.nth(1).click();
    const viewer = page.locator(".pswp");
    const flag = (name: string) =>
        viewer.getByRole("button", { name, exact: true });
    await expect(flag("Reject")).toHaveAttribute("aria-pressed", "true");
    // The viewer ignores shortcuts until its opening animation ends.
    await expect(async () => {
        await page.keyboard.press("p");
        await expect(flag("Pick")).toHaveAttribute("aria-pressed", "true", {
            timeout: 500,
        });
    }).toPass();
    await page.keyboard.press("u");
    await expect(flag("Unflag")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("r");
    await expect(flag("Reject")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("ArrowRight");
    await expect(flag("Unflag")).toHaveAttribute("aria-pressed", "true");
    await flag("Pick").click();
    await expect(flag("Pick")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(viewer).toBeHidden();
    await expectFlags(["Picked", "Rejected", "Picked", "Picked"]);
    await expectRatings([1, 4, 3, 0]);
});

test("hiding ratings and flags keeps them, and turns off their shortcuts", async () => {
    const toggle = async () => {
        await page.getByRole("button", { name: "Settings" }).click();
        await page.getByText("Preferences", { exact: true }).click();
        await page.getByRole("switch", { name: "Ratings and flags" }).click();
        await page.reload();
        await expect(thumbnails).toHaveCount(4);
    };

    await toggle();
    await expectRatings([0, 0, 0, 0]);
    await expectFlags([undefined, undefined, undefined, undefined]);
    await expect(chip("Unrated")).toBeHidden();
    await toggleSelection(3);
    await page.keyboard.press("5");
    await page.keyboard.press("r");

    await toggle();
    await expectRatings([1, 4, 3, 0]);
    await expectFlags(["Picked", "Rejected", "Picked", "Picked"]);
});

test("saves ratings and flags in a local database", async ({ desktopApp }) => {
    const userData = await desktopApp.evaluate(
        ({ app }: { app: { getPath: (name: string) => string } }) =>
            app.getPath("userData"),
    );
    const db = new DatabaseSync(path.join(userData, "local-metadata.db"), {
        readOnly: true,
    });
    const rows = db
        .prepare("SELECT rating, flag FROM file_metadata ORDER BY rating")
        .all();
    db.close();
    expect(rows.map(({ rating, flag }) => [rating, flag])).toEqual([
        [0, 1],
        [1, 1],
        [3, 1],
        [4, -1],
    ]);
});
