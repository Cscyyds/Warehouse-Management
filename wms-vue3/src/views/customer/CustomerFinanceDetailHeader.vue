<template>
  <div class="finance-detail-header">
    <el-button class="back-button" text @click="router.push({ name: listRoute })">
      <el-icon><ArrowLeft /></el-icon>返回
    </el-button>
    <span class="header-divider">/</span>
    <h2>{{ title }}</h2>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { ArrowLeft } from '@element-plus/icons-vue'

defineProps<{ title: string; listRoute: string }>()
const router = useRouter()
</script>

<style scoped>
.finance-detail-header {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 20px;
}
.back-button {
  padding: 0;
  color: var(--el-text-color-secondary);
}
.back-button .el-icon {
  margin-right: 4px;
}
.header-divider {
  color: var(--el-text-color-placeholder);
}
.finance-detail-header h2 {
  margin: 0;
  font-size: 20px;
  color: var(--el-text-color-primary);
}
</style>
