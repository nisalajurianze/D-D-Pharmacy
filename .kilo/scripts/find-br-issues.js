const fs = require('fs');
const lines = fs.readFileSync('D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx','utf8').split('\n');
const lineNums = [50,60,70,80,110,180,200,210,215,218,220,222,223,224,225,226,227,228,229,230,231,232,233,234,240,260,280,290,295,296];
lineNums.forEach(n => {
  const line = lines[n-1];
  const brL = (line.match(/<br\s*\/>/g)||[]).length;
  const br2L = (line.match(/<br>/g)||[]).length;
  const hasNonAscii = [...line].some(c => c.charCodeAt(0) > 127);
  if (brL !== br2L || hasNonAscii) {
    console.log(`Line ${n}:`, JSON.stringify(line.slice(0, 50)), 'br/', brL, 'br', br2L, 'has-emoji', hasNonAscii);
  }
});
console.log('Done');
