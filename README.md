# Roblox Game Whitelist

Owner-only web dashboard + server-to-server Roblox whitelist check.

## 1. Requirements
- Node.js 20+
- Hosting that supports a persistent disk (SQLite database file) and HTTPS.
- Roblox experience with HTTP Requests enabled.

## 2. Configure secrets
Copy `.env.example` to `.env`. Create two different random secrets (32+ characters).
Generate the password hash:

```bash
node -e "require('bcryptjs').hash('GANTI_DENGAN_PASSWORD_KUAT',12).then(console.log)"
```

Paste the result into `ADMIN_PASSWORD_HASH`. Set:
- `ADMIN_USERNAME`: your owner username
- `SESSION_SECRET`: random secret for login sessions
- `ROBLOX_API_KEY`: another random secret; keep it private

Do not commit `.env` to GitHub.

## 3. Run
```bash
npm install
npm start
```
Open `http://localhost:3000`. For Railway hosting, attach a Volume mounted at `/data` and set `DB_PATH=/data/data.sqlite` so the SQLite whitelist survives redeployments. Configure HTTPS.
This starter uses the default in-memory session store, so owner login sessions reset when the service restarts. For a larger production deployment, replace it with a persistent session store.

## 4. Roblox setup
1. Publish your Roblox experience.
2. In Studio, open Game Settings > Security.
3. Enable **Allow HTTP Requests**.
4. Put `roblox/WhitelistServer.server.lua` in `ServerScriptService`.
5. Replace `API_URL` with your hosted HTTPS URL ending in `/api/roblox/check`.
6. Replace `API_KEY` with the same `ROBLOX_API_KEY` value from hosting.
7. Start your main system only after the whitelist returns `true`.

The code checks `game.GameId` (Universe ID), not `game.PlaceId`.
To allow a game, add its **Universe ID** in the dashboard. A Roblox experience can contain multiple places under one Universe ID.

## Security notes
- Never put the API key in a LocalScript, ReplicatedStorage, or client-visible UI.
- Keep the whitelist check and system startup on the server.
- This is a starter implementation. Before production, use a persistent session store, HTTPS-only hosting, backups, and monitoring.
- A determined owner/editor of a copied Roblox place can inspect server scripts and extract embedded secrets. For stronger protection, keep valuable logic on a server you control where practical; a whitelist cannot make distributed Roblox code impossible to copy or reverse engineer.
- If the whitelist server is offline, the example fails closed (system does not start).
