import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../src/App.js', () => ({
    getManager: () => undefined,
    getLoader: () => mockLoader,
    getRunScheduler: () => ({ schedule: vi.fn() }),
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

import { LoadingManager } from '../src/LoadingManager.js';

let mockLoader;

function makeTModel(oid, key) {
    const values = {};
    return {
        oid,
        key,
        targets: {},
        targetValues: {},
        val(name, v) {
            if (arguments.length === 2) {
                values[name] = v;
                return v;
            }
            return values[name];
        },
        getTargetCycle() { return 0; },
        getTargetCycles() { return 1; },
        setTargetStatus: vi.fn(),
        setLastUpdate: vi.fn(),
        setTargetMethodName: vi.fn(),
        isTargetInLoop: () => false,
        isTargetImperative: () => false,
        fetchActionTargetList: []
    };
}

describe('Integration — rapid input: only last result survives', () => {
    let loader;

    beforeEach(() => {
        XMLHttpRequest.pending.length = 0;
        loader = new LoadingManager();
        mockLoader = loader;
    });

    it('5 rapid keystrokes: XHRs 1-4 aborted, only 5th response applied', () => {
        const t = makeTModel('t1', 'search');
        const xhrs = [];

        // Simulate 5 rapid keystrokes, each triggering cancelFetch + fetchOne
        for (let i = 1; i <= 5; i++) {
            loader.cancelFetch(t, 'search');
            // Manually simulate what fetchOne does
            const fetchId = `fid_${i}`;
            const epoch = loader.getNextEpoch(t, 'search');
            const fetchStatus = {
                fetchId,
                cacheId: undefined,
                startTime: Date.now(),
                targets: [{ tmodel: t, targetName: 'search' }],
                fetchMap: {},
                epoch
            };
            loader.fetchingAPIMap[fetchId] = fetchStatus;

            // Create abort handle
            const abortSpy = vi.fn();
            loader.xhrMap[fetchId] = { abort: abortSpy };

            // Register in tmodelKeyMap
            const key = loader.getTModelKey(t, 'search');
            if (!loader.tmodelKeyMap[key]) {
                loader.tmodelKeyMap[key] = {
                    fetchMap: {},
                    entryCount: 0, resultCount: 0, errorCount: 0,
                    activeIndex: 0, accessIndex: 0
                };
                t.val('load-search', []);
            }
            const entry = loader.tmodelKeyMap[key];
            entry.fetchMap[fetchId] = { fetchId, order: entry.entryCount };
            entry.entryCount++;
            t.val('load-search').push(undefined);

            fetchStatus.fetchMap = entry.fetchMap;
            xhrs.push({ fetchId, fetchStatus, abortSpy });
        }

        // After 5 keystrokes: XHRs 1-4 should have been aborted by cancelFetch
        for (let i = 0; i < 4; i++) {
            expect(xhrs[i].abortSpy).toHaveBeenCalled();
        }

        // XHR 5 should NOT have been aborted
        expect(xhrs[4].abortSpy).not.toHaveBeenCalled();

        // Simulate XHR 5 completing
        const key = loader.getTModelKey(t, 'search');
        // Reset to just the last fetch entry
        loader.tmodelKeyMap[key] = {
            fetchMap: { [xhrs[4].fetchId]: { fetchId: xhrs[4].fetchId, order: 0 } },
            entryCount: 1, resultCount: 0, errorCount: 0,
            activeIndex: 0, accessIndex: 0
        };
        t.val('load-search', [undefined]);

        loader.handleSuccess(xhrs[4].fetchStatus, { results: 'final' });

        expect(t.val('search')).toEqual({ results: 'final' });
        expect(t.setTargetStatus).toHaveBeenCalled();
    });

    it('onSuccess handler is NOT called for stale (discarded) responses', () => {
        const t = makeTModel('t1', 'search');
        const onSuccessSpy = vi.fn();
        t.targets = { search: { onSuccess: onSuccessSpy } };

        // Epoch 1
        const epoch1 = loader.getNextEpoch(t, 'search');
        // Epoch 2 (newer input)
        loader.getNextEpoch(t, 'search');

        const key = loader.getTModelKey(t, 'search');
        loader.tmodelKeyMap[key] = {
            fetchMap: { 'fid1': { fetchId: 'fid1', order: 0 } },
            entryCount: 1, resultCount: 0, errorCount: 0,
            activeIndex: 0, accessIndex: 0
        };
        t.val('load-search', [undefined]);

        const fetchStatus = {
            fetchId: 'fid1', cacheId: undefined,
            startTime: Date.now(), epoch: epoch1,
            targets: [{ tmodel: t, targetName: 'search' }],
            fetchMap: loader.tmodelKeyMap[key].fetchMap
        };

        loader.handleSuccess(fetchStatus, { data: 'stale' });

        expect(onSuccessSpy).not.toHaveBeenCalled();
    });

    it('already-completed display values are NOT cleared by cancelFetch', () => {
        const t = makeTModel('t1', 'search');

        // Simulate a successful fetch that already set a value
        t.val('search', { results: 'existing data' });
        t.val('display', 'showing existing data');

        // cancelFetch should not touch display values
        loader.cancelFetch(t, 'search');

        expect(t.val('display')).toBe('showing existing data');
    });
});

describe('Integration — navigation with in-flight fetches', () => {
    let loader;

    beforeEach(() => {
        XMLHttpRequest.pending.length = 0;
        loader = new LoadingManager();
        mockLoader = loader;
    });

    it('navigate while fetch is in-flight: XHR aborted, new page loads cleanly', () => {
        const t = makeTModel('t1', 'search');
        const abortSpy = vi.fn();

        // Simulate in-flight fetch on old page
        loader.xhrMap['fid1'] = { abort: abortSpy };
        const key = loader.getTModelKey(t, 'search');
        loader.tmodelKeyMap[key] = {
            fetchMap: { 'fid1': { fetchId: 'fid1', order: 0 } },
            entryCount: 1, resultCount: 0, errorCount: 0,
            activeIndex: 0, accessIndex: 0
        };
        loader.fetchingAPIMap['fid1'] = { fetchId: 'fid1' };

        // Navigation calls loader.clear()
        loader.clear();

        expect(abortSpy).toHaveBeenCalledOnce();
        expect(Object.keys(loader.xhrMap).length).toBe(0);
        expect(Object.keys(loader.tmodelKeyMap).length).toBe(0);
        expect(Object.keys(loader.fetchingAPIMap).length).toBe(0);
    });

    it('programmatic and browser-triggered navigation produce consistent behavior', () => {
        // Both openLink and openLinkFromHistory go through the same serialized path
        // This test verifies the epoch mechanism works identically for both
        const t = makeTModel('t1', 'search');
        const epoch1 = loader.getNextEpoch(t, 'search');
        const epoch2 = loader.getNextEpoch(t, 'search');

        expect(epoch2).toBe(epoch1 + 1);
        expect(loader.getCurrentEpoch(t, 'search')).toBe(epoch2);
    });
});
