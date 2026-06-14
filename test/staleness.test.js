// App.js auto-boots a tApp on import and calls into TargetUtil during boot, so it
// must be the entry of the (circular) import graph; import it before TargetUtil.
import '../src/App.js';
import { TargetUtil } from '../src/TargetUtil.js';

// Pure-function matrix for the staleness primitive plus the per-pipeline
// generation accounting helpers (including the invoker naming-bug regression).

describe('TargetUtil.isStaleGeneration (pure)', () => {
    test('equal pipeline and nav -> fresh', () => {
        expect(TargetUtil.isStaleGeneration(2, 2, 5, 5)).toBe(false);
    });

    test('pipeline mismatch -> stale', () => {
        expect(TargetUtil.isStaleGeneration(1, 2, 5, 5)).toBe(true);
    });

    test('nav mismatch -> stale (regardless of pipeline)', () => {
        expect(TargetUtil.isStaleGeneration(2, 2, 4, 5)).toBe(true);
        expect(TargetUtil.isStaleGeneration(9, 9, 0, 1)).toBe(true);
    });

    test('both mismatch -> stale', () => {
        expect(TargetUtil.isStaleGeneration(1, 2, 4, 5)).toBe(true);
    });

    test('undefined stamps treated as fresh (backward compatible)', () => {
        expect(TargetUtil.isStaleGeneration(undefined, 3, undefined, 7)).toBe(false);
        expect(TargetUtil.isStaleGeneration(undefined, undefined, undefined, undefined)).toBe(false);
    });

    test('undefined current treated as fresh', () => {
        expect(TargetUtil.isStaleGeneration(3, undefined, 7, undefined)).toBe(false);
    });
});

describe('TargetUtil pipeline generation accounting', () => {
    function fakeTModel() {
        return { targetValues: {}, pipelineGenerationMap: {}, isTargetImperative: () => false };
    }

    test('declarative target falls back to itself as pipeline root', () => {
        const tm = fakeTModel();
        expect(TargetUtil.getPipelineRoot(tm, 'a')).toEqual({ rootTModel: tm, rootKey: 'a' });
        expect(TargetUtil.getTriggerGeneration(tm, 'a')).toBe(0);
        expect(TargetUtil.bumpTriggerGeneration(tm, 'a')).toBe(1);
        expect(TargetUtil.getTriggerGeneration(tm, 'a')).toBe(1);
        // generations are tracked independently per key
        expect(TargetUtil.getTriggerGeneration(tm, 'b')).toBe(0);
    });

    test('imperative target groups under originalTModel/originalTargetName', () => {
        const root = fakeTModel();
        const child = {
            targetValues: { imp: { originalTModel: root, originalTargetName: 'root' } },
            pipelineGenerationMap: {},
            isTargetImperative: () => true,
        };
        expect(TargetUtil.getPipelineRoot(child, 'imp')).toEqual({ rootTModel: root, rootKey: 'root' });
        TargetUtil.bumpTriggerGeneration(child, 'imp');
        expect(root.pipelineGenerationMap.root).toBe(1);
        expect(TargetUtil.getTriggerGeneration(child, 'imp')).toBe(1);
    });

    test('declarative target groups under invokerTModel/invokerTarget (naming-bug regression)', () => {
        const root = fakeTModel();
        const child = {
            targetValues: { x: { invokerTModel: root, invokerTarget: 'root' } },
            pipelineGenerationMap: {},
            isTargetImperative: () => false,
        };
        // The fix reads invokerTarget (not the never-written invokerTargetName);
        // prove grouping resolves to the invoker rather than falling back to self.
        expect(TargetUtil.getPipelineRoot(child, 'x')).toEqual({ rootTModel: root, rootKey: 'root' });
        TargetUtil.bumpTriggerGeneration(child, 'x');
        expect(root.pipelineGenerationMap.root).toBe(1);
    });
});
