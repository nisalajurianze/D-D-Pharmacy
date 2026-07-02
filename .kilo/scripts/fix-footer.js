const fs = require('fs');
const f = 'D:\\Project phamacy\\apps\\store\\src\\pages\\Home.jsx';
const c = fs.readFileSync(f, 'utf8');

// Replace the broken footer branch settings block with a clean version
const old = (
`            <p>{branchSettings ? (
              <>
                {branchSettings.branchName && <strong>{branchSettings.branchName}</strong><br/>}
                {branchSettings.address && <span>[Address] {branchSettings.address}</span><br/>}
                {branchSettings.phone && <span>[Phone] {branchSettings.phone}</span><br/>}
                {branchSettings.email && <span>[Email] {branchSettings.email}</span>}
              </>
            ) : (
              "Image-rich shopping, reviewed prescriptions, verified bills, and human-first pharmacy support."
            )}</p>`
);

const updated = (
`            <p>{branchSettings ? (
              branchSettings.branchName
                ? <>{branchSettings.branchName}<br/>{branchSettings.address}<br/>{branchSettings.phone && <><br/>[Phone] {branchSettings.phone}</>}{branchSettings.email && <><br/>[Email] {branchSettings.email}</>}</>
                : "Image-rich shopping, reviewed prescriptions, verified bills, and human-first pharmacy support."
            )}</p>`
);

if(c.includes(old)) {
  const fixed = c.replace(old, updated);
  fs.writeFileSync(f, fixed);
  console.log('Replaced successfully');
} else {
  console.log('Old block not found, trying flexible replace...');
  // Show what we're trying to find
  console.log('Looking for:', JSON.stringify(old.substring(0, 80)));
  console.log('File has:', JSON.stringify(c.substring(c.indexOf('branchSettings ? ('), c.indexOf('branchSettings ? (') + 300)));
}
