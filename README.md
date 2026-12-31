# FinWise — AI-Powered Personal Finance Coach

> **Live Demo:** https://finwise-amber.vercel.app

FinWise is a full-stack web app for tracking expenses, setting monthly budgets and getting AI advice on your spending.

## Features

- **Accounts:** email and password or Google sign-in (NextAuth.js), email confirmation, password reset, and a one-click demo account
- **Expenses:** add, edit and delete expenses by category
- **CSV import:** preview before saving, with a reason for every row that is skipped
- **Income and budgets:** set a monthly income and category limits, and compare any month against them
- **Savings goals:** track what you've put aside and see how much each goal needs per month
- **Currencies:** record expenses in 23 currencies at the rate of the day, and choose the currency everything is shown in
- **Weekly digest:** an optional email every Monday about last week's spending, budgets and goals
- **Light and dark mode:** follows your device, or your own choice
- **Money river:** income splits into one moving stream per category, and what is left is yours to keep. Month and category charts below it
- **Ask your money:** an AI agent that answers questions such as “Why did I spend more last month?” from your own figures, shows which ones it used, and prepares changes for you to confirm
- **AI activity:** how fast, how reliable and how expensive the AI is, with a timeline of every request
- **Automatic categories:** a small model trained for this app picks the category from the note, for one expense or a whole bank CSV. No note leaves the server
- **AI insights (Gemini):** advice for a chosen month, based on spending, income, budgets, goals and the previous month
- **Your data stays yours:** download everything, or delete the account with everything in it
- **Feedback:** rate every answer, and send ideas and problems. The admin page collects them, with errors and usage
- **PDF export:** save the AI report as an A4 PDF

## Tech stack

| Category   | Technologies |
|------------|--------------|
| Frontend   | Next.js 16 (App Router), React 19, Tailwind CSS 4 |
| Backend    | Next.js API routes, NextAuth v4, Drizzle ORM, Zod 4 |
| Database   | PostgreSQL on [Neon](https://neon.com) |
| AI         | Google Gemini API (`@google/genai`) |
| Category model | Python, scikit-learn (training only). The app runs it in TypeScript |
| Design     | Tailwind CSS 4, Framer Motion, [Anek Latin](https://github.com/EkType/Anek) (included, OFL license) |
| Email      | Nodemailer (any SMTP service) |
| Exchange rates | [Frankfurter](https://frankfurter.dev) (free, no key needed) |
| Tests      | Vitest, Playwright |
| PDF export | html2canvas-pro, jsPDF |
| Deployment | Vercel |

## Run it locally

You need Node.js 22 or newer and a free [Neon](https://neon.com) account.

1. Install the packages:

   ```bash
   npm install
   ```

2. Create a project in Neon, click **Connect** and copy the connection string.

3. Create a `.env.local` file in the project folder:

   ```bash
   DATABASE_URL=your-neon-connection-string
   NEXTAUTH_URL=http://localhost:3000
   NEXTAUTH_SECRET=any-strong-random-string
   GEMINI_API_KEY=your-gemini-api-key
   GOOGLE_CLIENT_ID=your-google-client-id
   GOOGLE_CLIENT_SECRET=your-google-client-secret

   # Email. Without these, emails are saved in the .mail folder during development.
   SMTP_HOST=smtp.example.com
   SMTP_PORT=587
   SMTP_USER=your-smtp-user
   SMTP_PASS=your-smtp-password
   MAIL_FROM=FinWise <you@example.com>

   # Protects the weekly digest job. Any random string of 16 characters or more.
   CRON_SECRET=any-random-string

   # Optional, shown with their defaults
   GEMINI_MODEL=gemini-3.8-flash
   GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite
   AI_DAILY_LIMIT_PER_USER=10
   AI_DAILY_LIMIT_TOTAL=200
   ASK_DAILY_LIMIT_PER_USER=30
   ASK_DAILY_LIMIT_TOTAL=300
   ADMIN_EMAILS=you@example.com   # may see everyone's AI activity together
   ```

4. Create the tables:

   ```bash
   npm run db:migrate
   ```

5. Start the app and open http://localhost:3000:

   ```bash
   npm run dev
   ```

`npm run seed:demo` fills the demo account with six months of sample expenses. It does nothing if the account already has expenses.

## The AI agent

The Ask page is an agent written without a framework. It lives in `lib/agent`.

```mermaid
flowchart LR
  Q[Question] --> L[Loop, 6 steps at most]
  L <--> M[Gemini, or the backup model]
  L <--> T[10 tools]
  T --> D[(The user's own data)]
  T -. prepares a change .-> C[Card with a button]
  C -- the user presses it --> D
  L --> G[Amount check] --> A[Answer]
```

| File | What it does |
|------|--------------|
| `loop.ts` | Asks the model, runs the tools it wants at the same time, and repeats until it answers |
| `tools.ts` | Seven tools that look things up and three that prepare a change |
| `gemini.ts` | The only file that knows Gemini. Another provider needs the same two functions |
| `grounding.ts` | Finds amounts that no tool returned and nobody said |
| `prompt.ts` | The instructions |

Why it works this way:

- **The code calculates, the model explains.** Totals, differences and forecasts come from tools with unit tests. Models make mistakes when they add up.
- **The model can't choose whose data it reads.** The user's id comes from the session, and no tool has a parameter for it.
- **The model can't change anything.** It prepares a card. Only the user's button calls the route that saves, which runs the same checks as the forms.
- **Notes can hold hidden instructions**, for example in an imported CSV. The prompt says to ignore them, but the two rules above are what limits the damage. Answers never show links or images, so figures can't leak through an address.
- **Amounts are checked after every answer.** The model gets one chance to correct an amount that isn't in the data. If it fails, the user is told.
- **A change needs an amount that the user said**, or that follows from it, as in “raise it by 500”. Code checks this, because the prompt alone didn't stop the model from filling one in.
- **When the main model fails halfway, the backup starts over.** Gemini signs its tool calls, and each model has to get back its own signatures. Lookups are kept, so starting over is cheap.
- **No vector search.** Questions about money need exact totals, which a database query gives.

Conversations are never stored. They stay in the browser until the page is reloaded.

## AI activity

Every request to the AI is recorded in the `ai_runs` table and shown on the page `/ai`: each call to a model and each tool, when it started, how long it took, its tokens, its cost and what went wrong.

- **It records what happened, never what was said.** No question, no answer, no search word. Errors are saved as a status such as `503`, because a full message could quote the user. A test checks this.
- **It never slows an answer down or breaks one.** The trace is saved after the answer was sent. If that fails, only the log says so.
- **Everyone sees their own requests.** The addresses in `ADMIN_EMAILS` can also see everyone's together, without whose they are.
- **The cost is what the tokens cost at the normal price** (`lib/aiPrices.ts`), also while you are on the free tier.
- Traces are deleted after 90 days, by the same scheduled job that sends the weekly emails.

`lib/agent/loop.ts` reports to one function, `onSpan`, so another tool such as Langfuse or OpenTelemetry could listen instead.

## Evals

How good is the agent? `npm run eval` asks it 100 questions with known answers and scores them. Another 30 questions are kept apart and never used to improve it.

<!-- evals:start -->

| Version | Model | Passed | 95% range | New questions | Right tool | Right answer | Admits it can't know | No invented amounts | Median time | Tokens per answer | Cost of 1,000 answers | Date |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Agent be01 | gemini-3.5-flash-lite | **90%** (90/100) | 83%–94% | – | 99% (88/89) | 93% (74/80) | 100% (17/17) | 97% (97/100) | 2.9 s | 3,831 | $1.38 | 2026-12-28 |
| No tools, all data in the prompt | gemini-3.5-flash-lite | **48%** (38/80) | 37%–58% | – | – | 40% (27/68) | 94% (15/16) | 94% (15/16) | 1.5 s | 6,848 | $2.22 | 2026-12-28 |
| Second version | gemini-3.5-flash-lite | **96%** (96/100) | 90%–98% | 100% (30/30) | 100% (89/89) | 95% (76/80) | 100% (17/17) | 100% (100/100) | 2.7 s | 4,212 | $1.48 | 2026-12-30 |
| Third version | gemini-3.5-flash-lite | **100%** (100/100) | 96%–100% | 100% (30/30) | 100% (89/89) | 100% (80/80) | 100% (17/17) | 100% (100/100) | 8.3 s | 4,140 | $1.46 | 2026-12-30 |

<!-- evals:end -->

Each question is about the same made-up account on the same made-up day (`evals/data.json`), so versions can be compared. The answers were calculated by `evals/answer_key.py`, which uses none of the app's code, and a unit test checks that the tools give the same figures.

| Score | What it means |
|-------|---------------|
| Right tool | It looked in a place that can hold the answer |
| Right answer | Every expected figure and name is in the answer |
| Admits it can't know | It says so when the data can't answer the question, and names no amount from nowhere |
| No invented amounts | Every amount in the answer came from a tool or from the question |
| Passed | All of the above that apply, and it prepared exactly the changes that were asked for |

The questions cover totals, budgets, comparisons, trends, search, goals, forecasts, changes, follow-ups, Hindi and typing mistakes. Some can't be answered, and some expenses have notes that try to give the AI orders.

```bash
npm run eval                      # asks what isn't answered yet for this prompt and model
npm run eval quick                # only every fifth question
npm run eval new                  # the 30 questions that are kept apart
npm run eval no-tools             # the same model with all the data in the prompt, to see what the tools are worth
npm run eval model=gemini-3.8-flash rpm=300
npm run eval name=shorter-prompt  # gives this version a name in the report
npm run eval only=safety          # one group, or one id such as search/goa
npm run eval again                # asks again, also with quick or only=
npm run eval report with=no-tools # compares two versions without asking anything
```

- **The comparison without tools** leaves out questions about changes, forecasts and what is affordable. Without the app's code, a model can't know how those are done.
- **The new questions** show whether the agent got better or only learned the hundred. The report lists which of them failed, but not the answers.
- **After changing** the prompt, a tool or the model, run it again. A new version is noticed by itself. The report in `evals/REPORT.md` lists what is fixed, what is broken, and whether the difference could just be luck.
- **The free Gemini tier** allows few requests a day, so the default model is `gemini-3.5-flash-lite`, at 10 requests a minute. When the quota is used up, the next run goes on where this one stopped. With a paid key, raise `rpm`.
- **Limits:** the checks look for figures and words, they don't judge style. So read the failed answers before trusting a score. 100 questions also can't show small differences, which is why the table has a range.

### What the first run found

Reading the answers of the first version, also the ones that passed, showed more than the score did.

| Problem | Example | Fix |
|---------|---------|-----|
| Made up an amount | “Add yesterday's dinner” became ₹1,500 | Code refuses a change whose amount nobody said |
| Took the largest for the latest | The last Uber ride was the most expensive one | The tool always returns both, by name |
| Made up categories | “Food & Dining”, which never counts towards the Food budget | The tool only accepts categories that exist, and lists them |
| Copied an amount wrongly | ₹2,001 instead of ₹2,012 | The model has to correct amounts that no tool returned |
| Claimed an income for an empty month | ₹85,000 for March 2024 | The tool says that nothing is known about that month |
| Repeated its instructions | “You don't know about bank balances” | Rewrote that instruction |

The second run passed all 30 new questions. Its four real failures led to these changes:

| Problem | Fix |
|---------|-----|
| Two answers were only “_” and “Preferences:” | The model is asked again when a reply is cut off |
| “The biggest purchase that wasn't rent” ran out of steps | The search can leave out a category |
| It invented an option for that, which was silently ignored | Unknown options are refused, so the model knows |
| “Dentist” didn't find the note “Dental treatment” | A search without results suggests similar notes |

In the first run, one failure was a mistake in the test, and three questions had let a poor answer pass. After correcting them, the first version went from 92 to 90. Its answers were saved, so it didn't have to be asked again.

The third version (after tracing was added) first scored 99. The one failure was a mistake in the test: “You will have ₹791 left” is right after a ₹10,000 watch, but the check only knew the ₹10,791 from before it. With that corrected, the score is 100. That doesn't mean it never fails: the range still starts at 96%, and I used the failures of these 100 questions to improve the agent. The 30 new questions are the fairer test.

Its median time is higher because Gemini was slower that day. On the 66 questions where both versions looked up exactly the same things, it also went from 2.4 to 7.3 seconds.

## The category model

Bank notes look like `UPI/DR/123456789012/SRI BALAJI MEDICALS/HDFC/sribalaji@ybl/Payment`. A small model trained for this app turns them into a category. It fills in the category on the Add Expense form, and for rows without one in a CSV.

**How it works.** The bank's wrapping (UPI, numbers, payment addresses) is removed, so only the name is left. Its words and pieces of 3 to 5 letters are the input of a logistic regression with 11 categories. Pieces of words are why it handles names it has never seen, such as anything with "medic" in it. The finished model is a 240 KB file that `lib/categorizer` reads, so the app needs no Python and no extra service. A test checks that Python and TypeScript give the same answers.

- **What you chose before wins.** The same name gets the category you gave it last time.
- **It stays quiet when it isn't sure.** The limit was chosen so that about 9 of 10 suggestions are right.
- **You decide.** On the form, a category you picked is never changed.

**What it learned from.** 48,682 real names of shops, clinics, schools and other places in India from OpenStreetMap, put into the formats that banks use, plus a short list of known brands and everyday words. A tenth of the names was set aside for choosing the settings, and another tenth only for the test below.

| Right category | Small model | Keyword rules |
|---|---|---|
| 6,085 shop names it has never seen | **83%** | 45% |
| 757 public narrations | **90%** | 88% |

When the model makes a suggestion (85% of the shop names, 93% of the narrations), it is right 90% and 93% of the time. It is best at Health (92%) and weakest at Entertainment (57%) and Travel (64%).

**Compared with Gemini**, on 200 of each (the same notes for both):

<!-- compare:start -->

| | Unseen shop names | Public narrations | Time per note | Cost of 1,000 notes | Who sees the note |
|---|---|---|---|---|---|
| Small model | 84% | 89% | 0.04 ms | $0 | Nobody |
| gemini-3.5-flash-lite | 81% | 98% | 172 ms, 25 at a time | $0.017 | Google, every note |
| Small model, Gemini only when it isn't sure | 82% | 93% | 19 ms on average | $0.002 | Google, 11% of the notes |

<!-- compare:end -->

What the first run showed (30 December 2026):

- **On shop names, it's a tie.** The gap between 84% and 81% can be chance (exact McNemar test, p = 0.34). The small model also has a home advantage, because it learned from labels of the same source.
- **On the public narrations, Gemini is clearly better** (p < 0.001). 12 of the small model's 22 mistakes have the same cause: a person's name in front of a brand, such as `ANITA BOSE-Udemy`, is taken for a payment to a person.
- **Asking Gemini only when the model isn't sure** closes less than half of that gap, because in those 12 cases the model is sure and wrong.
- **Why the app uses the small model anyway:** notes stay on the server, answers are instant, and there is no quota or outage to wait for. Gemini was overloaded three times during this run. Cost hardly matters, at under 2 cents for 1,000 notes.

**What these numbers don't show.**

- There is no public set of real, labelled Indian bank transactions, so accuracy on real statements isn't proven. The shop names are real, but the narrations around them are made up.
- I looked at examples from the public narrations before writing the brand list, so that result is flattering. The unseen shop names are the fairer test.
- The labels come from OpenStreetMap, and some names don't say what a place is. "Hotel" can be a restaurant or a place to sleep.
- Random letters can get a suggestion, because the model has only ever seen real names.

**Train it again** with Python 3.11 or newer:

```bash
node ml/get-data.mjs
pip install -r ml/requirements.txt
python ml/train.py
npm run ml:compare   # asks Gemini, about 16 requests
```

**Data:** shop names © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License. The 970 public narrations are from [Karthik-Eswar/indian-transaction-categorization-synthetic](https://huggingface.co/datasets/Karthik-Eswar/indian-transaction-categorization-synthetic) (MIT license).

## Reliability and speed

**Many things at once.** Neon over HTTPS has no transactions, so each change is one statement that checks its own conditions.

| Problem | Solution |
|---|---|
| A double click, or a second try after a lost connection | The browser sends the same request id again, and the server saves it once |
| The same expense, goal or budget is open in two tabs | Each has a version. Saving an old one is refused with an explanation, so nothing is overwritten |
| Two payments into a goal at the same moment | The later one starts again from the new amount, so both count |

**Speed.** `npm run load` starts the app with a throwaway database and sends requests for 20 people at the same time, each with 5,000 expenses. It showed that every page loaded all expenses. Now the database adds up the totals, and the list loads 25 rows.

| Loading the expenses | Before | After |
|---|---|---|
| Median | 636 ms | 79 ms for the list, 150 ms for the totals |
| Size | 634 KB | 7 KB and 12 KB |

Measured on 31 December 2026 on one machine, with the test itself on it. The real times depend on the server and on the distance to the database.

**Errors** are counted on the admin page (`/admin`, for the addresses in `ADMIN_EMAILS`), without anything a user typed. `/api/health` tells a monitor whether the app and its database work.

More about the product and its open questions is in [docs/PRODUCT.md](docs/PRODUCT.md), and about releases and repairs in [docs/MAINTENANCE.md](docs/MAINTENANCE.md).

## Design

- **Colors** are roles in `styles/globals.css`, each with a light and a dark value. Use names such as `bg-surface` and `text-muted`, never a fixed color. Spending categories have their own colors in `lib/categoryColor.ts`.
- **Shared looks** for buttons, inputs and panels are in `app/components/styles.ts`.
- **Motion** has two speeds in `lib/motion.ts`: `snappy` for reactions to a click, `fluid` for amounts and shapes that change. It is switched off for people who asked their device for less motion.

## Database

- The tables are described in `db/schema.ts`. After changing them, run `npm run db:generate` to write the change to `db/migrations`, then `npm run db:migrate` to apply it.
- Neon is reached over HTTPS (port 443), so it also works on networks that block database ports. Any other PostgreSQL address in `DATABASE_URL` uses a normal connection, for example `postgres://postgres:password@localhost:5432/finwise`.
- Queries over HTTPS have no transactions. Changes that belong together have to be a single statement.

## Email

Confirmation links, password resets and the weekly digest need an SMTP service.

- **During development** you don't need one. Each email is saved as a web page in the `.mail` folder, and its link is printed in the terminal.
- **With Gmail**, use `smtp.gmail.com`, port `587`, your address as `SMTP_USER`, and an [app password](https://support.google.com/accounts/answer/185833) as `SMTP_PASS`.
- **In production without SMTP**, new accounts work without confirmation, and password reset and the digest are switched off. Set it up before real users join.

The weekly digest is started by Vercel (`vercel.json`) on Monday at about 9:00 in India. It runs again on Tuesday and Wednesday, but only for digests that failed or didn't fit. On another host, call `GET /api/cron/weekly-digest` with the header `Authorization: Bearer <CRON_SECRET>`.

## Tests

```bash
npm test            # quick checks of the calculations and the CSV reader

npx playwright install chromium   # only once
npm run test:e2e    # uses the real app in a browser
```

GitHub runs all of them on every push and pull request, together with the type check and a search for known security holes in the packages.

The browser tests never touch your own database, Gemini key or email. They start a temporary PostgreSQL that is removed afterwards.

## CSV format

The first line must hold the column names. Only `amount` is required. Rows without a `currency` use your home currency, and rows without a `category` get one from the note if it is clear enough. A column called `narration`, `description` or `particulars` counts as the note.

```csv
category,amount,note,date,currency
Rent,"15,000",December rent,01/12/2026,
Food,₹250.50,Lunch,2026-12-03,
Travel,18.40,Airport taxi,2026-12-05,USD
```

Dates can be `YYYY-MM-DD`, `DD/MM/YYYY`, `MM/DD/YYYY` or `5 Nov 2026`. When a file could be read as either day first or month first, the preview lets you choose.

## Security and privacy

- **New accounts confirm their email** before the first sign-in. Accounts created while no email service was set up can confirm later in Settings.
- **Google sign-in and unconfirmed passwords:** Google proves who owns an email address. When someone signs in with Google to an account whose email was never confirmed, its password is removed and its other sessions are signed out. Confirmed accounts keep both ways to sign in.
- **Email links** work once. Confirmation links last 24 hours and password links 1 hour. Only a hash of each link is stored. A new password signs out every other session.
- **Changing the home currency** doesn't rewrite any amounts. They are converted when shown, so switching back restores them exactly.
- **Other websites** can't show the app in a frame or send changes to it, and pages can't send data anywhere else. The headers are in `next.config.js`. Inline scripts are still allowed, because Next.js needs them on static pages.
- **Feedback** on an answer only includes the question and the answer if the user ticks the box.
- **Leaving:** deleting an account asks for the password and removes everything at once.
- **Limits** are stored in the database, so they work across serverless instances. They are set in `lib/rateLimit.ts`.

  | Action | Limit |
  |---|---|
  | AI analyses | 10 a day per user, 200 a day in total |
  | Questions on the Ask page | 30 a day per user (per visitor in the demo), 300 a day in total |
  | Logins | 10 per 15 minutes for one email and IP address, 100 for one IP address |
  | Sign-ups | 10 an hour per IP address |
  | Demo logins | 30 an hour per IP address |
  | Emails with a link | 5 an hour per email address, 20 per IP address |

- **Gemini receives** category totals, budgets, income, the ten largest expenses (date, category and amount) and savings goals with their names. Notes, people's names, emails and ids are never sent. Expenses are read from the database, not from the browser.
- Limits by IP address rely on the `x-forwarded-for` header, which Vercel sets. Behind another host, make sure its proxy sets that header.

## Deploy to Vercel

1. Push the code to GitHub and import the repository at https://vercel.com.
2. Add the environment variables above, with `NEXTAUTH_URL` set to your live address. Each release to production updates the tables by itself.
3. In Google Cloud Console → OAuth Client ID, add:
   - Authorized JavaScript origins: `https://finwise-amber.vercel.app` and `http://localhost:3000`
   - Authorized redirect URIs: `https://finwise-amber.vercel.app/api/auth/callback/google` and `http://localhost:3000/api/auth/callback/google`

## Author

Santanu Singh — https://github.com/Santanu-11
