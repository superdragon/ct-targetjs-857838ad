// Jest config for the "only honor the latest" invalidation tests.
// Tests exercise the managers/gates directly under jsdom (App.js auto-boots a
// tApp on import because document.readyState === 'complete').
//
// babel-jest is given an isolated preset (configFile/babelrc: false) targeting
// the current Node so ESM is transpiled to CJS without pulling in the project's
// browser-oriented core-js polyfill machinery from babel.config.json.
module.exports = {
    testEnvironment: 'jsdom',
    testMatch: ['**/test/**/*.test.js'],
    transform: {
        '^.+\\.js$': ['babel-jest', {
            babelrc: false,
            configFile: false,
            presets: [['@babel/preset-env', { targets: { node: 'current' } }]],
        }],
    },
};
