const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const buf = fs.readFileSync(f);
const marker = 'hero?.cta?.link || ';
const pos = buf.indexOf(Buffer.from(marker));
if(pos < 0){console.log('not found'); process.exit(1);}
// Show 60 bytes from marker start
const snippet = buf.slice(pos, pos+60);
console.log('hex:', snippet.toString('hex'));
console.log('chars:', [...snippet.toString()]);
const target = '/prescription">
console.log('Has target:', snippet.includes(Buffer.from(target.replace('//g',''))));
console.log('Has bad target:', snippet.includes(Buffer.from('/prescription')));
