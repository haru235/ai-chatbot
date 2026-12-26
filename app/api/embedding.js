import { openai } from "@/app/api/clients";

// The embedding model for both saving context and searching it. They must
// match: vectors from different models can't be compared. Changing this means
// every stored note has to be embedded again.
const EMBEDDING_MODEL = "text-embedding-3-small";

// How similar (0 to 1) a note must be to the question to count as a match.
// Kept low on purpose, to leave out only what's clearly unrelated. Clear
// questions score 0.35 and up with the right note, but short ones that don't
// name anything ("Where are you based?") or are in another language than the
// note score less. The model ignores notes that don't help, but can't use one
// it never gets.
export const MATCH_THRESHOLD = 0.2;

// The embedding vector for a piece of text.
export async function getEmbedding(text) {
  const response = await openai.embeddings.create({ model: EMBEDDING_MODEL, input: text });
  const embedding = response.data?.[0]?.embedding;
  if (!embedding) throw new Error("Invalid embedding response");
  return embedding;
}

// Embedding vectors for several pieces of text in one request, in order.
export async function getEmbeddings(texts) {
  const response = await openai.embeddings.create({ model: EMBEDDING_MODEL, input: texts });
  const embeddings = response.data?.sort((a, b) => a.index - b.index).map((item) => item.embedding);
  if (embeddings?.length !== texts.length) throw new Error("Invalid embedding response");
  return embeddings;
}
