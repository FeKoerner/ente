// Keep this module free of Electron imports so that tests can run it in Node.
import { DatabaseSync } from "node:sqlite";

const schemaVersion = 1;

/** File IDs are unique only within a server, so the server is part of the key. */
export interface LocalMetadataAccount {
    server: string;
    userID: number;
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

    ratings({
        server,
        userID,
    }: LocalMetadataAccount): [fileID: number, rating: number][] {
        return this.db
            .prepare(
                "SELECT file_id, rating FROM file_metadata WHERE server = ? AND user_id = ?",
            )
            .all(server, userID)
            .map((row) => [Number(row.file_id), Number(row.rating)]);
    }

    /** A rating of 0 clears it. Either all of the files are updated or none. */
    setRating(
        { server, userID }: LocalMetadataAccount,
        fileIDs: number[],
        rating: number,
    ) {
        this.transaction(() => {
            if (rating == 0) {
                const remove = this.db.prepare(
                    "DELETE FROM file_metadata WHERE server = ? AND user_id = ? AND file_id = ?",
                );
                for (const id of fileIDs) remove.run(server, userID, id);
            } else {
                const upsert = this.db.prepare(
                    `INSERT INTO file_metadata (server, user_id, file_id, rating)
                     VALUES (?, ?, ?, ?)
                     ON CONFLICT DO UPDATE SET rating = excluded.rating`,
                );
                for (const id of fileIDs)
                    upsert.run(server, userID, id, rating);
            }
        });
    }

    close() {
        this.db.close();
    }

    private transaction(f: () => void) {
        inTransaction(this.db, f);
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
        db.exec(`
            CREATE TABLE file_metadata (
                server  TEXT    NOT NULL,
                user_id INTEGER NOT NULL,
                file_id INTEGER NOT NULL,
                rating  INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
                PRIMARY KEY (server, user_id, file_id)
            ) STRICT, WITHOUT ROWID;
            PRAGMA user_version = ${schemaVersion};
        `);
    });
};
