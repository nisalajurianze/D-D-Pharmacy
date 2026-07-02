const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const c = fs.readFileSync(f, 'utf8');
const fixed = c.replace('/prescription}', '/prescription\"}');
fs.writeFileSync(f, fixed);
console.log('Fixed:', fixed.includes('/prescription\"}'));
