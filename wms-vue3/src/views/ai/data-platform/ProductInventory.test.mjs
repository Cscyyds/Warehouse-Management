import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { parse, compileScript } = require('@vue/compiler-sfc')
const { transformSync } = require('esbuild')
const { createSSRApp } = require('vue')
const { renderToString } = require('@vue/server-renderer')
const filename = new URL('./ProductInventory.vue', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const { descriptor } = parse(readFileSync(new URL('./ProductInventory.vue', import.meta.url), 'utf8'), { filename })
const script = compileScript(descriptor, { id: 'product-review-test', inlineTemplate: true })
const compiled = transformSync(script.content, { loader: 'ts', format: 'cjs', target: 'es2022' }).code
const module = { exports: {} }
new Function('require', 'module', 'exports', compiled)(name => name === './pipelineApi' ? { blobUrl() { throw new Error('No network during rendering') } } : require(name), module, module.exports)
const Component = module.exports.default
const product = { id: 'region-1', parent_id: 'parent-1', model: '9017108Q', series: '莱特系列', page: 1, attributes: [{ key: '外观尺寸', value: '950x485x230mm' }], standard_accessories: [{ code: '100201040', name: '盆中盆' }], optional_accessories: [{ code: '10010048', name: '抽拉龙头' }] }
test('产品预览展示型号、系列与标配选配的独立归属', async () => {
  const html = await renderToString(createSSRApp(Component, { products: [product], report: { complete: true, issues: [], product_count: 1, series_count: 1 } }))
  for (const text of ['9017108Q', '莱特系列', '100201040', '盆中盆', '标配配件', '选配配件', '清单完整性检查通过']) assert.ok(html.includes(text), text)
})
test('识别冲突在产品预览中可见', async () => {
  const html = await renderToString(createSSRApp(Component, { products: [product], report: { complete: false, issues: ['型号两次识别不一致'], product_count: 1, series_count: 1 } }))
  assert.ok(html.includes('存在待核对内容'))
  assert.ok(html.includes('型号两次识别不一致'))
})
test('资料中的 HTML 按文字展示，不作为页面代码执行', async () => {
  const bad = { ...product, standard_accessories: [{ code: '100201040', name: '<script>alert(1)</script>' }] }
  const html = await renderToString(createSSRApp(Component, { products: [bad] }))
  assert.ok(html.includes('&lt;script&gt;'))
  assert.ok(!html.includes('<script>'))
})
