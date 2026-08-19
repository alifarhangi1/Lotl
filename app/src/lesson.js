// Ten baked-in static questions (SPEC-v0.2.md §5).
// Served via shuffle-bag: random order, no repeats until all ten appear.

export const LESSONS = [
  {
    hook: "Claude slipped a debounce into your search bar",
    meta: "my-project · just now",
    question: "Why does it wait 300ms before searching?",
    options: [
      "Smoother animation",
      "Avoids an API call on every keystroke",
      "Gives the database time to update",
    ],
    correctIndex: 1,
    revealCorrect:
      "Exactly right. Without it, typing fires a request per keystroke — " +
      "seven searches for one word. Waiting until you pause means only the " +
      "search you meant hits the server.",
    revealWrong:
      "Close — the real culprit is chattier than that. Without the debounce, " +
      "every keystroke fires its own API request. The wait collapses them " +
      "into one.",
  },
  {
    hook: "Claude moved your API key into a .env file",
    meta: "my-project · just now",
    question: "Why not just leave the key in the code?",
    options: [
      "Code with keys in it runs slower",
      "Anyone who sees the code sees the key",
      "The key expires unless it's in .env",
    ],
    correctIndex: 1,
    revealCorrect:
      "Right. Push that file to GitHub and your key is public — bots scrape " +
      "repos for exactly this. The .env stays on your machine; the code just " +
      "reads from it.",
    revealWrong:
      "Not quite — it's about exposure. Code gets shared, pushed, and " +
      "screenshotted. A key inside it travels everywhere the code goes. The " +
      ".env file stays home.",
  },
  {
    hook: "Claude put an 'await' in front of your fetch",
    meta: "my-project · just now",
    question: "What is 'await' actually doing there?",
    options: [
      "Making the request faster",
      "Pausing that function until the data arrives",
      "Retrying the request if it fails",
    ],
    correctIndex: 1,
    revealCorrect:
      "Yep. The fetch takes time — without await, your code barrels ahead " +
      "and tries to use data that hasn't arrived yet. Await says: hold this " +
      "function here until the response lands.",
    revealWrong:
      "Not this time — await doesn't speed anything up or retry. It pauses " +
      "the function at that line until the data actually arrives, so the " +
      "next line isn't working with nothing.",
  },
  {
    hook: "Claude wrapped your API call in a try/catch",
    meta: "my-project · just now",
    question: "What happens without it if the request fails?",
    options: [
      "The error crashes that part of your app",
      "The request silently retries",
      "Nothing — failures are ignored by default",
    ],
    correctIndex: 0,
    revealCorrect:
      "Exactly. An unhandled failure throws an error that can take the " +
      "whole flow down. The catch block is a safety net: the failure lands " +
      "somewhere you control, and you decide what the user sees.",
    revealWrong:
      "The opposite, actually — nothing retries or gets quietly ignored. An " +
      "unhandled failure throws, and that can crash the flow. Try/catch " +
      "gives the failure a safe place to land.",
  },
  {
    hook: "Claude started caching your API results",
    meta: "my-project · just now",
    question: "Why store a copy instead of fetching fresh every time?",
    options: [
      "Fetching twice corrupts the data",
      "The same answer twice shouldn't cost two trips",
      "APIs block repeat requests",
    ],
    correctIndex: 1,
    revealCorrect:
      "Right. If the answer hasn't changed, refetching it burns time and " +
      "API quota for nothing. The cache serves the copy instantly — the " +
      "trade is you now decide when a copy is too old to trust.",
    revealWrong:
      "Not quite — refetching is safe, just wasteful. Same question, same " +
      "answer: the second trip buys you nothing. The cache serves the " +
      "stored copy instantly instead.",
  },
  {
    hook: "Claude rewrote how your query handles user input",
    meta: "my-project · just now",
    question: "Why not build the query by gluing the user's text into it?",
    options: [
      "Glued strings run slower at scale",
      "User text can smuggle in its own commands",
      "Databases reject long strings",
    ],
    correctIndex: 1,
    revealCorrect:
      "Exactly — that's SQL injection. If the input IS part of the command, " +
      "a user can type commands. Parameterized queries keep input as pure " +
      "data: it can never be executed, only compared.",
    revealWrong:
      "It's sneakier than performance — it's safety. Glue user text into a " +
      "query and the user can type SQL of their own. Parameters keep input " +
      "as data, never as command.",
  },
  {
    hook: "Claude added a loading state to your page",
    meta: "my-project · just now",
    question: "What's the real job of that spinner?",
    options: [
      "Covering up slow code",
      "Telling the user the app heard them",
      "Keeping the request alive",
    ],
    correctIndex: 1,
    revealCorrect:
      "Right. A silent wait feels broken — users click again, or leave. The " +
      "spinner is communication: request received, working on it. Perceived " +
      "speed is part of the product.",
    revealWrong:
      "Not mechanical — psychological. The spinner doesn't affect the " +
      "request at all. It tells the human the app heard them, which is the " +
      "difference between 'loading' and 'broken'.",
  },
  {
    hook: "Claude made three commits instead of one",
    meta: "my-project · just now",
    question: "Why split the work into separate commits?",
    options: [
      "Git limits how big a commit can be",
      "Each change can be understood or undone on its own",
      "More commits look more productive",
    ],
    correctIndex: 1,
    revealCorrect:
      "Exactly. A commit is a checkpoint. Three small ones mean you can " +
      "read each change alone — and roll back the broken one without losing " +
      "the other two. One giant commit is all-or-nothing.",
    revealWrong:
      "No limits, no optics — it's about checkpoints. Small commits can be " +
      "read alone and undone alone. One giant commit means one bug drags " +
      "everything else down with the rollback.",
  },
  {
    hook: "Claude used setState instead of just changing the variable",
    meta: "my-project · just now",
    question: "Why not assign the new value directly?",
    options: [
      "Direct assignment is slower",
      "React only re-renders when told through setState",
      "Variables are read-only in React",
    ],
    correctIndex: 1,
    revealCorrect:
      "Right. React doesn't watch your variables — it redraws when setState " +
      "tells it something changed. Assign directly and the data changes but " +
      "the screen never hears about it.",
    revealWrong:
      "Not speed, not read-only — it's signaling. React redraws only when " +
      "setState fires. Change a plain variable and the value updates " +
      "silently while the screen shows the old one forever.",
  },
  {
    hook: "Claude added a retry-with-backoff to your API calls",
    meta: "my-project · just now",
    question: "The API returned a 429 — what is it telling you?",
    options: [
      "The server crashed",
      "You're asking too fast — slow down",
      "Your API key expired",
    ],
    correctIndex: 1,
    revealCorrect:
      "Exactly. 429 is 'too many requests' — a speed limit, not a failure. " +
      "Backoff waits a moment and retries, waiting longer each time, so you " +
      "slide back under the limit instead of hammering it.",
    revealWrong:
      "The server's fine and so is your key — 429 is a speed limit. You " +
      "asked too often, too fast. Backoff retries with growing pauses until " +
      "you're back under the limit.",
  },
];

let bag = [];

export function nextLesson() {
  if (bag.length === 0) {
    bag = LESSONS.map((_, i) => i);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  return LESSONS[bag.pop()];
}
