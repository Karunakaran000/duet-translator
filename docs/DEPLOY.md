# Deploying Duet: Vercel, your computer, and AWS EC2

Everything here is free to run. Pick one path. Each ends with a check you can see working.

**What you need to know first**

- The microphone only works on `https://` pages or on `http://localhost`. Vercel and the EC2 setup below both give you https.
- Use Chrome or Edge for speech input. Safari works for most languages. Firefox has no speech recognition, so it falls back to typing.
- The translation service key (if you use one) lives only on the server, in environment variables. It is never in `public/`.

---

## A. Run on your computer (Windows with WSL, Mac or Linux)

1. **Install Node.js 24 (once).** In WSL or Ubuntu:
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
   sudo apt-get install -y nodejs unzip
   node -v        # should print v24.x
   ```
   Mac: install from nodejs.org.
2. **Unzip and enter the project folder.** The folder must contain `server.js` and `package.json`.
   ```bash
   unzip duet-translator.zip
   cd duet-translator
   ls             # you should see server.js, public, api, lib
   ```
3. **(Optional) Add settings.**
   ```bash
   cp .env.example .env
   nano .env      # add MYMEMORY_EMAIL and/or GEMINI_API_KEY, or leave empty
   ```
4. **Run the tests** (they need no internet):
   ```bash
   npm test       # expect: pass 20, fail 0
   ```
5. **Start it:**
   ```bash
   npm run dev
   ```
   You should see `Duet running at http://127.0.0.1:3000`.
6. **Check it.** In your browser open `http://localhost:3000/api/health`. You should see JSON with `"ok":true`. Then open `http://localhost:3000/`, press Start, and allow the microphone.

Stop it with Ctrl+C. To use another port: `PORT=4000 npm run dev`.

---

## B. Deploy on Vercel (free Hobby plan, https included)

Vercel's Hobby plan is for personal, non-commercial use.

1. **Put the project on GitHub.** In the project folder:
   ```bash
   git init
   git add .
   git commit -m "Duet"
   ```
   Create an empty repository on github.com, then run the two lines GitHub shows (`git remote add origin ...` and `git push -u origin main`). Your `.env` is ignored by Git, so your keys do not upload.
2. **Import it.** Go to vercel.com, then **Add New, Project**, choose your repository.
3. **Check the settings on the import screen.**
   - **Framework Preset:** Other (the project's `vercel.json` also sets this).
   - **Root Directory:** the folder that contains `package.json` and `vercel.json`. If you uploaded the zip's parent folder by mistake, click Edit and pick `duet-translator`. This is the most common cause of a 404.
   - Build and Output settings: leave as they are. `vercel.json` sets them.
4. **(Optional) Add environment variables** on the same screen: `MYMEMORY_EMAIL`, `GEMINI_API_KEY`, `GEMINI_MODEL`. You can add or change them later under Settings, Environment Variables, then redeploy.
5. Click **Deploy.** In the build log you should see `Build OK: duet 2.0.0`.
6. **Check it.** Open `https://YOUR-PROJECT.vercel.app/api/health` (JSON with `"ok":true`), then `https://YOUR-PROJECT.vercel.app/`.

**Command-line alternative** (no GitHub):
```bash
npm i -g vercel
vercel login
cd duet-translator
vercel                              # accept the defaults; code directory is ./
vercel env add MYMEMORY_EMAIL production
vercel --prod
```

On Vercel the rate limits and daily limits are counted per running function instance, so they are a best-effort guard rather than an exact cap.

---

## C. Deploy on AWS EC2 (own server, https with a free certificate)

AWS notes (checked December 2026): new accounts get a Free plan with credits for up to 6 months. When you launch an instance, pick a type marked **Free tier eligible**. A public IPv4 address is billed by the hour, so keep an eye on the Billing page and set a budget alert.

1. **Get a domain name.** HTTPS needs one. Use your own domain, or make a free subdomain at duckdns.org. You will point it at the server in step 4.
2. **Launch the instance.** EC2 console, **Launch instance**:
   - Name: `duet`
   - Image: **Ubuntu Server 24.04 LTS**
   - Type: any marked **Free tier eligible** (for example `t3.micro`)
   - Key pair: create one and download the `.pem` file. Keep it safe.
   - Network settings: allow **SSH from My IP** only, and allow **HTTP** and **HTTPS** from anywhere. Port 80 is needed to get the certificate.
   - Storage: 8 to 16 GiB.
3. **Give it a fixed address.** EC2, **Elastic IPs**, **Allocate**, then **Associate** with your instance. Without this the address changes when the instance restarts.
4. **Point your domain at it.** Create an **A record** (or set the DuckDNS address) to the Elastic IP. Check from your computer: `nslookup your-domain` should show that IP. Wait a few minutes if it does not.
5. **Connect.** From your computer:
   ```bash
   chmod 400 your-key.pem
   ssh -i your-key.pem ubuntu@YOUR_ELASTIC_IP
   ```
6. **Upload the project.** Open a second terminal on your computer:
   ```bash
   scp -i your-key.pem duet-translator.zip ubuntu@YOUR_ELASTIC_IP:~
   ```
   Back on the server:
   ```bash
   sudo apt-get update && sudo apt-get install -y unzip
   unzip duet-translator.zip
   cd duet-translator
   ```
7. **Run the setup script** (installs Node, Caddy, the service, and HTTPS):
   ```bash
   sudo bash deploy/ec2-setup.sh your-domain.example.com
   ```
   It ends with a health check that prints JSON.
8. **Add your settings (optional).**
   ```bash
   sudo nano /etc/duet/duet.env      # add MYMEMORY_EMAIL and/or GEMINI_API_KEY
   sudo systemctl restart duet
   ```
9. **Check it.** Open `https://your-domain.example.com/api/health`, then the main page.
10. **Update later.** Upload the new zip, unzip it, and run the same `sudo bash deploy/ec2-setup.sh your-domain.example.com`. Your settings file is kept.

Handy commands on the server:
```bash
sudo systemctl status duet caddy       # are they running?
sudo journalctl -u duet -f             # live app logs (they never contain what people said)
sudo journalctl -u caddy -n 50         # certificate and proxy logs
```

**Try it before you have a domain.** From your computer: `ssh -i your-key.pem -L 3000:localhost:3000 ubuntu@YOUR_ELASTIC_IP`, then open `http://localhost:3000`. The microphone works because it is `localhost`.

**Saving money:** stop the instance when you are not using it, and release the Elastic IP if you delete the instance.

---

## Getting a 404? Find which case you are in

First open `/api/health` on the same address. If it returns JSON, the server is fine and only the page path is wrong. If it also returns 404, the files are not where the server expects them.

| Where | Likely cause | Fix |
| --- | --- | --- |
| Vercel, every URL is 404 | Root Directory points at the wrong folder (often the zip's parent folder) | Project, Settings, General, Root Directory: choose the folder that contains `vercel.json`. Redeploy. |
| Vercel, build fails with "files are missing" | Upload was incomplete | The message lists what is missing. Re-upload the whole project. |
| Vercel, `.vercel.app` works but your own domain gives 404 | Domain or DNS setup | Settings, Domains: finish the DNS records Vercel shows. |
| Vercel, an old page appears after an update | Browser cached the previous app | Hard refresh (Ctrl+Shift+R). The app updates itself on the next visit. |
| Local, 404 on every page | You started the server in the wrong folder | `cd` into the folder that contains `server.js` and `public`, then `npm run dev`. |
| Local, "site can't be reached" | Wrong port, or another program uses 3000 | Read the port printed at startup. Try `PORT=4000 npm run dev`. |
| EC2, domain shows an error but `curl http://127.0.0.1:3000/api/health` works on the server | HTTPS or DNS not ready | Check the domain points to your Elastic IP, ports 80 and 443 are open in the security group, and `sudo journalctl -u caddy -n 50`. |
| EC2, `curl` on the server fails too | App not running | `sudo systemctl status duet` and `sudo journalctl -u duet -n 50`. |

## Other problems

| Symptom | Fix |
| --- | --- |
| "Microphone access is blocked" | Click the lock icon in the address bar, allow Microphone, press Start. |
| Page says speech is unsupported | Use Chrome or Edge. You can still type sentences to translate. |
| "Translation isn't set up on this server yet" | No translation service is available. Make sure `TRANSLATE_PROVIDERS` includes `mymemory` or leave it unset. |
| "Daily translation limit" messages | The free service ran out for today. Set `MYMEMORY_EMAIL`, add a free Gemini key, or raise `IP_DAILY_CHARS` and `GLOBAL_DAILY_CHARS`. |
| No Tamil voice speaks | Your device has no Tamil voice installed. Add one in the system's speech settings. The translated text still shows. |
