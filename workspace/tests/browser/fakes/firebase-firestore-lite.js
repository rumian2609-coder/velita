const uid = () => JSON.parse(localStorage.getItem("fake-firebase-user"))?.uid;

// Customer logins, demos and notes have their own tests against the Firestore
// emulator, in tests/customers. Here they answer like rules that refuse them, so
// the Customers page shows its setup step and never uses up a planned failure.
const refused = () => Object.assign(new Error("Fake Firebase: permission-denied"), { name: "FirebaseError", code: "permission-denied" });

async function call(request) {
  const { error, value } = await window.fakeFirebase({ uid: uid(), ...request });
  if (error) throw Object.assign(new Error(error.message), { name: "FirebaseError", code: error.code });
  return value;
}

export class Bytes {
  constructor(array) { this.array = array; }
  static fromUint8Array(array) { return new Bytes(array); }
  toUint8Array() { return this.array; }
}

function encode(data) {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => {
    if (!(value instanceof Bytes)) return [key, value];
    let binary = "";
    for (let i = 0; i < value.array.length; i += 32768) binary += String.fromCharCode(...value.array.subarray(i, i + 32768));
    return [key, { base64: btoa(binary) }];
  }));
}
function decode(data) {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key,
    value?.base64 == null ? value : new Bytes(Uint8Array.from(atob(value.base64), (char) => char.charCodeAt(0)))]));
}
const snapshot = (saved) => ({ exists: () => !!saved, data: () => saved ? decode(saved.data) : undefined });
const set = (ref, data) => ({ type: "set", path: ref.path, data: encode(data) });

export function getFirestore() {
  return { path: "" };
}
export function doc(parent, ...segments) {
  return { path: [parent.path, ...segments].filter(Boolean).join("/") };
}
export async function getDoc(ref) {
  if (!ref.path.startsWith("velitaStaff/")) throw refused();
  return snapshot(await call({ op: "get", path: ref.path }));
}
export function writeBatch() {
  const writes = [];
  let committed = false;
  return {
    set(ref, data) {
      if (committed) throw new Error("A write batch can no longer be used after commit() has been called.");
      writes.push(set(ref, data));
    },
    delete(ref) {
      writes.push({ type: "delete", path: ref.path });
    },
    async commit() {
      committed = true;
      if (writes.length) await call({ op: "commit", writes });
    }
  };
}
// Real transactions rerun the whole function when a document they read changed
// before the commit, and give up after five attempts.
export async function runTransaction(_, update) {
  for (let attempt = 1; ; attempt++) {
    const reads = [], writes = [];
    const result = await update({
      async get(ref) {
        if (writes.length) throw new Error("Firestore transactions require all reads to be executed before all writes.");
        const saved = await call({ op: "get", path: ref.path });
        reads.push({ path: ref.path, version: saved?.version ?? 0 });
        return snapshot(saved);
      },
      set(ref, data) { writes.push(set(ref, data)); },
      delete(ref) { writes.push({ type: "delete", path: ref.path }); }
    });
    try {
      await call({ op: "commit", writes, reads });
      return result;
    } catch (error) {
      if (error.code !== "aborted" || attempt === 5) throw error;
    }
  }
}
