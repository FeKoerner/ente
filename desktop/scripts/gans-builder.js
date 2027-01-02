// Packages the app as Gans, separately from the official Ente app.

const { load } = require("js-yaml");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const base = load(
    readFileSync(path.join(__dirname, "../electron-builder.yml"), "utf8"),
);

// ente:// links stay with the official app.
delete base.protocols;

// On macOS, this would replace the app's own icon, which has the same name.
base.extraFiles[0].filter.push("!icon.icns");

const gansVersion = /gansVersion = "([\d.]+)"/.exec(
    readFileSync(path.join(__dirname, "../src/main/gans-version.ts"), "utf8"),
)?.[1];
if (!gansVersion) throw new Error("Could not find the version of Gans");

module.exports = {
    ...base,
    // ${version} is the version of Ente.
    artifactName: `Gans-${gansVersion}-Ente-\${version}-\${arch}.\${ext}`,
    dmg: { title: `Gans ${gansVersion} - Ente \${version}` },
    appId: "local.gans.photos",
    productName: "Gans",
    extraMetadata: {
        // Electron names the app, its data folder and its keychain entry after
        // this.
        productName: "Gans",
        description: "A modified version of Ente Photos",
        author: "Gans",
    },
    extraResources: [{ from: "../LICENSE", to: "LICENSE-AGPL-3.0.txt" }],
    // Leaves out Ente's update settings, so that the official version isn't
    // offered.
    publish: null,
    mac: {
        ...base.mac,
        icon: "./build/gans/icon.icns",
        // Ad-hoc signature: Apple silicon Macs don't run unsigned apps. The
        // hardened runtime would refuse to load Electron's framework without a
        // team ID.
        identity: "-",
        hardenedRuntime: false,
        notarize: false,
    },
};
