class MockXHR {
    static pending = [];

    constructor() {
        this.readyState = 0;
        this.status = 0;
        this.responseText = '';
        this._aborted = false;
        this.onreadystatechange = null;
        this._headers = {};
        MockXHR.pending.push(this);
    }

    open(method, url) {
        this.method = method;
        this.url = url;
    }

    setRequestHeader(key, value) {
        this._headers[key] = value;
    }

    send(data) {
        this.data = data;
    }

    abort() {
        this._aborted = true;
        this.readyState = 4;
        this.status = 0;
        if (typeof this.onreadystatechange === 'function') {
            this.onreadystatechange();
        }
    }

    respond(status, body) {
        if (this._aborted) return;
        this.readyState = 4;
        this.status = status;
        this.responseText = typeof body === 'string' ? body : JSON.stringify(body);
        if (typeof this.onreadystatechange === 'function') {
            this.onreadystatechange();
        }
    }

    static flush() {
        const list = MockXHR.pending.slice();
        MockXHR.pending.length = 0;
        return list;
    }

    static clear() {
        MockXHR.pending.forEach(x => { x._aborted = true; });
        MockXHR.pending.length = 0;
    }
}

globalThis.XMLHttpRequest = MockXHR;
globalThis.requestAnimationFrame = cb => setTimeout(cb, 0);
globalThis.cancelAnimationFrame = id => clearTimeout(id);

export { MockXHR };
