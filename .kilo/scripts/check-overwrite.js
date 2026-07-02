const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const buf = fs.readFileSync(f);
const start = 23; // Where the overwrite happened
console.log('60 bytes from start=23:');
const s = buf.slice(start, start+60);
console.log('hex:', [...s].map(b=>b.toString(16).padStart(2,'0')).join(' '));
console.log('chars:', [...s].map(b=>(b>=32&&b<127)?String.fromCharCode(b):'[0x'+b.toString(16)+']').join(''));

const original = '/prescription"}>';
const offset = s.indexOf(original);
console.log('Found original pattern at offset:', offset, 'in the 60-byte slice');
