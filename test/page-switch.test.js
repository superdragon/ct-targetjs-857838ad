import { getLoader, getRunScheduler } from '../src/App.js';
import { TargetUtil } from '../src/TargetUtil.js';
import { $Dom } from '../src/$Dom.js';
import { makeTModel } from './helpers.js';

// Mid-page-switch: a fetch issued before navigation must no-op when it resolves
// afterwards, so content is never written into a page that has navigated away.
// Navigation flows through tApp.reset() -> loader.clear(), which bumps
// navGeneration (the global token the write-back gate compares against).

describe('LoadingManager navigation invalidation', () => {
    let loader;
    let captured;
    let activateSpy;

    beforeEach(() => {
        loader = getLoader();
        loader.clear();
        captured = [];
        jest.spyOn($Dom, 'ajax').mockImplementation(opts => { captured.push(opts); });
        activateSpy = jest.spyOn(TargetUtil, 'shouldActivateNextTarget').mockImplementation(() => {});
        const rs = getRunScheduler();
        if (rs) {
            jest.spyOn(rs, 'schedule').mockImplementation(() => {});
        }
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    test('Gate A nav check: result resolving after a nav bump no-ops', () => {
        const key = 'fetchData';
        const tm = makeTModel('p1', key);
        TargetUtil.currentTargetName = key;

        loader.fetch(tm, '/api', undefined, undefined); // stamps the current navGeneration
        expect(captured).toHaveLength(1);

        const mapKey = loader.getTModelKey(tm, key);
        expect(loader.tmodelKeyMap[mapKey].fetchMap).toBeDefined();

        // Navigation bumps the global nav generation (entry left intact here to
        // isolate the nav branch of the gate rather than the missing-entry guard).
        loader.navGeneration++;

        captured[0].success({ id: 1 });

        expect(tm.val(key)).toBeUndefined();        // nothing written into the navigated-away page
        expect(activateSpy).not.toHaveBeenCalled(); // chain not advanced
        expect(Object.keys(loader.tmodelKeyMap[mapKey].fetchMap)).toHaveLength(0); // Gate A cleanup
    });

    test('realistic clear(): result resolving after loader.clear() no-ops', () => {
        const key = 'fetchData';
        const tm = makeTModel('p2', key);
        TargetUtil.currentTargetName = key;

        loader.fetch(tm, '/api', undefined, undefined);
        expect(captured).toHaveLength(1);

        // tApp.reset() (browser back/forward, openLink) routes through loader.clear():
        // bumps navGeneration and drops all in-flight bookkeeping.
        loader.clear();

        captured[0].success({ id: 1 });

        expect(tm.val(key)).toBeUndefined();
        expect(activateSpy).not.toHaveBeenCalled();
        expect(loader.tmodelKeyMap[loader.getTModelKey(tm, key)]).toBeUndefined();
    });
});
