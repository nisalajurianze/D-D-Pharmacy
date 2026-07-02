const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const c = fs.readFileSync(f, 'utf8');

// Replace emojis on problematic lines 227 and 228 with safe text fallbacks
const changed = c
  .replace('<📞 {branchSettings.phone}</span>\n', '<span>📞 {branchSettings.phone}</span>\n')
  .replace('{branchSettings.phone && <span>', '{branchSettings.phone && <span>');
fs.writeFileSync(f, changed);
console.log('Done');
