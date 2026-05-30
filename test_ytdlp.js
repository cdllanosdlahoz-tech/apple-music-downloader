const { execSync } = require('child_process');
const path = require('path');

const ytDlpPath = path.join(__dirname, 'bin', 'yt-dlp.exe');
console.log('yt-dlp path:', ytDlpPath);

try {
  const version = execSync(`"${ytDlpPath}" --version`, { encoding: 'utf8' });
  console.log('yt-dlp version successfully run!');
  console.log(version.trim());
} catch (e) {
  console.error('Error running yt-dlp:', e.message);
}
