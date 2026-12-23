// Like Firebase Auth, the signed-in user is kept per browser profile and changes
// are announced to every open tab.
const KEY = "fake-firebase-user";
const listeners = new Set();
const read = () => JSON.parse(localStorage.getItem(KEY));
const auth = { currentUser: read() };

function announce() {
  auth.currentUser = read();
  for (const listener of listeners) listener(auth.currentUser);
}
addEventListener("storage", (event) => { if (event.key === KEY) announce(); });

async function call(request) {
  const { error, value } = await window.fakeFirebase(request);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return value;
}

export function getAuth() {
  return auth;
}
export function onAuthStateChanged(_, listener) {
  listeners.add(listener);
  queueMicrotask(() => listener(auth.currentUser));
  return () => listeners.delete(listener);
}
export async function signInWithEmailAndPassword(_, email, password) {
  const user = await call({ op: "signIn", email, password });
  localStorage.setItem(KEY, JSON.stringify(user));
  announce();
  return { user };
}
export async function sendPasswordResetEmail(_, email, settings) {
  await call({ op: "reset", email, url: settings.url });
}
export async function signOut() {
  localStorage.removeItem(KEY);
  announce();
}
