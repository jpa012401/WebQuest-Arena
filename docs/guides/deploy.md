# Host it online with Dokploy and a Cloudflare Tunnel

`docker-compose.yml` runs two containers: the game, and the tunnel that connects it to Cloudflare.
Cloudflare provides HTTPS. The game opens no port on the server.

## Set up

1. **Cloudflare:** in Zero Trust, create a Cloudflare Tunnel (`cloudflared`) for this game and copy its token.
   Give it its own tunnel: a shared one sends some visitors to a server that can't find `app`.
2. **Cloudflare:** add the public hostname `web-quest-arena.hayztack.cc` to that tunnel, with the service
   `http://app:3000`. Cloudflare adds the DNS record. Turn on "Always Use HTTPS" for the domain.
3. **Dokploy:** create a **Compose** service from this repository, with the compose path
   `./docker-compose.yml`. Add no domain in Dokploy: that would open a second way in, where
   visitors can make up their address and get around the PIN lock.
4. **Dokploy:** under Environment, set:

   ```
   HOST_PIN=<a long phrase, not six digits>
   PUBLIC_URL=https://web-quest-arena.hayztack.cc
   TUNNEL_TOKEN=<the token from step 1>
   ```

5. Deploy, then open `https://web-quest-arena.hayztack.cc/host` and enter the PIN.

## Look after it

- **Never deploy during a lesson.** A deploy restarts the server, which pauses every running game until the
  host resumes it. If auto-deploy is on, every push does this.
- **Never run more than one copy.** Live games belong to one process.
- **Back up the `webquest-data` volume.** It holds everything, including students' nicknames and scores.
  Stop the app first, or the copy may miss the latest changes.
- **The online game starts with the original questions.** To bring edited ones, export them from the
  laptop's question page and import them online.
- **Limit joining in Cloudflare.** The game doesn't limit guesses at room codes or repeated joins. Add a rate
  limiting rule for `/api/`, high enough for a whole class behind one school address.
- **Leave Rocket Loader off** for this hostname. It rewrites scripts, and the content policy blocks it.
