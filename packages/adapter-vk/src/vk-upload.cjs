const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");

async function uploadVkBuild(projectRoot, environment, config) {
    const buildPath = path.resolve(projectRoot, config.static_path);
    const bundleFile = path.join(path.dirname(buildPath), `vk-upload-${randomUUID()}.zip`);
    // The uploader can call process.exit(), so the parent owns cleanup.
    try {
        await new Promise((resolve, reject) => {
            const child = spawn(process.execPath, [__filename, JSON.stringify({ ...config, bundleFile })], {
                cwd: projectRoot, stdio: "inherit", windowsHide: true,
                env: { ...process.env, MINI_APPS_ENVIRONMENT: environment, MINI_APPS_APP_ID: String(config.app_id) },
            });
            child.once("error", reject);
            child.once("exit", (code, signal) => code === 0 ? resolve() : reject(new Error(`VK deployment failed: ${signal || code}`)));
        });
    } finally {
        fs.rmSync(bundleFile, { force: true });
    }
}

async function runWorker() {
    const configPath = path.join(process.cwd(), "vk-hosting-config.json");
    const config = require(configPath);
    for (const key of Object.keys(config)) delete config[key];
    Object.assign(config, JSON.parse(process.argv[2]));
    await require("zip-a-folder").zip(config.static_path, config.bundleFile);
    const deploy = require("./vk-upload-transport.cjs").loadDeploy();
    if (!await deploy.run(config)) throw new Error("VK deployment did not complete successfully.");
}

if (require.main === module) {
    runWorker().catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { uploadVkBuild };
