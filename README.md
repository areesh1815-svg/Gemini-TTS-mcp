# Gemini TTS MCP Server

A remote MCP server that lets Claude generate speech using Google Gemini TTS.
Exposes two tools: `generate_speech` and `list_voices`.

## 1. Get a free Gemini API key
1. Go to https://aistudio.google.com/app/apikey
2. Sign in with Google, click "Create API key"
3. Copy the key — you'll need it in step 3

## 2. Put this code on GitHub
1. Create a new GitHub repo (e.g. `gemini-tts-mcp`)
2. Upload these three files: `package.json`, `index.js`, `README.md`
   (Or `git init`, `git add .`, `git commit`, `git push` if you're comfortable with git)

## 3. Deploy for free on Render
1. Go to https://render.com and sign up (free)
2. Click **New +** → **Web Service**
3. Connect your GitHub repo
4. Settings:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
5. Under **Environment Variables**, add:
   - `GEMINI_API_KEY` = (the key from step 1)
6. Click **Create Web Service** and wait for it to deploy
7. Once live, Render gives you a URL like:
   `https://gemini-tts-mcp.onrender.com`
   Your MCP endpoint is that URL + `/mcp`, e.g.
   `https://gemini-tts-mcp.onrender.com/mcp`

Note: Render's free tier "sleeps" after inactivity — the first request after
sleeping can take 30-60 seconds to wake up. That's normal.

## 4. Connect it to Claude (web)
1. Go to **Settings → Connectors** in Claude
2. Click **+** → **Add custom connector**
3. Paste your `/mcp` URL from step 3
4. Click **Add**
5. In any chat, click the **+** button → **Connectors** → toggle it on

## 5. Try it
Ask Claude something like:
> "Use the gemini-tts connector to read this script aloud in the voice Kore: Hello, this is a test."

## Available voices
Achernar, Achird, Algenib, Algieba, Alnilam, Aoede, Autonoe, Callirrhoe,
Charon, Despina, Enceladus, Erinome, Fenrir, Gacrux, Iapetus, Kore,
Laomedeia, Leda, Orus, Puck, Pulcherrima, Rasalgethi, Sadachbia,
Sadaltager, Schedar, Sulafat, Umbriel, Vindemiatrix, Zephyr, Zubenelgenubi

## Notes
- This uses your Gemini API key's free tier — same limits as AI Studio.
- If you exceed free-tier rate limits, requests will fail until the limit resets
  (no charge unless you've enabled billing on your Google Cloud project).
- This code is untested in a live environment — if deployment throws an error,
  copy the error message back to Claude and it can help you debug it.
