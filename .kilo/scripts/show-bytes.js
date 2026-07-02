const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const buf = fs.readFileSync(f);
// Show the full file as hex to spot corruption
const hex = [...buf].map(b => b.toString(16).padStart(2,'0')).join(' ');
// show first 200 chars of hex around "prescription"
const search = 'prescription'.split('').map(c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');
const pos = hex.indexOf(search);
console.log('Found "prescription" in hex at byte offset:', pos, '(/2 =', Math.floor(pos/2), ')');
const byteOff = hex.indexOf(search) / 2;
console.log('Showing 120 bytes from there:');
const snippet = buf.slice(Math.floor(byteOff)-10, Math.floor(byteOff)+100);
console.log('hex:', [...snippet].map(b => b.toString(16).padStart(2,'0')).join(' '));
console.log('chars:', [...snippet].map(b => {
  const n = b;
  return (n >= 32 && n < 127) ? String.fromCharCode(n) : '.';
}).join(''));
