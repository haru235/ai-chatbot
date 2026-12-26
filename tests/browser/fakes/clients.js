// Stands in for the Supabase and OpenAI clients (app/api/clients.js) in the
// browser tests. Data lives in the server's memory, and each test has a user of
// its own. The "model" answers with the best matching note, or says it isn't
// sure, so what a test adds as knowledge decides what the bot can answer.

// Shared by the API routes and proxy.js, which are bundled apart
const tables = (globalThis.fakeTables ??= {});
const rowsOf = (table) => (tables[table] ??= []);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- OpenAI ---

// Text as numbers: one place per word, so texts that share words are similar
const SIZE = 512;
const COMMON = new Set("a an and are at can do does for how i in is it me my of on or our please q the there to we what when where which who you your".split(" "));
function embed(text) {
  const vector = new Array(SIZE).fill(0);
  for (const word of text.toLowerCase().match(/[a-z0-9]+/g) || []) {
    if (COMMON.has(word)) continue;
    let hash = 0;
    for (const letter of word.slice(0, 5)) hash = (hash * 31 + letter.charCodeAt(0)) % SIZE; // "parking" is like "park"
    vector[hash] = 1;
  }
  return vector;
}
function similarity(a, b) {
  const dot = (x, y) => x.reduce((sum, value, i) => sum + value * y[i], 0);
  return dot(a, b) / (Math.sqrt(dot(a, a) * dot(b, b)) || 1);
}

const NOT_SURE = "I'm not sure about that.";
const firstNote = (text) => /<note [^>]*>\n([\s\S]*?)\n<\/note>/.exec(text)?.[1].split(" => ").at(-1);

// What it's asked is recognized by how the app's instructions start
function answer({ messages }) {
  const [instructions, input] = [messages[0].content, messages.at(-1).content];
  if (instructions.startsWith("You are ")) return firstNote(messages.at(-2).content) || NOT_SURE;
  if (instructions.startsWith("You label ")) return input.includes(NOT_SURE) ? "UNANSWERED" : "ANSWERED";
  if (instructions.startsWith("You check ")) return firstNote(input) ? "YES" : "NO";
  if (instructions.startsWith("You plan ")) return "Is parking free?\nAre dogs welcome?";
  if (instructions.startsWith("You group ")) return ""; // every question on its own
  if (instructions.startsWith("Rewrite ")) return input.split("Latest message: ").at(-1);
  throw new Error(`The stand-in model doesn't know what to do with: ${instructions.slice(0, 60)}`);
}

async function* wordByWord(text) {
  for (const word of text.split(/(?<= )/)) {
    await wait(20);
    yield { choices: [{ delta: { content: word } }] };
  }
}

export const openai = {
  embeddings: {
    create: async ({ input }) => ({ data: [].concat(input).map((text, index) => ({ index, embedding: embed(text) })) }),
  },
  chat: {
    completions: {
      create: async (request) => (request.stream
        ? wordByWord(answer(request))
        : { choices: [{ message: { content: answer(request) } }] }),
    },
  },
};

// --- Supabase ---

const FILTERS = {
  eq: (value, wanted) => value === wanted,
  in: (value, wanted) => wanted.includes(value),
  lt: (value, limit) => value < limit,
  gte: (value, limit) => value >= limit,
  like: (value, pattern) => String(value).startsWith(pattern.replace("%", "")),
};
// Calls that change what comes back in ways these tests don't depend on
const IGNORED = ["limit", "or"];

function run({ table, op, values, filters, order, single }) {
  const matches = (row) => filters.every(([name, column, wanted]) => FILTERS[name](row[column], wanted));
  let found;
  if (op === "insert") {
    const now = new Date().toISOString();
    found = [].concat(values).map((row) => ({
      id: crypto.randomUUID(), created_at: now, updated_at: now, recheck: false, resolved: false, topic: null, sites: [], visitor_limit: null, ...row,
    }));
    rowsOf(table).push(...found);
  } else {
    found = rowsOf(table).filter(matches);
    if (op === "update") found.forEach((row) => Object.assign(row, values));
    if (op === "delete") {
      tables[table] = rowsOf(table).filter((row) => !found.includes(row));
      // As in the real database, a context's pieces go with it
      if (table === "contexts") tables.documents = rowsOf("documents").filter((piece) => !found.some((row) => row.id === piece.context_id));
    }
  }
  if (order) {
    const [column, { ascending }] = order;
    found = [...found].sort((a, b) => String(a[column]).localeCompare(String(b[column])) * (ascending ? 1 : -1));
  }
  if (table === "contexts") {
    found = found.map((row) => ({ ...row, documents: [{ count: rowsOf("documents").filter((piece) => piece.context_id === row.id).length }] }));
  }
  return { data: single ? found[0] ?? null : found, error: null };
}

// A query builder like supabase-js: every call chains, and awaiting it answers
function from(table) {
  const request = { table, op: "select", values: null, filters: [], order: null, single: false };
  const chain = new Proxy({}, {
    get(_, name) {
      if (name === "then") return (done, failed) => Promise.resolve().then(() => run(request)).then(done, failed);
      return (...args) => {
        if (["insert", "update", "delete"].includes(name)) Object.assign(request, { op: name, values: args[0] });
        else if (name === "single" || name === "maybeSingle") request.single = true;
        else if (name === "order") request.order = args;
        else if (FILTERS[name]) request.filters.push([name, ...args]);
        else if (name !== "select" && !IGNORED.includes(name)) throw new Error(`The stand-in database doesn't have ${name}()`);
        return chain;
      };
    },
  });
  return chain;
}

const FUNCTIONS = {
  use_quota({ p_user_id: user_id, p_kind: kind, p_limit }) {
    const day = new Date().toISOString().slice(0, 10);
    let row = rowsOf("usage_counts").find((r) => r.user_id === user_id && r.kind === kind && r.day === day);
    if (!row) rowsOf("usage_counts").push(row = { user_id, kind, day, count: 0 });
    if (row.count >= p_limit) return false;
    row.count += 1;
    return true;
  },
  return_quota({ p_user_id, p_kind }) {
    const row = rowsOf("usage_counts").find((r) => r.user_id === p_user_id && r.kind === p_kind);
    if (row) row.count -= 1;
  },
  match_documents({ query_embedding, match_threshold, match_count, user_id }) {
    return rowsOf("documents")
      .filter((piece) => piece.metadata.by === user_id)
      .map(({ id, content, metadata, embedding }) => ({ id, content, metadata, similarity: similarity(query_embedding, embedding) }))
      .filter((piece) => piece.similarity > match_threshold)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, match_count);
  },
};

export const supabase = {
  from,
  rpc: async (name, args) => ({ data: FUNCTIONS[name](args) ?? null, error: null }),
};
