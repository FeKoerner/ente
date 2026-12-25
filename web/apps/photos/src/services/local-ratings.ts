import log from "ente-base/log";
import { apiOrigin } from "ente-base/origins";
import { useSyncExternalStore } from "react";
import {
    noLocalFilters,
    noLocalMetadata,
    type LocalFilters,
    type LocalFlag,
    type LocalMetadata,
    type LocalMetadataByID,
    type RatingSort,
} from "../utils/local-ratings";

/**
 * Star ratings and flags that stay on this computer. They are never sent to Ente
 * and are unrelated to favorites. Only the macOS desktop app provides the
 * storage.
 */
export interface LocalRatingsSnapshot {
    /** False until they are loaded, and when they are not available. */
    isReady: boolean;
    /** False if the user has hidden the rating and flag UI. */
    isVisible: boolean;
    metadata: LocalMetadataByID;
    filters: LocalFilters;
    /** True if filtering by a rating should also include the higher ones. */
    includeHigher: boolean;
    sort: RatingSort | undefined;
}

const initialSnapshot: LocalRatingsSnapshot = {
    isReady: false,
    isVisible: true,
    metadata: new Map(),
    filters: noLocalFilters,
    includeHigher: true,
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
 * The local rating and flag of a file, or undefined if they should not be shown.
 */
export const useLocalMetadata = (fileID: number) => {
    const get = () =>
        _snapshot.isReady && _snapshot.isVisible
            ? (_snapshot.metadata.get(fileID) ?? noLocalMetadata)
            : undefined;
    return useSyncExternalStore(subscribe, get, get);
};

/** Throws if they are supported but could not be loaded. */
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
    update({ isReady: false, metadata: new Map() });
    const [entries, isVisible, includeHigher] = await Promise.all([
        storage.metadata(server, userID),
        storage.isVisible(),
        storage.areHigherRatingsIncluded(),
    ]);
    if (_account != account) return;
    update({
        isReady: true,
        isVisible,
        includeHigher,
        metadata: metadataByID(entries),
    });
};

const metadataByID = (
    entries: [fileID: number, rating: number, flag: number][],
): LocalMetadataByID =>
    new Map(
        entries.map(([id, rating, flag]) => [
            id,
            { rating, flag: flag as LocalFlag },
        ]),
    );

/** Forget the in-memory state. What was saved is retained. */
export const logoutLocalRatings = () => {
    _account = undefined;
    update(initialSnapshot);
};

/**
 * Rate files, flag them, or both. A rating or flag of 0 clears it.
 *
 * The change is visible immediately. If it cannot be saved, then this goes
 * back to what is saved and throws.
 */
export const updateLocalMetadata = async (
    fileIDs: number[],
    change: Partial<LocalMetadata>,
) => {
    const storage = globalThis.electron?.localOrganization;
    const account = _account;
    if (!storage || !account || !_snapshot.isReady || !fileIDs.length) return;

    const metadata = new Map(_snapshot.metadata);
    for (const id of fileIDs) {
        const updated = { ...(metadata.get(id) ?? noLocalMetadata), ...change };
        if (updated.rating || updated.flag) metadata.set(id, updated);
        else metadata.delete(id);
    }
    _writeCount++;
    update({ metadata });

    try {
        await storage.update(account.server, account.userID, fileIDs, change);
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
    let entries: [number, number, number][];
    // The result would miss changes that were made while it was loading.
    do {
        writeCount = _writeCount;
        entries = await storage.metadata(account.server, account.userID);
        if (_account != account) return;
    } while (writeCount != _writeCount);
    update({ metadata: metadataByID(entries) });
};

/** Show or hide the UI. This does not change any ratings or flags. */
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

/** This does not change the current filter, only later changes to it. */
export const setIncludeHigherRatings = async (includeHigher: boolean) => {
    const storage = globalThis.electron?.localOrganization;
    if (!storage) return;
    const previous = _snapshot.includeHigher;
    update({ includeHigher });
    try {
        await storage.setHigherRatingsIncluded(includeHigher);
    } catch (e) {
        update({ includeHigher: previous });
        throw e;
    }
};

export const setLocalFilters = (filters: LocalFilters) => update({ filters });

export const setRatingSort = (sort: RatingSort | undefined) => update({ sort });
