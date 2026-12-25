import { app } from "electron/main";
import path from "node:path";
import log from "../log";
import { userPreferences } from "../stores/user-preferences";
import { LocalMetadataDB } from "./local-metadata-db";

let _db: LocalMetadataDB | undefined;

const localMetadataDB = () => {
    if (!_db) {
        const dbPath = path.join(app.getPath("userData"), "local-metadata.db");
        try {
            _db = new LocalMetadataDB(dbPath);
        } catch (e) {
            log.error(`Could not open ${dbPath}`, e);
            throw e;
        }
    }
    return _db;
};

// The types of renderer arguments are not guaranteed at runtime.
const parseAccount = (server: unknown, userID: unknown) => {
    if (typeof server != "string" || !server)
        throw new Error("Invalid local metadata server");
    if (!Number.isSafeInteger(userID))
        throw new Error("Invalid local metadata user");
    return { server, userID: userID as number };
};

const parseChange = (change: unknown) => {
    const { rating, flag } = (change ?? {}) as Record<string, unknown>;
    if (rating === undefined && flag === undefined)
        throw new Error("Invalid local metadata change");
    return {
        rating: parseOptionalInteger("rating", rating, 0, 5),
        flag: parseOptionalInteger("flag", flag, -1, 1),
    };
};

const parseOptionalInteger = (
    name: string,
    value: unknown,
    min: number,
    max: number,
) => {
    if (value === undefined) return undefined;
    if (
        typeof value != "number" ||
        !Number.isInteger(value) ||
        value < min ||
        value > max
    )
        throw new Error(`Invalid local ${name}`);
    return value;
};

export const localMetadata = (server: unknown, userID: unknown) =>
    localMetadataDB().metadata(parseAccount(server, userID));

export const updateLocalMetadata = (
    server: unknown,
    userID: unknown,
    fileIDs: unknown,
    change: unknown,
) => {
    const account = parseAccount(server, userID);
    if (!Array.isArray(fileIDs) || !fileIDs.every(Number.isSafeInteger))
        throw new Error("Invalid local metadata files");
    localMetadataDB().update(account, fileIDs as number[], parseChange(change));
};

export const isLocalOrganizationVisible = () =>
    userPreferences.get("showLocalOrganization") !== false;

export const setLocalOrganizationVisible = (visible: unknown) => {
    if (typeof visible != "boolean") throw new Error("Invalid visibility");
    userPreferences.set("showLocalOrganization", visible);
};

export const areHigherRatingsIncluded = () =>
    userPreferences.get("includeHigherRatings") !== false;

export const setHigherRatingsIncluded = (included: unknown) => {
    if (typeof included != "boolean") throw new Error("Invalid inclusion");
    userPreferences.set("includeHigherRatings", included);
};
