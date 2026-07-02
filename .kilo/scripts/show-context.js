const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const buf = fs.readFileSync(f);
const lines = fs.readFileSync(f,'utf8').split('\n');
// Show context around pos 3153 in the BYTE buffer
const startByte = 3153;
const endByte = startByte + 200;

console.log('Raw bytes 3140-3290:');
console.log([...buf.slice(3140,3290)].map(b => b.toString(16).padStart(2,'0')).join(' '));
console.log('As chars:');
const chars = [...buf.slice(3140,3290)].map(b => (b>=32&&b<127)?String.fromCharCode(b):'.').join('');
console.log(chars);

// Also show the lines starting from 60
console.log('\nFile stats:');
console.log('File size:', buf.length, 'bytes');
console.log('Total lines:', lines.length);
