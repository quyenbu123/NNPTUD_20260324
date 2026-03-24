const fs = require("fs");
const path = require("path");

let loaded = false;
let fileEnv = {};

function parseEnvLine(line) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
        return null;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) {
        return null;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();

    if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
    ) {
        value = value.slice(1, -1);
    }

    return { key, value };
}

function loadEnv() {
    if (loaded) {
        return process.env;
    }

    const envPath = path.join(__dirname, "..", ".env");
    if (!fs.existsSync(envPath)) {
        loaded = true;
        return process.env;
    }

    const raw = fs.readFileSync(envPath, "utf8");
    const lines = raw.split(/\r?\n/);

    for (const line of lines) {
        const parsed = parseEnvLine(line);
        if (!parsed) {
            continue;
        }

        fileEnv[parsed.key] = parsed.value;

        if (process.env[parsed.key] === undefined) {
            process.env[parsed.key] = parsed.value;
        }
    }

    loaded = true;
    return process.env;
}

module.exports = {
    loadEnv,
    getEnvValue: function (key) {
        loadEnv();
        if (Object.prototype.hasOwnProperty.call(fileEnv, key)) {
            return fileEnv[key];
        }
        return process.env[key];
    }
};
