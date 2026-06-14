// Minimal fake TModel sufficient for driving LoadingManager fetch/resolve paths
// and TargetUtil pipeline helpers in tests. Kept intentionally tiny to stay
// robust against the heavy real TModel/DOM coupling (per the test harness note
// in the implementation plan: drive the managers/gates directly).
export function makeTModel(oid, key) {
    const store = {};
    return {
        oid,
        key,
        targets: { [key]: {} },
        targetValues: {},
        pipelineGenerationMap: {},
        fetchActionTargetList: [],
        isTargetImperative() { return false; },
        isTargetInLoop() { return false; },
        getTargetCycle() { return 0; },
        getTargetCycles() { return 1; },
        setTargetStatus(k, s) { (this._status ||= {})[k] = s; },
        getTargetStatus(k) { return this._status ? this._status[k] : undefined; },
        setLastUpdate() {},
        val(k, v) {
            if (arguments.length > 1) {
                store[k] = v;
                return v;
            }
            return store[k];
        },
    };
}
