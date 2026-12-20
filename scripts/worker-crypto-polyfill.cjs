// Loaded inside D2's worker thread on Node 18, where globalThis.crypto is not exposed by default.
const { webcrypto } = require('node:crypto');
if (!globalThis.crypto) globalThis.crypto = webcrypto;
