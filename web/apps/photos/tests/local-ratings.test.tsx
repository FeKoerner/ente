import type { Electron } from "ente-base/types/ipc";
import type { EnteFile } from "ente-media/file";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useGallerySelection } from "../src/components/gallery/media/use-gallery-selection";
import { useSelectionShortcuts } from "../src/components/gallery/media/use-selection-shortcuts";
import {
    initLocalRatings,
    localRatingsSnapshot,
    logoutLocalRatings,
    setLocalRating,
    setLocalRatingsVisible,
    setRatingFilter,
} from "../src/services/local-ratings";
import {
    commonRating,
    filterAndSortByRating,
    ratingForKeyEvent,
} from "../src/utils/local-ratings";

const origin = vi.hoisted(() => ({ value: "https://api.ente.com" }));
vi.mock("ente-base/origins", () => ({
    apiOrigin: () => Promise.resolve(origin.value),
}));
vi.mock("ente-base/log", () => ({ default: { error: vi.fn() } }));

const files = [1, 2, 3, 4, 5].map((id) => ({
    id,
    ownerID: id == 5 ? 2 : 1,
})) as EnteFile[];
const ratings = new Map([
    [2, 5],
    [3, 1],
    [4, 5],
]);
const ids = (files: EnteFile[]) => files.map(({ id }) => id);

/** Stands in for the database in the desktop app's main process. */
const createStorage = () => {
    const saved = new Map<string, Map<number, number>>();
    const account = (server: string, userID: number) => {
        const key = `${server} ${userID}`;
        if (!saved.has(key)) saved.set(key, new Map());
        return saved.get(key)!;
    };
    return {
        ratings: vi.fn((server: string, userID: number) =>
            Promise.resolve([...account(server, userID)]),
        ),
        setRating: vi.fn(
            (
                server: string,
                userID: number,
                fileIDs: number[],
                rating: number,
            ) => {
                for (const id of fileIDs) {
                    if (rating) account(server, userID).set(id, rating);
                    else account(server, userID).delete(id);
                }
                return Promise.resolve();
            },
        ),
        isVisible: vi.fn(() => Promise.resolve(true)),
        setVisible: vi.fn(() => Promise.resolve()),
    };
};

let storage: ReturnType<typeof createStorage>;

beforeEach(() => {
    origin.value = "https://api.ente.com";
    storage = createStorage();
    globalThis.electron = { localOrganization: storage } as unknown as Electron;
});

afterEach(() => {
    logoutLocalRatings();
    globalThis.electron = undefined;
});

const shownRatings = () => Object.fromEntries(localRatingsSnapshot().ratings);

test("filters by any of the chosen ratings, including unrated", () => {
    const filter = (...filter: number[]) =>
        ids(filterAndSortByRating(files, ratings, filter, undefined));
    expect(filter()).toEqual([1, 2, 3, 4, 5]);
    expect(filter(0)).toEqual([1, 5]);
    expect(filter(5)).toEqual([2, 4]);
    expect(filter(0, 1)).toEqual([1, 3, 5]);
    expect(filter(3)).toEqual([]);
});

test("sorts by rating, retaining the order of files with equal ratings", () => {
    const sort = (files: EnteFile[], sort: "highest" | "lowest") =>
        ids(filterAndSortByRating(files, ratings, [], sort));
    expect(sort(files, "highest")).toEqual([2, 4, 3, 1, 5]);
    expect(sort(files, "lowest")).toEqual([1, 5, 3, 2, 4]);
    expect(sort(files.toReversed(), "highest")).toEqual([4, 2, 3, 5, 1]);
});

test("does nothing to the files unless there is a filter or sort", () => {
    expect(filterAndSortByRating(files, ratings, [], undefined)).toBe(files);
});

test("the common rating of differently rated files is unrated", () => {
    expect(commonRating([2, 4], ratings)).toBe(5);
    expect(commonRating([2, 3], ratings)).toBe(0);
    expect(commonRating([1, 2], ratings)).toBe(0);
});

test("only plain number keys from 0 to 5 are ratings", () => {
    const key = (key: string, modifiers = {}) =>
        ratingForKeyEvent({
            key,
            altKey: false,
            ctrlKey: false,
            metaKey: false,
            ...modifiers,
        });
    expect(["0", "1", "5"].map((k) => key(k))).toEqual([0, 1, 5]);
    expect(["6", "x", "F1", " ", ""].map((k) => key(k))).toEqual(
        Array(5).fill(undefined),
    );
    for (const modifier of ["altKey", "ctrlKey", "metaKey"])
        expect(key("3", { [modifier]: true })).toBeUndefined();
});

test("ratings are unavailable where the app does not provide storage", async () => {
    globalThis.electron = {} as Electron;
    await initLocalRatings(1);
    await setLocalRating([1], 3);
    expect(localRatingsSnapshot().isReady).toBe(false);
    expect(shownRatings()).toEqual({});
});

test("ratings are restored after logging back in, only for that account", async () => {
    await initLocalRatings(1);
    await setLocalRating([1, 2], 4);
    await setLocalRating([2], 0);
    expect(shownRatings()).toEqual({ 1: 4 });

    logoutLocalRatings();
    expect(shownRatings()).toEqual({});
    await initLocalRatings(2);
    expect(shownRatings()).toEqual({});

    origin.value = "https://ente.example.org";
    await initLocalRatings(1);
    expect(shownRatings()).toEqual({});

    origin.value = "https://api.ente.com";
    await initLocalRatings(1);
    expect(shownRatings()).toEqual({ 1: 4 });
});

test("ratings that load after logging out are ignored", async () => {
    const loading = initLocalRatings(1);
    await vi.waitFor(() => expect(storage.ratings).toHaveBeenCalled());
    logoutLocalRatings();
    await loading;
    expect(localRatingsSnapshot().isReady).toBe(false);
});

test("a rating that cannot be saved is undone, without losing others", async () => {
    await initLocalRatings(1);
    await setLocalRating([1], 2);

    storage.setRating.mockRejectedValueOnce(new Error("disk full"));
    const failed = setLocalRating([1, 2], 5);
    expect(shownRatings()).toEqual({ 1: 5, 2: 5 });
    const saved = setLocalRating([3], 3);
    await expect(failed).rejects.toThrow("disk full");
    await saved;
    expect(shownRatings()).toEqual({ 1: 2, 3: 3 });
});

test("ratings turn off if they can be neither saved nor read", async () => {
    await initLocalRatings(1);
    storage.setRating.mockRejectedValueOnce(new Error("disk full"));
    storage.ratings.mockRejectedValueOnce(new Error("disk full"));
    await expect(setLocalRating([1], 5)).rejects.toThrow();
    expect(localRatingsSnapshot().isReady).toBe(false);
});

test("hiding ratings saves the choice and keeps the ratings", async () => {
    await initLocalRatings(1);
    await setLocalRating([1], 2);
    await setLocalRatingsVisible(false);
    expect(storage.setVisible).toHaveBeenCalledWith(false);
    expect(localRatingsSnapshot().isVisible).toBe(false);
    expect(shownRatings()).toEqual({ 1: 2 });

    storage.setVisible.mockRejectedValueOnce(new Error("disk full"));
    await expect(setLocalRatingsVisible(true)).rejects.toThrow();
    expect(localRatingsSnapshot().isVisible).toBe(false);
});

test("logging out resets the filter", async () => {
    await initLocalRatings(1);
    setRatingFilter([5]);
    logoutLocalRatings();
    expect(localRatingsSnapshot().filter).toEqual([]);
});

test("native select all on a filtered view selects only matching files", () => {
    let stage = 0;
    const Harness = () => {
        const visible = filterAndSortByRating(
            files,
            ratings,
            [0, 1],
            undefined,
        );
        const selection = useGallerySelection(visible, 1);
        const selectAll = useSelectionShortcuts({
            source: { mode: "albums", files: visible, activeCollectionID: 9 },
            userID: 1,
            setSelected: selection.setSelected,
            clearSelection: selection.clearSelection,
            disabled: false,
        });
        if (stage++ == 0) selectAll();
        return <>{JSON.stringify(selection.selected)}</>;
    };
    const html = renderToStaticMarkup(<Harness />).replaceAll("&quot;", '"');
    expect(JSON.parse(html)).toEqual({
        1: true,
        3: true,
        5: true,
        count: 3,
        ownCount: 2,
        collectionID: 9,
        context: { mode: "albums", collectionID: 9 },
    });
});
