const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const c = fs.readFileSync(f, 'utf8');
const idx = c.indexOf('hero?.cta');
if(idx<0){console.log('NOT FOUND'); process.exit(1);}
const snippet = c.slice(idx, idx+100);
console.log('text:', snippet);
console.log('hex:', snippet.split('').map(ch=>ch.charCodeAt(0).toString(16).padStart(2,'0')).join(' '));
