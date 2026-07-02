const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const buf = fs.readFileSync(f);
// Show 120 bytes at position 22-43 -- the area around "start=23" from fix-bytes.js
console.log('Bytes at 10-50:');
const a = [...buf.slice(10,50)].map(b=>b.toString(16).padStart(2,'0')).join(' ');
console.log(a);
console.log('Chars:');
const ac = [...buf.slice(10,50)].map(b=>(b>=32&&b<127?String.fromCharCode(b):'?')).join('');
console.log(ac);
