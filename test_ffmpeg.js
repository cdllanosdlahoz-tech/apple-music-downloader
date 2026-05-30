const ffmpegPath = require('ffmpeg-static');
console.log('Static FFmpeg path:', ffmpegPath);

const { execSync } = require('child_process');
try {
  const version = execSync(`"${ffmpegPath}" -version`, { encoding: 'utf8' });
  console.log('FFmpeg version successfully run!');
  console.log(version.split('\n')[0]);
} catch (e) {
  console.error('Error running static ffmpeg:', e.message);
}
