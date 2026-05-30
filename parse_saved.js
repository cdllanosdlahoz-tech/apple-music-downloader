const fs = require('fs');
const cheerio = require('cheerio');

const html = fs.readFileSync('playlist_sample.html', 'utf8');
const $ = cheerio.load(html);

console.log('--- Checking all script tags ---');
$('script').each((i, el) => {
  const type = $(el).attr('type') || 'no type';
  const id = $(el).attr('id') || 'no id';
  const src = $(el).attr('src') || '';
  const content = $(el).html().trim();
  
  if (content.length > 0) {
    console.log(`Script ${i} | Type: ${type} | ID: ${id} | Length: ${content.length} | Start: ${content.substring(0, 150).replace(/\s+/g, ' ')}...`);
    if (content.includes('shoebox-media-api-cache') || content.includes('bootstrapData') || content.includes('data-context')) {
      console.log('  *** FOUND INTERESTING SCRIPT! ***');
    }
  } else if (src) {
    console.log(`Script ${i} | Src: ${src}`);
  }
});

console.log('\n--- Checking meta tags ---');
$('meta').each((i, el) => {
  const name = $(el).attr('name') || $(el).attr('property') || '';
  const content = $(el).attr('content') || '';
  if (name && content) {
    console.log(`Meta: ${name} = ${content.substring(0, 100)}`);
  }
});
