const axios = require('axios');
const cheerio = require('cheerio');

async function test() {
  const url = 'https://music.apple.com/us/playlist/surf-club/pl.u-vBAjtjNW60';
  try {
    console.log('Fetching playlist...');
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    console.log('Status:', response.status);
    const $ = cheerio.load(response.data);
    
    // Look for ld+json scripts
    console.log('Searching for application/ld+json...');
    const ldJsonScripts = $('script[type="application/ld+json"]');
    console.log('Found scripts:', ldJsonScripts.length);
    
    ldJsonScripts.each((i, el) => {
      try {
        const json = JSON.parse($(el).html());
        console.log(`Script ${i} Type:`, json['@type']);
        if (json['@type'] === 'MusicPlaylist' || json['@type'] === 'ItemList') {
          console.log('Playlist structure found!');
          console.log('Keys:', Object.keys(json));
          if (json.name) console.log('Playlist Name:', json.name);
          if (json.track) {
            console.log('Tracks count in json.track:', json.track.length);
            console.log('First track sample:', JSON.stringify(json.track[0], null, 2));
          } else if (json.itemListElement) {
            console.log('Items count in itemListElement:', json.itemListElement.length);
            console.log('First item sample:', JSON.stringify(json.itemListElement[0], null, 2));
          }
        }
      } catch (err) {
        console.error('Error parsing script:', err.message);
      }
    });

    // Let's also look for custom elements if ld+json isn't what we expect
    console.log('Searching for meta tags...');
    console.log('Title:', $('title').text());
    console.log('OG Title:', $('meta[property="og:title"]').attr('content'));
    
  } catch (error) {
    console.error('Error fetching playlist:', error.message);
  }
}

test();
