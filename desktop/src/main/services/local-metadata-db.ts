// Keep this module free of Electron imports so that tests can run it in Node.
import { DatabaseSync } from "node:sqlite";

const schemaVersion = 2;

/** File IDs are unique only within a server, so the server is part of the key. */
export interface LocalMetadataAccount {
    server: string;
    userID: number;
}

/** A rating of 0 is unrated. A flag is 1 (pick), -1 (reject) or 0 (none). */
export type LocalMetadataEntry = [fileID: number, rating: number, flag: number];

export interface LocalMetadataChange {
    rating?: number | null | undefined;
    flag?: number | null | undefined;
}

export class LocalMetadataDB {
    private readonly db: DatabaseSync;

    /**
     * Throws, leaving the file as it is, if it is not a database or was
     * written by a newer version of the app.
     */
    constructor(path: string) {
        const db = new DatabaseSync(path);
        try {
            migrate(db);
        } catch (e) {
            db.close();
            throw e;
        }
        this.db = db;
    }

    metadata({ server, userID }: LocalMetadataAccount): LocalMetadataEntry[] {
        return this.db
            .prepare(
                "SELECT file_id, rating, flag FROM file_metadata WHERE server = ? AND user_id = ?",
            )
            .all(server, userID)
            .map((row) => [
                Number(row.file_id),
                Number(row.rating),
                Number(row.flag),
            ]);
    }

    /**
     * Set the rating, the flag, or both, leaving the omitted one as it is.
     * Either all of the files are updated or none.
     */
    update(
        { server, userID }: LocalMetadataAccount,
        fileIDs: number[],
        { rating = null, flag = null }: LocalMetadataChange,
    ) {
        inTransaction(this.db, () => {
            const upsert = this.db.prepare(
                `INSERT INTO file_metadata (server, user_id, file_id, rating, flag)
                 VALUES (:server, :userID, :id, coalesce(:rating, 0), coalesce(:flag, 0))
                 ON CONFLICT DO UPDATE SET
                    rating = coalesce(:rating, rating),
                    flag = coalesce(:flag, flag)`,
            );
            const removeIfEmpty = this.db.prepare(
                `DELETE FROM file_metadata
                 WHERE server = ? AND user_id = ? AND file_id = ?
                    AND rating = 0 AND flag = 0`,
            );
            for (const id of fileIDs) {
                upsert.run({ server, userID, id, rating, flag });
                removeIfEmpty.run(server, userID, id);
            }
        });
    }

    close() {
        this.db.close();
    }
}

const inTransaction = (db: DatabaseSync, f: () => void) => {
    db.exec("BEGIN IMMEDIATE");
    try {
        f();
        db.exec("COMMIT");
    } catch (e) {
        // SQLite may have already rolled back, e.g. when the disk is full.
        if (db.isTransaction) db.exec("ROLLBACK");
        throw e;
    }
};

const migrate = (db: DatabaseSync) => {
    const version = Number(
        db.prepare("PRAGMA user_version").get()?.user_version,
    );
    if (version == schemaVersion) return;
    if (version > schemaVersion)
        throw new Error(
            `Local metadata has version ${version}, but this app supports only ${schemaVersion}`,
        );

    inTransaction(db, () => {
        // Version 1 had only ratings, and did not allow unrated rows.
        if (version == 1)
            db.exec("ALTER TABLE file_metadata RENAME TO file_metadata_v1");
        db.exec(`
            CREATE TABLE file_metadata (
                server  TEXT    NOT NULL,
                user_id INTEGER NOT NULL,
                file_id INTEGER NOT NULL,
                rating  INTEGER NOT NULL CHECK (rating BETWEEN 0 AND 5),
                flag    INTEGER NOT NULL CHECK (flag BETWEEN -1 AND 1),
                PRIMARY KEY (server, user_id, file_id)
            ) STRICT, WITHOUT ROWID;
        `);
        if (version == 1)
            db.exec(`
                INSERT INTO file_metadata (server, user_id, file_id, rating, flag)
                SELECT server, user_id, file_id, rating, 0 FROM file_metadata_v1;
                DROP TABLE file_metadata_v1;
            `);
        db.exec(`PRAGMA user_version = ${schemaVersion}`);
    });
};
