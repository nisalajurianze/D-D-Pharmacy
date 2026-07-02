const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const buf = fs.readFileSync(f);
const needle = Buffer.from('hero?.cta?.link || ');
const idx = buf.indexOf(needle);

if (idx < 0) { console.log('NOT FOUND'); process.exit(1); }

// Load the WHOLE buffer and check at position idx+35 (after "hero?.cta?.link || ")
const quoteStart = idx + needle.length; // = `"`
const rest = buf.slice(quoteStart, quoteStart + 60);
console.log('Bytes from quoteStart:');
console.log([...rest].map(b => b.toString(16).padStart(2,'0')).join(' '));
console.log('Char at:');
for(let i=0; i<rest.length; i++){
  const ch = rest[i];
  const isQ = ch === 0x22;
  console.log(`  [${i}] 0x${ch.toString(16).padStart(2,'0')} = ${isQ ? '"' : String.fromCharCode(ch)}`);
}
