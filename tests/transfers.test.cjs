const test = require('node:test')
const assert = require('node:assert/strict')
const { tmpdir } = require('node:os')
const { spawn } = require('node:child_process')
const fs = require('node:fs/promises')
const { join } = require('node:path')
const { Subject } = require('rxjs')
const { resumeDownload } = require('../tabby-felwood-bridge/resume-download')
const { localFiles } = require('../tabby-felwood-bridge/local')
const { copyEntry } = require('../tabby-felwood-bridge/copy')
const { inventory } = require('../tabby-felwood-bridge/files')
const { removeCopiedTree } = require('../tabby-felwood-bridge/move')
const { runPaneArchive } = require('../tabby-felwood-bridge/pane-archive')
const { mergeStagedArchive } = require('../tabby-felwood-bridge/archive')

const noop = () => {}
async function fixture (t) {
    const dir = await fs.mkdtemp(join(tmpdir(), 'felwood-test-'))
    t.after(() => fs.rm(dir, { recursive: true, force: true }))
    return dir
}

// Запускаем именно серверный скрипт плагина. Модель SSH меняет лог перед
// подтверждением первого принятого блока, пока отправитель ждёт ответа.
function server (onAck) {
    let count = 0
    return {
        get sessions () { return count },
        openSessionChannel: async () => ++count,
        async activateChannel () {
            const data$ = new Subject(), extendedData$ = new Subject(), closed$ = new Subject()
            let child, first = true
            return {
                data$, extendedData$, closed$,
                async requestExec (cmd) {
                    child = spawn('/bin/sh', ['-c', cmd])
                    child.stdout.on('data', data => data$.next(data))
                    child.stderr.on('data', data => extendedData$.next([1, data]))
                    child.on('close', code => closed$.next(code))
                    child.stdin.on('error', noop)
                },
                async write (block) {
                    if (first) { first = false; await onAck() }
                    child.stdin.write(block)
                },
                async close () { child?.kill() },
            }
        },
    }
}

for (const change of ['rotate', 'append', 'truncate', 'rewrite', 'mismatch']) {
    test('Докачка после обрыва · ' + change, { timeout: 10000 }, async t => {
        const dir = await fixture(t)
        const from = join(dir, "server's log"), to = join(dir, 'download')
        const old = Buffer.alloc(3 * 1024 * 1024 + 17, 65)
        const next = Buffer.alloc(old.length, 66)
        await fs.writeFile(from, old)
        await fs.writeFile(to, 'previous')
        const saved = new Map()
        const broken = { ...localFiles, async open (path, flags) {
            const handle = await localFiles.open(path, flags)
            let first = true
            return { ...handle, read: async () => {
                if (!first) { throw new Error('test disconnect') }
                first = false
                return handle.read()
            } }
        } }
        let restored = 0
        const options = { adjustSize: noop, resized: noop, progress: noop, restored: n => { restored = n }, replace: fs.rename }
        let changed = false
        const client = server(async () => {
            changed = true
            if (change === 'rotate') { await fs.rename(from, from + '.1'); await fs.writeFile(from, next) }
            if (change === 'append') { await fs.appendFile(from, 'more') }
            if (change === 'truncate') { await fs.truncate(from, 0) }
            if (change === 'rewrite') { await fs.writeFile(from, next) }
        })
        const download = access => resumeDownload(saved, 'file', access, client, from, to, old.length, noop, options)
        await assert.rejects(download(broken), /test disconnect/)
        assert.equal(saved.size, 1)
        if (change === 'mismatch') { await fs.writeFile(from, next) }
        if (change === 'truncate' || change === 'rewrite') {
            await assert.rejects(download(localFiles))
            assert.equal(await fs.readFile(to, 'utf8'), 'previous')
        } else {
            await download(localFiles)
            assert.deepEqual(await fs.readFile(to), change === 'mismatch' ? next : old)
            assert.equal(saved.size, 0)
        }
        assert.equal(changed, change !== 'mismatch')
        assert.equal(restored, change === 'mismatch' ? 0 : 256 * 1024)
        assert.equal(client.sessions, 1)
    })
}

for (const merge of [false, true]) {
    test('Число чтений каталога при копировании 200 файлов · ' + (merge ? 'слияние' : 'новая папка'), async t => {
        const dir = await fixture(t), input = join(dir, 'input'), output = join(dir, 'output')
        await fs.mkdir(input)
        await Promise.all(Array.from({ length: 200 }, (_, i) => fs.writeFile(join(input, String(i)), 'data')))
        if (merge) { await fs.mkdir(output); await fs.writeFile(join(output, '1'), 'old') }
        let reads = 0
        const target = { ...localFiles, readdir (path) { reads++; return localFiles.readdir(path) } }
        const file = await localFiles.stat(input)
        await copyEntry(localFiles, dir, file, target, dir, 'output', noop, undefined,
            { parallelLimit: 8, snapshot: true, replace: merge ? fs.rename : undefined })
        assert.equal(reads, merge ? 2 : 0)
        assert.equal((await fs.readdir(output)).length, 200)
        assert.equal(await fs.readFile(join(output, '1'), 'utf8'), 'data')
    })
}

for (const change of ['cancel', 'edit', 'success']) {
    test('Перенос между файловыми системами · ' + change, async t => {
        const dir = await fixture(t), input = join(dir, 'input'), output = join(dir, 'output')
        await fs.mkdir(input)
        for (const name of ['a','b']) {
            await fs.writeFile(join(input, name), 'old')
            await fs.chmod(join(input, name), 0o755)
        }
        const file = await localFiles.stat(input)
        const snapshot = await inventory(localFiles, dir, [file], noop)
        await copyEntry(localFiles, dir, file, localFiles, dir, 'output', noop, undefined, { preserveMode: true })
        assert.equal((await fs.stat(join(output, 'a'))).mode & 0o777, 0o755)
        let deleted = 0, remaining
        const access = { ...localFiles, async unlink (path) {
            await localFiles.unlink(path)
            if (++deleted !== 1) { return }
            remaining = join(input, (await fs.readdir(input))[0])
            if (change === 'edit') { await fs.writeFile(remaining, 'new') }
        } }
        const check = () => { if (deleted && change === 'cancel') { throw new Error('cancel') } }
        const removing = removeCopiedTree(access, localFiles, snapshot, output, check)
        if (change === 'success') {
            await removing
            assert.equal(deleted, 2)
            assert.deepEqual(await fs.readdir(dir), ['output'])
        } else {
            await assert.rejects(removing)
            assert.equal(deleted, 1)
            assert.equal(await fs.readFile(remaining, 'utf8'), change === 'edit' ? 'new' : 'old')
        }
    })
}

test('Слияние tar сохраняет симлинк и посторонние файлы', async t => {
    const dir = await fixture(t), input = join(dir, 'input'), output = join(dir, 'output')
    await fs.mkdir(input); await fs.mkdir(output)
    await fs.writeFile(join(input, 'data'), 'updated')
    await fs.symlink('data', join(input, 'link'))
    await fs.writeFile(join(output, 'data'), 'old')
    await fs.writeFile(join(output, 'other'), 'keep')
    await mergeStagedArchive(localFiles, input, output, fs.rename, noop)
    assert.equal(await fs.readlink(join(output, 'link')), 'data')
    assert.equal(await fs.readFile(join(output, 'link'), 'utf8'), 'updated')
    assert.equal(await fs.readFile(join(output, 'other'), 'utf8'), 'keep')
})

test('Распаковка нескольких архивов в отдельные папки', async t => {
    const dir = await fixture(t)
    const { gzipSync } = require('node:zlib')
    for (const name of ['a','b']) { await fs.writeFile(join(dir, name + '.gz'), gzipSync(name)) }
    await runPaneArchive(null, dir, 'extract', 'unused', ['a.gz','b.gz'])
    for (const name of ['a','b']) { assert.equal(await fs.readFile(join(dir, name, name), 'utf8'), name) }
})

test('При ротации во время удаления новый файл остаётся у источника', async t => {
    const dir = await fixture(t), input = join(dir, 'log'), output = join(dir, 'saved')
    await fs.writeFile(input, 'old')
    await fs.copyFile(input, output)
    const snapshot = await inventory(localFiles, dir, [await localFiles.stat(input)], noop)
    const source = { ...localFiles, async rename (from, to) {
        await localFiles.rename(from, to)
        if (from === input) { await fs.writeFile(input, 'new') }
    } }
    await removeCopiedTree(source, localFiles, snapshot, output, noop)
    assert.equal(await fs.readFile(input, 'utf8'), 'new')
    assert.equal(await fs.readFile(output, 'utf8'), 'old')
})

test('Конфликт после чтения каталога не затирает чужой файл', async t => {
    const dir = await fixture(t), input = join(dir, 'input'), output = join(dir, 'output')
    await fs.mkdir(input)
    await fs.writeFile(join(input, 'name'), 'source')
    const target = { ...localFiles, async rename (from, to) {
        await fs.writeFile(to, 'other')
        return localFiles.rename(from, to)
    } }
    await assert.rejects(copyEntry(localFiles, dir, await localFiles.stat(input), target, dir, 'output', noop))
    assert.equal(await fs.readFile(join(output, 'name'), 'utf8'), 'other')
})

test('Сохранённый tar восстанавливает относительные ссылки внутри папки', async t => {
    const dir = await fixture(t), input = join(dir, 'input')
    await fs.mkdir(input)
    await fs.writeFile(join(input, 'data'), 'content')
    await fs.mkdir(join(input, 'sub'))
    await fs.symlink('../data', join(input, 'sub', 'ref'))
    const { promisify } = require('node:util')
    const { execFile } = require('node:child_process')
    await promisify(execFile)('/usr/bin/tar', ['-cf', join(dir, 'files.tar'), '-C', input, '.'])
    await runPaneArchive(null, dir, 'extract', 'unpacked', ['files.tar'])
    assert.equal(await fs.readlink(join(dir, 'unpacked/sub/ref')), '../data')
    assert.equal(await fs.readFile(join(dir, 'unpacked/sub/ref'), 'utf8'), 'content')
})
