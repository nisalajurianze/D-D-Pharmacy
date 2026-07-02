const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const c = fs.readFileSync(f, 'utf8');
const line65 = c.split('\n')[64];
console.log('Current line 65:');
console.log(JSON.stringify(line65));
console.log('Contains backslash:', line65.includes('\\'));
console.log('All backslashes:', (line65.match(/\\/g) || []).length);
