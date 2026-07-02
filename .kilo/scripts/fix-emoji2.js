const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const buf = fs.readFileSync(f);
let text = buf.toString('utf8');

// Show line 227 and 228 bytes to understand the emoji encoding
const lines = text.split('\n');
console.log('Line 227 length:', lines[226]?.length);

// Actual fix: replace ✉️ (U+2709 U+FE0F) with plain text
// The variation selector U+FE0F (0xEF 0xB8 0x8F) might be causing issues
const fixed = text
  .replace('📞', '[Phone]')
  .replace('✉️', '[Email]')
  .replace('✉', '[Email2]'); // also catches without variation selector

if (fixed !== text) {
  fs.writeFileSync(f, fixed);
  console.log('Emojis replaced successfully');
} else {
  console.log('No changes made');
}

// Verify
const buf2 = fs.readFileSync(f);
const lines2 = buf2.toString('utf8').split('\n');
console.log('Line 227 after:', JSON.stringify(lines2[226]?.slice(0, 100)));
