const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const source = fs.readFileSync('js/app.js', 'utf8');
const start = source.indexOf('const BD = (function () {');
const marker = '\n})();\n\n/* Adds a task to today\'s 3 Musts';
const end = source.indexOf(marker, start);
if (start < 0 || end < 0) throw new Error('Could not isolate the Brain Dump engine for tests.');
const engineSource = source.slice(start, end + '\n})();'.length) + '\nglobalThis.__BD = BD;';
const sandbox = {};
vm.runInNewContext(engineSource, sandbox);
const BD = sandbox.__BD;
function collect(text, energy) {
  const result = BD.analyze(text, energy || 'good');
  return { result, all: [].concat(result.today, result.week, result.later) };
}
const mixed = collect(['Pay rent — overdue','Send the school form today','Go to the gym at 5pm','Someday declutter the garage'].join('\n'));
assert.strictEqual(mixed.result.today[0].text, 'Pay rent — overdue', 'Overdue task should rank first.');
assert.strictEqual(mixed.result.today[1].text, 'Send the school form today', 'Due-today task should outrank a clock-time-only task.');
assert(mixed.result.later.some(t => /declutter the garage/i.test(t.text)), 'Someday task should be parked for later.');
const gym = mixed.all.find(t => /gym/i.test(t.text));
const form = mixed.all.find(t => /school form/i.test(t.text));
assert(gym.score < form.score, 'A clock time alone must not outrank a deadline.');
assert(/no deadline/i.test(gym.priorityReason), 'Clock-time-only explanation should be clear.');
const low = collect(['Pay rent overdue','Send school form today','Book dentist tomorrow','Wash dishes today'].join('\n'), 'low');
assert(low.result.today.length <= 1, 'Low-energy mode should deliberately limit today’s list.');
assert(low.result.today.some(t => /overdue/i.test(t.text)), 'Low-energy mode must retain the most urgent task.');
const feelings = BD.analyze('I feel exhausted. I still need to email the teacher about the form today.', 'okay');
assert(feelings.feelings.indexOf('exhausted') !== -1, 'Feelings should be recognized separately.');
assert(feelings.today.concat(feelings.week, feelings.later).some(t => /email the teacher/i.test(t.text)), 'Task should still be extracted from a mixed feeling/task entry.');
const deadlineCases = [
  ['Call the dentist tomorrow','week'],
  ['Submit the school form by Friday','week'],
  ['Buy birthday decorations someday','later']
];
for(const [entry,expected] of deadlineCases){
  const result=collect(entry);
  assert(result.result[expected].length>0,'Expected '+expected+' bucket for: '+entry);
}
const noUrgency = collect('Go for a walk at 5pm');
assert(noUrgency.all[0].score < 4,'A scheduled personal activity should not be treated as urgent.');
const safety = BD.analyze('I want to hurt myself','low');
assert.strictEqual(safety.safety,true,'Safety language must trigger the safety response.');
const split = BD.splitItems('Call the dentist. Buy milk. Send the school form tomorrow.');
assert(split.length>=3,'Separate short actions should be split into distinct items.');
console.log('PASS: deadline ordering, clock-time handling, later parking, low-energy caps, mixed feeling/task extraction, safety trigger and sentence splitting.');
