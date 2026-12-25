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
    setIncludeHigherRatings,
    setLocalFilters,
    setLocalRatingsVisible,
    updateLocalMetadata,
} from "../src/services/local-ratings";
import {
    commonLocalMetadata,
    filterAndSortFiles,
    invertRatingFilter,
    localMetadataChangeForKeyEvent,
    toggleRatingFilter,
    type LocalFlag,
    type LocalMetadata,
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
const metadata = new Map<number, LocalMetadata>([
    [1, { rating: 0, flag: 1 }],
    [2, { rating: 5, flag: -1 }],
    [3, { rating: 1, flag: 0 }],
    [4, { rating: 5, flag: 1 }],
]);
const favorites = new Set([2, 3, 5]);
const ids = (files: EnteFile[]) => files.map(({ id }) => id);

/** Stands in for the database in the desktop app's main process. */
const createStorage = () => {
    const saved = new Map<string, Map<number, [number, number]>>();
    const account = (server: string, userID: number) => {
        const key = `${server} ${userID}`;
        if (!saved.has(key)) saved.set(key, new Map());
        return saved.get(key)!;
    };
    return {
        metadata: vi.fn((server: string, userID: number) =>
            Promise.resolve(
                [...account(server, userID)].map(
                    ([id, [rating, flag]]): [number, number, number] => [
                        id,
                        rating,
                        flag,
                    ],
                ),
            ),
        ),
        update: vi.fn(
            (
                server: string,
                userID: number,
                fileIDs: number[],
                change: { rating?: number; flag?: number },
            ) => {
                const files = account(server, userID);
                for (const id of fileIDs) {
                    const [rating, flag] = files.get(id) ?? [0, 0];
                    files.set(id, [
                        change.rating ?? rating,
                        change.flag ?? flag,
                    ]);
                }
                return Promise.resolve();
            },
        ),
        isVisible: vi.fn(() => Promise.resolve(true)),
        setVisible: vi.fn(() => Promise.resolve()),
        areHigherRatingsIncluded: vi.fn(() => Promise.resolve(true)),
        setHigherRatingsIncluded: vi.fn(() => Promise.resolve()),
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

const setLocalRating = (fileIDs: number[], rating: number) =>
    updateLocalMetadata(fileIDs, { rating });

const shownRatings = () =>
    Object.fromEntries(
        [...localRatingsSnapshot().metadata]
            .filter(([, { rating }]) => rating)
            .map(([id, { rating }]) => [id, rating]),
    );

const filter = (
    ratings: number[],
    flags: LocalFlag[] = [],
    favoritesOnly = false,
) =>
    ids(
        filterAndSortFiles(
            files,
            metadata,
            favorites,
            { ratings, flags, favoritesOnly },
            undefined,
        ),
    );

test("filters by any of the chosen ratings, including unrated", () => {
    expect(filter([])).toEqual([1, 2, 3, 4, 5]);
    expect(filter([0])).toEqual([1, 5]);
    expect(filter([5])).toEqual([2, 4]);
    expect(filter([0, 1])).toEqual([1, 3, 5]);
    expect(filter([3])).toEqual([]);
});

test("filters by any of the chosen flags, including unflagged", () => {
    expect(filter([], [1])).toEqual([1, 4]);
    expect(filter([], [-1])).toEqual([2]);
    expect(filter([], [0])).toEqual([3, 5]);
    expect(filter([], [1, -1])).toEqual([1, 2, 4]);
});

test("files must match both the rating and the flag filter", () => {
    expect(filter([5], [1])).toEqual([4]);
    expect(filter([0, 5], [1, -1])).toEqual([1, 2, 4]);
    expect(filter([1], [1])).toEqual([]);
});

test("choosing a rating to filter by can include the higher ones", () => {
    const toggle = (ratings: number[], rating: number) =>
        toggleRatingFilter(ratings, rating, true);
    expect(toggle([], 1)).toEqual([1, 2, 3, 4, 5]);
    expect(toggle([], 3)).toEqual([3, 4, 5]);
    // Switching one off affects only that one.
    expect(toggle([1, 2, 3, 4, 5], 4)).toEqual([1, 2, 3, 5]);
    expect(toggle([1, 2, 3, 5], 1)).toEqual([2, 3, 5]);
    // Switching one on again brings back all the higher ones.
    expect(toggle([2, 3, 5], 1)).toEqual([1, 2, 3, 4, 5]);
    expect(toggle([1, 5], 3)).toEqual([1, 3, 4, 5]);
    expect(toggle([], 0)).toEqual([0]);
    expect(toggle([0], 4)).toEqual([0, 4, 5]);
    expect(toggle([0, 4, 5], 0)).toEqual([4, 5]);
});

test("choosing a rating to filter by can leave the others as they are", () => {
    const toggle = (ratings: number[], rating: number) =>
        toggleRatingFilter(ratings, rating, false);
    expect(toggle([], 1)).toEqual([1]);
    expect(toggle([4], 1)).toEqual([1, 4]);
    expect(toggle([1, 4], 4)).toEqual([1]);
    expect(toggle([1], 0)).toEqual([0, 1]);
});

test("inverting the rating filter shows exactly the files it hid", () => {
    expect(invertRatingFilter([5, 4])).toEqual([0, 1, 2, 3]);
    expect(invertRatingFilter([0, 1, 2, 3])).toEqual([4, 5]);
    expect(filter([5])).toEqual([2, 4]);
    expect(filter(invertRatingFilter([5]))).toEqual([1, 3, 5]);
    expect(filter(invertRatingFilter([5]), [1])).toEqual([1]);
});

test("the favorites filter combines with the others", () => {
    expect(filter([], [], true)).toEqual([2, 3, 5]);
    expect(filter([5], [], true)).toEqual([2]);
    expect(filter([0, 1], [0], true)).toEqual([3, 5]);
    expect(filter([], [1], true)).toEqual([]);
});

const noFilters = { ratings: [], flags: [], favoritesOnly: false };

test("sorts by rating, retaining the order of files with equal ratings", () => {
    const sort = (files: EnteFile[], sort: "highest" | "lowest") =>
        ids(filterAndSortFiles(files, metadata, favorites, noFilters, sort));
    expect(sort(files, "highest")).toEqual([2, 4, 3, 1, 5]);
    expect(sort(files, "lowest")).toEqual([1, 5, 3, 2, 4]);
    expect(sort(files.toReversed(), "highest")).toEqual([4, 2, 3, 5, 1]);
});

test("does nothing to the files unless there is a filter or sort", () => {
    expect(
        filterAndSortFiles(files, metadata, favorites, noFilters, undefined),
    ).toBe(files);
});

test("files have a rating or flag in common only if they all share it", () => {
    const common = (...ids: number[]) => commonLocalMetadata(ids, metadata);
    expect(common(2, 4)).toEqual({ rating: 5, flag: undefined });
    expect(common(1, 4)).toEqual({ rating: undefined, flag: 1 });
    expect(common(5)).toEqual({ rating: 0, flag: 0 });
});

test("number keys rate, and P, R and U flag, without modifiers", () => {
    const key = (key: string, modifiers = {}) =>
        localMetadataChangeForKeyEvent({
            key,
            altKey: false,
            ctrlKey: false,
            metaKey: false,
            shiftKey: false,
            ...modifiers,
        });
    expect(["0", "1", "5"].map((k) => key(k))).toEqual([
        { rating: 0 },
        { rating: 1 },
        { rating: 5 },
    ]);
    // Upper case without Shift is due to Caps Lock.
    expect(["p", "r", "u", "P"].map((k) => key(k))).toEqual([
        { flag: 1 },
        { flag: -1 },
        { flag: 0 },
        { flag: 1 },
    ]);
    expect(["6", "x", "F1", " ", ""].map((k) => key(k))).toEqual(
        Array(5).fill(undefined),
    );
    for (const modifier of ["altKey", "ctrlKey", "metaKey"]) {
        expect(key("3", { [modifier]: true })).toBeUndefined();
        expect(key("r", { [modifier]: true })).toBeUndefined();
    }
    expect(key("R", { shiftKey: true })).toBeUndefined();
});

test("ratings and flags can be set and cleared independently", async () => {
    await initLocalRatings(1);
    await updateLocalMetadata([1, 2], { flag: 1 });
    await updateLocalMetadata([1], { rating: 3 });
    await updateLocalMetadata([1, 2], { flag: 0 });
    await updateLocalMetadata([3], { rating: 2, flag: -1 });
    await updateLocalMetadata([3], { rating: 0 });
    const expected = new Map([
        [1, { rating: 3, flag: 0 }],
        [3, { rating: 0, flag: -1 }],
    ]);
    expect(localRatingsSnapshot().metadata).toEqual(expected);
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
    await vi.waitFor(() => expect(storage.metadata).toHaveBeenCalled());
    logoutLocalRatings();
    await loading;
    expect(localRatingsSnapshot().isReady).toBe(false);
});

test("a rating that cannot be saved is undone, without losing others", async () => {
    await initLocalRatings(1);
    await setLocalRating([1], 2);

    storage.update.mockRejectedValueOnce(new Error("disk full"));
    const failed = setLocalRating([1, 2], 5);
    expect(shownRatings()).toEqual({ 1: 5, 2: 5 });
    const saved = setLocalRating([3], 3);
    await expect(failed).rejects.toThrow("disk full");
    await saved;
    expect(shownRatings()).toEqual({ 1: 2, 3: 3 });
});

test("ratings turn off if they can be neither saved nor read", async () => {
    await initLocalRatings(1);
    storage.update.mockRejectedValueOnce(new Error("disk full"));
    storage.metadata.mockRejectedValueOnce(new Error("disk full"));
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

test("including higher ratings is a saved choice that keeps the filter", async () => {
    storage.areHigherRatingsIncluded.mockResolvedValueOnce(false);
    await initLocalRatings(1);
    expect(localRatingsSnapshot().includeHigher).toBe(false);

    const filters = { ...noFilters, ratings: [3] };
    setLocalFilters(filters);
    await setIncludeHigherRatings(true);
    expect(storage.setHigherRatingsIncluded).toHaveBeenCalledWith(true);
    expect(localRatingsSnapshot()).toMatchObject({
        includeHigher: true,
        filters,
    });

    storage.setHigherRatingsIncluded.mockRejectedValueOnce(
        new Error("disk full"),
    );
    await expect(setIncludeHigherRatings(false)).rejects.toThrow();
    expect(localRatingsSnapshot().includeHigher).toBe(true);
});

test("logging out resets the filter", async () => {
    await initLocalRatings(1);
    setLocalFilters({ ratings: [5], flags: [1], favoritesOnly: true });
    logoutLocalRatings();
    expect(localRatingsSnapshot().filters).toEqual(noFilters);
});

test("native select all on a filtered view selects only matching files", () => {
    let stage = 0;
    const Harness = () => {
        const visible = filterAndSortFiles(
            files,
            metadata,
            favorites,
            { ratings: [0, 1], flags: [1, 0], favoritesOnly: false },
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
