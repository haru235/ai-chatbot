// Stand-ins for the OpenAI and Supabase clients (app/api/clients.js). Tests
// set what they answer, and read `log` to see what the app asked for.

// Every Supabase request: { table, op, values, filters } or { rpc, args }
export const log = [];

export const openai = { chat: { completions: {} }, embeddings: {} };

export const supabase = {
  rpc: (fn, args) => answer({ rpc: fn, args }),
  from: (table) => query(table),
};

function answer(request) {
  log.push(request);
  return Promise.resolve(supabase.handle(request) ?? { data: null, error: null });
}

// A query builder like supabase-js: every call chains, and awaiting it answers.
// Filters are kept as [name, ...args], like ["eq", "user_id", "u1"].
function query(table) {
  const request = { table, op: "select", values: undefined, filters: [] };
  const chain = new Proxy({}, {
    get(_, name) {
      if (name === "then") return (ok, fail) => answer(request).then(ok, fail);
      return (...args) => {
        if (["insert", "update", "delete", "upsert"].includes(name)) {
          request.op = name;
          request.values = args[0];
        } else if (name !== "select") {
          request.filters.push([name, ...args]);
        }
        return chain;
      };
    },
  });
  return chain;
}

// What a streamed chat completion gives, word by word
export async function* streamOf(text) {
  for (const word of text.split(/(?<= )/)) yield { choices: [{ delta: { content: word } }] };
}

// Answers like the real services would on a good day
export function resetFakes() {
  log.length = 0;
  supabase.handle = () => ({ data: null, error: null });
  openai.embeddings.create = async ({ input }) => ({
    data: [].concat(input).map((_, index) => ({ index, embedding: [index] })),
  });
  openai.chat.completions.create = async (request) =>
    request.stream ? streamOf("OK") : { choices: [{ message: { content: "ANSWERED" } }] };
}
resetFakes();
