const fs = require('fs');
const root = JSON.parse(fs.readFileSync('parsed_shoebox.json', 'utf8'));

const sections = root.data['0'].data.sections;
console.log('sections is array:', Array.isArray(sections), 'Length:', sections.length);

sections.forEach((sec, sIdx) => {
  console.log(`\n--- Section ${sIdx} ---`);
  console.log('Keys:', Object.keys(sec));
  console.log('Item type:', sec.itemKind || sec.type || 'no type');
  
  if (sec.items) {
    console.log('Items length:', sec.items.length);
    console.log('First item keys:', Object.keys(sec.items[0]));
    console.log('First item type:', sec.items[0].type);
    
    // Look for track or song elements in items
    const sampleItem = sec.items[0];
    console.log('First item sample content:', JSON.stringify(sampleItem).substring(0, 1000));
  }
});
