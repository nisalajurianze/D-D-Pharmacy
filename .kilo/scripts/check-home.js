const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const c = fs.readFileSync(f, 'utf8');
const lines = c.split('\n');
console.log('Total lines:', lines.length);
console.log('Line 65 (0-index 64):', JSON.stringify(lines[64]));
const line65 = lines[64];
const hex = line65.split('').map(ch => ch.charCodeAt(0).toString(16).padStart(2,'0')).join(' ');
console.log('Hex of line 65:', hex);
