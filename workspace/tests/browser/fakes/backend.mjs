// In-memory stand-in for Firebase, living in the test process so that several
// tabs and browser profiles can share it. It copies the behaviour the workspace
// relies on: per-document versions, atomic commits with preconditions, Firestore
// size limits, and access only to the signed-in user's own document tree.
// It repeats the shape and revision checks from firebase/firestore.rules, but does
// not run those rules.
const MAX_DOCUMENT = 1024 * 1024;
const MAX_COMMIT = 10 * 1024 * 1024;

const MAX_RECORD = 1_000_000;
const MAX_PART = 384 * 1024;

const clone = (value) => structuredClone(value);
const failure = (code) => ({ error: { code, message: `Fake Firebase: ${code}` } });

function sizeOf(data) {
  return Object.entries(data).reduce((total, [key, value]) => total + key.length
    + (value?.base64 != null ? Buffer.byteLength(value.base64, "base64") : Buffer.byteLength(JSON.stringify(value))), 0);
}

export class FakeBackend {
  accounts = new Map();
  documents = new Map();
  calls = [];
  resets = [];
  #faults = [];
  #holds = [];
  #clock = 0;

  addAccount({ uid, email, password, displayName = null }) {
    this.accounts.set(email, { uid, email, password, displayName });
  }

  /**
   * Fail the next matching operation, or a later one when after skips some first.
   * applied: the write lands but its reply is lost.
   */
  failNext(op, code, { applied = false, after = 0 } = {}) {
    this.#faults.push({ op, code, applied, after });
  }

  /** Make the next matching operation wait. Returns { reached, release }. */
  holdNext(op) {
    let release, arrived;
    const reached = new Promise((resolve) => { arrived = resolve; });
    const released = new Promise((resolve) => { release = resolve; });
    this.#holds.push({ op, arrived, released });
    return { reached, release };
  }

  record(uid) {
    const saved = this.documents.get(`velitaStaff/${uid}`);
    return saved ? { rev: saved.data.revision, data: JSON.parse(saved.data.document) } : null;
  }

  seed(uid, data, rev = 1) {
    this.#put(`velitaStaff/${uid}`, { document: JSON.stringify(data), revision: rev });
  }

  attachmentPaths(uid) {
    return [...this.documents.keys()].filter((path) => path.startsWith(`velitaStaff/${uid}/attachments/`));
  }

  #put(path, data) {
    this.documents.set(path, { data: clone(data), version: ++this.#clock });
  }

  async handle({ op, uid, ...request }) {
    this.calls.push({ op, uid, path: request.path, writes: request.writes?.map(({ type, path }) => ({ type, path })) });
    const held = this.#holds.findIndex((hold) => hold.op === op);
    if (held >= 0) {
      const [hold] = this.#holds.splice(held, 1);
      hold.arrived();
      await hold.released;
    }
    const index = this.#faults.findIndex((fault) => fault.op === op && fault.after-- <= 0);
    const fault = index >= 0 ? this.#faults.splice(index, 1)[0] : null;
    if (fault && !fault.applied) return failure(fault.code);
    const result = this.#apply(op, uid, request);
    return fault ? failure(fault.code) : result;
  }

  #apply(op, uid, request) {
    if (op === "signIn") {
      const account = this.accounts.get(request.email);
      if (!account || account.password !== request.password) return failure("auth/invalid-credential");
      const { password, ...user } = account;
      return { value: user };
    }
    if (op === "reset") {
      this.resets.push({ email: request.email, url: request.url });
      return { value: null };
    }
    const allowed = (path) => uid && (path === `velitaStaff/${uid}` || path.startsWith(`velitaStaff/${uid}/`));
    if (op === "get") {
      if (!allowed(request.path)) return failure("permission-denied");
      const saved = this.documents.get(request.path);
      return { value: saved ? clone(saved) : null };
    }
    if (op === "commit") {
      const { writes, reads = [] } = request;
      if (![...writes, ...reads].every(({ path }) => allowed(path))) return failure("permission-denied");
      if (reads.some(({ path, version }) => (this.documents.get(path)?.version ?? 0) !== version)) return failure("aborted");
      const sizes = writes.map((write) => write.type === "set" ? sizeOf(write.data) : 0);
      if (writes.length > 500 || sizes.some((size) => size > MAX_DOCUMENT)
        || sizes.reduce((a, b) => a + b, 0) > MAX_COMMIT) return failure("invalid-argument");
      for (const { type, path, data } of writes) {
        if (type !== "set") continue;
        const valid = path.includes("/attachments/")
          ? Buffer.byteLength(data.body?.base64 ?? "", "base64") <= MAX_PART
          : data.document?.length <= MAX_RECORD && data.revision === (this.documents.get(path)?.data.revision ?? 0) + 1;
        if (!valid) return failure("permission-denied");
      }
      for (const write of writes) {
        if (write.type === "set") this.#put(write.path, write.data);
        else this.documents.delete(write.path);
      }
      return { value: null };
    }
    throw new Error(`Unknown fake operation ${op}`);
  }
}
