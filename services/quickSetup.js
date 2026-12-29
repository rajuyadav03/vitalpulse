/**
 * quickSetup.js — Turns the answer to one question, "What bothers you?", into settings.
 * You are only reminded of the things you picked. With no answer you get a balanced start.
 */

const BODY = ['neck', 'shoulders', 'back', 'wrists'];
const NAMES = { neck: 'neck', shoulders: 'shoulders', back: 'back', wrists: 'wrists' };

const list = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

function quickSetup(areas) {
    const none = areas.length === 0;
    const has = (...names) => names.some((name) => areas.includes(name));
    const body = areas.filter((area) => BODY.includes(area));

    const settings = {
        areas,
        eyeEvery: none || has('eyes') ? 20 : 0,
        moveEvery: none || has(...BODY, 'energy', 'stress') ? 50 : 0,
        waterEvery: none ? 90 : has('water') ? 60 : 0,
        blinkEvery: has('eyes') ? 10 : 0,
        postureEvery: has('neck', 'shoulders', 'back') ? 25 : 0,
        planReminders: false, // you did not ask for them yet: they are one click away on the Plan page
    };

    const promises = [];
    if (settings.eyeEvery) promises.push({ icon: 'eyes', text: 'Rest your eyes for 20 seconds', when: 'every 20 min' });
    if (settings.blinkEvery) promises.push({ icon: 'blink', text: 'A tiny hint to blink', when: 'every 10 min' });
    if (settings.moveEvery) {
        const what = body.length ? `Stretches for ${body.length < 4 ? 'your ' : ''}${list(body.map((area) => NAMES[area]))}` : has('stress') && !has('energy') ? 'Move a little and breathe slowly' : 'Stand up and move for 2 minutes';
        promises.push({ icon: 'move', text: what, when: 'every 50 min' });
    }
    if (settings.postureEvery) promises.push({ icon: 'posture', text: 'A tiny hint to sit tall', when: 'every 25 min' });
    if (settings.waterEvery) promises.push({ icon: 'water', text: 'Drink a glass of water', when: settings.waterEvery === 60 ? 'every hour' : 'every 90 min' });
    return { settings, promises };
}

module.exports = { quickSetup };
