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

export const localRatings = (server: unknown, userID: unknown) =>
    localMetadataDB().ratings(parseAccount(server, userID));

export const setLocalRating = (
    server: unknown,
    userID: unknown,
    fileIDs: unknown,
    rating: unknown,
) => {
    const account = parseAccount(server, userID);
    if (!Array.isArray(fileIDs) || !fileIDs.every(Number.isSafeInteger))
        throw new Error("Invalid local metadata files");
    if (
        !Number.isInteger(rating) ||
        (rating as number) < 0 ||
        (rating as number) > 5
    )
        throw new Error("Invalid local rating");
    localMetadataDB().setRating(account, fileIDs as number[], rating as number);
};

export const isLocalOrganizationVisible = () =>
    userPreferences.get("showLocalOrganization") !== false;

export const setLocalOrganizationVisible = (visible: unknown) => {
    if (typeof visible != "boolean") throw new Error("Invalid visibility");
    userPreferences.set("showLocalOrganization", visible);
};
