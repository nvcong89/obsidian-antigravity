import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'fs';
import os from 'os';
import path from 'path';
import process from 'process';

const PLUGIN_FILES = ['main.js', 'manifest.json', 'styles.css'];

if (existsSync('.env.local') && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile('.env.local');
  } catch {
    // Ignore unreadable .env.local
  }
}

function getObsidianConfigPath() {
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'obsidian', 'obsidian.json');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'obsidian', 'obsidian.json');
  }
  const xdgConfig = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  return path.join(xdgConfig, 'obsidian', 'obsidian.json');
}

function readPluginId() {
  const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
  return typeof manifest.id === 'string' && manifest.id.trim() ? manifest.id.trim() : 'antigravity';
}

function discoverAllVaultPluginDirs(pluginId) {
  const configPath = getObsidianConfigPath();
  if (!existsSync(configPath)) {
    return [];
  }

  try {
    const config = JSON.parse(readFileSync(configPath, 'utf8'));
    const vaults = config?.vaults && typeof config.vaults === 'object' ? Object.values(config.vaults) : [];
    const dirs = [];
    for (const entry of vaults) {
      const vaultPath = entry && typeof entry.path === 'string' ? entry.path : '';
      if (!vaultPath || !existsSync(vaultPath)) continue;
      dirs.push({
        vaultPath,
        pluginDir: path.join(vaultPath, '.obsidian', 'plugins', pluginId),
      });
    }
    return dirs;
  } catch (err) {
    console.warn(`Could not parse ${configPath}: ${err.message}`);
    return [];
  }
}

function getConfiguredPluginDirs() {
  const rawList = process.env.OBSIDIAN_PLUGIN_PATHS || process.env.OBSIDIAN_PLUGIN_PATH || '';
  return rawList
    .split(/[;,\r\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((pluginDir) => ({
      vaultPath: path.resolve(pluginDir, '..', '..', '..'),
      pluginDir,
    }));
}

function isPluginEnabled(vaultPath, pluginId) {
  const cpPath = path.join(vaultPath, '.obsidian', 'community-plugins.json');
  if (!existsSync(cpPath)) return false;
  try {
    const list = JSON.parse(readFileSync(cpPath, 'utf8'));
    return Array.isArray(list) && list.includes(pluginId);
  } catch {
    return false;
  }
}

function main() {
  for (const file of PLUGIN_FILES) {
    if (!existsSync(file)) {
      console.error(`Missing build artifact: ${file}. Run "npm run build" first.`);
      process.exit(1);
    }
  }

  const pluginId = readPluginId();
  const useAllVaults = process.argv.includes('--all-vaults');
  const targets = useAllVaults ? discoverAllVaultPluginDirs(pluginId) : getConfiguredPluginDirs();

  if (targets.length === 0) {
    console.log(
      useAllVaults
        ? 'No local Obsidian vaults found in obsidian.json.'
        : 'No target vault configured (set OBSIDIAN_PLUGIN_PATH/OBSIDIAN_PLUGIN_PATHS or pass --all-vaults).',
    );
    process.exit(0);
  }

  let synced = 0;
  for (const target of targets) {
    try {
      mkdirSync(target.pluginDir, { recursive: true });
      for (const file of PLUGIN_FILES) {
        copyFileSync(file, path.join(target.pluginDir, file));
      }
      const enabled = isPluginEnabled(target.vaultPath, pluginId);
      console.log(`[OK] (${enabled ? 'enabled' : 'disabled'}) ${target.pluginDir}`);
      synced += 1;
    } catch (err) {
      console.warn(`[WARN] Failed to sync ${target.pluginDir}: ${err.message}`);
    }
  }

  console.log(`Synced ${synced}/${targets.length} vault(s).`);
}

main();
