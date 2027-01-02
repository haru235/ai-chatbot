# ConvoCraft

ConvoCraft lets you build a support chatbot for a website and try it the way visitors would: in a chat bubble on a preview of the site. Built with Next.js, React, Firebase, Supabase and OpenAI.

## Features

- Google Sign-In with Firebase; the API routes only accept verified sign-ins
- Set up the bot: its name, greeting, who it is ("You are customer support for…") and what to do when it doesn't know
- Match your brand: a color, a logo or photo, a light, dark or automatic chat window, the corner the bubble is in, a message beside it and up to three starter questions, shown live in the preview
- A built-in sample (a coffee shop's support bot) to try in one click, without changing your own bot
- A short get-started checklist for new accounts
- A preview of a website with the chat in a floating bubble, full screen on phones
- A Stop button for long replies, a typing indicator, Copy on each reply, and scrolling that doesn't pull you down while you read
- Teach it with notes, web pages and files (PDF, Word .docx, text, Markdown), then see, edit, refresh or delete them under "Knowledge"
- Web pages are checked for changes once a day. If one can't be read, or comes back with much less text, the bot keeps the copy it has and "Knowledge" says so
- Text recognition for scanned PDFs and photos of text (PNG, JPG, WebP)
- Retrieval-augmented answers: notes are split by structure, embedded with OpenAI and searched with pgvector in Supabase; each user's notes are private
- "Answer only from its knowledge", or let it answer general questions too
- "Why this answer?" under a reply shows what it found in its knowledge
- "Stats" shows how many questions it got, and which ones its knowledge didn't cover, with a shortcut to add an answer and a button to clear them. When the knowledge changes, those questions are checked again the next time Stats is opened, and the ones it covers now leave the list. Questions that one answer would settle are grouped
- "Find gaps" under Knowledge thinks up questions visitors are likely to ask, from the bot's setup and the names of its web pages and files, and shows which ones its knowledge doesn't cover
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
   - Create a Firestore database. Its rules ([`firestore.rules`](firestore.rules)) and indexes ([`firestore.indexes.json`](firestore.indexes.json)) are published for you; see [Automatic deploys](#automatic-deploys).

4. Set up your Supabase project:

   - Create a new project in the [Supabase Console](https://supabase.com/dashboard/projects)
   - The database tables and functions are in [`supabase/migrations`](supabase/migrations) and are applied for you; see [Automatic deploys](#automatic-deploys). To apply them by hand instead, run `npx supabase link`, then `npx supabase db push`.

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

   Optional: set `CRON_SECRET` to any random string. The two daily jobs in `vercel.json` then only answer Vercel's scheduler. `/api/checkPages` checks saved web pages for changes. `/api/keepalive` runs one tiny query a day so the free Supabase project is never paused for inactivity.

6. Run the development server:

   ```
   npm run dev
   ```

7. Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Tests

```
npm test
```

The tests use Node's built-in test runner and live in [`tests/`](tests). Stand-ins replace OpenAI, Supabase and sign-in, so they need no keys, cost nothing and never touch real data.

```bash
npm run test:browser
```

This opens the real pages in a real browser and uses them as an owner, a website visitor and someone on a phone would ([`tests/browser/`](tests/browser)). It builds the app with stand-ins for everything outside it, and uses the Edge (Windows) or Chrome you already have.

GitHub runs lint, both kinds of tests and a build on every push ([`.github/workflows/checks.yml`](.github/workflows/checks.yml)). It also applies the database migrations to an empty Postgres and checks the result ([`supabase/tests/smoke.sql`](supabase/tests/smoke.sql)).

## Adding a bot to a website

"Add to your website" at the top (above the preview on phones) turns an owner's bot on for their own site and gives them one line to paste:

```html
<script src="https://<this site>/embed.js" data-bot="<code>" async></script>
```

[`public/embed.js`](public/embed.js) adds a frame in the page's corner showing [`/embed/<code>`](app/embed/[id]/page.js), the bot's chat bubble. Visitors don't sign in: their messages go to [`/api/embed/<code>/chat`](app/api/embed/[id]/chat/route.js), count toward the owner's daily messages (and toward a per-visitor share, if the owner set one) and show in the owner's Stats. Once those run out, the bubble stays hidden on pages opened later that day. It also hides while OpenAI refuses requests because the budget is used up ([`app/api/outage.js`](app/api/outage.js)): the app remembers that in the `outages` table, tells owners on the dashboard, and tries again every 10 minutes or so while someone visits. The bot's settings live in the `published_bots` table, with a copy of the setup that's updated when the owner saves it. If the owner lists their sites, [`proxy.js`](proxy.js) gives the embed page a `frame-ancestors` rule so browsers won't show it anywhere else.

## Automatic deploys

Vercel deploys the app. When a push to `main` passes the checks, GitHub also:

- applies any new database migrations in [`supabase/migrations`](supabase/migrations) to Supabase, and
- publishes [`firestore.rules`](firestore.rules) and [`firestore.indexes.json`](firestore.indexes.json) to Firebase.

To change the database, add a new file to `supabase/migrations` named `<YYYYMMDDHHMMSS>_<what_it_does>.sql`, and write it so it's safe to run twice. Don't edit a migration that has already been applied: add a new one.

Each part runs only once its secrets are set in GitHub (Settings > Secrets and variables > Actions):

| Secret | Where to get it |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN` | Supabase > Account > Access tokens |
| `SUPABASE_PROJECT_ID` | Supabase > Project settings > General > Project ID |
| `SUPABASE_DB_PASSWORD` | The database password set when the project was made (Project settings > Database can reset it) |
| `FIREBASE_SERVICE_ACCOUNT` | The JSON key of a Google Cloud service account with the Firebase Rules Admin, Cloud Datastore Index Admin and Service Usage Consumer roles |

Vercel and GitHub run side by side, so a new app version can go live a minute before its migration does. Write migrations that add things, and remove old ones in a later change.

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
