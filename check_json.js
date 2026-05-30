const fs = require('fs');
const cheerio = require('cheerio');

const html = fs.readFileSync('playlist_sample.html', 'utf8');
const $ = cheerio.load(html);

console.log('Searching for script tags with id containing shoebox or server-data...');
$('script').each((i, el) => {
  const id = $(el).attr('id') || '';
  if (id.includes('shoebox') || id.includes('server-data') || id.includes('music-api')) {
    console.log(`Found Script ID: ${id}`);
    const content = $(el).html();
    console.log(`Content length: ${content.length}`);
    try {
      const data = JSON.parse(content);
      console.log('Successfully parsed JSON!');
      fs.writeFileSync('parsed_shoebox.json', JSON.stringify(data, null, 2));
      console.log('Saved to parsed_shoebox.json');
    } catch (e) {
      console.log('Error parsing JSON from script content:', e.message);
    }
  }
});

// Let's also check if there is an index script or data embedded in any script
$('script').each((i, el) => {
  const content = $(el).html();
  if (content.includes('\"tracks\"') || content.includes('\"songs\"') || content.includes('playlistTracks')) {
    console.log(`Script ${i} matches tracks/songs! Length: ${content.length}`);
    if (content.length > 5000 && content.length < 500000) {
      fs.writeFileSync(`parsed_script_${i}.js`, content);
      console.log(`Saved Script ${i} to parsed_script_${i}.js`);
    }
  }
});
