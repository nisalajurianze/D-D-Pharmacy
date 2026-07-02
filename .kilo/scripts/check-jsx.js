const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const lines = fs.readFileSync(f,'utf8').split('\n');

// Check all JSX lines for balance of < vs >
function checkLine(lineNum, line) {
  const opens = (line.match(/<(?![!\/?])/g) || []).length;
  const closes = (line.match(/<[\/!?]/g) || []).length;
  if (opens !== closes) {
    console.log(`Line ${lineNum}: < count=${opens}, <//|</${closes}`);
    console.log(`  ${JSON.stringify(line.slice(0,80))}`);
  }
}

for (let i = 0; i < lines.length; i++) {
  // Only check lines that could be JSX (not pure JS/import/export)
  const line = lines[i];
  if (line.includes('<')) {
    checkLine(i+1, line);
  }
}
console.log('Done checking JSX balance');
