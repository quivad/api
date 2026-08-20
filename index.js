/**
 * quivad - the official client for the QuiVad API.
 *
 * Zero dependencies, ESM, Node 18 or newer (it uses the global fetch). No key
 * and no account: the data is public and the API asks for nothing.
 *
 * The shape of this file is shared with the other clients of the fleet
 * (auregistre, titelia, quivad), because the three APIs answer by one
 * convention: absolute addresses, an envelope naming the source and the
 * service, refusals as RFC 9457 problem documents, and long collections cut by
 * limit/offset with a page block that says where the rest is.
 */

/** Where the API answers. */
export const BASE_URL = 'https://www.quivad.com';

/**
 * A refusal the API described, rather than a bare HTTP status.
 *
 * Every error of this API is an `application/problem+json` document
 * (RFC 9457): `type` is a documentation anchor that opens in a browser,
 * `title` and `detail` say what happened. A 429 also carries how long to
 * wait, which is why `retryAfterSeconds` is read out here rather than left in
 * the body: a caller that backs off needs one number, not a document.
 */
export class ApiError extends Error {
	constructor(problem, status) {
		const said = [problem.title, problem.detail].filter(Boolean).join(': ');
		super(said || `HTTP ${status}`);
		this.name = 'ApiError';
		this.type = problem.type ?? null;
		this.title = problem.title ?? null;
		this.status = problem.status ?? status;
		this.detail = problem.detail ?? null;
		this.instance = problem.instance ?? null;
		this.retryAfterSeconds = problem.retry_after_seconds ?? null;
	}
}

/** Options every call accepts. */
function ask(options = {}) {
	return {
		baseUrl: options.baseUrl ?? BASE_URL,
		fetch: options.fetch ?? globalThis.fetch,
		signal: options.signal
	};
}

function address(base, path, params = {}) {
	const url = new URL(path, base);
	for (const [key, value] of Object.entries(params)) {
		if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
	}
	return url.toString();
}

/**
 * One call, and the only place an error is turned into an exception.
 *
 * A body is read as a problem document whenever the status refuses, whatever
 * the media type: the API always answers JSON, and a caller that gets HTML has
 * met something else - a proxy, a captive portal - which deserves to be said
 * rather than to surface as a parse error.
 */
async function call(url, options, accept = 'application/json') {
	const { fetch: doFetch, signal } = ask(options);
	const response = await doFetch(url, { headers: { accept }, signal });
	if (!response.ok) {
		let problem = {};
		try {
			problem = await response.json();
		} catch {
			problem = { title: `HTTP ${response.status}`, status: response.status };
		}
		throw new ApiError(problem, response.status);
	}
	return response;
}

async function json(url, options) {
	return (await call(url, options)).json();
}

async function text(url, options) {
	return (await call(url, options, 'text/plain')).text();
}

/**
 * Every row of a cut collection, page after page.
 *
 * The API hands back the address of the next page rather than describing it,
 * so this follows `page.next` instead of assembling anything: a client that
 * builds the address itself gets it slightly wrong once, and the bug then looks
 * like missing data rather than a broken loop.
 */
async function* walk(url, rowsKey, options) {
	let next = url;
	while (next) {
		const answer = await json(next, options);
		for (const row of answer[rowsKey] ?? []) yield row;
		next = answer.page?.next ?? null;
	}
}

/**
 * What moved over the last thirty days, qualified.
 *
 * Each row carries a kind: `opening`, `increase`, `reduction` or
 * `below_threshold`. The last one is not `exit`, and the difference matters:
 * a fund filing under the publication threshold has stopped being public, not
 * stopped existing.
 *
 * A market whose register looks broken today is HELD BACK rather than served
 * wrong, and named in `held_back`: a truncated file shows every fund as having
 * left, and an alert automated on that would announce a mass exit that never
 * happened.
 */
export async function moves(options = {}) {
	const { limit, offset } = options;
	return json(address(ask(options).baseUrl, '/api/moves', { limit, offset }), options);
}

/** Every move of the window, page after page. */
export function allMoves(options = {}) {
	return walk(address(ask(options).baseUrl, '/api/moves', { limit: options.limit }), 'moves', options);
}

/**
 * One company: who is short of it now, and every disclosure it has ever carried.
 *
 * The archive is the half no regulator serves: a register publishes what is
 * open today and drops the rest. A company nobody is short of any more still
 * answers, because its history is the point.
 */
export async function company(slug, options = {}) {
	const { limit, offset } = options;
	return json(address(ask(options).baseUrl, `/api/company/${slug}`, { limit, offset }), options);
}

/** The whole archive of one company, page after page. */
export function companyHistory(slug, options = {}) {
	const url = address(ask(options).baseUrl, `/api/company/${slug}`, { limit: options.limit });
	return walk(url, 'history', options);
}

/**
 * One fund: every company it is short of, across every register that names it.
 *
 * This is the answer no single regulator can give: a fund files in each country
 * separately and nobody publishes the sum.
 */
export async function fund(slug, options) {
	return json(address(ask(options).baseUrl, `/api/fund/${slug}`), options);
}

/** Every declared company: its ISIN and the address of its page. */
export async function coverage(options) {
	const lines = await text(address(ask(options).baseUrl, '/api/isins'), options);
	return lines
		.split('\n')
		.filter(Boolean)
		.map((line) => {
			const [isin, slug] = line.split(' ');
			return { isin, slug };
		});
}

/**
 * Every open position, one object per line, from the daily file.
 *
 * The whole base in one request: it costs the site less than a caller walking
 * it page by page, which is why it exists and why it asks for nothing. The file
 * is gzipped and decompressed here as it streams, so nothing is held in memory
 * twice.
 */
export async function* positions(options = {}) {
	const response = await call(
		address(ask(options).baseUrl, '/api/positions.jsonl.gz'),
		options,
		'application/gzip'
	);
	const stream = response.body
		.pipeThrough(new DecompressionStream('gzip'))
		.pipeThrough(new TextDecoderStream());
	let held = '';
	for await (const chunk of stream) {
		held += chunk;
		const lines = held.split('\n');
		held = lines.pop() ?? '';
		for (const line of lines) if (line) yield JSON.parse(line);
	}
	if (held.trim()) yield JSON.parse(held);
}

/** The machine-readable contract this client was written against. */
export async function openapi(options) {
	return json(address(ask(options).baseUrl, '/api/openapi.json'), options);
}
