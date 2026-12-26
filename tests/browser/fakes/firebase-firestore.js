// Stands in for "firebase/firestore" in the browser tests: the few calls the
// page makes, on documents kept in localStorage, so they survive a reload and
// each test (a browser profile of its own) starts empty.

const KEY = "fake-firestore";
const listeners = new Set();

const read = () => JSON.parse(localStorage.getItem(KEY) || "{}"); // "collection/id" -> document
function write(change) {
  const all = read();
  change(all);
  localStorage.setItem(KEY, JSON.stringify(all));
  listeners.forEach((notify) => notify());
}

export const getFirestore = () => ({});
export const serverTimestamp = () => new Date().toISOString();
export const collection = (_, name) => ({ name });
export const where = (field, _, value) => ({ field, value });
export const orderBy = (field) => ({ order: field });
export const query = ({ name }, ...rules) => ({ name, rules });

// doc(db, "bots", id), or doc(collection) for a new document
export function doc(parent, name, id = crypto.randomUUID()) {
  return { path: `${name ?? parent.name}/${id}`, id };
}

function find({ name, rules = [] }) {
  const order = rules.find((rule) => rule.order)?.order;
  const docs = Object.entries(read())
    .filter(([path, data]) => path.startsWith(`${name}/`) && rules.every((rule) => rule.order || data[rule.field] === rule.value))
    .map(([path, data]) => ({ id: path.slice(name.length + 1), ref: { path }, data: () => data }));
  if (order) docs.sort((a, b) => String(a.data()[order]).localeCompare(String(b.data()[order])));
  return { docs };
}

export function onSnapshot(target, onChange) {
  const notify = () => onChange(find(target));
  listeners.add(notify);
  const timer = setTimeout(notify);
  return () => {
    clearTimeout(timer);
    listeners.delete(notify);
  };
}
export const getDocs = async (target) => find(target);
export async function getDoc({ path }) {
  const data = read()[path];
  return { exists: () => data !== undefined, data: () => data };
}
export const setDoc = async ({ path }, data) => write((all) => { all[path] = data; });
export const addDoc = async (parent, data) => setDoc(doc(parent), data);
export const deleteDoc = async ({ path }) => write((all) => { delete all[path]; });
export function writeBatch() {
  const paths = [];
  return {
    delete: ({ path }) => paths.push(path),
    commit: async () => write((all) => paths.forEach((path) => delete all[path])),
  };
}
