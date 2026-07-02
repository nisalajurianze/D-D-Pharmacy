const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const c = fs.readFileSync(f, 'utf8');
const lines = c.split('\n');
console.log('Line 65 raw chars at end:');
for(let i=lines[64].length-10;i<lines[64].length;i++){process.stdout.write(lines[64].charCodeAt(i).toString(16).padStart(2,'0')+' ');}
console.log('');
console.log('Line 66 raw chars at start:');
for(let i=0;i<Math.min(50,lines[65].length);i++){process.stdout.write(lines[65].charCodeAt(i).toString(16).padStart(2,'0')+' ');}
console.log('');
console.log('Line 66 raw text:');
console.log(lines[65]);
