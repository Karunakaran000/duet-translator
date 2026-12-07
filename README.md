# Duet — Real-Time Speech Translator

**Speak in one language. Read and hear the translation in another.**

Duet is a browser-based speech translation application designed to make face-to-face conversations easier when people speak different languages. It supports speech input, translated text, spoken translations, and a dedicated face-to-face conversation mode.

The interface includes English, Tamil, and 14 additional languages.

The application shell can be available offline after it has been cached. However, translation requires an internet connection because translation providers are external services.

## Features

- **Speech translation:** Speak into your microphone and view the translated text.
- **Text-to-speech:** Listen to the translated sentence using your device's available voices.
- **Face-to-face mode:** Separate speaking controls for two people sharing a device.
- **Continuous conversation:** Support for an ongoing back-and-forth conversation.
- **Saved phrases:** Keep useful translated phrases for later.
- **Large text display:** Show translated text in a larger format.
- **Transcript tools:** Copy text and download a transcript.
- **Display settings:** Light/dark theme, text size, speech speed, and voice selection.
- **Installable web app:** Includes a web app manifest and service worker for the app shell and offline access.
- **Optional local history:** Conversation history is off by default and can be deleted.

> Speech recognition depends on browser support. Chrome and Edge are recommended. If speech recognition is unavailable, users can still type text for translation. Microphone access requires HTTPS or `http://localhost`.

## Application architecture

Duet uses a lightweight frontend and a Node.js backend.

```text
                 User
                  |
                  v
        Browser-based frontend
        HTML + CSS + JavaScript
                  |
                  | Same-origin HTTP request
                  v
          Node.js backend
          /api/translate
                  |
                  v
        Translation provider layer
             /          \
            v            v
        Gemini       MyMemory
        (optional)   (default)
            |
            v
       Translated response
            |
            v
      Browser displays text
      and speaks translation
```

The backend keeps optional translation API keys on the server. They are not placed in browser JavaScript or other public frontend files.

### Technology stack

| Area                  | Technology                                     |
| --------------------- | ---------------------------------------------- |
| Frontend              | HTML5, CSS3, JavaScript                        |
| Backend               | Node.js, JavaScript                            |
| Runtime               | Node.js 20+; Node.js 24 recommended            |
| Local HTTP server     | Node.js built-in HTTP module                   |
| API                   | JSON over HTTP                                 |
| Translation           | MyMemory; optional Google Gemini and Anthropic |
| Browser speech input  | Web Speech API, where supported                |
| Spoken output         | Browser speech synthesis                       |
| Testing               | Node.js built-in test runner                   |
| Build                 | Custom Node.js build script                    |
| Hosting configuration | Vercel configuration included                  |

### Dependencies

**External npm dependencies: none.**

The application currently uses Node.js built-in modules and built-in runtime capabilities. There is no `node_modules` installation step for the current project.

This reduces third-party package maintenance and dependency-related security exposure. It does not mean the application has no external services: translation providers are accessed over the internet.

## Project structure

```text
duet-translator/
├── api/
│   ├── health.js
│   └── translate.js
├── deploy/
│   ├── Caddyfile
│   ├── duet.service
│   └── ec2-setup.sh
├── docs/
│   └── DEPLOY.md
├── lib/
│   ├── config.js
│   ├── guard.js
│   ├── handler.js
│   ├── headers.js
│   ├── http.js
│   ├── languages.js
│   └── providers.js
├── public/
│   ├── icons/
│   ├── 404.html
│   ├── app.js
│   ├── index.html
│   ├── manifest.webmanifest
│   ├── styles.css
│   └── sw.js
├── scripts/
│   └── build.js
├── tests/
│   └── backend.test.js
├── .env.example
├── .gitignore
├── package.json
├── server.js
└── vercel.json
```

**Important directories and files**

- `public/` — frontend files served to the browser.
- `api/` — API entry points used by Vercel deployments.
- `lib/` — shared backend logic, provider integration, validation, and security handling.
- `server.js` — local development and standalone Node.js HTTP server.
- `tests/` — automated backend tests.
- `scripts/build.js` — checks required application files and creates build metadata.
- `deploy/` — configuration and setup files for the EC2 deployment path.
- `docs/DEPLOY.md` — additional deployment instructions.

## Prerequisites

For local development, install:

1. **Node.js 20 or later** — Node.js 24 is recommended.
2. **npm** — included with Node.js.
3. **Git** — for cloning and version control.
4. **Visual Studio Code** — optional editor, recommended for development.
5. **A modern browser** — Chrome or Edge recommended for speech recognition.
6. **Internet connection** — required for the MyMemory translation service.

### Windows development using WSL 2

This project can be developed from Ubuntu running under WSL 2.

Recommended setup:

- Windows 10 or Windows 11
- WSL 2
- Ubuntu
- Node.js and npm installed inside Ubuntu
- Visual Studio Code with the WSL extension

Keep the project inside the Linux filesystem, for example:

```text
/home/<your-linux-user>/projects/duet-translator
```

This is preferable to developing directly under `/mnt/c` for a typical Linux-based development workflow.

## Run locally using WSL 2 / Ubuntu

### 1. Verify prerequisites

Open your Ubuntu terminal:

```bash
node --version
npm --version
git --version
```

Confirm that Node.js is version 20 or later.

### 2. Clone the repository

Replace the URL with your GitHub repository URL:

```bash
mkdir -p ~/projects
cd ~/projects

git clone https://github.com/<your-github-username>/duet-translator.git

cd duet-translator
```

Make sure you are in the application root directory:

```bash
pwd
ls
```

You should see `package.json`, `server.js`, `public/`, `api/`, and `lib/`.

### 3. Run automated tests

```bash
npm test
```

The tests use Node.js's built-in test runner and do not require a separate test framework installation.

A successful run should report but at the time of this release, the project includes 20 automated tests. A successful test run should report zero failures.

```text
tests 20
pass 20
fail 0
```

### 4. Build the application

```bash
npm run build
```

The build script checks required frontend files and generates build metadata.

Expected success message:

```text
Build OK: duet 2.0.0, 8 required files present in public/
```

### 5. Start the development server

```bash
npm run dev
```

Expected startup output:

```text
Duet running at http://127.0.0.1:3000
Translation providers in order: mymemory
```

Keep this terminal running while using the application.

### 6. Verify the health endpoint

Open a second Ubuntu terminal and run:

```bash
curl http://localhost:3000/api/health
```

A successful response contains:

```json
{
  "ok": true,
  "app": "duet",
  "version": "2.0.0"
}
```

The response also reports the configured translation providers.

### 7. Open the application

Open this URL in your Windows browser:

```text
http://localhost:3000
```

Try a typed translation first. Then test microphone input, spoken output, and face-to-face mode.

To stop the development server, return to its terminal and press:

```text
Ctrl + C
```

### Use a different port

If port `3000` is already in use:

```bash
PORT=4000 npm run dev
```

Then open:

```text
http://localhost:4000
```

## Run locally using Visual Studio Code

Visual Studio Code can work directly with the Ubuntu filesystem through its WSL integration.

### 1. Install Visual Studio Code

Install Visual Studio Code on Windows from:

[https://code.visualstudio.com/](https://code.visualstudio.com/)

### 2. Install the WSL extension

In VS Code:

1. Open Extensions.
2. Search for **WSL**.
3. Install Microsoft's WSL extension.

### 3. Open the project from Ubuntu

In the Ubuntu terminal:

```bash
cd ~/projects/duet-translator
code .
```

VS Code should open the project using its WSL connection.

Check the lower-left corner of VS Code. It should indicate that the editor is connected to WSL.

### 4. Use the integrated terminal

In VS Code, open:

**Terminal → New Terminal**

Verify the terminal is running in the project directory:

```bash
pwd
```

Run the same commands used in the Ubuntu terminal:

```bash
npm test
npm run build
npm run dev
```

Open `http://localhost:3000` in your browser to test the application.

> The VS Code editor runs on Windows, while the project commands run in the WSL Ubuntu environment. This lets you edit Linux-side project files without moving the project into the Windows filesystem.

## Translation provider configuration

Duet supports provider selection and automatic fallback.

| Provider         | Configuration                             | Purpose                         |
| ---------------- | ----------------------------------------- | ------------------------------- |
| MyMemory         | No API key required for the default setup | Default translation provider    |
| Google Gemini    | Optional `GEMINI_API_KEY`                 | AI-based translation            |
| Anthropic Claude | Optional `ANTHROPIC_API_KEY`              | Additional paid provider option |

With the default configuration, MyMemory can be used without creating an API key.

### Optional environment variables

Start by copying the example file:

```bash
cp .env.example .env
```

Edit it:

```bash
nano .env
```

Relevant settings include:

```dotenv
TRANSLATE_PROVIDERS=gemini,mymemory
MYMEMORY_EMAIL=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-flash-latest
ANTHROPIC_API_KEY=
TRANSLATE_MODEL=claude-haiku-5-5
RATE_LIMIT_PER_MIN=30
IP_DAILY_CHARS=20000
GLOBAL_DAILY_CHARS=150000
```

Only configure the providers you intend to use. If Gemini is not configured, the backend can use MyMemory.

After changing environment variables, restart the local server.

**Security:** Never commit `.env` or publish API keys. The repository's `.gitignore` excludes environment files while retaining `.env.example`.

## API endpoints

| Endpoint         | Method | Purpose                                                  |
| ---------------- | ------ | -------------------------------------------------------- |
| `/api/health`    | GET    | Reports application health and provider configuration    |
| `/api/translate` | POST   | Accepts translation requests and returns translated text |
| `/healthz`       | GET    | Additional health-check route                            |

The translation API is intended to be called by the application frontend.

## Security and reliability

The project includes several backend safeguards:

- Translation API keys are read from server-side environment variables.
- The frontend does not contain provider API keys.
- Request validation and input size limits.
- Same-origin request checks.
- Per-minute rate limiting and daily character budgets.
- Security-related HTTP response headers, including Content Security Policy.
- Prompt-injection safeguards for AI translation providers.
- Provider fallback and temporary provider cooldown behavior.
- Translation caching to reduce repeated provider requests.
- Application logs avoid recording the actual speech text.

**Deployment note:** In-memory rate limits, cache, and daily usage counters are process-local. On platforms that run multiple serverless instances, these controls are best-effort rather than a shared, globally exact quota system.

## Available npm scripts

| Command         | Purpose                                             |
| --------------- | --------------------------------------------------- |
| `npm run dev`   | Start the local development server                  |
| `npm start`     | Start the Node.js server                            |
| `npm test`      | Run automated tests                                 |
| `npm run build` | Validate required files and generate build metadata |

## Deployment

The repository includes configuration for more than one deployment approach.

- **Local Node.js:** Run using `npm run dev`.
- **Vercel:** Uses `vercel.json`, the `api/` serverless functions, and `public/` as the output directory.
- **AWS EC2:** Includes deployment configuration under `deploy/`.

See [Deployment Guide](docs/DEPLOY.md) for the detailed Vercel and EC2 procedures.

## Troubleshooting

| Problem                          | What to check                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------------- |
| `node: command not found`        | Install Node.js in the environment where you are running the command               |
| `npm: command not found`         | Verify Node.js and npm installation                                                |
| Port 3000 already in use         | Start with `PORT=4000 npm run dev`                                                 |
| Browser cannot reach the app     | Confirm the server is running and use the port printed in the terminal             |
| Microphone permission blocked    | Allow microphone access in browser site settings                                   |
| Speech recognition unsupported   | Use Chrome or Edge, or type text instead                                           |
| Translation provider unavailable | Check internet connectivity and provider limits                                    |
| No Tamil voice available         | Install a Tamil speech voice on the device; translated text can still be displayed |

## Project status

The application has been run locally and its backend tests and build have been verified in the development environment.

Before using it for a public or production workload, review provider quotas, hosting limits, monitoring, and the deployment-specific behavior of rate limits and usage budgets.

## Related deployment project

A separate repository will document how to containerize and run this application using Docker and Docker Desktop.

**Docker deployment repository:** *Coming soon.*

---

## License

No license has been added to this repository yet.

Until a license is added, the project remains subject to the
default copyright protections. You may view the source code on
GitHub, but permission to reuse, modify, or distribute it is
not explicitly granted.

A license will be added when the project owner decides how
the source code may be used.

---------------------------------------------------------------------------

# Duet: free live speech translator

Speak in one language, read and hear it in another. English, Tamil and 14 more languages.

**Hosting steps for Vercel, your own computer and AWS EC2: see [docs/DEPLOY.md](docs/DEPLOY.md).**

## Quick start

bash
cd duet-translator
npm test        # 20 tests, no internet needed
npm run dev     # http://localhost:3000   (health check: /api/health)

## Features

- Live speech recognition, side-by-side original and translation, spoken translation
- **Face-to-face mode** (two buttons, one per speaker) and **continuous conversation** mode
- Saved phrases, full-screen "Show large" text, copy, transcript download
- Light and dark theme, text size, speech speed, voice choice
- Installable as an app, opens offline, keeps the screen awake while listening
- Optional history on the device (off by default) with one-tap delete

## How it stays free and reliable

- Translation tries your services **in order and fails over automatically**: Gemini (free key, optional) then MyMemory (free, no key). Claude can be added as a paid option.
- A service that keeps failing is paused briefly so users aren't kept waiting. Temporary errors are retried once.
- Repeated sentences are answered from a cache, which saves free quota.
- Daily limits per visitor and per site protect your free quotas from abuse.

## Security

- API keys exist only in server environment variables, never in `public/` (a test checks this).
- Same-origin only, JSON only, size limits, input cleaning, per-minute rate limit, daily budgets.
- Strict Content-Security-Policy and related headers, identical on Vercel and on your own server (a test checks this).
- Prompt-injection guard for AI translators. Logs never contain what people said.
- Zero dependencies, so nothing to patch in `node_modules`.

## Settings (all optional)

See `.env.example`. With no settings at all, the free MyMemory service is used.

## Project layout

public/    the website (index.html, app.js, styles.css, service worker, icons)
api/       Vercel functions: translate.js, health.js
lib/       shared backend: providers with failover, limits, security headers
server.js  local and EC2 server
deploy/    EC2 setup script, systemd service, Caddy HTTPS config
tests/     automated tests
docs/      DEPLOY.md
