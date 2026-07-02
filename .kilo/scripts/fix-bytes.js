const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const buf = fs.readFileSync(f);
// Find exact bytes of the broken tag
const marker = Buffer.from('hero?.cta?.link || ');
const idx = buf.indexOf(marker);
if(idx < 0) { console.log('NOT FOUND'); process.exit(1); }

// Span from quoteStart to "> + newline
const start = idx + marker.length; // should be 0x22
const end = start + 20; // covers "/prescription"}>"
const slice = buf.slice(start, end);
console.log('hex:', [...slice].map(b => b.toString(16).padStart(2,'0')).join(' '));

// What we want to produce: "/prescription"}>\n
// Current: seems to be "/prescription"}">\n (extra ")
const corrected = Buffer.from('"/prescription"}>\n');
console.log('corr hex:', [...corrected].map(b => b.toString(16).padStart(2,'0')).join(' '));
console.log('match:', slice.length === corrected.length && [...slice].every((b,i) => b === corrected[i]));

if(![...slice].every((b,i) => b === corrected[i])){
  const out = Buffer.alloc(buf.length);
  out.set(buf, 0);
  out.set(corrected, start);
  fs.writeFileSync(f, out);
  console.log('Fixed the bytes');
} else {
  console.log('Already correct');
}
