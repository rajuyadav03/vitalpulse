/**
 * activity.js — Reads what Windows writes down about microphone and camera use.
 *
 * Windows keeps a list of apps that used the microphone, with a start and a stop time.
 * The stop time is 0 while an app is using it. No sound or picture is ever opened here.
 */

const KNOWN = {
    chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox', brave: 'Brave', opera: 'Opera', zoom: 'Zoom', cpthost: 'Zoom',
    teams: 'Teams', 'ms-teams': 'Teams', msteams: 'Teams', slack: 'Slack', discord: 'Discord', skype: 'Skype', skypeapp: 'Skype',
    ciscocollabhost: 'Webex', webex: 'Webex', whatsapp: 'WhatsApp', 'whatsapp.root': 'WhatsApp', telegram: 'Telegram', obs64: 'OBS', code: 'VS Code',
};

/** "C:#Program Files#Zoom#zoom.exe" or "MSTeams_8wekyb3d8bbwe" → a name people know. */
function appName(key) {
    const file = key.includes('#') ? key.split('#').pop().replace(/\.exe$/i, '') : key.split('_')[0].split('.').pop();
    const clean = file.trim();
    return KNOWN[clean.toLowerCase()] || (clean ? clean[0].toUpperCase() + clean.slice(1) : 'An app');
}

const EPOCH = 116444736000000000n; // Windows counts from the year 1601

/** Windows time (a number of 100 ns steps) → milliseconds since 1970. */
const windowsTime = (hex) => Number((BigInt(hex) - EPOCH) / 10000n);

/**
 * Apps that use the microphone or camera right now.
 * @param {string} text - what `reg query … /s` printed
 * @param {number} startedAfter - when the computer started. An older entry was left behind by a crash.
 * @returns {{ app: string, since: number }[]}
 */
function appsInUse(text, startedAfter) {
    const found = [];
    let key = null;
    let since = null;
    for (const line of text.split(/\r?\n/)) {
        if (/^HKEY_/.test(line)) {
            key = line.trim().split('\\').pop();
            since = null;
            continue;
        }
        const value = line.match(/^\s+LastUsedTime(Start|Stop)\s+REG_QWORD\s+(0x[0-9a-f]+)/i);
        if (!key || !value) continue;
        if (value[1].toLowerCase() === 'start') since = BigInt(value[2]) === 0n ? null : windowsTime(value[2]);
        else if (BigInt(value[2]) === 0n && since !== null && since >= startedAfter) found.push({ app: appName(key), since });
    }
    return found;
}

module.exports = { appName, appsInUse, windowsTime };
