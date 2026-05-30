const axios = require("axios");
const cheerio = require("cheerio");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const nodeID3 = require("node-id3");

const url = process.argv[2];
if (!url) {
  console.error("Error: Debes proporcionar una URL de Apple Music.");
  process.exit(1);
}

const downloadsDir = path.join(__dirname, "downloads");
const binDir = path.join(__dirname, "bin");
const isWindows = process.platform === "win32";
const ytDlpPath = isWindows ? path.join(binDir, "yt-dlp.exe") : path.join(binDir, "yt-dlp");
const ffmpegPath = "ffmpeg"; // GitHub Actions has it in PATH

if (!fs.existsSync(downloadsDir)) fs.mkdirSync(downloadsDir);
if (!fs.existsSync(binDir)) fs.mkdirSync(binDir);

async function ensureYtDlp() {
  if (fs.existsSync(ytDlpPath)) return;
  console.log("Descargando yt-dlp...");
  let dlUrl = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp";
  if (isWindows) dlUrl += ".exe";
  const response = await axios({ method: "GET", url: dlUrl, responseType: "stream" });
  const writer = fs.createWriteStream(ytDlpPath);
  response.data.pipe(writer);
  return new Promise((resolve) => {
    writer.on("finish", () => {
      if (!isWindows) fs.chmodSync(ytDlpPath, "755");
      resolve();
    });
  });
}

async function run() {
  await ensureYtDlp();
  console.log("Analizando playlist...");
  try {
    const response = await axios.get(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    const $ = cheerio.load(response.data);
    const serverData = JSON.parse($("#serialized-server-data").html());
    const tracks = [];
    const d0 = serverData.data["0"];
    
    d0.data.sections.forEach(sec => {
      if (sec.itemKind === "trackLockup" && sec.items) {
        sec.items.forEach(item => {
          tracks.push({
            title: item.title,
            artist: item.artistName,
            album: item.tertiaryLinks?.[0]?.title || "Desconocido",
            artwork: item.artwork?.dictionary?.url?.replace("{w}", "600").replace("{h}", "600").replace("{f}", "jpg")
          });
        });
      }
    });

    console.log(`Encontradas ${tracks.length} canciones. Iniciando descarga...`);

    for (const track of tracks) {
      console.log(`Descargando: ${track.artist} - ${track.title}`);
      const safeName = `${track.artist} - ${track.title}`.replace(/[\\/:*?"<>|]/g, "");
      const finalPath = path.join(downloadsDir, `${safeName}.mp3`);
      
      await new Promise((resolve) => {
        const child = spawn(ytDlpPath, [
          "--extract-audio", "--audio-format", "mp3", "--audio-quality", "0",
          "--ffmpeg-location", ffmpegPath, "-o", path.join(downloadsDir, `${safeName}.%(ext)s`),
          `ytsearch1:${track.artist} - ${track.title} audio`
        ]);
        child.on("close", resolve);
      });

      if (fs.existsSync(finalPath)) {
        let artworkBuffer = null;
        if (track.artwork) {
          try {
            const artRes = await axios.get(track.artwork, { responseType: "arraybuffer", timeout: 5000 });
            artworkBuffer = Buffer.from(artRes.data);
          } catch {}
        }
        nodeID3.write({ title: track.title, artist: track.artist, album: track.album, image: artworkBuffer ? { mime: "image/jpeg", type: { id: 3, name: "front cover" }, description: "Artwork", imageBuffer: artworkBuffer } : undefined }, finalPath);
      }
    }
    console.log("¡Todo descargado con éxito!");
  } catch (err) {
    console.error("Error crítico:", err.message);
  }
}

run();
