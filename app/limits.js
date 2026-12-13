// Limits that keep one account from running up the OpenAI bill or the free
// database quotas. Shared by the page (to explain them) and the API routes
// (which enforce them). Daily counts reset at midnight UTC.
export const LIMITS = {
  messagesPerDay: 50, // chat messages a user can send per day
  additionsPerDay: 20, // notes or websites added, edited or refreshed per day
  messageChars: 4000, // longest chat message
  noteChars: 20000, // longest note
  piecesPerContext: 200, // most searchable pieces one note or website can make
};
