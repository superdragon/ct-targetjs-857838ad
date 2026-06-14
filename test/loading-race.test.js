import { getLoader, getRunScheduler } from '../src/App.js';
import { TargetUtil } from '../src/TargetUtil.js';
import { $Dom } from '../src/$Dom.js';
import { makeTModel } from './helpers.js';

// "Only honor the latest" under rapid consecutive triggers on the SAME pipeline.
// App.js auto-boots a tApp on import (jsdom readyState === 'complete'), so
// getLoader() returns the live loader whose navGeneration the gate reads.

describe('LoadingManager rapid consecutive triggers', () => {
    let loader;
    let captured;
    let activateSpy;

    beforeEach(() => {
        loader = getLoader();
        loader.clear();
        captured = [];
        // Stub the network: capture each ajax call so we can resolve out of order.
        jest.spyOn($Dom, 'ajax').mockImplementation(opts => { captured.push(opts); });
        // Neutralize chain advancement and scheduling side effects; assert on the spy.
        activateSpy = jest.spyOn(TargetUtil, 'shouldActivateNextTarget').mockImplementation(() => {});
        const rs = getRunScheduler();
        if (rs) {
            jest.spyOn(rs, 'schedule').mockImplementation(() => {});
        }
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    test('Gate A: a stale late result does not overwrite or advance the chain', () => {
        const key = 'fetchData';
        const tm = makeTModel('t1', key);
        TargetUtil.currentTargetName = key;

        loader.fetch(tm, '/api', undefined, undefined); // trigger #1 (stamps generation 0)
        expect(captured).toHaveLength(1);

        // A new "latest" trigger arrives on this pipeline. resetTargetState does
        // exactly this bump at supersede time; here we isolate the generation gate.
        TargetUtil.bumpTriggerGeneration(tm, key);

        // The late #1 result is now stale.
        captured[0].success({ id: 1 });

        expect(tm.val(key)).toBeUndefined();        // committed value untouched
        expect(tm.getTargetStatus(key)).toBeUndefined(); // status not flipped (no flicker)
        expect(activateSpy).not.toHaveBeenCalled(); // chain not advanced

        // Gate A cleaned up the per-entry fetch bookkeeping.
        const mapKey = loader.getTModelKey(tm, key);
        expect(Object.keys(loader.tmodelKeyMap[mapKey].fetchMap)).toHaveLength(0);
    });

    test('end-to-end: old result resolving LAST does not top the new result', () => {
        const key = 'fetchData';
        const tm = makeTModel('t2', key);
        TargetUtil.currentTargetName = key;

        loader.fetch(tm, '/api', undefined, undefined); // #1

        // Supersede exactly like production: bump the pipeline generation AND wipe
        // the loader's per-target bookkeeping (resetSingleTargetState ->
        // resetLoadingForTarget) so the fresh run restarts a clean count.
        TargetUtil.bumpTriggerGeneration(tm, key);
        loader.resetLoadingForTarget(tm, key);

        loader.fetch(tm, '/api', undefined, undefined); // #2 (fresh entry)
        expect(captured).toHaveLength(2);

        // Resolve the fresh #2 first: it commits and advances the chain once.
        captured[1].success({ id: 2 });
        expect(tm.val(key)).toEqual({ id: 2 });
        expect(tm.getTargetStatus(key)).toBe('done');
        expect(activateSpy).toHaveBeenCalledTimes(1);

        // Now the stale #1 resolves LAST — it must not overwrite, flicker, or advance.
        const advancesBefore = activateSpy.mock.calls.length;
        captured[0].success({ id: 1 });

        expect(tm.val(key)).toEqual({ id: 2 });                  // old did NOT top new
        expect(tm.getTargetStatus(key)).toBe('done');            // no flicker
        expect(activateSpy.mock.calls.length).toBe(advancesBefore); // no extra advance
    });
});
