// Writes the Self-Study Skills package (50 skills + the offline formula pack) as ONE file
// that any app can download and use offline: public/models/selfstudy-skills.json.
//   node tools/skills-package.mjs          write it
//   node tools/skills-package.mjs --check  fail when the published copy is stale
import fs from 'node:fs';
const skills = JSON.parse(fs.readFileSync('src/utils/skills/skills.json', 'utf8'));
const formulas = JSON.parse(fs.readFileSync('src/utils/skills/formulas.json', 'utf8')).formulas;
const out = JSON.stringify({ ...skills, formulas }, null, 1) + '\n';
const target = 'public/models/selfstudy-skills.json';
if (process.argv.includes('--check')) {
  const have = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
  if (have.replace(/\r\n/g, '\n') !== out) { console.error(`${target} is stale: run node tools/skills-package.mjs`); process.exit(1); }
  console.log(`${target} is current (${skills.skills.length} skills, ${formulas.length} formulas)`);
} else {
  fs.mkdirSync('public/models', { recursive: true });
  fs.writeFileSync(target, out);
  console.log(`wrote ${target}: ${skills.skills.length} skills, ${formulas.length} formulas, ${out.length} bytes`);
}
