import type { LocalRatings, RatingSort } from "@/utils/local-ratings";
import log from "ente-base/log";
import { apiOrigin } from "ente-base/origins";
import { useSyncExternalStore } from "react";

/**
 * Star ratings that stay on this computer. They are never sent to Ente and are
 * unrelated to favorites. Only the macOS desktop app provides the storage.
 */
export interface LocalRatingsSnapshot {
    /** False until ratings are loaded, and when they are not available. */
    isReady: boolean;
    /** False if the user has hidden the rating UI. */
    isVisible: boolean;
    ratings: LocalRatings;
    /** The ratings to show; empty to show all files. */
    filter: readonly number[];
    sort: RatingSort | undefined;
}

const initialSnapshot: LocalRatingsSnapshot = {
    isReady: false,
    isVisible: true,
    ratings: new Map(),
    filter: [],
    sort: undefined,
};

interface Account {
    server: string;
    userID: number;
}

let _snapshot = initialSnapshot;
// The identity of this object also marks the session, to ignore stale results.
let _account: Account | undefined;
let _writeCount = 0;
const _listeners = new Set<() => void>();

const update = (changes: Partial<LocalRatingsSnapshot>) => {
    _snapshot = { ..._snapshot, ...changes };
    _listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
    _listeners.add(listener);
    return () => {
        _listeners.delete(listener);
    };
};

export const localRatingsSnapshot = () => _snapshot;

export const useLocalRatingsSnapshot = () =>
    useSyncExternalStore(subscribe, localRatingsSnapshot, localRatingsSnapshot);

/**
 * The local rating of a file (0 if unrated), or undefined if ratings should
 * not be shown.
 */
export const useLocalRating = (fileID: number) => {
    const get = () =>
        _snapshot.isReady && _snapshot.isVisible
            ? (_snapshot.ratings.get(fileID) ?? 0)
            : undefined;
    return useSyncExternalStore(subscribe, get, get);
};

/** Throws if ratings are supported but could not be loaded. */
export const initLocalRatings = async (userID: number) => {
    const storage = globalThis.electron?.localOrganization;
    if (!storage) return;

    const server = await apiOrigin();
    if (
        _snapshot.isReady &&
        _account?.server == server &&
        _account.userID == userID
    )
        return;

    const account = { server, userID };
    _account = account;
    update({ isReady: false, ratings: new Map() });
    const [ratings, isVisible] = await Promise.all([
        storage.ratings(server, userID),
        storage.isVisible(),
    ]);
    if (_account != account) return;
    update({ isReady: true, isVisible, ratings: new Map(ratings) });
};

/** Forget the in-memory state. Saved ratings are retained. */
export const logoutLocalRatings = () => {
    _account = undefined;
    update(initialSnapshot);
};

/**
 * Rate files, or clear their rating if it is 0.
 *
 * The change is visible immediately. If it cannot be saved, then this goes
 * back to the saved ratings and throws.
 */
export const setLocalRating = async (fileIDs: number[], rating: number) => {
    const storage = globalThis.electron?.localOrganization;
    const account = _account;
    if (!storage || !account || !_snapshot.isReady || !fileIDs.length) return;

    const ratings = new Map(_snapshot.ratings);
    for (const id of fileIDs) {
        if (rating) ratings.set(id, rating);
        else ratings.delete(id);
    }
    _writeCount++;
    update({ ratings });

    try {
        await storage.setRating(
            account.server,
            account.userID,
            fileIDs,
            rating,
        );
    } catch (e) {
        await reload(account).catch((e: unknown) => {
            log.error("Failed to reload local ratings", e);
            if (_account == account) update({ isReady: false });
        });
        throw e;
    }
};

const reload = async (account: Account) => {
    const storage = globalThis.electron!.localOrganization!;
    let writeCount: number;
    let ratings: [number, number][];
    // The result would miss ratings that were changed while it was loading.
    do {
        writeCount = _writeCount;
        ratings = await storage.ratings(account.server, account.userID);
        if (_account != account) return;
    } while (writeCount != _writeCount);
    update({ ratings: new Map(ratings) });
};

/** Show or hide the rating UI. This does not change any ratings. */
export const setLocalRatingsVisible = async (isVisible: boolean) => {
    const storage = globalThis.electron?.localOrganization;
    if (!storage) return;
    const previous = _snapshot.isVisible;
    update({ isVisible });
    try {
        await storage.setVisible(isVisible);
    } catch (e) {
        update({ isVisible: previous });
        throw e;
    }
};

export const setRatingFilter = (filter: readonly number[]) =>
    update({ filter });

export const setRatingSort = (sort: RatingSort | undefined) => update({ sort });
