import { describe, it, expect, beforeEach, vi } from 'vitest';

// Break circular dependency: $Dom.js imports getManager from App.js,
// and App.js auto-initializes at import time. Mock App.js to prevent that.
vi.mock('../src/App.js', () => ({
    getManager: () => undefined,
    getLoader: () => undefined,
    getRunScheduler: () => undefined,
    getLocationManager: () => undefined,
    getEvents: () => undefined,
    getPager: () => undefined,
    getAnimationManager: () => undefined,
    getTModelById: () => undefined,
    getDomTModelById: () => undefined,
    tApp: undefined,
    App: {},
    tRoot: () => undefined,
    isRunning: () => false
}));

import { $Dom } from '../src/$Dom.js';

describe('$Dom.ajax', () => {
    beforeEach(() => {
        XMLHttpRequest.pending.length = 0;
    });

    it('returns an object with an abort() method', () => {
        const handle = $Dom.ajax({
            url: '/api/test',
            type: 'GET',
            dataType: 'json',
            success() {},
            error() {}
        });

        expect(handle).toBeDefined();
        expect(typeof handle.abort).toBe('function');
    });

    it('calls success with parsed JSON on status 200', () => {
        let result;
        $Dom.ajax({
            url: '/api/data',
            type: 'GET',
            dataType: 'json',
            success(data) { result = data; },
            error() {}
        });

        const xhrs = XMLHttpRequest.flush();
        expect(xhrs.length).toBe(1);
        xhrs[0].respond(200, { hello: 'world' });

        expect(result).toEqual({ hello: 'world' });
    });

    it('calls error with status code on non-200', () => {
        let errStatus;
        $Dom.ajax({
            url: '/api/fail',
            type: 'GET',
            dataType: 'json',
            success() {},
            error(status) { errStatus = status; }
        });

        const xhrs = XMLHttpRequest.flush();
        xhrs[0].respond(404, 'not found');

        expect(errStatus).toBe(404);
    });

    it('abort() before completion prevents success callback', () => {
        let called = false;
        const handle = $Dom.ajax({
            url: '/api/test',
            type: 'GET',
            dataType: 'json',
            success() { called = true; },
            error() { called = true; }
        });

        handle.abort();

        // Even if the XHR fires readyState=4 with status=0,
        // the callback should be suppressed
        expect(called).toBe(false);
    });

    it('abort() before completion prevents error callback', () => {
        let called = false;
        const handle = $Dom.ajax({
            url: '/api/test',
            type: 'GET',
            dataType: 'json',
            success() { called = true; },
            error() { called = true; }
        });

        handle.abort();
        expect(called).toBe(false);
    });

    it('abort() on already-completed request is a safe no-op', () => {
        let callCount = 0;
        const handle = $Dom.ajax({
            url: '/api/test',
            type: 'GET',
            dataType: 'json',
            success() { callCount++; },
            error() {}
        });

        const xhrs = XMLHttpRequest.flush();
        xhrs[0].respond(200, { ok: true });
        expect(callCount).toBe(1);

        // Abort after completion — should not fire again
        handle.abort();
        expect(callCount).toBe(1);
    });

    it('ignoring the return value produces identical behavior (backward compat)', () => {
        let result;
        // No variable captures the return value
        $Dom.ajax({
            url: '/api/test',
            type: 'GET',
            dataType: 'json',
            success(data) { result = data; },
            error() {}
        });

        const xhrs = XMLHttpRequest.flush();
        xhrs[0].respond(200, [1, 2, 3]);
        expect(result).toEqual([1, 2, 3]);
    });
});
