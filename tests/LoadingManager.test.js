import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../src/App.js', () => ({
    getManager: () => undefined,
    getLoader: () => undefined,
    getRunScheduler: () => ({
        schedule: vi.fn()
    }),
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

describe('LoadingManager — epoch tracking', () => {
    let loader;

    beforeEach(() => {
        XMLHttpRequest.pending.length = 0;
        loader = new LoadingManager();
    });

    it('first fetch for target gets epoch=1', () => {
        const t = makeTModel('t1', 'search');
        const epoch = loader.getNextEpoch(t, 'search');
        expect(epoch).toBe(1);
    });

    it('second fetch for same target gets epoch=2', () => {
        const t = makeTModel('t1', 'search');
        loader.getNextEpoch(t, 'search');
        const epoch = loader.getNextEpoch(t, 'search');
        expect(epoch).toBe(2);
    });

    it('getCurrentEpoch returns 0 for untouched target', () => {
        const t = makeTModel('t1', 'search');
        expect(loader.getCurrentEpoch(t, 'search')).toBe(0);
    });

    it('different targets on same tmodel have independent epochs', () => {
        const t = makeTModel('t1', 'search');
        loader.getNextEpoch(t, 'search');
        loader.getNextEpoch(t, 'search');
        loader.getNextEpoch(t, 'results');
        expect(loader.getCurrentEpoch(t, 'search')).toBe(2);
        expect(loader.getCurrentEpoch(t, 'results')).toBe(1);
    });

    it('same target name on different tmodels has independent epochs', () => {
        const t1 = makeTModel('t1', 'search');
        const t2 = makeTModel('t2', 'search');
        loader.getNextEpoch(t1, 'search');
        loader.getNextEpoch(t1, 'search');
        loader.getNextEpoch(t2, 'search');
        expect(loader.getCurrentEpoch(t1, 'search')).toBe(2);
        expect(loader.getCurrentEpoch(t2, 'search')).toBe(1);
    });

    it('handleSuccess discards result when epoch is stale', () => {
        const t = makeTModel('t1', 'search');

        // Simulate: epoch 1 fetch
        const epoch1 = loader.getNextEpoch(t, 'search');
        // Simulate: epoch 2 fetch (newer)
        loader.getNextEpoch(t, 'search');

        // Set up tmodelKeyMap as if fetch was registered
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

        // resultCount should NOT have been incremented (stale epoch)
        expect(loader.tmodelKeyMap[key].resultCount).toBe(0);
        expect(t.setTargetStatus).not.toHaveBeenCalled();
    });

    it('handleSuccess applies result when epoch matches current', () => {
        const t = makeTModel('t1', 'search');

        const epoch = loader.getNextEpoch(t, 'search');

        const key = loader.getTModelKey(t, 'search');
        loader.tmodelKeyMap[key] = {
            fetchMap: { 'fid1': { fetchId: 'fid1', order: 0 } },
            entryCount: 1, resultCount: 0, errorCount: 0,
            activeIndex: 0, accessIndex: 0
        };
        t.val('load-search', [undefined]);

        const fetchStatus = {
            fetchId: 'fid1', cacheId: undefined,
            startTime: Date.now(), epoch,
            targets: [{ tmodel: t, targetName: 'search' }],
            fetchMap: loader.tmodelKeyMap[key].fetchMap
        };

        loader.handleSuccess(fetchStatus, { data: 'fresh' });

        expect(loader.tmodelKeyMap[key].resultCount).toBe(1);
        expect(t.val('search')).toEqual({ data: 'fresh' });
        expect(t.setTargetStatus).toHaveBeenCalled();
    });

    it('handleError discards error when epoch is stale', () => {
        const t = makeTModel('t1', 'search');

        const epoch1 = loader.getNextEpoch(t, 'search');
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

        loader.handleError(fetchStatus, 'network error');

        expect(loader.tmodelKeyMap[key].errorCount).toBe(0);
    });
});

describe('LoadingManager — cancelFetch', () => {
    let loader;

    beforeEach(() => {
        XMLHttpRequest.pending.length = 0;
        loader = new LoadingManager();
    });

    it('cancelFetch aborts in-flight XHR', () => {
        const t = makeTModel('t1', 'search');
        const fetchId = 'fid1';

        // Simulate an in-flight fetch
        const abortSpy = vi.fn();
        loader.xhrMap[fetchId] = { abort: abortSpy };

        const key = loader.getTModelKey(t, 'search');
        loader.tmodelKeyMap[key] = {
            fetchMap: { [fetchId]: { fetchId, order: 0 } },
            entryCount: 1, resultCount: 0, errorCount: 0,
            activeIndex: 0, accessIndex: 0
        };
        loader.fetchingAPIMap[fetchId] = { fetchId };

        loader.cancelFetch(t, 'search');

        expect(abortSpy).toHaveBeenCalledOnce();
        expect(loader.xhrMap[fetchId]).toBeUndefined();
        expect(loader.fetchingAPIMap[fetchId]).toBeUndefined();
        expect(loader.tmodelKeyMap[key]).toBeUndefined();
    });

    it('cancelFetch bumps epoch', () => {
        const t = makeTModel('t1', 'search');
        const before = loader.getCurrentEpoch(t, 'search');
        loader.cancelFetch(t, 'search');
        const after = loader.getCurrentEpoch(t, 'search');
        expect(after).toBe(before + 1);
    });

    it('cancelFetch on non-existent target is a safe no-op', () => {
        const t = makeTModel('t1', 'nonexistent');
        expect(() => loader.cancelFetch(t, 'nonexistent')).not.toThrow();
    });

    it('cancelFetch cleans up multiple in-flight XHRs for same target', () => {
        const t = makeTModel('t1', 'search');
        const abort1 = vi.fn();
        const abort2 = vi.fn();
        loader.xhrMap['fid1'] = { abort: abort1 };
        loader.xhrMap['fid2'] = { abort: abort2 };

        const key = loader.getTModelKey(t, 'search');
        loader.tmodelKeyMap[key] = {
            fetchMap: {
                'fid1': { fetchId: 'fid1', order: 0 },
                'fid2': { fetchId: 'fid2', order: 1 }
            },
            entryCount: 2, resultCount: 0, errorCount: 0,
            activeIndex: 0, accessIndex: 0
        };
        loader.fetchingAPIMap['fid1'] = {};
        loader.fetchingAPIMap['fid2'] = {};

        loader.cancelFetch(t, 'search');

        expect(abort1).toHaveBeenCalledOnce();
        expect(abort2).toHaveBeenCalledOnce();
    });
});

describe('LoadingManager — deleteFetches', () => {
    let loader;

    beforeEach(() => {
        XMLHttpRequest.pending.length = 0;
        loader = new LoadingManager();
    });

    it('aborts all XHRs for a tmodel across multiple targets', () => {
        const t = makeTModel('t1', 'search');
        const abort1 = vi.fn();
        const abort2 = vi.fn();
        loader.xhrMap['fid1'] = { abort: abort1 };
        loader.xhrMap['fid2'] = { abort: abort2 };

        const key1 = loader.getTModelKey(t, 'search');
        const key2 = loader.getTModelKey(t, 'results');
        loader.tmodelKeyMap[key1] = {
            fetchMap: { 'fid1': { fetchId: 'fid1', order: 0 } },
            entryCount: 1, resultCount: 0, errorCount: 0,
            activeIndex: 0, accessIndex: 0
        };
        loader.tmodelKeyMap[key2] = {
            fetchMap: { 'fid2': { fetchId: 'fid2', order: 0 } },
            entryCount: 1, resultCount: 0, errorCount: 0,
            activeIndex: 0, accessIndex: 0
        };

        loader.deleteFetches(t);

        expect(abort1).toHaveBeenCalledOnce();
        expect(abort2).toHaveBeenCalledOnce();
        expect(loader.tmodelKeyMap[key1]).toBeUndefined();
        expect(loader.tmodelKeyMap[key2]).toBeUndefined();
    });

    it('does NOT abort XHRs belonging to other tmodels', () => {
        const t1 = makeTModel('t1', 'search');
        const t2 = makeTModel('t2', 'search');
        const abort1 = vi.fn();
        const abort2 = vi.fn();
        loader.xhrMap['fid1'] = { abort: abort1 };
        loader.xhrMap['fid2'] = { abort: abort2 };

        const key1 = loader.getTModelKey(t1, 'search');
        const key2 = loader.getTModelKey(t2, 'search');
        loader.tmodelKeyMap[key1] = {
            fetchMap: { 'fid1': { fetchId: 'fid1', order: 0 } },
            entryCount: 1, resultCount: 0, errorCount: 0,
            activeIndex: 0, accessIndex: 0
        };
        loader.tmodelKeyMap[key2] = {
            fetchMap: { 'fid2': { fetchId: 'fid2', order: 0 } },
            entryCount: 1, resultCount: 0, errorCount: 0,
            activeIndex: 0, accessIndex: 0
        };

        loader.deleteFetches(t1);

        expect(abort1).toHaveBeenCalledOnce();
        expect(abort2).not.toHaveBeenCalled();
        expect(loader.tmodelKeyMap[key2]).toBeDefined();
    });

    it('cleans epoch entries for the tmodel', () => {
        const t = makeTModel('t1', 'search');
        loader.getNextEpoch(t, 'search');
        expect(loader.getCurrentEpoch(t, 'search')).toBe(1);

        loader.deleteFetches(t);
        expect(loader.getCurrentEpoch(t, 'search')).toBe(0);
    });
});

describe('LoadingManager — clear()', () => {
    let loader;

    beforeEach(() => {
        XMLHttpRequest.pending.length = 0;
        loader = new LoadingManager();
    });

    it('aborts ALL in-flight XHRs across all tmodels', () => {
        const abort1 = vi.fn();
        const abort2 = vi.fn();
        loader.xhrMap['fid1'] = { abort: abort1 };
        loader.xhrMap['fid2'] = { abort: abort2 };

        loader.clear();

        expect(abort1).toHaveBeenCalledOnce();
        expect(abort2).toHaveBeenCalledOnce();
    });

    it('resets fetchEpochMap to empty', () => {
        const t = makeTModel('t1', 'search');
        loader.getNextEpoch(t, 'search');
        loader.clear();
        expect(loader.getCurrentEpoch(t, 'search')).toBe(0);
    });
});

describe('LoadingManager — callOnErrorHandler bug fix', () => {
    let loader;

    beforeEach(() => {
        XMLHttpRequest.pending.length = 0;
        loader = new LoadingManager();
    });

    it('records "onError" (not "onSuccess") as the method name', () => {
        const t = makeTModel('t1', 'search');
        const onErrorFn = vi.fn();
        t.targets = { search: { onError: onErrorFn } };

        loader.callOnErrorHandler(t, 'search');

        expect(t.setTargetMethodName).toHaveBeenCalledWith('search', 'onError');
        expect(onErrorFn).toHaveBeenCalledOnce();
    });
});
