# Oldify

The real sign-up for Oldify: name, phone number and email, a sign-in link sent by email (free on Firebase's Spark plan), then permissions (notifications and location are real browser prompts).

## Setup

1. Create a Firebase project. In Authentication > Sign-in method, turn on Email/Password with "Email link (passwordless sign-in)".
2. Paste your web app's `firebaseConfig` into `src/firebase-config.js`.
3. In Authentication > Settings > Authorized domains, add the domain the app is served from (for example `yourname.github.io`).

## Run

    npm install
    npm run dev

## Texting codes

Texting a code needs Firebase's Blaze plan (first 10 texts a day are free). Turn on Phone sign-in, then set `TEXT_CODES = true` in `src/main.js`.
