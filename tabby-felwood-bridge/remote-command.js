"use strict";
const { t } = require('./language');
function quote(value) {
    return "'" + value.replace(/'/g, "'\\''") + "'";
}
exports.quote = quote;
async function checkedOutput(client, command, limit) {
    const marker = crypto.randomUUID();
    const channel = await client.activateChannel(await client.openSessionChannel());
    const chunks = [];
    let tail = Buffer.alloc(0);
    let length = 0;
    let errors = '';
    const data = channel.data$.subscribe(b => {
        if (limit === undefined) {
            tail = Buffer.concat([tail, b]).subarray(-65536);
            return;
        }
        length += b.length;
        if (length <= limit + marker.length) {
            chunks.push(Buffer.from(b));
        }
    });
    const stderr = channel.extendedData$.subscribe(([, b]) => { errors = (errors + Buffer.from(b).toString()).slice(-1024); });
    const finished = new Promise(resolve => channel.closed$.subscribe(resolve));
    try {
        await channel.requestExec(command + ' && printf %s ' + quote(marker));
        await finished;
        if (length > limit + marker.length) {
            throw new Error(t('theServerDidNotConfirmCommandCompletion'));
        }
        const result = limit === undefined ? tail : Buffer.concat(chunks);
        if (!result.subarray(-marker.length).equals(Buffer.from(marker))) {
            throw new Error(errors || t('theServerDidNotConfirmCommandCompletion'));
        }
        return result.slice(0, -marker.length);
    }
    finally {
        data.unsubscribe();
        stderr.unsubscribe();
        await channel.close().catch(() => { });
    }
}
exports.runChecked = async (client, command) => (await checkedOutput(client, command, undefined)).toString();
exports.checkedOutput = checkedOutput;
