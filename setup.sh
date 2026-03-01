#!/bin/bash
# ============================================================
#   WhatsApp TikTok Bot — VPS Setup Script
#   Run as root or with sudo
# ============================================================

set -e
echo "══════════════════════════════════════════"
echo "  WhatsApp TikTok Bot — Environment Setup"
echo "══════════════════════════════════════════"

# ── 1. System update ─────────────────────────────────────────
echo -e "\n[1/7] Updating system packages..."
apt update -y && apt upgrade -y

# ── 2. Install Node.js 20 LTS ────────────────────────────────
echo -e "\n[2/7] Installing Node.js 20 LTS..."
if ! command -v node &>/dev/null || [[ $(node -v | cut -d. -f1 | tr -d 'v') -lt 20 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt install -y nodejs
fi
echo "Node.js version: $(node -v)"
echo "npm version: $(npm -v)"

# ── 3. Install Python3 + pip (needed for yt-dlp) ─────────────
echo -e "\n[3/7] Installing Python3 and pip..."
apt install -y python3 python3-pip curl wget ffmpeg

# ── 4. Install yt-dlp (best TikTok downloader) ───────────────
echo -e "\n[4/7] Installing yt-dlp..."
curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp
chmod a+rx /usr/local/bin/yt-dlp
echo "yt-dlp version: $(yt-dlp --version)"

# ── 5. Install PM2 (process manager for 24/7 uptime) ─────────
echo -e "\n[5/7] Installing PM2 process manager..."
npm install -g pm2
pm2 startup systemd -u $USER --hp $HOME

# ── 6. Install bot dependencies ──────────────────────────────
echo -e "\n[6/7] Installing bot npm dependencies..."
npm install

# ── 7. Create required directories ───────────────────────────
echo -e "\n[7/7] Creating directories..."
mkdir -p downloads auth_session

echo ""
echo "══════════════════════════════════════════"
echo "✅  Setup complete!"
echo "══════════════════════════════════════════"
echo ""
echo "📋 NEXT STEPS:"
echo ""
echo "  1. Edit tiktok.mjs and set your phone number:"
echo "     PHONE_NUMBER: 'YOUR_PHONE_NUMBER_HERE'"
echo "     (include country code, e.g. 628123456789)"
echo ""
echo "  2. (Optional) Set RapidAPI key for fallback:"
echo "     export RAPIDAPI_KEY='your_key_here'"
echo ""
echo "  3. Start the bot:"
echo "     node tiktok.mjs"
echo ""
echo "  4. After pairing, run 24/7 with PM2:"
echo "     pm2 start tiktok.mjs --name tiktok-bot"
echo "     pm2 save"
echo ""
echo "  5. Useful PM2 commands:"
echo "     pm2 logs tiktok-bot     # View live logs"
echo "     pm2 status              # Check status"
echo "     pm2 restart tiktok-bot  # Restart bot"
echo "     pm2 stop tiktok-bot     # Stop bot"
echo ""
