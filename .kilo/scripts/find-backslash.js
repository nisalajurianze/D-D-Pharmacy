const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const buf = fs.readFileSync(f);
const needle = Buffer.from('hero?.cta?.link || ');
const idx = buf.indexOf(needle);

// Find the backslash relative to our anchor
const rhs = buf.slice(idx, idx+200);
let found = false;
for(let i=0;i<rhs.length;i++){
  if(rhs[i] === 0x5c){ // backslash
    console.log(`Found 0x5c (backslash) at relative offset ${i} (absolute ${idx+i}), context:`, rhs.slice(i-5,i+15).toString('utf8'));
    found = true;
    break;
  }
}
if(!found) console.log('No backslash found in the 200 bytes after hero?.cta?.link || ');
