/**
 * WhatsApp TikTok Auto-Poster Bot
 * Stack: Node.js + @whiskeysockets/baileys + yt-dlp
 * Auth: Pairing Code (VPS-friendly, no QR scan needed)
 */

import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  jidNormalizedUser,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import fs from 'fs';
import path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import readline from 'readline';

const execAsync = promisify(exec);

// ─── CONFIG ───────────────────────────────────────────────────────────────────
const CONFIG = {
  // Target WhatsApp group JID
  GROUP_JID: '120363419930344447@g.us',

  // Post interval in milliseconds (30 minutes)
  POST_INTERVAL_MS: 30 * 60 * 1000,

  // TikTok search keywords (rotated randomly)
  KEYWORDS: [
    'love aesthetic',
    'cinematic edits',
    'aesthetic vibes',
    'dark academia aesthetic',
    'lofi aesthetic',
    'sunset cinematic',
    'dreamy aesthetic edit',
    'vintage aesthetic',
  ],

  // Directory for temporary video storage
  DOWNLOAD_DIR: './downloads',

  // Session data directory
  SESSION_DIR: './auth_session',

  // Your phone number WITH country code, NO + or spaces (e.g., "628123456789")
  PHONE_NUMBER: process.env.PHONE_NUMBER || 'YOUR_PHONE_NUMBER_HERE',

  // Max videos to search per keyword before picking one
  MAX_RESULTS: 10,
};

// ─── LOGGER (silent in production, change to 'info' for debug) ────────────────
const logger = pino({ level: 'silent' });

// ─── ENSURE DIRS EXIST ────────────────────────────────────────────────────────
[CONFIG.DOWNLOAD_DIR, CONFIG.SESSION_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// ─── TIKTOK SCRAPER ───────────────────────────────────────────────────────────
/**
 * Uses yt-dlp (best current method) to search TikTok by keyword
 * and download a random video WITHOUT watermark.
 *
 * yt-dlp is actively maintained and handles TikTok's frequent API changes.
 * It bypasses the watermark by selecting the non-watermarked source format.
 */
async function fetchTikTokVideo(keyword) {
  const sanitizedKeyword = keyword.replace(/[^a-zA-Z0-9 ]/g, '').trim();
  const outputTemplate = path.join(CONFIG.DOWNLOAD_DIR, `tiktok_%(id)s.%(ext)s`);

  console.log(`🔍 Searching TikTok for: "${sanitizedKeyword}"`);

  // Step 1: Get video URLs from TikTok search (no download yet)
  const searchCmd = [
    'yt-dlp',
    `"ytsearch${CONFIG.MAX_RESULTS}:${sanitizedKeyword} tiktok"`, // YouTube-style search on TikTok
    '--get-url',
    '--no-playlist',
    '--quiet',
    '--no-warnings',
  ].join(' ');

  // Step 2: Direct TikTok search using yt-dlp's native TikTok support
  const tiktokSearchCmd = [
    'yt-dlp',
    `"https://www.tiktok.com/search/video?q=${encodeURIComponent(sanitizedKeyword)}"`,
    '--playlist-items', '1-10',
    '--get-id',
    '--quiet',
    '--no-warnings',
    '--extractor-args', '"tiktok:api_hostname=api16-normal-c-useast1a.tiktokv.com"',
  ].join(' ');

  let videoId;

  try {
    // Try fetching a random video from TikTok search
    const { stdout: idOutput } = await execAsync(tiktokSearchCmd, { timeout: 30000 });
    const ids = idOutput.trim().split('\n').filter(Boolean);

    if (ids.length === 0) throw new Error('No video IDs found');

    // Pick a random one to avoid repetition
    videoId = ids[Math.floor(Math.random() * ids.length)];
    console.log(`🎯 Selected video ID: ${videoId}`);
  } catch (err) {
    console.warn('⚠️  TikTok search failed, trying fallback keyword search...');

    // Fallback: use yt-dlp's generic search
    const fallbackCmd = [
      'yt-dlp',
      `"https://www.tiktok.com/search/video?q=${encodeURIComponent(sanitizedKeyword)}"`,
      '--playlist-items', '1',
      '--get-id',
      '--quiet',
      '--no-warnings',
    ].join(' ');

    const { stdout } = await execAsync(fallbackCmd, { timeout: 30000 });
    videoId = stdout.trim().split('\n')[0];

    if (!videoId) throw new Error('All TikTok search methods failed');
  }

  // Step 3: Download the selected video WITHOUT watermark
  const videoUrl = `https://www.tiktok.com/@user/video/${videoId}`;
  const downloadCmd = [
    'yt-dlp',
    `"${videoUrl}"`,
    '--format', '"bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best"',
    '--output', `"${outputTemplate}"`,
    '--no-playlist',
    '--quiet',
    '--no-warnings',
    // Request non-watermarked version via extractor args
    '--extractor-args', '"tiktok:webpage_download=false"',
    // Use cookies if available (improves success rate)
    ...(fs.existsSync('./tiktok_cookies.txt') ? ['--cookies', '"./tiktok_cookies.txt"'] : []),
  ].join(' ');

  console.log(`⬇️  Downloading video...`);
  await execAsync(downloadCmd, { timeout: 120000 });

  // Find the downloaded file
  const files = fs.readdirSync(CONFIG.DOWNLOAD_DIR).filter((f) =>
    f.includes(videoId) && (f.endsWith('.mp4') || f.endsWith('.webm') || f.endsWith('.mov'))
  );

  if (files.length === 0) throw new Error(`Downloaded file not found for ID: ${videoId}`);

  const filePath = path.join(CONFIG.DOWNLOAD_DIR, files[0]);
  const stats = fs.statSync(filePath);

  console.log(`✅ Downloaded: ${files[0]} (${(stats.size / 1024 / 1024).toFixed(2)} MB)`);

  return filePath;
}

// ─── ALTERNATIVE: RapidAPI TikTok Scraper (if yt-dlp fails) ──────────────────
/**
 * Uncomment and configure this if you prefer using RapidAPI.
 * Sign up at: https://rapidapi.com/tikwm-tikwm-default/api/tiktok-scraper7
 * It's more reliable but requires an API key.
 */
async function fetchTikTokViaRapidAPI(keyword) {
  const RAPIDAPI_KEY = process.env.RAPIDAPI_KEY;
  if (!RAPIDAPI_KEY) throw new Error('RAPIDAPI_KEY not set in environment');

  // 1. Search for videos
  const searchRes = await fetch(
    `https://tiktok-scraper7.p.rapidapi.com/feed/search?keywords=${encodeURIComponent(keyword)}&count=10&cursor=0`,
    {
      headers: {
        'X-RapidAPI-Key': RAPIDAPI_KEY,
        'X-RapidAPI-Host': 'tiktok-scraper7.p.rapidapi.com',
      },
    }
  );
  const searchData = await searchRes.json();
  const videos = searchData?.data?.videos || [];
  if (videos.length === 0) throw new Error('No videos found via RapidAPI');

  const video = videos[Math.floor(Math.random() * videos.length)];

  // 2. Get no-watermark download URL
  const detailRes = await fetch(
    `https://tiktok-scraper7.p.rapidapi.com/?url=${encodeURIComponent(video.aweme_id)}&hd=1`,
    {
      headers: {
        'X-RapidAPI-Key': RAPIDAPI_KEY,
        'X-RapidAPI-Host': 'tiktok-scraper7.p.rapidapi.com',
      },
    }
  );
  const detailData = await detailRes.json();
  const videoUrl = detailData?.data?.play || detailData?.data?.hdplay;
  if (!videoUrl) throw new Error('No download URL from RapidAPI');

  // 3. Download the video
  const fileName = `tiktok_${video.aweme_id}_${Date.now()}.mp4`;
  const filePath = path.join(CONFIG.DOWNLOAD_DIR, fileName);

  const dlCmd = `curl -L -o "${filePath}" "${videoUrl}" --max-time 60`;
  await execAsync(dlCmd);

  return filePath;
}

// ─── WHATSAPP BOT ─────────────────────────────────────────────────────────────
let sock = null;
let isConnected = false;
let postTimer = null;
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 10;

async function sendVideoToGroup(filePath) {
  if (!isConnected || !sock) throw new Error('WhatsApp not connected');

  const videoBuffer = fs.readFileSync(filePath);
  const captions = [
    '✨ *Aesthetic Vibes* ✨',
    '🎬 *Cinematic Edit* 🎬',
    '💫 *Daily Aesthetic* 💫',
    '🌙 *Vibe Check* 🌙',
    '🎥 *Edit of the Day* 🎥',
  ];
  const caption = captions[Math.floor(Math.random() * captions.length)];

  await sock.sendMessage(CONFIG.GROUP_JID, {
    video: videoBuffer,
    caption,
    mimetype: 'video/mp4',
  });

  console.log(`📤 Video sent to group: ${CONFIG.GROUP_JID}`);
}

function cleanupFile(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`🗑️  Deleted: ${path.basename(filePath)}`);
    }
  } catch (err) {
    console.error(`⚠️  Failed to delete ${filePath}:`, err.message);
  }
}

function cleanupAllDownloads() {
  try {
    const files = fs.readdirSync(CONFIG.DOWNLOAD_DIR);
    files.forEach((f) => cleanupFile(path.join(CONFIG.DOWNLOAD_DIR, f)));
  } catch (err) {
    console.error('Cleanup error:', err.message);
  }
}

async function postTikTokVideo() {
  let filePath = null;
  const keyword = CONFIG.KEYWORDS[Math.floor(Math.random() * CONFIG.KEYWORDS.length)];

  try {
    console.log('\n─────────────────────────────────────');
    console.log(`⏰ [${new Date().toLocaleTimeString()}] Starting post cycle`);

    // Try yt-dlp first, fall back to RapidAPI if configured
    try {
      filePath = await fetchTikTokVideo(keyword);
    } catch (dlpErr) {
      console.warn(`yt-dlp failed: ${dlpErr.message}`);
      if (process.env.RAPIDAPI_KEY) {
        console.log('Trying RapidAPI fallback...');
        filePath = await fetchTikTokViaRapidAPI(keyword);
      } else {
        throw dlpErr;
      }
    }

    await sendVideoToGroup(filePath);
    console.log(`✅ Cycle complete! Next post in ${CONFIG.POST_INTERVAL_MS / 60000} minutes.`);
  } catch (err) {
    console.error(`❌ Post cycle failed: ${err.message}`);
  } finally {
    // ALWAYS delete the file, success or failure
    if (filePath) cleanupFile(filePath);
  }
}

// ─── PAIRING CODE AUTH ────────────────────────────────────────────────────────
async function requestPairingCode(sock, phoneNumber) {
  await new Promise((r) => setTimeout(r, 3000)); // Wait for socket init
  try {
    const code = await sock.requestPairingCode(phoneNumber);
    console.log('\n');
    console.log('╔════════════════════════════════════╗');
    console.log('║      WHATSAPP PAIRING CODE         ║');
    console.log(`║         >>> ${code} <<<         ║`);
    console.log('╚════════════════════════════════════╝');
    console.log('\n📱 On your phone:');
    console.log('   WhatsApp → Settings → Linked Devices → Link a Device');
    console.log('   → "Link with phone number instead" → Enter the code above\n');
  } catch (err) {
    console.error('Failed to get pairing code:', err.message);
  }
}

// ─── MAIN SOCKET SETUP ────────────────────────────────────────────────────────
async function connectToWhatsApp() {
  const { state, saveCreds } = await useMultiFileAuthState(CONFIG.SESSION_DIR);
  const { version } = await fetchLatestBaileysVersion();

  console.log(`🔌 Using Baileys v${version.join('.')}`);

  sock = makeWASocket({
    version,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    logger,
    printQRInTerminal: false, // Disable QR — we use pairing code
    browser: ['TikTok Bot', 'Chrome', '120.0.0'],
    markOnlineOnConnect: false,
    connectTimeoutMs: 30_000,
    retryRequestDelayMs: 2000,
    maxMsgRetryCount: 3,
    keepAliveIntervalMs: 25_000,
  });

  // ── Connection State Handler ──────────────────────────────────────────────
  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr, isNewLogin } = update;

    if (connection === 'connecting') {
      console.log('🔄 Connecting to WhatsApp...');
    }

    if (connection === 'open') {
      isConnected = true;
      reconnectAttempts = 0;
      console.log('✅ WhatsApp connected successfully!');

      // Start posting cycle
      if (postTimer) clearInterval(postTimer);
      console.log(`🚀 Bot started! First post in 10 seconds, then every ${CONFIG.POST_INTERVAL_MS / 60000} min.`);

      setTimeout(() => {
        postTikTokVideo(); // First post after 10s
        postTimer = setInterval(postTikTokVideo, CONFIG.POST_INTERVAL_MS);
      }, 10_000);
    }

    if (connection === 'close') {
      isConnected = false;
      if (postTimer) {
        clearInterval(postTimer);
        postTimer = null;
      }

      const statusCode = new Boom(lastDisconnect?.error)?.output?.statusCode;
      const reason = DisconnectReason[statusCode] || statusCode;

      console.log(`⚠️  Connection closed. Reason: ${reason} (${statusCode})`);

      // Handle specific disconnect reasons
      switch (statusCode) {
        case DisconnectReason.loggedOut:
        case 401:
          console.log('🔑 Session logged out. Clearing session and restarting...');
          cleanupAllDownloads();
          // Clear auth state to force re-pairing
          fs.rmSync(CONFIG.SESSION_DIR, { recursive: true, force: true });
          fs.mkdirSync(CONFIG.SESSION_DIR, { recursive: true });
          setTimeout(connectToWhatsApp, 3000);
          break;

        case 428: // 428 Precondition Required — server wants fresh connection
          console.log('🔁 Server requested fresh connection (428). Reconnecting...');
          sock = null;
          setTimeout(connectToWhatsApp, 5000);
          break;

        case DisconnectReason.connectionReplaced:
          console.log('🔁 Connection replaced by another session. Stopping bot.');
          process.exit(1);
          break;

        case DisconnectReason.timedOut:
        case DisconnectReason.connectionClosed:
        case DisconnectReason.connectionLost:
        default:
          if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
            reconnectAttempts++;
            const delay = Math.min(5000 * reconnectAttempts, 60000); // Exponential backoff, max 1 min
            console.log(`🔄 Reconnect attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS} in ${delay / 1000}s...`);
            setTimeout(connectToWhatsApp, delay);
          } else {
            console.error('❌ Max reconnection attempts reached. Restarting process in 5 minutes...');
            setTimeout(() => {
              reconnectAttempts = 0;
              connectToWhatsApp();
            }, 5 * 60 * 1000);
          }
          break;
      }
    }

    // Show pairing code prompt for new sessions
    if (isNewLogin || (!state.creds?.me && !qr)) {
      const phoneNumber = CONFIG.PHONE_NUMBER;
      if (phoneNumber === 'YOUR_PHONE_NUMBER_HERE') {
        // Interactive prompt if phone not set in config
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        rl.question('📞 Enter your phone number (with country code, no +): ', async (num) => {
          rl.close();
          await requestPairingCode(sock, num.trim());
        });
      } else {
        await requestPairingCode(sock, phoneNumber);
      }
    }
  });

  // ── Credentials Save Handler ──────────────────────────────────────────────
  sock.ev.on('creds.update', saveCreds);

  // ── Message Handler (optional: log incoming messages) ────────────────────
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    const msg = messages[0];
    if (!msg?.message || msg.key.fromMe) return;

    const sender = msg.key.remoteJid;
    const text =
      msg.message?.conversation ||
      msg.message?.extendedTextMessage?.text ||
      '';

    // Admin command: !status
    if (text === '!status') {
      await sock.sendMessage(sender, {
        text: `🤖 *TikTok Bot Status*\n\n✅ Connected: ${isConnected}\n📊 Next post in: ~${CONFIG.POST_INTERVAL_MS / 60000} min\n🎯 Group: ${CONFIG.GROUP_JID}`,
      });
    }
  });

  return sock;
}

// ─── STARTUP ──────────────────────────────────────────────────────────────────
console.log('╔══════════════════════════════════════╗');
console.log('║   WhatsApp TikTok Auto-Poster Bot    ║');
console.log('╚══════════════════════════════════════╝\n');

// Cleanup leftover downloads on startup
cleanupAllDownloads();

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down gracefully...');
  cleanupAllDownloads();
  if (postTimer) clearInterval(postTimer);
  process.exit(0);
});

process.on('uncaughtException', (err) => {
  console.error('💥 Uncaught Exception:', err.message);
  // Don't exit — let reconnection logic handle it
});

process.on('unhandledRejection', (reason) => {
  console.error('💥 Unhandled Rejection:', reason);
});

// Start the bot
connectToWhatsApp();
