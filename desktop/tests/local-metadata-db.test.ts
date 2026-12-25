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
    withDB((db) => db.setRating(alice, [10, 11, 12], 3));
    withDB((db) => {
        db.setRating(alice, [11], 5);
        db.setRating(alice, [12, 99], 0);
    });
    assert.deepEqual(
        withDB((db) => db.ratings(alice)),
        [
            [10, 3],
            [11, 5],
        ],
    );
});

void test("the same file ID is separate for each user and server", () => {
    const bob = { ...alice, userID: 2 };
    const selfHosted = { ...alice, server: "https://ente.example.org" };
    withDB((db) => {
        db.setRating(alice, [10], 1);
        db.setRating(bob, [10], 2);
        db.setRating(selfHosted, [10], 3);
        db.setRating(bob, [10], 0);
        assert.deepEqual(db.ratings(alice), [[10, 1]]);
        assert.deepEqual(db.ratings(bob), []);
        assert.deepEqual(db.ratings(selfHosted), [[10, 3]]);
    });
});

void test("a failed update changes none of the files", () => {
    withDB((db) => {
        db.setRating(alice, [10], 1);
        assert.throws(() => db.setRating(alice, [10, 11], 6));
        assert.throws(() => db.setRating(alice, [10, 11.5], 4));
        assert.deepEqual(db.ratings(alice), [[10, 1]]);
        db.setRating(alice, [10], 2);
        assert.deepEqual(db.ratings(alice), [[10, 2]]);
    });
});

void test("a file that is not a database is left untouched", () => {
    const contents = "not a database ".repeat(100);
    writeFileSync(dbPath, contents);
    assert.throws(() => new LocalMetadataDB(dbPath));
    assert.equal(readFileSync(dbPath, "utf8"), contents);
});

void test("a database from a newer version is left untouched", () => {
    withDB((db) => db.setRating(alice, [10], 4));
    const db = new DatabaseSync(dbPath);
    db.exec("PRAGMA user_version = 99");
    db.close();
    const contents = readFileSync(dbPath);
    assert.throws(() => new LocalMetadataDB(dbPath), /version 99/);
    assert.deepEqual(readFileSync(dbPath), contents);
});
