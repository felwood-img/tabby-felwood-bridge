const test = require('node:test')
const assert = require('node:assert/strict')
const { ColumnLayout, linkedDirectory } = require('../tabby-felwood-bridge/layout')
const { DirectoryComparison } = require('../tabby-felwood-bridge/files')
const { TransferClock, alternativeName, estimate, evaluatePolicy } = require('../tabby-felwood-bridge/transfer-view')
const { copyEntry } = require('../tabby-felwood-bridge/copy')

test('Настройки колонок независимы, переживают открытие и не позволяют скрыть имя', t => {
    const data = new Map()
    const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true, value: { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) },
    })
    t.after(() => {
        if (old) { Object.defineProperty(globalThis, 'localStorage', old) }
        else { delete globalThis.localStorage }
    })
    const left = new ColumnLayout('left')
    left.toggle('owner')
    left.toggle('name')
    left.step('size', { key: 'ArrowLeft', preventDefault () {}, stopPropagation () {} })
    const again = new ColumnLayout('left')
    const right = new ColumnLayout('right')
    assert.deepEqual(again.visible.map(column => column.key), ['name', 'modified', 'size', 'mode'])
    assert.equal(again.widths.size, right.widths.size + 8)
    assert.equal(right.visible.length, 5)
    again.reset()
    assert.equal(new ColumnLayout('left').minimumWidth, right.minimumWidth)
    data.set('left', '{"widths":{"size":-120},"hidden":["name","unknown"]}')
    const invalid = new ColumnLayout('left')
    assert(invalid.widths.size > 0)
    assert.equal(invalid.visible.length, 5)
})

test('Связанные переходы ограничены выбранными каталогами', () => {
    assert.equal(linkedDirectory('/app/logs/day', '/app', '/backup'), '/backup/logs/day')
    assert.equal(linkedDirectory('/app', '/app/', '/'), '/')
    assert.equal(linkedDirectory('/apple', '/app', '/backup'), undefined)
    assert.equal(linkedDirectory('/app/../private', '/app', '/backup'), undefined)
    assert.equal(linkedDirectory('/logs', '/', '.'), 'logs')
    assert.equal(linkedDirectory('logs', '.', '/dest'), '/dest/logs')
    assert.equal(linkedDirectory('/logs', '.', '/dest'), undefined)
})

test('Сравнение учитывает тип, размер и дату с точностью до секунды', () => {
    const comparison = new DirectoryComparison()
    const file = { name: 'file', isSymlink: false, isDirectory: false, size: 23, modified: new Date(5000) }
    const items = [file]
    assert.equal(comparison.difference({ ...file, modified: new Date(5999) }, items), undefined)
    for (const change of [{ size: 22 }, { modified: new Date(6000) }, { isDirectory: true }, { isSymlink: true }]) {
        assert.equal(comparison.difference({ ...file, ...change }, items), 'different')
    }
    assert.equal(comparison.difference(file, []), 'missing')
})

test('Автозамена принимает решение для каждого файла отдельно', () => {
    const source = { size: 10, modified: new Date(4567) }
    assert.equal(evaluatePolicy('newer', source, source), 'skip')
    assert.equal(evaluatePolicy('newer', source, { modified: new Date(4566) }), 'replace')
    assert.equal(evaluatePolicy('newer', source, { modified: new Date(4568) }), 'skip')
    assert.equal(evaluatePolicy('differentSize', source, source), 'skip')
    assert.equal(evaluatePolicy('differentSize', source, { size: 11 }), 'replace')
    assert.equal(evaluatePolicy('differentSize', source, { size: 9 }), 'replace')
})

test('Сохранить оба сохраняет расширение и учитывает занятые имена', () => {
    const taken = name => name === 'a (2).log'
    assert.equal(alternativeName('a.log', false, taken), 'a (3).log')
    assert.equal(alternativeName('a.log', true, taken), 'a.log (2)')
    assert.equal(alternativeName('.hidden', false, taken), '.hidden (2)')
    assert.equal(alternativeName('a', true, name => name + '.tar' === 'a (2).tar'), 'a (3)')
})

test('Оценка времени появляется только при известном объёме и скорости', () => {
    assert.match(estimate(2, 124, 2), /01:01/)
    assert.equal(estimate(2, 124, 0), '')
    assert.equal(estimate(2, undefined, 2), '')
    assert.equal(estimate(124, 124, 2), '')
})

test('Пауза останавливает все потоки папки до чтения следующего блока', async () => {
    const clock = new TransferClock()
    const files = ['a', 'b'].map(name => ({ name, mode: 0o100644, size: 2 }))
    let count = 0, planned, publish = 0
    const source = {
        readdir: async () => files,
        async open () {
            return { read: async () => { count++; return Uint8Array.of(7) }, close: async () => {} }
        },
    }
    const target = {
        mkdir: async () => {}, rmdir: async () => {}, rename: async () => { publish++ },
        open: async () => ({ write: async () => {}, close: async () => {} }),
    }
    const task = copyEntry(source, '/', { name: 'folder', isDirectory: true }, target, '/', 'result', () => {}, undefined, {
        snapshot: true, parallelLimit: 2,
        wait: () => clock.wait(),
        planned: (n, size) => { planned = [n, size] },
        progress: () => { if (!publish && count <= 2) { clock.pause() } },
    })
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(planned, [2, 4])
    assert.equal(count, 2)
    assert.equal(publish, 0)
    clock.play()
    assert.equal(await task, 4)
    assert.equal(publish, 2)
})

test('Оба словаря содержат одинаковые сообщения', () => {
    const en = require('../tabby-felwood-bridge/locales/en.json')
    const ru = require('../tabby-felwood-bridge/locales/ru.json')
    assert.deepEqual(Object.keys(en).sort(), Object.keys(ru).sort())
    for (const key of Object.keys(en)) {
        const params = text => (text.match(/\{\w+\}/g) || []).sort()
        assert.deepEqual(params(en[key]), params(ru[key]), key)
    }
})
