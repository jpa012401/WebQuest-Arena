# The server decides everything

The first version sent every correct answer to the browser and trusted the times, costs and scores that came
back, so any student could read the answers or change their score. We moved all of it to the server: it
sends one question at a time without its answer, times it with its own clock, and works out XP, power-up
costs and badges. The browser sends only what the student entered.

## Considered options

- **Hide the answers in the browser** (encode them, or send them late). Rejected: the browser would still
  have to be trusted with time and score.

## Consequences

- Every answer needs a round trip. On classroom Wi-Fi that is short, and the page can't check an answer
  while offline.
- `visualmatch` still sends its answer, because the target styling has to be drawn. Accepted.
- Retry mode in the review checks answers in the browser. That is safe: those questions are finished, and
  retrying never changes the score.
