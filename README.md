# 🤖 WhatsApp TikTok Auto-Poster Bot

Automatically downloads TikTok videos (no watermark) and posts them to a WhatsApp group every 30 minutes.

---

## 📁 File Structure

```
whatsapp-tiktok-bot/
├── tiktok.mjs              ← Main bot script
├── package.json            ← Dependencies
├── ecosystem.config.cjs    ← PM2 config (24/7 uptime)
├── setup.sh                ← One-click VPS setup
├── auth_session/           ← Auto-created: WhatsApp session
├── downloads/              ← Auto-created: Temp video storage
└── logs/                   ← Auto-created by PM2
```

---

## 🚀 Quick Start (Linux VPS)

### Step 1 — Upload files to your VPS
```bash
scp tiktok.mjs package.json setup.sh ecosystem.config.cjs user@your-vps-ip:~/tiktok-bot/
ssh user@your-vps-ip
cd ~/tiktok-bot
```

### Step 2 — Run the setup script
```bash
chmod +x setup.sh
sudo bash setup.sh
```
This installs: Node.js 20, yt-dlp, ffmpeg, PM2, and npm dependencies.

### Step 3 — Configure your phone number
Open `tiktok.mjs` and update:
```js
PHONE_NUMBER: '628123456789',  // Your number with country code, no +
```

### Step 4 — First run (get pairing code)
```bash
node tiktok.mjs
```
You'll see:
```
╔════════════════════════════════════╗
║      WHATSAPP PAIRING CODE         ║
║         >>> ABC1-DEF2 <<<          ║
╚════════════════════════════════════╝
```
On your phone: **WhatsApp → Settings → Linked Devices → Link a Device → Link with phone number instead** → Enter the code.

### Step 5 — Run 24/7 with PM2
Once paired successfully:
```bash
mkdir -p logs
pm2 start ecosystem.config.cjs
pm2 save
pm2 logs tiktok-bot   # Watch live logs
```

---

## ⚙️ Configuration Options

Edit the `CONFIG` object in `tiktok.mjs`:

| Key | Default | Description |
|-----|---------|-------------|
| `GROUP_JID` | `120363...@g.us` | Target WhatsApp group |
| `POST_INTERVAL_MS` | `1800000` (30 min) | Post frequency |
| `KEYWORDS` | `['love aesthetic', ...]` | TikTok search terms |
| `PHONE_NUMBER` | `'YOUR_...'` | Your WhatsApp number |

---

## 🎯 TikTok Download Strategy

The bot uses a **2-layer fallback system**:

1. **yt-dlp** (primary) — Best open-source downloader, actively maintained, handles TikTok's anti-scraping. Downloads without watermark via format selection.

2. **RapidAPI** (fallback) — Set `RAPIDAPI_KEY` env var to enable. Uses [TikTok Scraper API](https://rapidapi.com/tikwm-tikwm-default/api/tiktok-scraper7). More reliable but costs money.

### Update yt-dlp regularly (TikTok changes often):
```bash
yt-dlp -U
```
Or add to crontab:
```bash
0 3 * * 1 yt-dlp -U  # Update every Monday at 3am
```

---

## 🔐 Session Management

- Sessions saved in `auth_session/` — **back this up** after first pairing
- If logged out, delete `auth_session/` and re-pair
- Bot auto-detects logout (error 401) and clears session automatically

---

## 📊 Storage Management

Videos are **immediately deleted** after sending. The `downloads/` folder stays empty. The cleanup runs:
- After every successful send
- After every failed attempt  
- On bot startup (clears any leftovers)
- On graceful shutdown (CTRL+C)

---

## 🛠️ Useful Commands

```bash
# View logs
pm2 logs tiktok-bot

# Monitor resources
pm2 monit

# Restart bot
pm2 restart tiktok-bot

# Check disk usage
du -sh downloads/ auth_session/

# Manual yt-dlp test
yt-dlp "https://www.tiktok.com/search/video?q=love+aesthetic" --playlist-items 1 --get-id

# Update yt-dlp
yt-dlp -U
```

---

## ❗ Troubleshooting

| Issue | Fix |
|-------|-----|
| `yt-dlp: command not found` | Run `sudo bash setup.sh` again |
| Pairing code not working | Delete `auth_session/` and restart |
| Bot not posting | Check `pm2 logs` for errors |
| TikTok download fails | Update yt-dlp: `yt-dlp -U` |
| 428 error | Auto-handled by reconnect logic |
| Video too large for WhatsApp | WhatsApp limit is 64MB; yt-dlp selects best quality within limits |
