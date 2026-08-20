/**
 * quivad - net short positions disclosed to nineteen market regulators.
 *
 * The types describe what the API SERVES. A field may be added under this
 * shape; none is removed or renamed, which is the promise that replaces a
 * version number.
 */

/** Where the API answers. */
export declare const BASE_URL: 'https://www.quivad.com';

/** Options every call accepts. */
export interface Options {
	/** Another origin, one of the six domains. Defaults to `BASE_URL`. */
	baseUrl?: string;
	/** A fetch of your own: a proxy, a retry policy, a test double. */
	fetch?: typeof globalThis.fetch;
	signal?: AbortSignal;
}

/** How many rows to ask for, and where to start. */
export interface PageOptions extends Options {
	/** 1 000 by default, 12 000 at most. An unreadable value means the default. */
	limit?: number;
	/** Where to start. Past the end is an empty list, never an error. */
	offset?: number;
}

/** A refusal the API described, in the shape of RFC 9457. */
export declare class ApiError extends Error {
	name: 'ApiError';
	/** A documentation anchor that opens in a browser. */
	type: string | null;
	title: string | null;
	status: number;
	detail: string | null;
	instance: string | null;
	/** Present on a 429: how long to wait before asking again. */
	retryAfterSeconds: number | null;
}

/** Where an answer sits in the whole. */
export interface Page {
	total: number;
	limit: number;
	offset: number;
	more: boolean;
	/** The address of the next page, built. Null on the last one. */
	next: string | null;
	previous: string | null;
}

/** The sentence a citation needs, on every answer. */
export interface Envelope {
	source: string;
	served_by: { name: string; url: string };
	terms: string;
	documentation: string;
}

/**
 * What a market counts. Europe publishes a share of the capital; FINRA counts
 * shares and holds no register of what a company has issued, so the two are
 * never added and the unit travels with every figure.
 */
export type Unit = 'percent' | 'shares';

/** How a position changed. */
export type MoveKind = 'opening' | 'increase' | 'reduction' | 'below_threshold';

/** One disclosed position. */
export interface Position {
	market: string;
	company: string;
	company_url: string;
	/** Null when the register publishes an aggregate without naming anybody. */
	holder: string | null;
	holder_url: string | null;
	/** True when the row is a market aggregate rather than one fund. */
	aggregated: boolean;
	size: number;
	unit: Unit;
	disclosed_on: string;
	closed_on: string | null;
}

/** One qualified move of the last thirty days. */
export interface Move {
	market: string;
	company: string;
	company_url: string;
	holder: string | null;
	holder_url: string | null;
	aggregated: boolean;
	/**
	 * `below_threshold` and not `exit`: a fund filing under the publication
	 * threshold has stopped being public, not stopped existing.
	 */
	kind: MoveKind;
	size: number;
	unit: Unit;
	disclosed_on: string;
	previous_size: number | null;
	previous_disclosed_on: string | null;
}

export interface Moves extends Envelope {
	window_days: number;
	/** Markets held back today because their register looks broken. */
	held_back: string[];
	page: Page;
	moves: Move[];
}

export interface Company extends Envelope {
	company: string;
	url: string;
	market: string | null;
	isin: string | null;
	/** The sum of every position open on the company. */
	total: number;
	unit: Unit | null;
	holders: number;
	last_disclosure: string | null;
	/** Open today. */
	open: Position[];
	/** The whole series in one request, as a file. */
	history_csv: string;
	page: Page;
	/** The archive, cut into pages. */
	history: Position[];
}

export interface Fund extends Envelope {
	holder: string;
	url: string;
	lei: string | null;
	positions: number;
	markets: number;
	last_disclosure: string | null;
	history_csv: string;
	open: Position[];
}

/** One line of the coverage table: an ISIN and the address of its page. */
export interface Covered {
	isin: string;
	slug: string;
}

/** What moved over the last thirty days, qualified. */
export declare function moves(options?: PageOptions): Promise<Moves>;

/** Every move of the window, page after page. */
export declare function allMoves(options?: PageOptions): AsyncGenerator<Move>;

/** One company: who is short of it now, and its whole archive. */
export declare function company(slug: string, options?: PageOptions): Promise<Company>;

/** The whole archive of one company, page after page. */
export declare function companyHistory(slug: string, options?: PageOptions): AsyncGenerator<Position>;

/** One fund, across every register that names it. */
export declare function fund(slug: string, options?: Options): Promise<Fund>;

/** Every declared company. */
export declare function coverage(options?: Options): Promise<Covered[]>;

/** Every open position, one object per line, streamed from the daily file. */
export declare function positions(options?: Options): AsyncGenerator<Position>;

/** The machine-readable contract this client was written against. */
export declare function openapi(options?: Options): Promise<Record<string, unknown>>;
