# Respawn Radio 2.0

Play audio with friends in any Discord server. All controls and help are in English.

## Host once

1. Use the existing Respawn Radio application or a dedicated new app at https://discord.com/developers/applications. Do not use another bot's token. Startup replaces this application's global commands. When a v1 server command is used, matching v1 commands are retired in that server.
2. In Bot, enable Public Bot. Leave OAuth2 Code Grant and privileged intents off. Leave the Interactions Endpoint URL empty.
3. In Installation, enable Guild Install. Select Discord Provided Link, scopes bot and applications.commands. Grant View Channels, Send Messages, Embed Links, Read Message History, Connect and Speak.
4. Install Node.js 24 LTS. Extract this folder. Create .env next to package.json using .env.example, or set DISCORD_TOKEN in your host's secret settings. Do not publish your token. No server ID, role ID or language settings are needed.
5. Stop the previous version. Run each command in this folder in order.

    npm install
    npm test
    npm run doctor
    npm start

On Windows PowerShell, use npm.cmd if script execution is restricted. The doctor checks local audio dependencies, not Discord connectivity. Use a single running process with working WebSocket and two-way UDP connectivity. This bot does not serve an HTTP port.

## Share and play

Share the Invite link printed on startup or run /invite. People with Manage Server can install the bot. They only need the link.

Join a regular voice channel. In a standard text channel, use /play and choose file to upload audio you have permission to play. Anyone in the same voice channel can control the session. Each server has its own player and queue. Use /help for all commands. There is no online song lookup or streaming service integration.

For optional local tracks, put files in music/<server-id>/ and use /play song or /playlist. A server only sees its own directory. All server members can browse its library. Keep private files outside music/. The music folder needs persistent storage to survive redeploys.

Uploads are temporary, up to 30 MiB each (Discord may impose a lower limit), 180 MiB per server cache, 4 hours per track and 100 upcoming tracks. Queues and history are not persisted. Orphaned cache folders can remain after a crash. Only remove stale cache folders when the bot is stopped. Before broad distribution, test live audio in two servers, monitor CPU and storage, and follow Discord application verification requirements.

Open preview.html locally for a silent layout demo.

## Search

Type a title in /play song and choose a suggestion. Titles can use any Unicode script. Direct matches rank first. The bot can also approximate common Banglish spellings of Bengali titles and Latin spellings of Devanagari titles. It does not translate lyrics or identify a recording's language. Spelling matches are approximate. For an exact alternate name in any language, separate title variants with double underscores in the filename, for example Night Sky__Ciel de nuit.mp3. The first title appears in the shared player. Suggestions use the matching variant. Names from files and users are shown in their original scripts. No search history or search queries are sent to external search providers.
