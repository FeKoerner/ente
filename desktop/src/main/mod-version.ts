import { app } from "electron/main";

/**
 * The version of our modifications to Ente, separate from the version of Ente
 * that they are based on.
 *
 * This is only shown and logged on this computer. Don't add it to the app's own
 * version, which is sent to Ente and is used when checking for updates.
 */
export const modVersion = "3.0";

export const versionLabel = () =>
    `Ente ${app.getVersion()} · Mod ${modVersion}`;

/** Show both versions, and what the app is based on, in "About Gans" on macOS. */
export const setAboutPanelVersion = () =>
    app.setAboutPanelOptions({
        applicationVersion: app.getVersion(),
        version: `Mod ${modVersion}`,
        credits:
            "A modified version of Ente Photos. Not made or supported by Ente.",
    });
