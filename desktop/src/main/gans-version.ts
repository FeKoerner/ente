import { app } from "electron/main";

/**
 * The version of Gans, separate from the version of Ente that it is based on.
 *
 * Increase it whenever Gans itself changes. scripts/gans-builder.js reads it
 * from here to name the DMG.
 *
 * This is only shown and logged on this computer. Don't add it to the app's own
 * version, which is sent to Ente and is used when checking for updates.
 */
export const gansVersion = "3.1";

export const versionLabel = () =>
    `Gans ${gansVersion} · Ente ${app.getVersion()}`;

/** Show both versions, and what the app is based on, in "About Gans" on macOS. */
export const setAboutPanelVersion = () =>
    app.setAboutPanelOptions({
        applicationVersion: gansVersion,
        version: `Ente ${app.getVersion()}`,
        credits:
            "A modified version of Ente Photos. Not made or supported by Ente.",
    });
