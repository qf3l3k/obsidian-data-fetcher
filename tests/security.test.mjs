import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const calls = [];
const obsidian = {
    Plugin: class {}, PluginSettingTab: class {}, Modal: class {},
    requestUrl: async request => {
        calls.push(request);
        return { headers: {}, text: '[{"name":"test"}]' };
    }
};
const { outputFiles } = buildSync({
    stdin: { contents: 'export {default as Plugin} from "./main"; export * from "./src/security"; export * from "./src/queryEngine";', resolveDir: process.cwd() },
    bundle: true, external: ['obsidian'], format: 'cjs', write: false
});
const mod = {};
new Function('module', 'require', outputFiles[0].text)(mod, () => obsidian);
const { Plugin, describeRequest, templateMarkdown, fencedText, executeQuery } = mod.exports;

test('frontmatter only traverses own keys; rejects reserved and empty segments before writing', () => {
    const plugin = new Plugin();
    const inherited = { metrics: {} };
    const note = Object.create(inherited);
    for (const path of ['metrics.__proto__.value', 'constructor', 'a.prototype', 'a..b']) {
        assert.throws(() => plugin.setNestedPropertyValue(note, path, 1));
    }
    assert.deepEqual(Object.keys(note), []);
    assert.equal(plugin.setNestedPropertyValue(note, 'metrics.value', 1), true);
    assert.equal(plugin.setNestedPropertyValue(note, 'metrics.value', 1), false);
    assert.deepEqual(inherited.metrics, {});
    assert.throws(() => plugin.selectDataByPath({}, 'constructor'));
});

test('rejects inappropriate URLs without network access; hides secrets in summaries', async () => {
    const query = { type: 'rest', headers: { Authorization: 'secret' } };
    for (const url of ['file:///tmp/test', 'https://name:secret@example.org', 'not a URL']) {
        assert.ok((await executeQuery({ ...query, url })).error);
    }
    assert.equal(calls.length, 0);
    assert.equal(describeRequest({ ...query, url: 'https://example.org/key?token=secret' }), 'GET https://example.org with headers');
});

test('template data is not active Markdown; HTTP links and fenced saves remain usable', () => {
    const render = url => templateMarkdown('[{{name}}]({{url}})', key => key === 'url' ? url : '[x]\n<html>');
    assert.equal(render('https://example.org/a'), '[&#91;x&#93;&#10;&#60;html&#62;](https://example.org/a)');
    assert.equal(templateMarkdown('![image]({{url}})', () => 'https://example.org/a'), '[image](https://example.org/a)');
    assert.ok(render('javascript:void(0)').endsWith('](#)'));
    assert.ok(fencedText('```').startsWith('````text'));
});

test('render waits for a click; alias request caches privately and reuses the result', async () => {
    const plugin = new Plugin();
    const files = new Map();
    const adapter = {
        exists: async path => files.has(path), mkdir: async path => files.set(path, null),
        read: async path => files.get(path), write: async (path, data) => files.set(path, data)
    };
    plugin.app = { vault: { adapter }, workspace: { on() {} } };
    plugin.loadData = async () => ({ endpoints: [{ type: 'rest', alias: 'demo',
        url: 'https://example.org/private?key=secret', headers: { Authorization: 'secret' } }] });
    plugin.registerEvent = plugin.addCommand = plugin.addSettingTab = () => {};
    plugin.registerMarkdownCodeBlockProcessor = (_, callback) => plugin.process = callback;
    let rendered = 0;
    plugin.renderResult = result => { rendered++; assert.equal(result.data[0].name, 'test'); };
    await plugin.onload();
    let click;
    const el = { createEl: () => ({ addEventListener: (_, fn) => click = fn }) };
    await plugin.process('@demo', el, {});
    assert.equal(calls.length, 0);
    await click();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].headers.Authorization, 'secret');
    const key = [...files.keys()].find(path => path.endsWith('.json'));
    assert.match(key, /\/[a-f0-9]{64}\.json$/);
    assert.doesNotMatch(files.get(key), /secret|private/);
    await plugin.process('@demo', el, {});
    assert.equal(rendered, 2);
    assert.equal(calls.length, 1);
});
