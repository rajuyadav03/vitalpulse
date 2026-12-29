/**
 * updates.js — Asks GitHub once a day if there is a newer version.
 * Nothing about you is sent, and nothing is installed by itself. It can be turned off in Settings.
 */

const { app, net, shell } = require('electron');
const { isNewer } = require('../services/version');

const REPO = 'rajuyadav03/vitalpulse';
const PAGE = `https://github.com/${REPO}/releases/latest`;
const DAY = 24 * 3600000;

function createUpdates({ db, isOn, onFound }) {
    const address = (!app.isPackaged && process.env.VITALPULSE_UPDATE_URL) || (app.isPackaged ? `https://api.github.com/repos/${REPO}/releases/latest` : null);

    const found = () => {
        const saved = db.getValue('update');
        return isOn() && saved && isNewer(saved.version, app.getVersion()) ? saved.version.replace(/^v/, '') : null;
    };

    async function check(force = false) {
        const saved = db.getValue('update');
        if (!address || (!force && (!isOn() || Date.now() - (saved?.checkedAt || 0) < DAY))) return found();
        const before = found();
        const answer = await net.fetch(address, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'VitalPulse' } });
        if (!answer.ok) throw new Error('GitHub did not answer. Try again later.');
        const { tag_name: version } = await answer.json();
        db.setValue('update', { checkedAt: Date.now(), version: String(version).slice(0, 40) });
        if (found() !== before) onFound();
        return found();
    }

    const quietly = () => check().catch(() => { /* no internet: ask again later */ });
    let timer = null;
    return {
        found,
        check,
        start() { setTimeout(quietly, 15000); timer = setInterval(quietly, 3600000); },
        stop() { clearInterval(timer); },
        open: () => shell.openExternal(PAGE),
    };
}

module.exports = { createUpdates };
