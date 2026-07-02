const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const buf = fs.readFileSync(f);
const lines = fs.readFileSync(f,'utf8').split('\n');

function showBytesAt(lineNum) {
  const line = lines[lineNum - 1]; // 0-indexed
  console.log(`\nLine ${lineNum} (length ${line.length}):`);
  // Show full line as hex, 40 bytes per line
  const h = [...Buffer.from(line)].map(b => b.toString(16).padStart(2,'0')).join(' ');
  console.log(h);
}
showBytesAt(225);
showBytesAt(227);
showBytesAt(228);
showBytesAt(229);

// Also show span at line 228
const line228 = lines[227];
console.log('\nLine 228 chars:');
console.log(JSON.stringify(line228));
