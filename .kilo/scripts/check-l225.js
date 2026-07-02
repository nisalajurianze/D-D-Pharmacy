const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const lines = fs.readFileSync(f,'utf8').split('\n');

// Find any < in line 225 content
const line = lines[224];
console.log('Line 225 full hex:');
console.log([...Buffer.from(line)].map(b => b.toString(16).padStart(2,'0')).join(' '));

// Find all < chars and their context
for(let i=0;i<line.length;i++){
  if(line[i] === '<'){
    console.log(`  < at col ${i}: context="${line.slice(Math.max(0,i-5),Math.min(line.length,i+10))}"`);
  }
}
