// On a Mac, commands.js adds every installed app to its list. Load this first
// so a test sees only the built-in list, whatever this computer has installed.
const id = require.resolve("../../app/apps.cjs");
require.cache[id] = { id, filename: id, loaded: true, exports: () => {} };
