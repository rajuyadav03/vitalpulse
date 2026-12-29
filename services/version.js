/** version.js — Compares version numbers like "v2.10.0" and "2.9.3". */

const parts = (version) => {
    const found = String(version).trim().match(/^v?(\d+)\.(\d+)\.(\d+)$/);
    return found ? found.slice(1).map(Number) : null;
};

/** True only when both are normal versions and the first one is higher. */
function isNewer(candidate, current) {
    const a = parts(candidate);
    const b = parts(current);
    if (!a || !b) return false;
    const i = a.findIndex((n, k) => n !== b[k]);
    return i >= 0 && a[i] > b[i];
}

module.exports = { isNewer };
