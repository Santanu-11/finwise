# Product

## Who it is for

Salaried people in India who pay almost everything by UPI and card, and can't say at the end of the month where the money went.

**This is an assumption.** Nobody outside the project has used FinWise yet. The table says what it is built on, and the last column has to be filled with what real people do.

| Need | What FinWise does | How we'll know it's true | Result |
|---|---|---|---|
| Typing in expenses is too much work | Bank CSV import, category from the note | More than half of new accounts add an expense on the first day | Not measured |
| “Where did it go?” | Money river, Ask | More than 80% of rated answers are helpful | Not measured |
| Staying within a limit | Budgets, forecast, weekly digest | People come back in a second week | Not measured |
| Not trusting an AI with money | Shows its figures, changes nothing without a button | People press “How I worked this out” or confirm a change | Not measured |

The admin page (`/admin`) shows accounts, how many started, how many came back and how many answers were helpful.

## Ask five people

Watch five people for 20 minutes each. Don't explain anything, and write down where they get stuck.

1. How do you keep track of your spending today? Show me the last time you did it.
2. *Give them the app.* Add what you spent yesterday.
3. Find out what you spent the most on last month.
4. Ask the app something you'd really like to know about your money.
5. What would stop you from using this next week?

Don't ask “Would you use this?”, because everybody says yes. What they did last month says more.

## From feedback to a better answer

1. Somebody presses **No** under an answer and may share the question.
2. It appears on the admin page with the model and the tools that were used.
3. Rewrite the question for the sample account in `evals/data.json`, with its right answer, and add it to `evals/cases.ts`. Never copy a user's own figures.
4. Run `npm run eval`. It should fail.
5. Fix the agent, and run it again. The comparison shows whether something else broke.
6. Mark the feedback as done.

## Next, if people ask for it

- Reading the PDF statements of banks
- Noticing expenses that are already saved when two statements overlap
- Sharing a budget with a partner
