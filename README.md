# call-analyser

Transcribes recorded support calls and scores them out of 100, with strengths, weaknesses and coaching points.

## Setup

Needs Node 24, ffmpeg and a Postgres database.

1. `npm install`
2. Copy `.env.example` to `.env` and fill it in. Never commit `.env`.
3. `npm run db:migrate`
4. `npm run build`, then `npm start`
5. Open http://127.0.0.1:3000/setup to create the first admin

Commands are listed under `scripts` in `package.json`.
