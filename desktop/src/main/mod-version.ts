import { app } from "electron/main";

/**
 * The version of our modifications to Ente, separate from the version of Ente
 * that they are based on.
 *
 * This is only shown and logged on this computer. Don't add it to the app's own
 * version, which is sent to Ente and is used when checking for updates.
 */
export const modVersion = "2.5";

export const versionLabel = () =>
    `Ente ${app.getVersion()} · Mod ${modVersion}`;

/** Show both versions in "About Ente" on macOS. */
export const setAboutPanelVersion = () =>
    app.setAboutPanelOptions({
        applicationVersion: app.getVersion(),
        version: `Mod ${modVersion}`,
    });
