const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const c = fs.readFileSync(f, 'utf8');
const lines = c.split('\n');
const check = lines.slice(59, 75);
check.forEach((line, i) => {
  const globalLine = i + 60;
  const quoteIndices = [];
  for(let j=0;j<line.length;j++){
    if(line[j]==='"') quoteIndices.push(j);
  }
  console.log(`Line ${globalLine}: ${quoteIndices.length} quotes at pos: ${quoteIndices.join(',')}`);
  console.log(`  hex last 40: ${line.slice(-40).split('').map(ch=>ch.charCodeAt(0).toString(16).padStart(2,'0')).join(' ')}`);
});
