const { safeStorage } = require('electron');
const fs = require('fs-extra');

const KEY = 'account';
let storePromise = null;

function getStore() {
  storePromise ??= import('electron-store').then(
    ({ default: Store }) => new Store({ name: 'auth', clearInvalidConfig: true })
  );
  return storePromise;
}

function canEncrypt() {
  if (!safeStorage.isEncryptionAvailable()) return false;
  if (process.platform === 'linux') {
    const backend = safeStorage.getSelectedStorageBackend();
    if (backend === 'basic_text' || backend === 'unknown') return false;
  }
  return true;
}

async function saveAccount(account) {
  if (!canEncrypt()) {
    throw new Error('Secure storage is unavailable. On Linux, install or unlock a keyring.');
  }
  const encrypted = safeStorage.encryptString(JSON.stringify(account));
  (await getStore()).set(KEY, encrypted.toString('base64'));
}

async function clearAccount(legacyPath) {
  (await getStore()).delete(KEY);
  if (legacyPath) await fs.remove(legacyPath);
}

async function loadAccount(legacyPath) {
  try {
    const encrypted = (await getStore()).get(KEY);
    if (encrypted) {
      const account = JSON.parse(safeStorage.decryptString(Buffer.from(encrypted, 'base64')));
      if (legacyPath) await fs.remove(legacyPath);
      return account;
    }

    if (!legacyPath || !(await fs.pathExists(legacyPath))) return null;

    const account = await fs.readJson(legacyPath);
    if (!account?.refresh_token) return null;

    await saveAccount(account);
    await fs.remove(legacyPath);
    return account;
  } catch (err) {
    console.error('Could not load account:', err.message);
    return null;
  }
}

function publicAccount(account) {
  if (!account) return null;
  const { name, uuid, profile } = account;
  return { name, uuid, profile };
}

module.exports = { saveAccount, loadAccount, clearAccount, publicAccount };
