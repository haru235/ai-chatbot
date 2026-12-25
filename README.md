# ConvoCraft

ConvoCraft lets you build a support chatbot for a website and try it the way visitors would: in a chat bubble on a preview of the site. Built with Next.js, React, Firebase, Supabase and OpenAI.

## Features

- Google Sign-In with Firebase; the API routes only accept verified sign-ins
- Set up the bot: its name, greeting, who it is ("You are customer support for…") and what to do when it doesn't know
- Match your brand: a color, a logo or photo, and up to three starter questions, shown live in the preview
- A built-in sample (a coffee shop's support bot) to try in one click, without changing your own bot
- A short get-started checklist for new accounts
- A preview of a website with the chat in a floating bubble, full screen on phones
- A Stop button for long replies, a typing indicator, Copy on each reply, and scrolling that doesn't pull you down while you read
- Teach it with notes, web pages and files (PDF, Word .docx, text, Markdown), then see, edit, refresh or delete them under "Knowledge"
- Text recognition for scanned PDFs and photos of text (PNG, JPG, WebP)
- Retrieval-augmented answers: notes are split by structure, embedded with OpenAI and searched with pgvector in Supabase; each user's notes are private
- "Answer only from its knowledge", or let it answer general questions too
- "Why this answer?" under a reply shows what it found in its knowledge
- "Stats" shows how many questions it got, and which ones its knowledge didn't cover, with a shortcut to add an answer and a button to clear them
- Replies in the language the visitor writes in, or one you name in the bot's setup
- Chat history in Firestore, with Clear chat
- Delete your account and everything saved for it from the account menu
- A privacy page (`/privacy`) that says what is stored, where it goes and how to delete it; change its text if you run your own copy
- Daily limits per account, so a public demo can't run up the OpenAI bill
- Streaming responses, and a responsive UI built with Material UI

## Prerequisites

Before you begin, ensure you have met the following requirements:

- Node.js 24 and npm
- A Firebase and Supabase account and project
- An OpenAI API key

## Setup

1. Clone the repository:

   ```
   git clone https://github.com/haru235/ai-chatbot.git
   cd ai-chatbot
   ```

2. Install dependencies:

   ```
   npm install
   ```

3. Set up your Firebase project:

   - Create a new project in the [Firebase Console](https://console.firebase.google.com/)
   - Enable Google Sign-In in the Authentication section
   - Create a Firestore database
   - Add a composite index on the `messages` collection: `userId` ascending, then `timestamp` ascending (the chat history query needs it; the browser console links to it if it's missing)
  
4. Set up your Supabase project:

   - Create new project in the [Supabase Console](https://supabase.com/dashboard/projects)
   - Create documents table by running the following query in the SQL editor:
     ```
     CREATE TABLE IF NOT EXISTS documents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        content TEXT NOT NULL,
        embedding vector(1536),
        metadata JSONB
     );
     ```
   - Create a match_documents function by running the following query in the SQL editor:
     ```
     CREATE OR REPLACE FUNCTION match_documents(
        query_embedding vector(1536),
        match_threshold float,
        match_count int,
        user_id text DEFAULT NULL
     )
     RETURNS TABLE (
        id uuid,
        content text,
        similarity float,
        metadata jsonb
     )
     LANGUAGE plpgsql
     AS $$
     BEGIN
        RETURN QUERY
        SELECT
           documents.id, -- Document identifier
           documents.content, -- Document content
           1 - (documents.embedding <=> query_embedding) AS similarity, -- Calculate similarity score
           documents.metadata
        FROM documents
        WHERE 1 - (documents.embedding <=> query_embedding) > match_threshold -- Filter based on similarity threshold 
           AND (user_id IS NULL OR documents.metadata->>'by' = user_id)
        ORDER BY documents.embedding <=> query_embedding -- Order by similarity score
        LIMIT match_count; -- Limit the number of results
     END;
     $$;
     ```
   - Then run [`supabase/context-management.sql`](supabase/context-management.sql) the same way. It adds the `contexts` table that lets users see, edit and delete what they've added.
   - Then run [`supabase/usage-limits.sql`](supabase/usage-limits.sql). It keeps the daily usage counts behind the limits in [`app/limits.js`](app/limits.js); chat and adding context stop working until it exists.
   - Then run [`supabase/file-uploads.sql`](supabase/file-uploads.sql). It lets uploaded files be saved as knowledge.
   - Then run [`supabase/chat-stats.sql`](supabase/chat-stats.sql). It keeps the questions behind the Stats tab; deleting an account fails until it exists.
   - Only if you saved notes before December 19, 2026: run [`supabase/remove-note-names.sql`](supabase/remove-note-names.sql). It removes the owner's name that used to be saved with each typed note.

5. Set up your environment variables:
   Create a `.env.local` file in the root directory and add the following:

   ```
   NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_auth_domain
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_storage_bucket
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
   NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
   SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
   OPENAI_API_KEY=your_openai_api_key
   ```

   Optional: set `CRON_SECRET` to any random string. The daily keep-alive job (`vercel.json` calls `/api/keepalive`) then only answers Vercel's scheduler. The job runs one tiny query a day so the free Supabase project is never paused for inactivity.

6. Update Firestore security rules:
   Go to the Firebase Console, navigate to Firestore Database > Rules, and paste the rules from the `firestore.rules` file.

7. Run the development server:

   ```
   npm run dev
   ```

8. Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Tests

```
npm test
```

The tests use Node's built-in test runner and live in [`tests/`](tests). Stand-ins replace OpenAI, Supabase and sign-in, so they need no keys, cost nothing and never touch real data. GitHub runs lint, the tests and a build on every push ([`.github/workflows/checks.yml`](.github/workflows/checks.yml)).

## Usage

1. Sign in using your Google account
2. Under "Your bot", set its name, greeting, who it is and what it does when it doesn't know. To see an example first, switch the preview to "Sample: coffee shop"
3. Under "Knowledge", add notes, web pages or files it should answer from
4. Click the chat bubble in the preview and ask it questions. "Why this answer?" under a reply shows what it found
5. Look at "Stats" for questions it couldn't answer, and add notes that do
6. Start over with Clear chat in the chat window

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

This project is licensed under the MIT License - see the LICENSE file for details.
