// Version comparison and the "open What's new?" decision. Versions are today's labels ("1.05a": major,
// two-digit minor, a = alpha, b = beta) or semver ("1.6.0", "1.6.0-beta"); the scheme is still open, so
// both compare: numbers part by part (missing parts are 0, so "1.06" = "1.6.0"), then a release beats any
// pre-release suffix, and suffixes compare alphabetically (a < b).
//
// One exception: the alpha builds came before the beta line restarted the numbering at 1.00b, so an alpha
// label of major 1 ("1.05a") is older than every other 1.x version ("1.00b", "1.01b", "1.0.0-beta").

type Parsed = { parts: number[]; suffix: string };

function parse(version: string): Parsed {
	const m = version.trim().match(/^v?(\d+(?:\.\d+)*)[-.]?([0-9A-Za-z.-]*)$/);
	if (!m) return { parts: [], suffix: version };
	return { parts: m[1].split('.').map(Number), suffix: m[2].toLowerCase() };
}

/** An alpha build from before the beta line, e.g. "1.05a". */
const isPreBetaAlpha = (v: Parsed) => v.parts[0] === 1 && v.suffix === 'a';

/** Negative when `a` is older than `b`, positive when newer, 0 when they name the same version. */
export function compareVersions(a: string, b: string): number {
	const pa = parse(a);
	const pb = parse(b);
	if (pa.parts[0] === 1 && pb.parts[0] === 1 && isPreBetaAlpha(pa) !== isPreBetaAlpha(pb))
		return isPreBetaAlpha(pa) ? -1 : 1;
	for (let i = 0; i < Math.max(pa.parts.length, pb.parts.length); i++) {
		const d = (pa.parts[i] ?? 0) - (pb.parts[i] ?? 0);
		if (d !== 0) return Math.sign(d);
	}
	if (pa.suffix === pb.suffix) return 0;
	if (!pa.suffix) return 1;
	if (!pb.suffix) return -1;
	return pa.suffix < pb.suffix ? -1 : 1;
}

export const isNewer = (candidate: string, than: string) => compareVersions(candidate, than) > 0;

/**
 * What to do at start-up with the version last seen on this device. `show`: open What's new once (the
 * version changed and the setting is on). `remember`: save `current` as the last seen version and, when
 * set, `updatedFrom` as the version the user came from.
 *
 * No last seen version means a fresh install (onboarding greets those) or an install from before this
 * setting existed: nothing opens, the version is only remembered.
 */
export function startupWhatsNew(
	lastSeen: string | null,
	current: string,
	enabled: boolean
): { show: boolean; remember: boolean; updatedFrom: string | null } {
	if (lastSeen === null) return { show: false, remember: true, updatedFrom: null };
	const order = compareVersions(current, lastSeen);
	if (order === 0) return { show: false, remember: false, updatedFrom: null };
	// Back on an older version (a downgrade): its notes are not news.
	if (order < 0) return { show: false, remember: true, updatedFrom: null };
	return { show: enabled, remember: true, updatedFrom: lastSeen };
}
