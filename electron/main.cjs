const { app, BrowserWindow, ipcMain, protocol, net, shell } = require('electron');
const path = require('path');
const fs = require('fs-extra');
const get = require('lodash/get');
const sanitizeFilename = require('sanitize-filename');
const { format } = require('date-fns');
const { customAlphabet } = require('nanoid');
const { pathToFileURL } = require('url');
const { spawn } = require('child_process');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');
const { Microsoft, Launch } = require('minecraft-java-core');
const { saveAccount, loadAccount, clearAccount, publicAccount } = require('./NeonLauncher/account.cjs');

const IS_DEV = !app.isPackaged && !process.env.USE_DIST;
const ALLOW_DEV_TOOLS = false;

const INSTANCE_SUFFIX = '.instance';
const NOTE_SUFFIX = '.note';
const NOTE_ID_LENGTH = 32;
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg']);

const RESOURCE_FOLDERS = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaders' };
const CONTENT_FOLDERS = { mods: 'mods', packs: 'resourcepacks', shaders: 'shaders', worlds: 'saves' };

const MINECRAFT_PROFILE_URL = 'https://api.minecraftservices.com/minecraft/profile';
 
const skinsRoot = () => resolveLibraryPath('Plugins/Skins');

let vantageProcess = null;
let vantageRequest = 0;

function vantageBinary() {
  const name = VANTAGE_BINARIES[`${process.platform}-${process.arch}`];
  if (!name) throw new Error('Vantage does not support this system.');
  return path.join(vantageRoot, 'bin', name);
}

function prepareVantage() {
  if (process.platform === 'win32') return;
  try {
    fs.chmodSync(vantageBinary(), 0o755);
  } catch (err) {
    console.error('Could not make Vantage executable:', err.message);
  }
}

const UPDATERS = {
  win32: {
    file: 'launcher_update.bat',
    command: 'cmd.exe',
    args: (file) => ['/d', '/s', '/c', `"${file}"`]
  },
  linux: { file: 'launcher_update_linux.sh', command: 'bash', args: (file) => [file] },
  darwin: { file: 'launcher_update_mac.sh', command: 'bash', args: (file) => [file] }
};

const appDir = !app.isPackaged
  ? path.join(__dirname, '..')
  : process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath);
const libraryRoot = path.join(appDir, 'Library');

const runningInstances = new Map();
const generateNoteId = customAlphabet('0123456789', NOTE_ID_LENGTH);

protocol.registerSchemesAsPrivileged([
  { scheme: 'library', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

const errorMessage = (err) => err?.message || String(err);
const stripSuffix = (name, suffix) => name.slice(0, -suffix.length);
const libraryUrl = (...segments) => 'library://app/' + segments.map(encodeURIComponent).join('/');

function resolveLibraryPath(inputPath = '') {
  const relative = String(inputPath)
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/^Library\//i, '');
  const fullPath = path.resolve(libraryRoot, relative);

  if (fullPath !== libraryRoot && !fullPath.startsWith(libraryRoot + path.sep)) {
    throw new Error('Path escapes Library: ' + inputPath);
  }
  return fullPath;
}

async function readDirOrEmpty(dir, options) {
  try {
    return await fs.readdir(dir, options);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

function assertValidName(name) {
  const isValid =
    typeof name === 'string' &&
    name.trim() === name &&
    name !== '' &&
    name === sanitizeFilename(name) &&
    !name.endsWith('.');
  if (!isValid) throw new Error('Invalid instance name.');
  return name;
}

const configPath = (fileName) => resolveLibraryPath(`Config/${fileName}`);
const accountPath = () => configPath('account.json');
const instancesRoot = () => resolveLibraryPath('Instances');
const notesRoot = () => path.join(libraryRoot, 'Plugins', 'Notes');

const instanceDir = (name) => path.join(instancesRoot(), `${assertValidName(name)}${INSTANCE_SUFFIX}`);
const instanceInfoPath = (name) => path.join(instanceDir(name), 'Resources', 'InstanceInfo.json');
const gameDirIn = (instanceRoot, name) => path.join(instanceRoot, 'Minecraft', 'instances', name);
const gameDir = (name) => gameDirIn(instanceDir(name), name);

function readInstanceInfo(name) {
  const infoPath = instanceInfoPath(name);
  if (!fs.existsSync(infoPath)) throw new Error('Instance not found.');
  return fs.readJsonSync(infoPath);
}

const writeInstanceInfo = (name, info) => fs.writeJsonSync(instanceInfoPath(name), info, { spaces: 2 });

function assertNotRunning(name) {
  if (runningInstances.has(name)) throw new Error(`"${name}" is currently running.`);
}

function renameGameDir(instanceRoot, oldName, newName) {
  const oldDir = gameDirIn(instanceRoot, oldName);
  if (fs.existsSync(oldDir)) fs.renameSync(oldDir, gameDirIn(instanceRoot, newName));
}

function parseRam(input) {
  const value = String(input).trim().toUpperCase();
  const match = value.match(/^(\d+(?:\.\d+)?)([MG])$/);
  if (!match) throw new Error('Use a format like 3G, 1.5G or 2048M.');

  const megabytes = parseFloat(match[1]) * (match[2] === 'G' ? 1024 : 1);
  if (megabytes < 512) throw new Error('Minimum is 512M.');
  return value;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: path.join(__dirname, 'App', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      devTools: ALLOW_DEV_TOOLS,
      nodeIntegration: false
    }
  });

  win.removeMenu();
  win.webContents.openDevTools({ mode: 'detach' });
  win.webContents.on('did-fail-load', (event, code, description, url) => {
    console.error('LOAD FAILED:', code, description, url);
  });

  if (IS_DEV) win.loadURL('http://localhost:5173');
  else win.loadFile(path.join(__dirname, '../dist/index.html'));
}

app.setName('Neon Launcher');

app.whenReady().then(() => {
  protocol.handle('library', async (request) => {
    try {
      const { pathname } = new URL(request.url);
      const filePath = resolveLibraryPath(decodeURIComponent(pathname));
      return await net.fetch(pathToFileURL(filePath).toString());
    } catch (err) {
      console.error('library:// error:', request.url, err.message);
      return new Response('Not found', { status: 404 });
    }
  });
  prepareVantage();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

async function downloadUpdate(url, onProgress) {
  const destination = path.join(appDir, 'update.zip');
  const partialFile = `${destination}.part`;

  const response = await net.fetch(url);
  if (!response.ok || !response.body) throw new Error(`Download failed: HTTP ${response.status}`);

  const totalBytes = Number(response.headers.get('content-length')) || 0;
  let receivedBytes = 0;

  const source = Readable.fromWeb(response.body);
  source.on('data', (chunk) => {
    receivedBytes += chunk.length;
    if (totalBytes) onProgress((receivedBytes / totalBytes) * 100);
  });

  try {
    await pipeline(source, fs.createWriteStream(partialFile));
    await fs.move(partialFile, destination, { overwrite: true });
  } catch (err) {
    await fs.remove(partialFile);
    throw err;
  }
  return destination;
}

function runUpdater() {
  const updater = UPDATERS[process.platform];
  if (!updater) throw new Error(`Unsupported platform: ${process.platform}`);

  const scriptPath = path.join(appDir, updater.file);
  if (!fs.existsSync(scriptPath)) throw new Error(`Updater script not found: ${scriptPath}`);
  if (process.platform !== 'win32') fs.chmodSync(scriptPath, 0o755);

  spawn(updater.command, updater.args(scriptPath), {
    cwd: appDir,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    windowsVerbatimArguments: process.platform === 'win32'
  }).unref();
}

ipcMain.handle('update_download', async (event, url) => {
  try {
    const file = await downloadUpdate(url, (percent) => {
      if (!event.sender.isDestroyed()) event.sender.send('update:progress', percent);
    });
    runUpdater();
    setTimeout(() => app.quit(), 500);
    return { success: true, file };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('authenticate_login', async () => {
  try {
    const account = await new Microsoft().getAuth();
    if (!account || account.error) return { error: account?.error || 'Login cancelled.' };

    await saveAccount(account);
    await fs.remove(accountPath());
    return publicAccount(account);
  } catch (err) {
    return { error: errorMessage(err) };
  }
});

ipcMain.handle('authenticate_isloggedin', async () => Boolean(await loadAccount(accountPath())));

ipcMain.handle('getjsondata', async (event, file, keyPath) => {
  try {
    const fullPath = resolveLibraryPath(file);
    const data = fullPath.toLowerCase() === accountPath().toLowerCase()
      ? publicAccount(await loadAccount(accountPath()))
      : await fs.readJson(fullPath);
    return get(data, keyPath, null);
  } catch (err) {
    console.error(err);
    return null;
  }
});

async function removeFromLibrary(target) {
  try {
    const fullPath = resolveLibraryPath(target);
    if (fullPath.toLowerCase() === accountPath().toLowerCase()) await clearAccount(accountPath());
    else await fs.remove(fullPath);
    return true;
  } catch (err) {
    console.error(err);
    return false;
  }
}

ipcMain.handle('fs_rmdirtree', (event, target) => removeFromLibrary(target));
ipcMain.handle('fs_rmfile', (event, target) => removeFromLibrary(target));

ipcMain.handle('fs_getusedstorage', async () => {
  try {
    const { default: getFolderSize } = await import('get-folder-size');
    const bytes = await getFolderSize.loose(libraryRoot);
    return bytes / 1024 ** 3;
  } catch (err) {
    console.error('Failed to get folder size:', err);
    return 0;
  }
});

ipcMain.handle('opendir', () => shell.openPath(libraryRoot));

ipcMain.handle('launcher_newuser', () => {
  const setupPath = configPath('configuration_setup.json');
  if (fs.existsSync(setupPath)) return true;

  fs.outputJsonSync(setupPath, { setup_dateComplete: format(new Date(), 'MM/dd/yyyy') });
  return false;
});

ipcMain.handle('launcher_settheme', (event, theme) => {
  try {
    const settingsPath = configPath('configuration.json');
    const settings = fs.pathExistsSync(settingsPath) ? fs.readJsonSync(settingsPath) : {};
    fs.outputJsonSync(settingsPath, { ...settings, theme }, { spaces: 4 });
    return { success: true };
  } catch (err) {
    console.error('Failed to save theme:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('launcher_gettheme', () => {
  try {
    return fs.readJsonSync(configPath('configuration.json')).theme ?? 1;
  } catch (err) {
    console.error('Failed to load theme:', err);
    return 1;
  }
});

ipcMain.handle('launcher_setopacity', (event, opacity) => {
  try {
    const settingsPath = configPath('configuration.json');
    const settings = fs.pathExistsSync(settingsPath) ? fs.readJsonSync(settingsPath) : {};
    fs.outputJsonSync(settingsPath, { ...settings, opacity }, { spaces: 4 });
    return { success: true };
  } catch (err) {
    console.error('Failed to save opacity:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('launcher_getopacity', () => {
  try {
    return fs.readJsonSync(configPath('configuration.json')).opacity ?? 1;
  } catch (err) {
    console.error('Failed to load opacity:', err);
    return 1;
  }
});

function listInstanceDirNames() {
  return fs.existsSync(instancesRoot())
    ? fs.readdirSync(instancesRoot()).filter((name) => name.endsWith(INSTANCE_SUFFIX))
    : [];
}

ipcMain.handle('library_getinstancedata', () => {
  const instances = {};

  for (const dirName of listInstanceDirNames()) {
    const infoPath = path.join(instancesRoot(), dirName, 'Resources', 'InstanceInfo.json');
    if (!fs.existsSync(infoPath)) continue;

    const { type, version, selected, name, ram } = fs.readJsonSync(infoPath);
    instances[dirName] = {
      type,
      version,
      selected,
      name,
      ram,
      icon: libraryUrl('Instances', dirName, 'Resources', 'icon.png')
    };
  }
  return instances;
});

ipcMain.handle('library_createinstance', (event, name, type, version) => {
  try {
    const targetDir = path.join(instancesRoot(), `${name}${INSTANCE_SUFFIX}`);
    const templateDir = path.join(instancesRoot(), `${type}.instancetemplate`);

    if (fs.existsSync(targetDir)) {
      throw new Error(`Instance directory already exists: ${targetDir}. Not creating instance.`);
    }

    fs.copySync(templateDir, targetDir);

    const infoPath = path.join(targetDir, 'Resources', 'InstanceInfo.json');
    const info = { ...fs.readJsonSync(infoPath), version, name };
    fs.writeJsonSync(infoPath, info, { spaces: 2 });

    console.log('Created instance:', info);
  } catch (err) {
    console.error('Error:', err);
  }
});

ipcMain.handle('library_selectinstance', (event, name) => {
  for (const dirName of listInstanceDirNames()) {
    const infoPath = path.join(instancesRoot(), dirName, 'Resources', 'InstanceInfo.json');
    if (!fs.existsSync(infoPath)) continue;

    const info = fs.readJsonSync(infoPath);
    info.selected = info.name === name;
    fs.writeJsonSync(infoPath, info, { spaces: 2 });
  }
});

function buildLoader(type) {
  return type === 'vanilla' ? { enable: false } : { type, build: 'latest', enable: true };
}

function toProgressPayload(data, size) {
  const isObject = typeof data === 'object' && data !== null;
  const progress = isObject ? data.progress : data;
  const total = isObject ? data.size : size;
  const percent = isObject ? data.percent : total > 0 ? (progress / total) * 100 : 0;

  return { progress, size: total, percent: Number(percent.toFixed(2)) };
}

ipcMain.handle('launch_instance', async (event, instanceName) => {
  let launcher = null;
  let stage = 'Starting';

  const sendProgress = (data) => {
    if (!event.sender.isDestroyed()) event.sender.send('instance:progress', data);
  };

  const sendEvent = (channel, ...args) => {
    if (!event.sender.isDestroyed()) event.sender.send(channel, instanceName, ...args);
  };

  const release = () => {
    if (launcher && runningInstances.get(instanceName) === launcher) {
      runningInstances.delete(instanceName);
    }
  };

  try {
    assertValidName(instanceName);

    stage = 'Reading instance configuration';
    const instancePath = instanceDir(instanceName);
    const minecraftPath = path.join(instancePath, 'Minecraft');
    const infoPath = path.join(instancePath, 'Resources', 'InstanceInfo.json');

    if (!fs.existsSync(infoPath)) throw new Error('InstanceInfo.json not found.');

    const { version, type: rawType, ram: rawRam } = fs.readJsonSync(infoPath);
    const type = String(rawType || 'vanilla').toLowerCase().trim();
    const ram = rawRam || '4G';
    if (!version || typeof version !== 'string') throw new Error('Invalid Minecraft version.');

    stage = 'Refreshing Microsoft account';
    const savedAccount = await loadAccount(accountPath());
    if (!savedAccount?.refresh_token) throw new Error('Not signed in. Sign in again.');

    const account = await new Microsoft().refresh(savedAccount);
    if (!account || account.error) throw new Error(account?.error || 'Microsoft authentication failed.');
    await saveAccount(account);

    fs.writeJsonSync(accountPath(), account, { spaces: 4 });

    fs.ensureDirSync(minecraftPath);
    if (runningInstances.has(instanceName)) {
      throw new Error(`"${instanceName}" is already launching or running.`);
    }

    stage = 'Starting Minecraft';
    launcher = new Launch();
    runningInstances.set(instanceName, launcher);

    launcher.on('progress', (data, size) => sendProgress(toProgressPayload(data, size)));
    launcher.on('patch', (patch) => sendEvent('instance:patch', String(patch)));
    launcher.on('data', (line) => sendEvent('instance:data', String(line)));
    launcher.on('error', (err) => {
      sendEvent('instance:error', errorMessage(err));
      release();
    });
    launcher.on('close', (code) => {
      sendEvent('instance:close', code);
      release();
    });

    sendProgress({ percent: 0 });

    await launcher.Launch({
      path: minecraftPath,
      authenticator: account,
      version,
      instance: instanceName,
      intelEnabledMac: true,
      detached: true,
      ignored: ['config', 'logs', 'resourcepacks', 'options.txt'],
      loader: buildLoader(type),
      memory: { min: ram, max: ram }
    });

    return { success: true, instanceName, version, type, ram, minecraftPath };
  } catch (err) {
    release();
    launcher?.removeAllListeners();
    sendEvent('instance:error', errorMessage(err));
    return { success: false, instanceName, stage, error: errorMessage(err) };
  }
});

ipcMain.handle('instance_getinfo', (event, name) => {
  const info = readInstanceInfo(name);
  return {
    name: info.name ?? name,
    type: info.type ?? 'Unknown',
    version: info.version ?? 'Unknown',
    ram: info.ram ?? '4G',
    template: info.templateVersion ?? info.template ?? 'Unknown',
    created: format(fs.statSync(instanceDir(name)).birthtime, 'yyyy/MM/dd')
  };
});

ipcMain.handle('instance_openfolder', async (event, name) => {
  const error = await shell.openPath(instanceDir(name));
  if (error) throw new Error(error);
  return true;
});

ipcMain.handle('instance_setram', (event, name, ram) => {
  const value = parseRam(ram);
  writeInstanceInfo(name, { ...readInstanceInfo(name), ram: value });
  return value;
});

ipcMain.handle('instance_rename', (event, oldName, newName) => {
  assertValidName(oldName);
  assertValidName(newName);
  assertNotRunning(oldName);
  if (oldName === newName) return newName;

  const newDir = instanceDir(newName);
  if (fs.existsSync(newDir)) throw new Error(`An instance named "${newName}" already exists.`);

  fs.renameSync(instanceDir(oldName), newDir);
  renameGameDir(newDir, oldName, newName);
  writeInstanceInfo(newName, { ...readInstanceInfo(newName), name: newName });
  return newName;
});

ipcMain.handle('instance_duplicate', (event, name) => {
  assertNotRunning(name);

  let copyName = `${name} copy`;
  for (let i = 2; fs.existsSync(instanceDir(copyName)); i++) copyName = `${name} copy ${i}`;

  const copyDir = instanceDir(copyName);
  fs.copySync(instanceDir(name), copyDir);
  renameGameDir(copyDir, name, copyName);
  writeInstanceInfo(copyName, { ...readInstanceInfo(copyName), name: copyName, selected: false });
  return copyName;
});

ipcMain.handle('instance_delete', async (event, name) => {
  assertNotRunning(name);
  await fs.remove(instanceDir(name));
  return true;
});

function contentDir(name, kind) {
  const folder = CONTENT_FOLDERS[kind];
  if (!folder) throw new Error('Unknown content type.');
  return path.join(gameDir(name), folder);
}

function contentPath(name, kind, file) {
  if (typeof file !== 'string' || file !== path.basename(file)) throw new Error('Invalid file name.');
  return path.join(contentDir(name, kind), file);
}

ipcMain.handle('instance_listcontent', async (event, name, kind) => {
  const dir = contentDir(name, kind);
  const entries = await readDirOrEmpty(dir, { withFileTypes: true });

  const items = [];
  for (const entry of entries) {
    const hidden = kind === 'worlds' ? !entry.isDirectory() : entry.name.startsWith('.');
    if (hidden) continue;

    const base = entry.name.replace(/\.disabled$/, '');
    const noExt = entry.isDirectory() ? base : base.replace(/\.(jar|zip)$/i, '');

    items.push({
      file: entry.name,
      title: noExt.split('_').find(Boolean) || noExt,
      enabled: !entry.name.endsWith('.disabled'),
      isDir: entry.isDirectory(),
      size: entry.isFile() ? (await fs.stat(path.join(dir, entry.name))).size : null
    });
  }
  return items.sort((a, b) => a.title.localeCompare(b.title));
});

ipcMain.handle('instance_togglecontent', async (event, name, kind, file) => {
  if (kind === 'worlds') throw new Error('Worlds cannot be disabled.');

  const currentPath = contentPath(name, kind, file);
  const newPath = file.endsWith('.disabled')
    ? stripSuffix(currentPath, '.disabled')
    : `${currentPath}.disabled`;

  await fs.move(currentPath, newPath);
  return path.basename(newPath);
});

ipcMain.handle('instance_deletecontent', async (event, name, kind, file) => {
  await fs.remove(contentPath(name, kind, file));
  return true;
});

async function fetchModrinth(endpoint) {
  const response = await fetch(`https://api.modrinth.com/v2${endpoint}`, {
    headers: { 'User-Agent': 'neonlauncher' }
  });
  if (!response.ok) throw new Error(`Modrinth request failed (${response.status})`);
  return response.json();
}

const primaryFile = (version) => version.files.find((file) => file.primary) ?? version.files[0];

async function downloadFile(file, dir) {
  const destination = path.join(dir, path.basename(file.filename));
  if (fs.existsSync(destination)) return file.filename;

  const response = await fetch(file.url);
  if (!response.ok) throw new Error(`Download failed for ${file.filename} (${response.status})`);

  await fs.outputFile(destination, Buffer.from(await response.arrayBuffer()));
  return file.filename;
}

async function findDependencyVersion(dependency, loaders, gameVersion) {
  if (dependency.version_id) return fetchModrinth(`/version/${dependency.version_id}`);

  const versions = await fetchModrinth(
    `/project/${dependency.project_id}/version` +
      `?loaders=${encodeURIComponent(JSON.stringify(loaders))}` +
      `&game_versions=${encodeURIComponent(JSON.stringify([gameVersion]))}`
  );
  return versions[0];
}

async function installDependencies(version, info, modsDir, seenProjects, installedFiles) {
  const loader = info.type.toLowerCase();
  const loaders = loader === 'quilt' ? ['quilt', 'fabric'] : [loader];

  for (const dependency of version.dependencies ?? []) {
    if (dependency.dependency_type !== 'required' || !dependency.project_id) continue;
    if (seenProjects.has(dependency.project_id)) continue;
    seenProjects.add(dependency.project_id);

    const dependencyVersion = await findDependencyVersion(dependency, loaders, info.version);
    if (!dependencyVersion) continue;

    installedFiles.push(await downloadFile(primaryFile(dependencyVersion), modsDir));
    await installDependencies(dependencyVersion, info, modsDir, seenProjects, installedFiles);
  }
}

ipcMain.handle('install_resource', async (event, url, instance, type) => {
  if (path.basename(instance) !== instance || !instance.endsWith(INSTANCE_SUFFIX)) {
    throw new Error('Invalid instance');
  }

  const match = new URL(url).pathname.match(/\/data\/([^/]+)\/versions\/([^/]+)\//);
  if (!match) throw new Error('Could not read version from URL');
  const [, projectId, versionId] = match;

  const instancePath = path.join(instancesRoot(), instance);
  const infoPath = path.join(instancePath, 'Resources', 'InstanceInfo.json');
  if (!fs.existsSync(infoPath)) throw new Error('Instance not found');
  const info = fs.readJsonSync(infoPath);

  const baseDir = gameDirIn(instancePath, stripSuffix(instance, INSTANCE_SUFFIX));
  const version = await fetchModrinth(`/version/${versionId}`);
  const file = version.files.find((candidate) => candidate.url === url) ?? primaryFile(version);

  const installedFiles = [await downloadFile(file, path.join(baseDir, RESOURCE_FOLDERS[type]))];

  if (type === 'mod') {
    const modsDir = path.join(baseDir, 'mods');
    await installDependencies(version, info, modsDir, new Set([projectId]), installedFiles);
  }
  return installedFiles;
});

async function collectScreenshots() {
  const screenshots = [];

  for (const dirName of listInstanceDirNames()) {
    const instanceName = stripSuffix(dirName, INSTANCE_SUFFIX);
    const screenshotsDir = path.join(gameDirIn(path.join(instancesRoot(), dirName), instanceName), 'screenshots');

    let entries;
    try {
      entries = await readDirOrEmpty(screenshotsDir, { withFileTypes: true });
    } catch (err) {
      console.error('Failed to read screenshots:', screenshotsDir, err);
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile() || !IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;

      const fullPath = path.join(screenshotsDir, entry.name);
      screenshots.push({
        instance: instanceName,
        name: entry.name,
        path: fullPath,
        url: libraryUrl('Instances', dirName, 'Minecraft', 'instances', instanceName, 'screenshots', entry.name),
        modified: (await fs.stat(fullPath)).mtimeMs
      });
    }
  }

  return screenshots.sort((a, b) => b.modified - a.modified);
}

ipcMain.handle('library_getscreenshots', async () => {
  try {
    return await collectScreenshots();
  } catch (err) {
    console.error('getScreenshots failed:', err);
    return [];
  }
});

ipcMain.handle('note_create', async (event, title, noteText) => {
  let id;
  do {
    id = generateNoteId();
  } while (fs.existsSync(path.join(notesRoot(), `${id}${NOTE_SUFFIX}`)));

  const noteInfo = {
    title,
    dateCreated: format(new Date(), 'yyyy/MM/dd'),
    noteText,
    launcherVersionCreated: 't1'
  };

  const infoPath = path.join(notesRoot(), `${id}${NOTE_SUFFIX}`, 'Resources', 'Noteinfo.json');
  await fs.outputJson(infoPath, noteInfo, { spaces: 4 });
  return { id, ...noteInfo };
});

ipcMain.handle('note_delete', async (event, id) => {
  if (!new RegExp(`^\\d{${NOTE_ID_LENGTH}}$`).test(id)) throw new Error('Invalid note id');

  await fs.remove(path.join(notesRoot(), `${id}${NOTE_SUFFIX}`));
  return true;
});

ipcMain.handle('note_list', async () => {
  const entries = await readDirOrEmpty(notesRoot(), { withFileTypes: true });
  const notes = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || !entry.name.endsWith(NOTE_SUFFIX)) continue;

    const infoPath = path.join(notesRoot(), entry.name, 'Resources', 'Noteinfo.json');
    try {
      notes.push({ id: stripSuffix(entry.name, NOTE_SUFFIX), ...(await fs.readJson(infoPath)) });
    } catch (err) {
      console.error('Failed to read note:', infoPath, err);
    }
  }
  return notes;
});



ipcMain.handle('instance_listworlds', async (event, name) => {
  const savesDir = contentDir(name, 'worlds');
  const entries = await readDirOrEmpty(savesDir, { withFileTypes: true });
  const { default: getFolderSize } = await import('get-folder-size');

  const worlds = await Promise.all(
    entries.filter((entry) => entry.isDirectory()).map(async (entry) => {
      const worldDir = path.join(savesDir, entry.name);
      const levelPath = path.join(worldDir, 'level.dat');
      const hasIcon = await fs.pathExists(path.join(worldDir, 'icon.png'));

      return {
        file: entry.name,
        title: entry.name,
        path: worldDir,
        size: await getFolderSize.loose(worldDir),
        modified: (await fs.pathExists(levelPath)) ? (await fs.stat(levelPath)).mtimeMs : null,
        icon: hasIcon
          ? libraryUrl('Instances', `${name}${INSTANCE_SUFFIX}`, 'Minecraft', 'instances', name, 'saves', entry.name, 'icon.png')
          : null
      };
    })
  );

  return worlds.sort((a, b) => b.modified - a.modified);
});


function startVantage(args) {
  fs.ensureDirSync(vantageCaches);
  const child = spawn(vantageBinary(), args, {
    cwd: vantageCaches,
    stdio: ['ignore', 'inherit', 'inherit'],
    windowsHide: true
  });
  child.done = new Promise((resolve) => {
    child.once('error', (err) => {
      console.error('Vantage error:', err.message);
      resolve(-1);
    });
    child.once('close', resolve);
  });
  child.done.then(() => (child.exited = true));
  vantageProcess = child;
  return child;
}

async function stopVantage() {
  const child = vantageProcess;
  vantageProcess = null;
  if (child) {
    child.kill();
    await child.done;
  }
}

function getCacheName(savePath) {
  const indexPath = path.join(vantageCaches, 'index.json');
  const index = fs.existsSync(indexPath) ? fs.readJsonSync(indexPath) : {};
  const key = path.relative(libraryRoot, savePath);

  if (!index[key]) {
    index[key] = `${path.basename(savePath)}_${generateNoteId()}`;
    fs.outputJsonSync(indexPath, index, { spaces: 2 });
  }
  return index[key];
}

const vantageRoot = path.join(libraryRoot, 'Plugins', 'WorldMap_Vantage');
const vantageCaches = path.join(vantageRoot, 'RenderCaches');
const VANTAGE_URL = 'http://localhost:8268';
const VANTAGE_BINARIES = {
  'win32-x64': 'vantage_win_64.exe',
  'linux-x64': 'vantage_lnx_64',
  'darwin-x64': 'vantage_mac_64',
  'darwin-arm64': 'vantage_mac_arm64'
};

ipcMain.handle('vantage_open', async (event, instanceName, worldFile) => {
  const request = ++vantageRequest;
  const savePath = contentPath(instanceName, 'worlds', worldFile);

  await stopVantage();
  if (request !== vantageRequest) return null;

  const { version } = readInstanceInfo(instanceName);
  const jarPath = path.join(instanceDir(instanceName), 'Minecraft', 'versions', version, `${version}.jar`);
  if (!fs.existsSync(jarPath)) {
    throw new Error(`Launch this instance once to download Minecraft ${version}.`);
  }

  const extractCode = await startVantage(['extract', jarPath]).done;
  if (request !== vantageRequest) return null;
  if (extractCode !== 0) throw new Error('Vantage failed to extract the game assets.');

  const cacheName = getCacheName(savePath);
  const code = await startVantage(['render', savePath, '--out', path.join(vantageCaches, cacheName)]).done;
  if (request !== vantageRequest) return null;
  if (code !== 0) throw new Error('Failed to render this world.');

  const server = startVantage(['serve', cacheName]);

  for (let i = 0; i < 120; i++) {
    if (request !== vantageRequest) return null;
    if (server.exited) throw new Error('Vantage server stopped unexpectedly.');
    try {
      await net.fetch(VANTAGE_URL);
      return VANTAGE_URL;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  throw new Error('Vantage server did not respond.');
});

app.on('will-quit', () => vantageProcess?.kill());

ipcMain.handle('get_arch', () =>
    app.runningUnderARM64Translation ? 'arm64' : process.arch
);
