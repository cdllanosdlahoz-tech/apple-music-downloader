const fs = require('fs');

const root = JSON.parse(fs.readFileSync('parsed_shoebox.json', 'utf8'));
const sections = root.data['0'].data.sections;

const tracks = [];
sections.forEach(sec => {
  if (sec.itemKind === 'trackLockup' && sec.items) {
    sec.items.forEach(item => {
      const title = item.title;
      const artist = item.artistName || (item.subtitleLinks && item.subtitleLinks[0] && item.subtitleLinks[0].title) || 'Unknown Artist';
      const durationMs = item.duration || 0;
      const durationSec = Math.round(durationMs / 1000);
      
      // Album is usually in tertiaryLinks
      let album = 'Unknown Album';
      if (item.tertiaryLinks && item.tertiaryLinks[0]) {
        album = item.tertiaryLinks[0].title;
      }
      
      // Artwork url template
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

console.log(`Total tracks extracted: ${tracks.length}`);
console.log('First 5 tracks:');
console.log(JSON.stringify(tracks.slice(0, 5), null, 2));
