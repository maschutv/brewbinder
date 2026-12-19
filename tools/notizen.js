// Gibt den Text zur aktuellen Version für die Veröffentlichung auf GitHub aus, englisch und deutsch.

const { version } = require('../package.json');
const e = require('../neues.json').find((x) => x.version === version);
if (!e) throw new Error(`In neues.json fehlt die Version ${version}.`);
const liste = (l) => l.map((t) => `- ${t}`).join('\n');
console.log(`${liste(e.en)}\n\n**Deutsch**\n\n${liste(e.de)}`);
