// The embedding model for both saving context and searching it. They must
// match: vectors from different models can't be compared. Changing this means
// every stored note has to be embedded again.
export const EMBEDDING_MODEL = "text-embedding-3-small";

// How similar (0 to 1) a note must be to the question to count as a match.
// text-embedding-3-small scores unrelated text around 0.1 to 0.25 and related
// text from about 0.35 up, so this keeps loosely related notes out.
export const MATCH_THRESHOLD = 0.35;
