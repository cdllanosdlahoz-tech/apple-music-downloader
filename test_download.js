const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const nodeID3 = require('node-id3');
const axios = require('axios');

const ytDlpPath = path.join(__dirname, 'bin', 'yt-dlp.exe');
const ffmpegPath = require('ffmpeg-static');

async function testDownload() {
  const track = {
    title: "As It Was (Harry Styles Cover)",
    artist: "Aime Simone",
    album: "As It Was (Harry Styles Cover)",
    duration: 192,
    artwork: "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/fc/f6/5c/fcf65cf0-4418-4499-6c2b-55368850e732/5056556111238_cover.jpg/600x600bb.jpg"
  };
  
  const downloadsDir = path.join(__dirname, 'downloads');
  if (!fs.existsSync(downloadsDir)) {
    fs.mkdirSync(downloadsDir, { recursive: true });
  }
  
  // Safe filename
  const safeTitle = track.title.replace(/[\\/:*?"<>|]/g, '');
  const safeArtist = track.artist.replace(/[\\/:*?"<>|]/g, '');
  const outputFilename = `${safeArtist} - ${safeTitle}`;
  const outputPathTemplate = path.join(downloadsDir, `${outputFilename}.%(ext)s`);
  const finalMp3Path = path.join(downloadsDir, `${outputFilename}.mp3`);
  
  if (fs.existsSync(finalMp3Path)) {
    fs.unlinkSync(finalMp3Path);
  }
  
  console.log(`Searching and downloading: ${track.artist} - ${track.title}...`);
  const query = `ytsearch1:${track.artist} - ${track.title} audio`;
  
  const args = [
    '--extract-audio',
    '--audio-format', 'mp3',
    '--audio-quality', '0',
    '--ffmpeg-location', ffmpegPath,
    '-o', outputPathTemplate,
    query
  ];
  
  console.log('Running:', ytDlpPath, args.join(' '));
  
  const child = spawn(ytDlpPath, args);
  
  child.stdout.on('data', (data) => {
    const line = data.toString().trim();
    if (line) {
      console.log('[yt-dlp out]:', line);
    }
  });
  
  child.stderr.on('data', (data) => {
    console.error('[yt-dlp err]:', data.toString().trim());
  });
  
  child.on('close', async (code) => {
    console.log(`yt-dlp exited with code ${code}`);
    if (code === 0 && fs.existsSync(finalMp3Path)) {
      console.log('Success! File downloaded at:', finalMp3Path);
      
      // Let's download the artwork and embed metadata
      try {
        console.log('Downloading artwork...');
        const artworkResponse = await axios.get(track.artwork, { responseType: 'arraybuffer' });
        const artworkBuffer = Buffer.from(artworkResponse.data);
        
        console.log('Writing ID3 tags...');
        const tags = {
          title: track.title,
          artist: track.artist,
          album: track.album,
          image: {
            mime: "image/jpeg",
            type: {
              id: 3,
              name: "front cover"
            },
            description: "Artwork",
            imageBuffer: artworkBuffer,
          }
        };
        
        const success = nodeID3.write(tags, finalMp3Path);
        console.log('ID3 tags written successfully:', success);
        
        // Read tags back to verify
        const readTags = nodeID3.read(finalMp3Path);
        console.log('Verified tags in file:');
        console.log('Title:', readTags.title);
        console.log('Artist:', readTags.artist);
        console.log('Album:', readTags.album);
        console.log('Has Artwork:', !!readTags.image);
      } catch (err) {
        console.error('Error writing tags:', err.message);
      }
    } else {
      console.error('Download failed or file not found!');
    }
  });
}

testDownload();
