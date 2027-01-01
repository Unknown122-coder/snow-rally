// Keeps best runs in the browser. Without storage (some private windows) the game still works, it just forgets.
const open = () => new Promise((done, fail) => {
  const request = indexedDB.open('snow-rally', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('runs');
  request.onsuccess = () => done(request.result);
  request.onerror = () => fail(request.error);
});

async function use(mode, action) {
  try {
    const database = await open();
    return await new Promise((done, fail) => {
      const change = database.transaction('runs', mode), request = action(change.objectStore('runs'));
      change.oncomplete = () => { database.close(); done(request.result); };
      change.onabort = change.onerror = () => { database.close(); fail(change.error); };
    });
  } catch (error) {
    console.info('Best times are not kept:', error?.message);
    return undefined;
  }
}

const keyOf = (stage, condition) => `${stage.id}/${condition}`;

// The best run on this stage, or null. Runs on an older shape of the stage do not count.
export async function loadBest(stage, condition = 'sunset') {
  const run = await use('readonly', (runs) => runs.get(keyOf(stage, condition)));
  return run?.stage === stage.signature ? run : null;
}
export const saveBest = (stage, run, condition = 'sunset') => use('readwrite', (runs) => runs.put(run, keyOf(stage, condition)));

// Small settings.
export function loadSetting(name, allowed, otherwise) {
  try {
    const value = localStorage.getItem(`snow-rally.${name}`);
    return allowed.includes(value) ? value : otherwise;
  } catch { return otherwise; }
}
export function saveSetting(name, value) {
  try { localStorage.setItem(`snow-rally.${name}`, value); } catch { /* then it is forgotten */ }
}
