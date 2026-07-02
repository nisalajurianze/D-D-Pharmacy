const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const buf = fs.readFileSync(f);

// Look at bytes around position corresponding to Line 65 ~col 85-95
// Find "hero?.cta" in raw buffer
const text = buf.toString('utf8');
const marker = 'hero?.cta';
const startPos = text.indexOf(marker);
console.log('Position of marker:', startPos);

// Show bytes 85-100 BEFORE the marker (to compensate)
const beforeStart = startPos - 85;
const snippet = buf.slice(Math.max(0,beforeStart), beforeStart + 120);
console.log('Full hex from', beforeStart, 'to', beforeStart+120);
console.log(snippet.toString('hex'));

// Convert to ASCII for readability
console.log('\nDecoded:');
console.log(snippet.toString('utf8'));
