"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TransferClock = exports.estimate = exports.routeLabel = exports.alternativeName = exports.evaluatePolicy = void 0;
const language_1 = require("./language");
function evaluatePolicy(policy, source, destination) {
    if (policy === 'newer') {
        return +source.modified > +destination.modified ? 'replace' : 'skip';
    }
    if (policy === 'differentSize') {
        return source.size !== destination.size ? 'replace' : 'skip';
    }
    return policy;
}
exports.evaluatePolicy = evaluatePolicy;
function alternativeName(name, directory, taken) {
    const dot = name.lastIndexOf('.');
    const split = !directory && dot > 0 ? dot : name.length;
    let suffix = 2;
    let value;
    do {
        value = name.slice(0, split) + ' (' + suffix++ + ')' + name.slice(split);
    } while (taken(value));
    return value;
}
exports.alternativeName = alternativeName;
function routeLabel(profile, directory) {
    const leaf = directory.split('/').filter(Boolean).pop() || '/';
    return profile ? profile + ' · ' + leaf : leaf;
}
exports.routeLabel = routeLabel;
const finishFormat = new Intl.DateTimeFormat(language_1.locale, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
function estimate(bytes, expected, rate) {
    if (!expected || bytes >= expected || rate <= 0 || bytes <= 0) {
        return '';
    }
    const seconds = Math.ceil((expected - bytes) / rate);
    if (!Number.isFinite(seconds) || seconds > 86400 * 30) {
        return '';
    }
    const two = (n) => String(n).padStart(2, '0');
    const duration = (seconds >= 3600 ? Math.floor(seconds / 3600) + ':' : '') +
        two(Math.floor(seconds / 60) % 60) + ':' + two(seconds % 60);
    const end = new Date(Date.now() + seconds * 1000);
    const time = finishFormat.format(end);
    return (0, language_1.t)('remainingTime', { duration, time });
}
exports.estimate = estimate;
// Передатчики ждут один общий сигнал между блоками, не накапливая данные в памяти.
class TransferClock {
    constructor() {
        this.started = performance.now();
        this.stopped = 0;
    }
    get paused() { return !!this.gate; }
    get seconds() { return ((this.gate ? this.stopped : performance.now()) - this.started) / 1000; }
    pause() {
        if (this.gate) {
            return;
        }
        this.stopped = performance.now();
        this.gate = new Promise(resolve => { this.resume = resolve; });
    }
    play() {
        if (!this.gate) {
            return;
        }
        this.started += performance.now() - this.stopped;
        this.gate = undefined;
        this.resume?.();
        this.resume = undefined;
    }
    async wait() {
        while (this.gate) {
            await this.gate;
        }
    }
}
exports.TransferClock = TransferClock;
