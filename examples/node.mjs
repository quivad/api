// quivad - Net short positions disclosed to nineteen market regulators, since 2010.
// npm install quivad, then: node examples/node.mjs

import { moves, company, positions, ApiError } from 'quivad';

// What moved, and what the drift rules held back rather than serve wrong.
const day = await moves({ limit: 5 });
if (day.held_back.length) console.warn('held back today:', day.held_back.join(', '));
for (const move of day.moves) {
	const who = move.holder ?? 'aggregated market total';
	console.log(`${move.company}: ${who} ${move.kind} to ${move.size}${move.unit === 'percent' ? '%' : ' shares'}`);
}

// One company, now and since 2010.
const one = await company('teleperformance', { limit: 3 });
console.log(one.company, one.total, one.unit, 'held by', one.holders, 'funds');

// The whole base, streamed and decompressed as it arrives.
let seen = 0;
for await (const position of positions()) {
	seen += 1;
	if (seen === 1) console.log('first line:', position);
}
console.log(seen, 'open positions');
