<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import * as api from './pipelineApi'
import type { ProductRecord, ProductReport } from './pipelineApi'
const props = defineProps<{ products: ProductRecord[]; report?: ProductReport | null; documentId?: string }>()
defineEmits<{ openParent: [id: string] }>()
const models = computed(() => new Set(props.products.map(p => p.model)).size)
const series = computed(() => new Set(props.products.map(p => p.series).filter(Boolean)).size)
const selected = ref(''), image = ref(''), error = ref(''), busy = ref(false)
const controller = new AbortController()
let request = 0
async function showSource(product: ProductRecord) {
  const current = ++request
  if (image.value) URL.revokeObjectURL(image.value)
  image.value = ''; error.value = ''; selected.value = product.id
  if (!props.documentId || !product.asset_id) return
  busy.value = true
  try {
    const url = await api.blobUrl(`/documents/${props.documentId}/assets/${product.asset_id}`, controller.signal)
    if (current !== request) URL.revokeObjectURL(url)
    else image.value = url
  } catch (cause) { if (current === request) error.value = cause instanceof Error ? cause.message : '原文区域加载失败' }
  finally { if (current === request) busy.value = false }
}
onBeforeUnmount(() => { ++request; controller.abort(); if (image.value) URL.revokeObjectURL(image.value) })
</script>

<template>
  <section class="product-review" aria-label="产品清单与归属核对">
    <header><div><strong>产品清单</strong><span>{{ models }} 个型号 · {{ series }} 个系列</span></div><b :class="{ pending: !report?.complete }">{{ report?.complete ? '清单完整性检查通过' : '存在待核对内容' }}</b></header>
    <p>每个型号的参数、标配和选配按原文产品区域组织；展开后可检查归属。</p>
    <ul v-if="report?.issues?.length" class="product-issues"><li v-for="issue in report.issues" :key="issue">{{ issue }}</li></ul>
    <details v-for="product in products" :key="product.id">
      <summary><strong>{{ product.model }}</strong><span>{{ product.series || '系列未标注' }}</span><small v-if="product.page">第 {{ product.page }} 页</small></summary>
      <dl><template v-for="field in product.attributes" :key="field.key"><dt>{{ field.key }}</dt><dd>{{ field.value }}</dd></template></dl>
      <div class="product-accessories"><section v-for="group in [{ key: 'standard_accessories' as const, label: '标配配件' }, { key: 'optional_accessories' as const, label: '选配配件' }]" :key="group.key"><h4>{{ group.label }} <small>{{ product[group.key].length }} 项</small></h4><ul><li v-for="item in product[group.key]" :key="item.code + item.name"><code>{{ item.code }}</code><span>{{ item.name }}</span></li><li v-if="!product[group.key].length">原文未列出</li></ul></section></div>
      <footer><button type="button" @click="$emit('openParent', product.parent_id)">查看完整产品内容</button><button v-if="product.asset_id && documentId" type="button" @click="showSource(product)">核对 PDF 原文区域</button></footer>
      <template v-if="selected === product.id"><p v-if="busy">正在加载原文区域…</p><p v-else-if="error" role="alert">{{ error }}</p><img v-else-if="image" :src="image" :alt="product.model + '在 PDF 中的原始产品区域'" /></template>
    </details>
  </section>
</template>
<style scoped>
.product-review{margin:18px 0;padding:16px;border:1px solid var(--dp-line);border-radius:9px;background:var(--dp-panel)}
.product-review>header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.product-review>header div{display:flex;align-items:center;gap:14px}.product-review>header span,.product-review>p,.product-review summary span,.product-review summary small{font-size:12px;color:var(--dp-muted)}
.product-review>header b{font-size:11px;font-weight:500;color:#48b28a}.product-review>header b.pending,.product-issues{color:#d39c50}.product-issues{font-size:12px;line-height:1.8}
.product-review details{border:1px solid var(--dp-line);border-radius:7px;margin-top:10px;padding:12px}.product-review summary{cursor:pointer;display:flex;align-items:center;gap:14px;flex-wrap:wrap;list-style:revert}.product-review summary strong{font-size:14px}.product-review dl{display:grid;grid-template-columns:100px 1fr;font-size:12px;gap:8px;margin:16px 0}.product-review dt{color:var(--dp-muted)}.product-review dd{margin:0;overflow-wrap:anywhere}
.product-accessories{display:grid;grid-template-columns:1fr 1fr;gap:18px}.product-accessories h4{font-size:13px}.product-accessories h4 small{color:var(--dp-muted);font-weight:400}.product-accessories ul{padding:0;list-style:none;font-size:12px;line-height:1.8}.product-accessories li{display:flex;gap:10px;flex-wrap:wrap}.product-accessories code{color:var(--dp-muted)}.product-review footer{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}.product-review button{border:1px solid var(--dp-line);border-radius:6px;background:var(--dp-bg);color:var(--dp-text);padding:7px 11px;font:inherit;font-size:12px;cursor:pointer}.product-review button:hover{border-color:var(--dp-red);color:var(--dp-red)}.product-review img{max-width:100%;height:auto;margin-top:14px;border-radius:6px}@media(max-width:650px){.product-accessories{grid-template-columns:1fr}.product-review dl{grid-template-columns:75px 1fr}}
</style>
