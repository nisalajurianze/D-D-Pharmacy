const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const c = fs.readFileSync(f, 'utf8');

// The current bad state: \"/prescription\"} (literal backslash + quote)
// The target good state: "/prescription"} (just a quote)
const fixed = c.replace('\\"/prescription\\\"}', '"/prescription\"}');

fs.writeFileSync(f, fixed);
console.log('Fixed, contains correct:', fixed.includes('"/prescription\"}'));
