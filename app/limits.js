// Limits that keep one account from running up the OpenAI bill or the free
// database quotas. Shared by the page (to explain them) and the API routes
// (which enforce them). Daily counts reset at midnight UTC.
export const LIMITS = {
  messagesPerDay: 50, // chat messages a user can send per day
  additionsPerDay: 20, // notes, web pages or files added, edited or refreshed per day
  auditsPerDay: 3, // times a user can look for gaps in their bot's knowledge per day
  auditChecksPerDay: 30, // times those questions are checked again per day, after the knowledge changed
  messageChars: 4000, // longest chat message
  noteChars: 20000, // longest note
  fileBytes: 4 * 1024 * 1024, // largest uploaded file (Vercel refuses request bodies over 4.5 MB)
  fileChars: 60000, // most text taken from one file (about 25 pages), so it fits in piecesPerContext
  scanPages: 20, // pages of a scanned PDF whose text is read from the pictures
  replyChars: 20000, // longest saved reply (the Firestore rules allow 20,000)
  piecesPerContext: 200, // most searchable pieces one note, web page or file can make
  botNameChars: 40, // bot settings: name
  botGreetingChars: 300, // first message visitors see
  botIdentityChars: 1000, // "who is your bot?"
  botFallbackChars: 500, // "when the notes don't have the answer"
  botStarters: 3, // starter questions under the greeting
  botStarterChars: 80, // longest starter question
  botTeaserChars: 80, // the message beside the bubble
  botLogoChars: 100000, // the shrunken logo as a data URL (the Firestore rules allow the same)
};
