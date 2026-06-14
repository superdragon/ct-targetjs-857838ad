import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../src/App.js', () => ({
    getManager: () => undefined,
    getLoader: () => ({
        clear: vi.fn(),
        cancelFetch: vi.fn(),
        deleteFetches: vi.fn()
    }),
    getRunScheduler: () => ({
        schedule: vi.fn(),
        getSnapshot: () => [],
        resetRuns: vi.fn()
    }),
    getLocationManager: () => ({
        cancelCurrentCalculation: vi.fn(),
        domIslandSet: new Set()
    }),
    getEvents: () => ({
        resizeRoot: vi.fn(),
        getEventType: () => ''
    }),
    getPager: () => undefined,
    getAnimationManager: () => undefined,
    getTModelById: () => undefined,
    getDomTModelById: () => undefined,
    tApp: {
        stop: vi.fn().mockResolvedValue(undefined),
        reset: vi.fn().mockResolvedValue(undefined),
        start: vi.fn().mockResolvedValue(undefined),
        tRoot: {
            $dom: {
                innerHTML: vi.fn().mockReturnValue('<div></div>'),
                outerHTML: vi.fn()
            }
        },
        manager: {
            visibleOidMap: {},
            getAvailableDoms: () => []
        },
        tRootFactory: () => ({})
    },
    App: {
        oids: {},
        tmodelIdMap: {}
    },
    tRoot: () => undefined,
    isRunning: () => false
}));

vi.mock('../src/$Dom.js', () => ({
    $Dom: class Mock$Dom {
        constructor(sel) { this.selector = sel; }
        innerHTML() { return '<div></div>'; }
        outerHTML() {}
        getTagName() { return 'div'; }
        attr() {}
        static query() { return null; }
        static getWindowScrollLeft() { return 0; }
        static getWindowScrollTop() { return 0; }
    }
}));

vi.mock('../src/DomInit.js', () => ({
    DomInit: {
        initPageDoms: vi.fn(),
        initCacheDoms: vi.fn().mockReturnValue([])
    }
}));

vi.mock('../src/TUtil.js', () => ({
    TUtil: {
        getFullLink: (link) => link || '/',
        now: () => Date.now(),
        isDefined: (v) => v !== undefined && v !== null
    }
}));

import { PageManager } from '../src/PageManager.js';

// Access the mocked tApp via the module export
import { tApp as mockedTApp } from '../src/App.js';

describe('PageManager — navigation sequencer', () => {
    let pager;

    beforeEach(() => {
        XMLHttpRequest.pending.length = 0;
        vi.clearAllMocks();

        // Create a fresh pager with minimal setup
        pager = Object.create(PageManager.prototype);
        pager.lastLink = '/page-a';
        pager.pageCache = {};
        pager._navChain = Promise.resolve();
        pager._navEpoch = 0;
    });

    it('single openLink call completes normally', async () => {
        // Mock openPage to avoid full page loading
        pager.openPage = vi.fn().mockResolvedValue(undefined);
        pager.onPageClose = vi.fn();

        await pager.openLink('/page-b');

        expect(pager.openPage).toHaveBeenCalledWith('/page-b', false);
        expect(mockedTApp.stop).toHaveBeenCalledOnce();
    });

    it('two rapid openLink calls — only the second completes', async () => {
        pager.openPage = vi.fn().mockResolvedValue(undefined);
        pager.onPageClose = vi.fn();

        const p1 = pager.openLink('/page-b');
        const p2 = pager.openLink('/page-c');

        await Promise.all([p1, p2]);

        // openPage should have been called only once (for page-c)
        expect(pager.openPage).toHaveBeenCalledTimes(1);
        expect(pager.openPage).toHaveBeenCalledWith('/page-c', false);
    });

    it('three rapid calls — only the last completes', async () => {
        pager.openPage = vi.fn().mockResolvedValue(undefined);
        pager.onPageClose = vi.fn();

        const p1 = pager.openLink('/page-1');
        const p2 = pager.openLink('/page-2');
        const p3 = pager.openLink('/page-3');

        await Promise.all([p1, p2, p3]);

        expect(pager.openPage).toHaveBeenCalledTimes(1);
        expect(pager.openPage).toHaveBeenCalledWith('/page-3', false);
    });

    it('superseded navigation does NOT call openPage for the first target', async () => {
        pager.openPage = vi.fn().mockResolvedValue(undefined);
        pager.onPageClose = vi.fn();

        const p1 = pager.openLink('/page-b');
        const p2 = pager.openLink('/page-c');

        await Promise.all([p1, p2]);

        // openPage should only have been called for page-c
        // page-b was superseded and never reached openPage
        const openPageCalls = pager.openPage.mock.calls.map(c => c[0]);
        expect(openPageCalls).not.toContain('/page-b');
        expect(openPageCalls).toContain('/page-c');
    });

    it('openLinkFromHistory uses the same serialization mechanism', async () => {
        pager.openPage = vi.fn().mockResolvedValue(undefined);
        pager.onPageClose = vi.fn();

        await pager.openLinkFromHistory({ link: '/page-x' });

        expect(pager.openPage).toHaveBeenCalledWith('/page-x', false);
    });
});
