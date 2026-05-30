const axios = require('axios');
const fs = require('fs');

async function save() {
  const url = 'https://music.apple.com/us/playlist/surf-club/pl.u-vBAjtjNW60';
  try {
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    fs.writeFileSync('playlist_sample.html', response.data);
    console.log('HTML saved to playlist_sample.html, length:', response.data.length);
  } catch (err) {
    console.error('Error:', err.message);
  }
}

save();
