const DATABASE = "rekha-encrypted-statements-v1";
const STORE = "vaults";
const rounds = 600000;
const encoder = new TextEncoder();
const validName = /^[a-z0-9][a-z0-9_-]{2,39}$/;

export const emptyVault = () => ({ rows: [], imports: [] });
export const availableLocally = () => ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) &&
  window.isSecureContext && !!window.crypto?.subtle && !!window.indexedDB;

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Browser storage is unavailable"));
  });
}

async function transaction(mode, action) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let result;
      let failure;
      const fail = error => { failure = error; tx.abort(); };
      tx.oncomplete = () => resolve(result);
      tx.onabort = tx.onerror = () => reject(failure || new Error("Vault storage operation failed"));
      action(tx.objectStore(STORE), value => { result = value; }, fail);
    });
  } finally { db.close(); }
}

function record(name) {
  return transaction("readonly", (store, done) => {
    const read = store.get(name);
    read.onsuccess = () => done(read.result);
  });
}

async function keyFor(passphrase, salt) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, material,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

const aad = (name, revision) => encoder.encode("REKHA statement vault v1:" + name + ":" + revision);

async function encrypt(name, revision, key, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(name, revision) },
    key, encoder.encode(JSON.stringify(data)));
  return { iv, ciphertext };
}

export async function accessVault(rawName, passphrase, create) {
  const name = rawName.trim().toLowerCase();
  if (!validName.test(name)) throw new Error("Use a vault name with 3–40 letters, numbers, dashes or underscores");
  if (passphrase.length < 12 || passphrase.length > 256) throw new Error("Use a separate vault passphrase with 12–256 characters");
  const existing = await record(name);
  if (create) {
    if (existing) throw new Error("A vault with this name already exists");
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await keyFor(passphrase, salt);
    const data = emptyVault();
    const epoch = crypto.randomUUID();
    const encrypted = await encrypt(name, 0, key, data);
    await transaction("readwrite", (store, _done, fail) => {
      const request = store.get(name);
      request.onsuccess = () => {
        if (request.result) fail(new Error("A vault with this name already exists"));
        else store.add({ ...encrypted, salt, epoch, revision: 0, version: 1 }, name);
      };
    });
    return { name, key, data, epoch, revision: 0 };
  }
  if (!existing || existing.version !== 1) throw new Error("Could not unlock this vault");
  const key = await keyFor(passphrase, existing.salt);
  try {
    const plain = await crypto.subtle.decrypt({
      name: "AES-GCM", iv: existing.iv, additionalData: aad(name, existing.revision),
    }, key, existing.ciphertext);
    return { name, key, epoch: existing.epoch, revision: existing.revision,
      data: JSON.parse(new TextDecoder().decode(plain)) };
  } catch { throw new Error("Could not unlock this vault"); }
}

export async function saveVault(vault, data) {
  if (data.rows.length > 25000 || data.imports.length > 1000) throw new Error("This vault reached its storage limit");
  const revision = vault.revision + 1;
  const encrypted = await encrypt(vault.name, revision, vault.key, data);
  await transaction("readwrite", (store, _done, fail) => {
    const read = store.get(vault.name);
    read.onsuccess = () => {
      const current = read.result;
      if (!current || current.epoch !== vault.epoch || current.revision !== vault.revision) {
        fail(new Error("This vault changed in another tab. Lock it and unlock again before retrying."));
        return;
      }
      store.put({ ...current, ...encrypted, revision }, vault.name);
    };
  });
  return { ...vault, data, revision };
}

export async function deleteVault(vault) {
  return transaction("readwrite", (store, _done, fail) => {
    const read = store.get(vault.name);
    read.onsuccess = () => {
      if (read.result?.epoch !== vault.epoch || read.result?.revision !== vault.revision) fail(new Error("Unlock the latest vault copy before deleting"));
      else store.delete(vault.name);
    };
  });
}
