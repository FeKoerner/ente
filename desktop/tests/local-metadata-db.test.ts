import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, test } from "node:test";
import { LocalMetadataDB } from "../src/main/services/local-metadata-db.ts";

const alice = { server: "https://api.ente.com", userID: 1 };

let dir: string;
let dbPath: string;

beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), "ente-local-metadata-"));
    dbPath = path.join(dir, "local-metadata.db");
});

afterEach(() => rmSync(dir, { recursive: true }));

const withDB = <T>(f: (db: LocalMetadataDB) => T) => {
    const db = new LocalMetadataDB(dbPath);
    try {
        return f(db);
    } finally {
        db.close();
    }
};

void test("ratings persist across restarts, and can be changed and cleared", () => {
    withDB((db) => db.update(alice, [10, 11, 12], { rating: 3 }));
    withDB((db) => {
        db.update(alice, [11], { rating: 5 });
        db.update(alice, [12, 99], { rating: 0 });
    });
    assert.deepEqual(
        withDB((db) => db.metadata(alice)),
        [
            [10, 3, 0],
            [11, 5, 0],
        ],
    );
});

void test("ratings and flags are independent", () => {
    withDB((db) => {
        db.update(alice, [10, 11], { rating: 4 });
        db.update(alice, [10, 12], { flag: -1 });
        db.update(alice, [12], { flag: 1 });
    });
    withDB((db) => {
        assert.deepEqual(db.metadata(alice), [
            [10, 4, -1],
            [11, 4, 0],
            [12, 0, 1],
        ]);
        db.update(alice, [10], { rating: 0 });
        db.update(alice, [11, 12], { flag: 0 });
        assert.deepEqual(db.metadata(alice), [
            [10, 0, -1],
            [11, 4, 0],
        ]);
        db.update(alice, [10, 11], { rating: 0, flag: 0 });
        assert.deepEqual(db.metadata(alice), []);
    });
});

/** As created by the first version, which had only ratings. */
const createV1Database = () => {
    const db = new DatabaseSync(dbPath);
    db.exec(`
        CREATE TABLE file_metadata (
            server  TEXT    NOT NULL,
            user_id INTEGER NOT NULL,
            file_id INTEGER NOT NULL,
            rating  INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
            PRIMARY KEY (server, user_id, file_id)
        ) STRICT, WITHOUT ROWID;
        INSERT INTO file_metadata VALUES
            ('https://api.ente.com', 1, 10, 3),
            ('https://api.ente.com', 1, 11, 5),
            ('https://api.ente.com', 2, 10, 1);
        PRAGMA user_version = 1;
    `);
    return db;
};

void test("upgrading a database that has only ratings keeps them", () => {
    createV1Database().close();
    withDB((db) => {
        assert.deepEqual(db.metadata(alice), [
            [10, 3, 0],
            [11, 5, 0],
        ]);
        db.update(alice, [10], { rating: 0, flag: 1 });
    });
    withDB((db) => {
        assert.deepEqual(db.metadata(alice), [
            [10, 0, 1],
            [11, 5, 0],
        ]);
        assert.deepEqual(db.metadata({ ...alice, userID: 2 }), [[10, 1, 0]]);
    });
});

void test("an upgrade that fails leaves the old database as it was", () => {
    const db = createV1Database();
    db.exec("CREATE TABLE file_metadata_v1 (unexpected TEXT)");
    db.close();
    assert.throws(() => new LocalMetadataDB(dbPath));
    const reopened = new DatabaseSync(dbPath);
    assert.equal(
        reopened.prepare("SELECT count(*) AS n FROM file_metadata").get()?.n,
        3,
    );
    assert.equal(
        reopened.prepare("PRAGMA user_version").get()?.user_version,
        1,
    );
    reopened.close();
});

void test("the same file ID is separate for each user and server", () => {
    const bob = { ...alice, userID: 2 };
    const selfHosted = { ...alice, server: "https://ente.example.org" };
    withDB((db) => {
        db.update(alice, [10], { rating: 1 });
        db.update(bob, [10], { rating: 2 });
        db.update(selfHosted, [10], { rating: 3 });
        db.update(bob, [10], { rating: 0 });
        assert.deepEqual(db.metadata(alice), [[10, 1, 0]]);
        assert.deepEqual(db.metadata(bob), []);
        assert.deepEqual(db.metadata(selfHosted), [[10, 3, 0]]);
    });
});

void test("a failed update changes none of the files", () => {
    withDB((db) => {
        db.update(alice, [10], { rating: 1 });
        assert.throws(() => db.update(alice, [10, 11], { rating: 6 }));
        assert.throws(() => db.update(alice, [10, 11], { flag: 2 }));
        assert.throws(() => db.update(alice, [10, 11.5], { rating: 4 }));
        assert.deepEqual(db.metadata(alice), [[10, 1, 0]]);
        db.update(alice, [10], { rating: 2 });
        assert.deepEqual(db.metadata(alice), [[10, 2, 0]]);
    });
});

void test("a file that is not a database is left untouched", () => {
    const contents = "not a database ".repeat(100);
    writeFileSync(dbPath, contents);
    assert.throws(() => new LocalMetadataDB(dbPath));
    assert.equal(readFileSync(dbPath, "utf8"), contents);
});

void test("a database from a newer version is left untouched", () => {
    withDB((db) => db.update(alice, [10], { rating: 4 }));
    const db = new DatabaseSync(dbPath);
    db.exec("PRAGMA user_version = 99");
    db.close();
    const contents = readFileSync(dbPath);
    assert.throws(() => new LocalMetadataDB(dbPath), /version 99/);
    assert.deepEqual(readFileSync(dbPath), contents);
});
