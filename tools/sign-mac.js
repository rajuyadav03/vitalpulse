/**
 * sign-mac.js — Part of the build on a Mac.
 * VitalPulse has no paid Apple certificate, so the app gets a simple signature of its own ("ad hoc").
 * With it, macOS asks if you want to open the app. Without it, macOS says that the file is damaged.
 */

const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function signMac({ electronPlatformName, appOutDir, packager }) {
    if (electronPlatformName !== 'darwin') return;
    const app = path.join(appOutDir, `${packager.appInfo.productFilename}.app`);
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
    execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
};
