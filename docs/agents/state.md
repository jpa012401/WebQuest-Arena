# Current state

Read this at the start of feature work. It changes often: update it in the change that merges the
work. Keep it under 40 lines; older entries move to `docs/HISTORY.md`.

- **Done on the branch `rebuild-react-vite`, not merged yet:** the full rebuild. Join, lobby, play with
  nine question types, review, host dashboard, question admin and analytics.
- **In progress:** nothing.
- **Next:** a trial in a real lesson, then whatever that shows.
- **Known gaps:**
  - No TLA+ models exist. The session, player and question states were tested, not modelled.
  - There are no database migrations. A changed column needs a decision about existing files.
  - No CI. The checks run only when someone runs them.
  - Old browsers are supported by build target and by care, not by a test.
- **Never exercised for real** (do not claim these work):
  - A real classroom, real phones, or a class on real Wi-Fi. The load test (40 players) ran on one laptop.
  - Safari 15 and Chrome 90. The E2E tests use current Chromium and WebKit.
  - Hosting online: a real Dokploy server, a real Cloudflare Tunnel, or a class playing through it.
  - A Windows or Linux laptop as host.
  - A real screen reader. The announcements are tested as text only.
