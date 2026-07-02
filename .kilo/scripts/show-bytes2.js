const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const buf = fs.readFileSync(f);
// Direct binary search: '/prescription' = 2f 70 72 65 73 63 72 69 70 74 69 6f 6e
const searchHex = '2f707265736372697074696f6e'; // hex of /prescription
const hexBuf = [...buf].map(b => b.toString(16).padStart(2,'0')).join('');
const pos = hexBuf.indexOf(searchHex);
console.log('Found /prescription in hex at byte offset:', pos);
if(pos < 0) {
  // Find /pre instead
  const search2 = '2f707265';
  const pos2 = hexBuf.indexOf(search2);
  console.log('Found /pre at byte offset:', pos2);
  // Show 200 bytes from pos2
  const bPos = pos2/2;
  console.log('Bytes from', bPos, 'to', bPos+200);
  const snip = buf.slice(Math.floor(bPos), Math.floor(bPos)+200);
  console.log('hex:', [...snip].map(b=>b.toString(16).padStart(2,'0')).join(' '));
} else {
  const bPos = pos/2;
  console.log('Bytes from', bPos, 'to', bPos+80);
  const snip = buf.slice(Math.floor(bPos), Math.floor(bPos)+80);
  console.log('hex:', [...snip].map(b=>b.toString(16).padStart(2,'0')).join(' '));
  console.log('chars:', [...snip].map(b => {const n=b;return (n>=32&&n<127)?String.fromCharCode(n):'.';}).join(''));
}
