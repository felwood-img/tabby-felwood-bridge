"use strict";
const { t } = require('./language');
function quote(value) {
    return "'" + value.replace(/'/g, "'\\''") + "'";
}
exports.quote = quote;
exports.runChecked = async function (client, command) {
    const marker = crypto.randomUUID();
    const channel = await client.activateChannel(await client.openSessionChannel());
    let output = Buffer.alloc(0);
    let errors = '';
    const data = channel.data$.subscribe(b => { output = Buffer.concat([output, b]).subarray(-65536); });
    const stderr = channel.extendedData$.subscribe(([, b]) => { errors = (errors + Buffer.from(b).toString()).slice(-1024); });
    const finished = new Promise(resolve => channel.closed$.subscribe(resolve));
    try {
        await channel.requestExec(command + ' && printf %s ' + quote(marker));
        await finished;
        const result = output.toString();
        if (!result.endsWith(marker)) {
            throw new Error(errors || t('theServerDidNotConfirmCommandCompletion'));
        }
        return result.slice(0, -marker.length);
    }
    finally {
        data.unsubscribe();
        stderr.unsubscribe();
        await channel.close().catch(() => { });
    }
};
