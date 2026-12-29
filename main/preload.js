/**
 * preload.js — The only bridge between the pages and the computer.
 * Pages can use the functions listed here and nothing else.
 */

const { contextBridge, ipcRenderer } = require('electron');

const call = (name) => (...args) => ipcRenderer.invoke(name, ...args);
const listen = (channel) => (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld('api', {
    platform: process.platform,
    app: { info: call('app:info'), minimize: call('app:minimize'), maximize: call('app:maximize'), hide: call('app:hide'), quit: call('app:quit'), open: call('app:open'), checkUpdate: call('app:checkUpdate'), openUpdate: call('app:openUpdate') },
    profile: { get: call('profile:get'), save: call('profile:save') },
    setup: { preview: call('setup:preview'), finish: call('setup:finish') },
    settings: { get: call('settings:get'), save: call('settings:save'), startAtLogin: call('settings:startAtLogin'), setKey: call('settings:setKey') },
    today: { get: call('today:get') },
    live: { get: call('live:get') },
    habits: { add: call('habits:add'), remove: call('habits:remove'), sleep: call('habits:sleep'), target: call('habits:target') },
    checkin: { save: call('checkin:save') },
    goals: { add: call('goals:add'), tomorrow: call('goals:tomorrow'), done: call('goals:done'), delete: call('goals:delete') },
    breaks: { take: call('breaks:take'), pause: call('breaks:pause'), resume: call('breaks:resume') },
    focus: { start: call('focus:start'), pause: call('focus:pause'), resume: call('focus:resume'), stop: call('focus:stop') },
    plan: { get: call('plan:get'), save: call('plan:save'), make: call('plan:make') },
    reminders: { save: call('reminders:save'), delete: call('reminders:delete') },
    insights: { get: call('insights:get'), review: call('insights:review'), copy: call('insights:copy'), copyPicture: call('insights:copyPicture'), savePicture: call('insights:savePicture') },
    data: { export: call('data:export'), openFolder: call('data:openFolder'), deleteAll: call('data:deleteAll') },
    overlay: { get: call('overlay:get'), act: call('overlay:act') },
    onLive: listen('live'),
    onChanged: listen('changed'),
    onOverlay: listen('overlay'),
});
