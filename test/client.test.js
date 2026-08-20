import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, BASE_URL, moves, company, allMoves } from '../index.js';

/*
 * The client is a thin layer, so what is worth testing is the thin layer: the
 * address it builds, and what it does with a refusal. Both are checked against
 * a fake fetch rather than against the live API - a test suite that calls a
 * foreign web server is a build dependency on somebody else's uptime.
 */

/** A fetch that records what it was asked for and answers what it is told. */
function fakeFetch(answer, status = 200) {
	const calls = [];
	const doFetch = async (url) => {
		calls.push(url);
		return new Response(JSON.stringify(answer), {
			status,
			headers: { 'content-type': 'application/json' }
		});
	};
	return { doFetch, calls };
}

test('the base address is the production one', () => {
	assert.equal(BASE_URL, 'https://www.quivad.com');
});

test('limit and offset travel, and nothing else is invented', async () => {
	const { doFetch, calls } = fakeFetch({ moves: [], page: {}, held_back: [] });
	await moves({ fetch: doFetch });
	assert.equal(calls[0], 'https://www.quivad.com/api/moves');
	await moves({ fetch: doFetch, limit: 10, offset: 20 });
	assert.equal(calls[1], 'https://www.quivad.com/api/moves?limit=10&offset=20');
});

test('a company is asked for by the slug of its page', async () => {
	const { doFetch, calls } = fakeFetch({ company: 'Teleperformance SE', history: [], page: {} });
	await company('teleperformance', { fetch: doFetch, limit: 3 });
	assert.equal(calls[0], 'https://www.quivad.com/api/company/teleperformance?limit=3');
});

test('a walk follows the address the answer hands back, and stops at the end', async () => {
	// The client never assembles the next address itself: a client that gets it
	// slightly wrong once produces a bug that looks like missing data.
	const pages = {
		'https://www.quivad.com/api/moves': {
			moves: [{ company: 'A' }, { company: 'B' }],
			page: { next: 'https://www.quivad.com/api/moves?limit=2&offset=2' }
		},
		'https://www.quivad.com/api/moves?limit=2&offset=2': {
			moves: [{ company: 'C' }],
			page: { next: null }
		}
	};
	const doFetch = async (url) =>
		new Response(JSON.stringify(pages[url]), { headers: { 'content-type': 'application/json' } });

	const walked = [];
	for await (const move of allMoves({ fetch: doFetch })) walked.push(move.company);
	assert.deepEqual(walked, ['A', 'B', 'C']);
});

test('any of the six domains can be aimed at', async () => {
	// The API answers on all of them; the answers link back to the host asked.
	const { doFetch, calls } = fakeFetch({ moves: [], page: {}, held_back: [] });
	await moves({ fetch: doFetch, baseUrl: 'https://www.quivad.fr' });
	assert.equal(calls[0], 'https://www.quivad.fr/api/moves');
});

test('a refusal becomes an ApiError carrying the problem document', async () => {
	const problem = {
		type: 'https://www.quivad.com/api#not-found',
		title: 'Unknown',
		status: 404,
		detail: 'Nothing answers here.'
	};
	const { doFetch } = fakeFetch(problem, 404);
	await assert.rejects(
		() => company('nobody', { fetch: doFetch }),
		(error) => {
			assert.ok(error instanceof ApiError);
			assert.equal(error.status, 404);
			assert.equal(error.title, 'Unknown');
			assert.equal(error.detail, 'Nothing answers here.');
			assert.equal(error.type, problem.type);
			// The message is what a log line shows, so it says both halves.
			assert.match(error.message, /Unknown: Nothing answers here\./);
			return true;
		}
	);
});

test('a refusal that is not a problem document still says the status', async () => {
	// A proxy, a captive portal, anything that is not the API: the caller gets a
	// status rather than a parse error from deep inside the client.
	const doFetch = async () => new Response('<html>gateway</html>', { status: 502 });
	await assert.rejects(
		() => company('nobody', { fetch: doFetch }),
		(error) => error instanceof ApiError && error.status === 502
	);
});
