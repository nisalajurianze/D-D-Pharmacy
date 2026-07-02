const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const c = fs.readFileSync(f, 'utf8');
// Replace just the broken Link tag
const fixed = c.replace(
  '<Link className=\\"button primary\\" to={hero?.cta?.link || \\"/prescription\\"}\\">',
  '<Link className=\\"button primary\\" to={hero?.cta?.link || \\"/prescription\\"}>',
);
fs.writeFileSync(f, fixed);
console.log('Done. Changed:', c !== fixed);
