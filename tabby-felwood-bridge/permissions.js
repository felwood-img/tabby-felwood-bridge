"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PermissionDraft = void 0;
const language_1 = require("./language");
class PermissionDraft {
    constructor(name, code) {
        this.name = name;
        this.code = code;
        this.groups = [
            { label: (0, language_1.t)('owner'), bits: [0o400, 0o200, 0o100] },
            { label: (0, language_1.t)('group'), bits: [0o040, 0o020, 0o010] },
            { label: (0, language_1.t)('others'), bits: [0o004, 0o002, 0o001] },
        ];
        this.error = '';
        this.saving = false;
    }
    get valid() { return /^[0-7]{3,4}$/.test(this.code); }
    checked(bit) { return this.valid && !!(parseInt(this.code, 8) & bit); }
    toggle(bit) {
        if (this.valid) {
            this.code = (parseInt(this.code, 8) ^ bit).toString(8).padStart(4, '0');
        }
    }
}
exports.PermissionDraft = PermissionDraft;
