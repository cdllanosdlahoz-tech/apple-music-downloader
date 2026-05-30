const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');
const path = require('path');
const { spawn, exec } = require('child_process');
const nodeID3 = require('node-id3');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '.')));

// Paths
const downloadsDir = path.join(__dirname, 'downloads');
const binDir = path.join(__dirname, 'bin');
const isWindows = process.platform === 'win32';
const ytDlpPath = isWindows ? path.join(binDir, 'yt-dlp.exe') : path.join(binDir, 'yt-dlp');
const ffmpegPath = require('ffmpeg-static');

// Ensure directories exist
if (!fs.existsSync(downloadsDir)) {
  fs.mkdirSync(downloadsDir, { recursive: true });
}
if (!fs.existsSync(binDir)) {
  fs.mkdirSync(binDir, { recursive: true });
}

// Global active download queue state
let downloadQueue = [];
let activeDownloads = new Map(); // Track child processes by track index
let completedCount = 0;
let failedCount = 0;
let isDownloading = false;

// SSE Client list
let sseClients = [];

// Helper to download yt-dlp if not present
async function ensureYtDlp() {
  if (fs.existsSync(ytDlpPath)) {
    console.log('[Setup] yt-dlp binary is already installed.');
    return;
  }

  console.log('[Setup] Downloading yt-dlp for ' + process.platform + '...');
  let url = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp';
  if (isWindows) {
    url += '.exe';
  }

  try {
    const response = await axios({
      method: 'GET',
      url: url,
      responseType: 'stream'
    });

    const writer = fs.createWriteStream(ytDlpPath);
    response.data.pipe(writer);

    await new Promise((resolve, reject) => {
      writer.on('finish', () => {
        console.log('[Setup] yt-dlp downloaded successfully.');
        if (!isWindows) {
          fs.chmodSync(ytDlpPath, '755'); // Make executable on Linux/Mac
        }
        resolve();
      });
      writer.on('error', (err) => {
        console.error('[Setup] Error writing yt-dlp:', err);
        reject(err);
      });
    });
  } catch (err) {
    console.error('[Setup] Failed to download yt-dlp:', err.message);
  }
}

// Broadcast updates to all SSE clients
function broadcastEvent(event, data) {
  sseClients.forEach(client => {
    client.write('event: ' + event + '\n');
    client.write('data: ' + JSON.stringify(data) + '\n\n');
  });
}

// SSE Connection Endpoint
app.get('/api/events', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  });

  // Send immediate heartbeat/welcome
  res.write('event: connected\ndata: {"connected": true}\n\n');

  sseClients.push(res);
  console.log('[SSE] Client connected. Total clients: ' + sseClients.length);

  req.on('close', () => {
    sseClients = sseClients.filter(c => c !== res);
    console.log('[SSE] Client disconnected. Total clients: ' + sseClients.length);
  });
});

// Serve downloaded files
app.get('/api/download/:filename', (req, res) => {
  const filePath = path.join(downloadsDir, req.params.filename);
  if (fs.existsSync(filePath)) {
    res.download(filePath);
  } else {
    res.status(404).send('Archivo no encontrado');
  }
});

// Parse Apple Music playlist HTML
app.post('/api/load-playlist', async (req, res) => {
  const { url } = req.body;
  if (!url) {
    return res.status(400).json({ error: 'Falta la URL de la playlist' });
  }

  console.log('[Catalog] Loading Apple Music playlist:', url);

  try {
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8'
      }
    });

    const $ = cheerio.load(response.data);

    // Extract server data script containing playlist info
    const serverDataScript = $('#serialized-server-data');
    if (!serverDataScript.length) {
      return res.status(400).json({ error: 'No se pudo encontrar los datos de la playlist. AsegÃºrate de que sea una URL de Apple Music pÃºblica.' });
    }

    const serverData = JSON.parse(serverDataScript.html());
    const d0 = serverData.data['0'];
    if (!d0 || !d0.data || !d0.data.sections) {
      return res.status(400).json({ error: 'La estructura de datos de la pÃ¡gina no coincide con una playlist.' });
    }

    let playlistName = 'Apple Music Playlist';
    let curator = 'Desconocido';
    let tracks = [];

    // Parse sections
    d0.data.sections.forEach(sec => {
      // Playlist metadata header
      if (sec.itemKind === 'containerDetailHeaderLockup' && sec.items && sec.items[0]) {
        playlistName = sec.items[0].title || playlistName;
        if (sec.items[0].subtitleLinks && sec.items[0].subtitleLinks[0]) {
          curator = sec.items[0].subtitleLinks[0].title || curator;
        }
      }
      
      // Tracklist items
      if (sec.itemKind === 'trackLockup' && sec.items) {
        sec.items.forEach(item => {
          const title = item.title;
          const artist = item.artistName || (item.subtitleLinks && item.subtitleLinks[0] && item.subtitleLinks[0].title) || 'Artista Desconocido';
          const durationMs = item.duration || 0;
          const durationSec = Math.round(durationMs / 1000);

          let album = 'Ãlbum Desconocido';
          if (item.tertiaryLinks && item.tertiaryLinks[0]) {
            album = item.tertiaryLinks[0].title;
          }

          let artworkUrl = '';
          if (item.artwork && item.artwork.dictionary && item.artwork.dictionary.url) {
            artworkUrl = item.artwork.dictionary.url
              .replace('{w}', '600')
              .replace('{h}', '600')
              .replace('{f}', 'jpg');
          }

          tracks.push({
            title,
            artist,
            album,
            duration: durationSec,
            artwork: artworkUrl
          });
        });
      }
    });

    console.log('[Catalog] Parsed "' + playlistName + '" by "' + curator + '". Total songs: ' + tracks.length);
    return res.json({
      success: true,
      playlistName,
      curator,
      trackCount: tracks.length,
      tracks
    });

  } catch (err) {
    console.error('[Catalog] Error parsing playlist:', err.message);
    return res.status(500).json({ error: 'Error al cargar la playlist: ' + err.message });
  }
});

// Single song downloader helper
async function downloadTrack(track, index) {
  return new Promise((resolve) => {
    // Escape invalid characters in filenames
    const safeTitle = track.title.replace(/[\\/:*?"<>|]/g, '');
    const safeArtist = track.artist.replace(/[\\/:*?"<>|]/g, '');
    const baseFilename = safeArtist + ' - ' + safeTitle;
    const outputFilename = baseFilename + '.mp3';
    const outputPathTemplate = path.join(downloadsDir, baseFilename + '.%(ext)s');
    const finalMp3Path = path.join(downloadsDir, outputFilename);

    // Check if it already exists to skip or delete
    if (fs.existsSync(finalMp3Path)) {
      console.log('[Queue] File already exists: ' + finalMp3Path + '. Overwriting...');
      try {
        fs.unlinkSync(finalMp3Path);
      } catch (err) {
        console.error('[Queue] Failed to delete existing file: ' + err.message);
      }
    }

    broadcastEvent('progress', {
      index,
      status: 'searching',
      statusText: 'Buscando en YouTube...',
      percent: 0
    });

    const query = 'ytsearch1:' + track.artist + ' - ' + track.title + ' audio';
    const args = [
      '--extract-audio',
      '--audio-format', 'mp3',
      '--audio-quality', '0',
      '--ffmpeg-location', ffmpegPath,
      '-o', outputPathTemplate,
      query
    ];

    const child = spawn(ytDlpPath, args);
    activeDownloads.set(index, child);

    child.stdout.on('data', (data) => {
      const line = data.toString().trim();

      // Parse download percentage
      const percentMatch = line.match(/\[download\]\s+(\d+(\.\d+)?)%/);
      if (percentMatch) {
        const percent = parseFloat(percentMatch[1]);
        broadcastEvent('progress', {
          index,
          status: 'downloading',
          statusText: 'Descargando audio...',
          percent
        });
      }

      // Parse ffmpeg conversion phase
      if (line.includes('[ExtractAudio]')) {
        broadcastEvent('progress', {
          index,
          status: 'converting',
          statusText: 'Convirtiendo a MP3...',
          percent: 95
        });
      }
    });

    child.stderr.on('data', (data) => {
      console.log('[yt-dlp stderr index ' + index + ']:', data.toString().trim());
    });

    child.on('close', async (code) => {
      activeDownloads.delete(index);

      if (code !== 0 || !fs.existsSync(finalMp3Path)) {
        console.error('[Queue] yt-dlp failed for index ' + index + ' with exit code ' + code);
        broadcastEvent('progress', {
          index,
          status: 'failed',
          statusText: 'Error en la descarga',
          percent: 0,
          error: 'yt-dlp fallÃ³ con cÃ³digo ' + code
        });
        failedCount++;
        resolve(false);
        return;
      }

      // Embed metadata and cover art
      try {
        broadcastEvent('progress', {
          index,
          status: 'metadata',
          statusText: 'Guardando metadatos...',
          percent: 98
        });

        let artworkBuffer = null;
        if (track.artwork) {
          try {
            const artRes = await axios.get(track.artwork, { responseType: 'arraybuffer', timeout: 8000 });      
            artworkBuffer = Buffer.from(artRes.data);
          } catch (artErr) {
            console.warn('[Queue] Failed to download artwork for index ' + index + ':', artErr.message);
          }
        }
        
        const tags = {
          title: track.title,
          artist: track.artist,
          album: track.album
        };

        if (artworkBuffer) {
          tags.image = {
            mime: "image/jpeg",
            type: {
              id: 3,
              name: "front cover"
            },
            description: "Artwork",
            imageBuffer: artworkBuffer
          };
        }

        const success = nodeID3.write(tags, finalMp3Path);
        if (success) {
          console.log('[Queue] Saved ID3 tags to MP3: ' + baseFilename);
        } else {
          console.warn('[Queue] node-id3 returned false when writing tags to: ' + baseFilename);
        }

        broadcastEvent('progress', {
          index,
          status: 'completed',
          statusText: 'Completado',
          percent: 100,
          filename: outputFilename
        });
        completedCount++;
        resolve(true);

      } catch (err) {
        console.error('[Queue] Error saving tags for index ' + index + ':', err.message);
        broadcastEvent('progress', {
          index,
          status: 'completed',
          statusText: 'Completado (sin metadatos)',
          percent: 100,
          filename: outputFilename
        });
        completedCount++;
        resolve(true);
      }
    });
  });
}

// Queue management process
async function processQueue() {
  if (isDownloading || downloadQueue.length === 0) return;

  isDownloading = true;
  completedCount = 0;
  failedCount = 0;

  broadcastEvent('queue-start', {
    total: downloadQueue.length
  });

  // Download with concurrency limit of 2
  const concurrencyLimit = 2;
  const queueToProcess = [...downloadQueue]; // clone queue

  let activePromises = [];

  for (let i = 0; i < queueToProcess.length; i++) {
    if (!isDownloading) break; // Check if stopped

    const trackTask = queueToProcess[i];

    const promise = downloadTrack(trackTask.track, trackTask.index).then(() => {
      // Remove itself from active promises when done
      activePromises = activePromises.filter(p => p !== promise);

      // Update global counts
      broadcastEvent('queue-stats', {
        completed: completedCount,
        failed: failedCount,
        total: downloadQueue.length
      });
    });

    activePromises.push(promise);

    // If we reached the limit, wait for at least one to finish before spawning another
    if (activePromises.length >= concurrencyLimit) {
      await Promise.race(activePromises);
    }
  }

  // Wait for all remaining active downloads to complete
  await Promise.all(activePromises);

  isDownloading = false;
  downloadQueue = [];
  activeDownloads.clear();

  broadcastEvent('queue-complete', {
    completed: completedCount,
    failed: failedCount
  });
  console.log('[Queue] Download finished! Completed: ' + completedCount + ', Failed: ' + failedCount);
}

// Start queue downloads
app.post('/api/start-downloads', (req, res) => {
  const { tracks } = req.body;
  if (!tracks || !Array.isArray(tracks)) {
    return res.status(400).json({ error: 'Falta la lista de canciones' });
  }

  if (isDownloading) {
    return res.status(400).json({ error: 'Ya hay una descarga en curso.' });
  }

  // Prepare queue
  downloadQueue = tracks.map((track, index) => ({ track, index }));
  console.log('[Queue] Added ' + downloadQueue.length + ' tracks to download queue.');

  // Run asynchronously
  processQueue();

  res.json({ success: true, message: 'Descargas iniciadas en cola.' });
});

// Stop queue downloads
app.post('/api/stop-downloads', (req, res) => {
  console.log('[Queue] Stopping all downloads...');
  isDownloading = false;
  downloadQueue = [];

  // Kill all active yt-dlp child processes
  activeDownloads.forEach((child, index) => {
    try {
      console.log('[Queue] Killing active process for index ' + index);
      child.kill('SIGKILL');
    } catch (err) {
      console.error('Error killing process for index ' + index + ':', err.message);
    }
  });

  activeDownloads.clear();

  broadcastEvent('queue-stopped', {
    message: 'Descargas canceladas por el usuario.'
  });

  res.json({ success: true, message: 'Descargas detenidas con Ã©xito.' });
});

// Open downloads folder in Windows explorer (Local only)
app.post('/api/open-folder', (req, res) => {
  if (isWindows) {
    console.log('[System] Opening downloads folder:', downloadsDir);
    exec('start "" "' + downloadsDir + '"', (err) => {
      if (err) {
        console.error('Failed to open downloads folder:', err.message);
        return res.status(500).json({ error: 'No se pudo abrir la carpeta.' });
      }
      res.json({ success: true });
    });
  } else {
    res.status(400).json({ error: 'Esta funciÃ³n solo estÃ¡ disponible localmente en Windows.' });
  }
});

// Get downloads folder path
app.get('/api/folder-path', (req, res) => {
  res.json({ path: downloadsDir });
});

// Initialize server
async function init() {
  await ensureYtDlp();
  app.listen(PORT, () => {
    console.log('====================================================');
    console.log(' Apple Music Downloader Server running!');
    console.log(' URL: http://localhost:' + PORT);
    console.log(' Downloads folder: ' + downloadsDir);
    console.log('====================================================');
  });
}

init();
