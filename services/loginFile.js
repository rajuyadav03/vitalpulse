/**
 * loginFile.js — The small file that opens VitalPulse at login on a Mac and on Linux.
 * A Mac lets only apps with a paid certificate add themselves to its login list, and Linux has no list.
 */

const ID = 'com.vitalpulse.app';

const xml = (text) => text.replace(/[&<>]/g, (sign) => `&#${sign.charCodeAt(0)};`);
// In a .desktop file the signs \ " ` $ need two more \ before them, and % is written twice.
const quoted = (text) => `"${text.replace(/[\\"`$]/g, (sign) => `\\\\${sign === '\\' ? '\\\\' : sign}`).replaceAll('%', '%%')}"`;

/** The part of the file that names the program. */
const COMMAND = {
    darwin: (program) => `<array>
        <string>${xml(program)}</string>
        <string>--hidden</string>
    </array>`,
    linux: (program) => `Exec=${quoted(program)} --hidden\n`,
};

const AROUND = {
    darwin: (command) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>${ID}</string>
    <key>AssociatedBundleIdentifiers</key>
    <string>${ID}</string>
    <key>ProgramArguments</key>
    ${command}
    <key>RunAtLoad</key>
    <true/>
    <key>ProcessType</key>
    <string>Interactive</string>
</dict>
</plist>
`,
    linux: (command) => `[Desktop Entry]
Type=Application
Name=VitalPulse
Comment=Breaks for your eyes and body
${command}X-GNOME-Autostart-enabled=true
`,
};

const loginFile = (system, program) => AROUND[system](COMMAND[system](program));

/** Does this file open the program? Linux desktops turn such a file off with a line in it. */
const opensAtLogin = (system, text, program) => text.includes(COMMAND[system](program)) && !/^(Hidden=true|X-GNOME-Autostart-enabled=false)$/m.test(text);

module.exports = { ID, loginFile, opensAtLogin };
