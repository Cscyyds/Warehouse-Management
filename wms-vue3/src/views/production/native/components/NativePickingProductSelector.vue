<template>
  <ProductSelectDialog :model-value="true" inline multiple product-type="GOODS" inline-table-height="100%"
    :disabled="disabled" confirm-text="保存" cancel-text="取消" :confirm-selection="submitSelection"
    @selection-change="syncSelection" @update:model-value="(value: boolean) => !value && emit('close')">
    <template #detail-columns>
      <el-table-column prop="unit_name" label="单位" width="75">
        <template #default="{ row }">{{ row.unit_name || '-' }}</template>
      </el-table-column>
      <el-table-column label="数量" min-width="135" label-class-name="wms-required-column">
        <template #default="{ row }">
          <div @click.stop>
            <el-input :model-value="draftFor(row)?.qty ?? ''" aria-label="领料数量" inputmode="decimal" maxlength="19"
              :disabled="disabled || !draftFor(row)" @update:model-value="updateField(row, 'qty', $event)" />
          </div>
        </template>
      </el-table-column>
      <el-table-column label="长度" min-width="180">
        <template #default="{ row }">
          <div v-if="draftFor(row)?.lengthApplicable" class="picking-length-entry" @click.stop>
            <el-input :model-value="draftFor(row)?.length" aria-label="长度" inputmode="decimal" maxlength="19"
              :disabled="disabled" @update:model-value="updateField(row, 'length', $event)" />
            <el-select :model-value="draftFor(row)?.lengthUnit" aria-label="长度单位" :disabled="disabled"
              @update:model-value="updateField(row, 'lengthUnit', $event)">
              <el-option v-for="unit in NATIVE_LENGTH_UNITS" :key="unit" :value="unit" :label="unit" />
            </el-select>
          </div>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="先进先出" width="100" align="center">
        <template #default="{ row }">
          <div @click.stop><el-switch :model-value="draftFor(row)?.xjxc ?? 0" aria-label="先进先出"
            :active-value="1" :inactive-value="0" :disabled="disabled || !draftFor(row)"
            @update:model-value="updateFifo(row, $event)" /></div>
        </template>
      </el-table-column>
      <el-table-column label="备注" min-width="160">
        <template #default="{ row }">
          <div @click.stop><el-input :model-value="draftFor(row)?.remark ?? ''" aria-label="明细备注" maxlength="500"
            :disabled="disabled || !draftFor(row)" @update:model-value="updateField(row, 'remark', $event)" /></div>
        </template>
      </el-table-column>
    </template>
  </ProductSelectDialog>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import type { ProductItem } from '@/api/modules/product'
import { NATIVE_LENGTH_UNITS } from '@/api/modules/productionNative'
import ProductSelectDialog from '@/views/product/ProductSelectDialog.vue'
import { newDraft, type DraftLine } from '../nativeBillForm'

const props = defineProps<{ disabled: boolean; submit: () => Promise<boolean | undefined> }>()
const emit = defineEmits<{ close: [] }>()
const rows = defineModel<DraftLine[]>({ required: true })

function draftFor(product: ProductItem) {
  return rows.value.find(row => row.productId === product.product_id)
}
function syncSelection(products: ProductItem[]) {
  const previous = new Map(rows.value.map(row => [row.productId, row]))
  rows.value = products.map(product => previous.get(product.product_id) ??
    newDraft(product.product_id, product.product_code, product.product_name, product.unit_name ?? '', product.assist_unit_name))
}
function updateField(product: ProductItem, key: 'qty' | 'length' | 'lengthUnit' | 'remark', value: string) {
  const draft = draftFor(product)
  if (draft && !props.disabled) draft[key] = value
}
function updateFifo(product: ProductItem, value: string | number | boolean) {
  const draft = draftFor(product)
  if (draft && !props.disabled) draft.xjxc = value === 1 ? 1 : 0
}
async function submitSelection(products: ProductItem[]) {
  if (props.disabled) return false
  if (products.length > 200) {
    ElMessage.warning('单次最多提交 200 条明细')
    return false
  }
  syncSelection(products)
  return (await props.submit()) === true
}
</script>

<style scoped>
.picking-length-entry { display: grid; grid-template-columns: minmax(0, 1fr) 72px; gap: 6px; }
</style>
