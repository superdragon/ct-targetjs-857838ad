import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockCancelFetch = vi.fn();
const mockDeleteFetches = vi.fn();

vi.mock('../src/App.js', () => ({
    App: { tmodelIdMap: {} },
    getManager: () => undefined,
    getLoader: () => ({
        cancelFetch: mockCancelFetch,
        deleteFetches: mockDeleteFetches
    }),
    getRunScheduler: () => ({ schedule: vi.fn() }),
    getLocationManager: () => ({
        domIslandSet: new Set(),
        cancelCurrentCalculation: vi.fn()
    }),
    getEvents: () => undefined,
    getPager: () => undefined,
    getAnimationManager: () => undefined,
    getTModelById: () => undefined,
    getDomTModelById: () => undefined,
    tApp: undefined,
    tRoot: () => undefined,
    isRunning: () => false
}));

import { TargetUtil } from '../src/TargetUtil.js';

function makeTModel(oid) {
    return {
        oid,
        targets: {},
        targetValues: {},
        updatingTargetList: [],
        activeTargetList: [],
        animatingMap: new Map(),
        activatedTargets: [],
        cancelAnimation: vi.fn(),
        removeFromActiveTargets: vi.fn(),
        removeFromAnimatingMap: vi.fn(),
        removeFromUpdatingTargets: vi.fn(),
        clearUpdatingChildren: vi.fn(),
        clearActiveChildren: vi.fn(),
        clearAnimatingChildren: vi.fn()
    };
}

describe('TargetUtil — resetSingleTargetState calls cancelFetch', () => {
    beforeEach(() => {
        mockCancelFetch.mockClear();
    });

    it('calls cancelFetch after cancelAnimation', () => {
        const tmodel = makeTModel('t1');
        tmodel.targetValues['search'] = {
            completeCount: 3,
            triggeredByCompleteCount: 2,
            resetFlag: false,
            nextTargetUpdateCount: 1,
            status: 'done'
        };

        TargetUtil.resetSingleTargetState(tmodel, 'search');

        expect(tmodel.cancelAnimation).toHaveBeenCalledOnce();
        expect(mockCancelFetch).toHaveBeenCalledWith(tmodel, 'search');
    });

    it('resets target value counters', () => {
        const tmodel = makeTModel('t1');
        tmodel.targetValues['fetch'] = {
            completeCount: 5,
            triggeredByCompleteCount: 3,
            resetFlag: false,
            nextTargetUpdateCount: 2,
            status: 'done'
        };

        TargetUtil.resetSingleTargetState(tmodel, 'fetch');

        const tv = tmodel.targetValues['fetch'];
        expect(tv.completeCount).toBe(0);
        expect(tv.triggeredByCompleteCount).toBe(0);
        expect(tv.resetFlag).toBe(true);
        expect(tv.nextTargetUpdateCount).toBe(0);
        expect(tv.status).toBe('');
    });

    it('cancelFetch on different target does NOT cancel other targets', () => {
        const tmodel = makeTModel('t1');
        tmodel.targetValues['search'] = {};

        TargetUtil.resetSingleTargetState(tmodel, 'search');

        expect(mockCancelFetch).toHaveBeenCalledWith(tmodel, 'search');
        expect(mockCancelFetch).not.toHaveBeenCalledWith(tmodel, 'results');
    });
});

describe('TargetUtil — resetBeforeDeletion calls deleteFetches', () => {
    beforeEach(() => {
        mockDeleteFetches.mockClear();
    });

    it('calls deleteFetches on the loader', () => {
        const tmodel = makeTModel('t1');

        TargetUtil.resetBeforeDeletion(tmodel);

        expect(mockDeleteFetches).toHaveBeenCalledWith(tmodel);
    });

    it('clears all target lists before deleteFetches', () => {
        const tmodel = makeTModel('t1');
        tmodel.updatingTargetList.push('a');
        tmodel.activeTargetList.push('b');

        TargetUtil.resetBeforeDeletion(tmodel);

        expect(tmodel.updatingTargetList.length).toBe(0);
        expect(tmodel.activeTargetList.length).toBe(0);
        expect(mockDeleteFetches).toHaveBeenCalledOnce();
    });
});
