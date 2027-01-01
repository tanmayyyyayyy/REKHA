import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { accessVault, deleteVault, saveVault } from "./vault.js";

const passphrase = "Fictional test vault passphrase";

function stored(name) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("rekha-encrypted-statements-v1");
    open.onerror = reject;
    open.onsuccess = () => {
      const db = open.result;
      const read = db.transaction("vaults").objectStore("vaults").get(name);
      read.onsuccess = () => { db.close(); resolve(read.result); };
      read.onerror = reject;
    };
  });
}

test("vault stores ciphertext and isolates data by passphrase and name", async () => {
  const first = await accessVault("fictional-alpha", passphrase, true);
  const loan = { rows: [{ narration: "fictional marker", amount_minor: 5000 }], imports: ["fictional digest"] };
  const saved = await saveVault(first, loan);
  const record = await stored(first.name);
  assert.ok(record.ciphertext instanceof ArrayBuffer);
  assert.doesNotMatch(new TextDecoder().decode(record.ciphertext), /fictional marker|fictional digest/);
  assert.equal(record.rows, undefined);
  await assert.rejects(accessVault(first.name, "wrong fictional passphrase", false), /could not unlock/i);
  assert.deepEqual((await accessVault(first.name, passphrase, false)).data, loan);
  const other = await accessVault("fictional-beta", "another fictional passphrase", true);
  assert.deepEqual(other.data.rows, []);
  await deleteVault(saved);
  await assert.rejects(accessVault(first.name, passphrase, false), /could not unlock/i);
  assert.equal(await stored(first.name), undefined);
});

test("stale vault revisions and replaced vaults cannot overwrite data", async () => {
  const old = await accessVault("fictional-race", passphrase, true);
  const next = await saveVault(old, { rows: [], imports: ["first simulated batch"] });
  await assert.rejects(saveVault(old, { rows: [], imports: [] }), /another tab/);
  await deleteVault(next);
  const replacement = await accessVault("fictional-race", passphrase, true);
  await assert.rejects(saveVault(old, old.data), /another tab/);
  await assert.rejects(deleteVault(old), /latest vault/);
  await deleteVault(replacement);
});
