const axios = require('axios');
const fs = require('fs');
const path = require('path');

async function downloadYtDlp() {
  const binDir = path.join(__dirname, 'bin');
  if (!fs.existsSync(binDir)) {
    fs.mkdirSync(binDir, { recursive: true });
  }
  
  const ytDlpPath = path.join(binDir, 'yt-dlp.exe');
  
  // If it already exists, check if it works
  if (fs.existsSync(ytDlpPath)) {
    console.log('yt-dlp.exe already exists at:', ytDlpPath);
    return ytDlpPath;
  }
  
  console.log('Downloading yt-dlp.exe from official repository...');
  const url = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe';
  
  try {
    const response = await axios({
      method: 'GET',
      url: url,
      responseType: 'stream'
    });
    
    const writer = fs.createWriteStream(ytDlpPath);
    
    let downloadedBytes = 0;
    const totalBytes = parseInt(response.headers['content-length'], 10) || 0;
    
    response.data.on('data', (chunk) => {
      downloadedBytes += chunk.length;
      if (totalBytes > 0) {
        const percent = ((downloadedBytes / totalBytes) * 100).toFixed(1);
        process.stdout.write(`\rDownloading: ${percent}% (${(downloadedBytes / 1024 / 1024).toFixed(2)} MB / ${(totalBytes / 1024 / 1024).toFixed(2)} MB)`);
      } else {
        process.stdout.write(`\rDownloading: ${(downloadedBytes / 1024 / 1024).toFixed(2)} MB`);
      }
    });
    
    response.data.pipe(writer);
    
    return new Promise((resolve, reject) => {
      writer.on('finish', () => {
        console.log('\nDownload complete! Saved to:', ytDlpPath);
        resolve(ytDlpPath);
      });
      writer.on('error', (err) => {
        console.error('\nError writing yt-dlp.exe:', err.message);
        reject(err);
      });
    });
  } catch (err) {
    console.error('Error downloading yt-dlp.exe:', err.message);
    throw err;
  }
}

downloadYtDlp();
