// Stands in for "firebase/auth" in the browser tests. Signing in takes no
// Google account: each test gets a user of its own, whose id is the token that
// fakes/auth.js accepts. Like the real one, it remembers who is signed in.

const SIGNED_IN = "fake-auth:signed-in";
const NAME = "Test Owner";

const auth = { currentUser: null };
let listener = null;

const userWith = (uid) => ({ uid, displayName: NAME, getIdToken: async () => uid });
function change(uid) {
  if (uid) localStorage.setItem(SIGNED_IN, uid);
  else localStorage.removeItem(SIGNED_IN);
  auth.currentUser = uid ? userWith(uid) : null;
  listener?.(auth.currentUser);
}

export const getAuth = () => auth;
export class GoogleAuthProvider {}
export function onAuthStateChanged(_, onChange) {
  listener = onChange;
  const timer = setTimeout(() => change(localStorage.getItem(SIGNED_IN)));
  return () => {
    clearTimeout(timer);
    listener = null;
  };
}
export const signInWithPopup = async () => change(`user-${crypto.randomUUID()}`);
export const reauthenticateWithPopup = async () => {};
export const signOut = async () => change(null);
export const deleteUser = async () => change(null);
