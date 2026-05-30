const fs = require('fs');

const root = JSON.parse(fs.readFileSync('parsed_shoebox.json', 'utf8'));

console.log('Main keys:', Object.keys(root));
if (root.data) {
  console.log('root.data keys:', Object.keys(root.data));
}

// Let's search recursively for keys that look like songs or tracks
let foundSamples = 0;
function deepSearch(obj, path = 'root') {
  if (!obj || typeof obj !== 'object') return;
  
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      deepSearch(obj[i], `${path}[${i}]`);
    }
    return;
  }
  
  // Check if this object represents a song/track
  if (obj.type === 'songs' || obj.type === 'song' || obj.type === 'music-videos') {
    console.log(`\nFound track object at: ${path}`);
    console.log('ID:', obj.id);
    console.log('Type:', obj.type);
    if (obj.attributes) {
      console.log('Name:', obj.attributes.name);
      console.log('Artist:', obj.attributes.artistName);
      console.log('Album:', obj.attributes.albumName);
      console.log('Duration:', obj.attributes.durationInMillis);
      if (obj.attributes.artwork) {
        console.log('Artwork URL:', obj.attributes.artwork.url);
      }
    } else {
      console.log('Attributes: None');
    }
    foundSamples++;
    if (foundSamples >= 3) {
      console.log('Found 3 samples, stopping search.');
      process.exit(0);
    }
  }

  // Recurse into properties
  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      deepSearch(obj[key], `${path}.${key}`);
    }
  }
}

deepSearch(root);
console.log('Search finished.');
