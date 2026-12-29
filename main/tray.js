/**
 * tray.js — The small icon near the clock, for quick actions without opening the app.
 */

const { Tray, Menu } = require('electron');
const path = require('path');

// The Windows file holds every size. A Mac paints a "Template" picture in the colour of its menu bar.
const PICTURE = { win32: 'icon.ico', darwin: 'trayTemplate.png' }[process.platform] || 'tray.png';

function createTray({ core, open, quit }) {
    const tray = new Tray(path.join(__dirname, '..', 'assets', PICTURE));
    tray.on('click', open);

    let shown = '';

    function update() {
        const { breaks, focus } = core.live();
        const paused = breaks.state === 'paused';
        const act = (work) => () => { work(); core.changed(); };

        // Rebuilding the menu closes it if it is open, so only do it when it is different.
        const signature = `${paused}|${focus.state}`;
        if (signature !== shown) {
            shown = signature;
            tray.setContextMenu(Menu.buildFromTemplate([
                { label: 'Open VitalPulse', click: open },
                { type: 'separator' },
                { label: 'I drank a glass of water', click: act(() => core.db.addHabit('water')) },
                { label: 'Take a break now', click: () => core.takeBreak('move') },
                { label: 'Breathe for one minute', click: () => core.takeBreak('breathe') },
                focus.state === 'idle'
                    ? { label: 'Start focus', click: act(() => core.focus.start({ minutes: core.getSettings().focusMinutes }, Date.now())) }
                    : { label: 'Stop focus', click: act(() => core.focus.stop(Date.now())) },
                { type: 'separator' },
                ...(paused
                    ? [{ label: 'Resume breaks and reminders', click: act(() => core.engine.resume()) }]
                    : [{
                        label: 'Pause breaks and reminders',
                        submenu: [
                            { label: 'For 30 minutes', click: act(() => core.engine.pause(30, Date.now())) },
                            { label: 'For 1 hour', click: act(() => core.engine.pause(60, Date.now())) },
                            { label: 'For 2 hours', click: act(() => core.engine.pause(120, Date.now())) },
                            { label: 'Until I resume', click: act(() => core.engine.pause(0, Date.now())) },
                        ],
                    }]),
                { type: 'separator' },
                { label: 'Quit VitalPulse', click: quit },
            ]));
        }

        const minutes = (seconds) => Math.max(1, Math.round(seconds / 60));
        if (focus.state !== 'idle') tray.setToolTip(`VitalPulse: ${minutes(focus.secondsLeft)} min of focus left`);
        else if (paused) tray.setToolTip('VitalPulse: breaks are paused');
        else if (breaks.state === 'busy') tray.setToolTip(`VitalPulse: breaks wait until ${breaks.busy.reason === 'call' ? 'your call' : 'the full-screen app'} is over`);
        else if (breaks.inSeconds !== null) tray.setToolTip(`VitalPulse: next break in ${minutes(breaks.inSeconds)} min`);
        else tray.setToolTip('VitalPulse');
    }

    update();
    const timer = setInterval(update, 15000);
    return {
        update,
        balloon(title, content) { if (process.platform === 'win32') tray.displayBalloon({ title, content, iconType: 'info' }); },
        destroy() { clearInterval(timer); tray.destroy(); },
    };
}

module.exports = { createTray };
