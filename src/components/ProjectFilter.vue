<script setup>
import { reactive, watch } from 'vue'
import { state } from '../utils/store.js'
const props = defineProps({ modelValue: Object, owners: { type: Array, default: () => [] } })
const emit = defineEmits(['update:modelValue'])
const f = reactive({
  keyword: props.modelValue?.keyword ?? state.keyword,
  year: props.modelValue?.year ?? '全部年份',
  type: props.modelValue?.type ?? '全部类型',
  status: props.modelValue?.status ?? '全部状态',
  owner: props.modelValue?.owner ?? '全部负责人'
})
watch(f, () => emit('update:modelValue', { ...f }), { deep: true })
watch(() => state.keyword, v => { f.keyword = v })
function reset() {
  f.keyword = ''
  f.year = '全部年份'
  f.type = '全部类型'
  f.status = '全部状态'
  f.owner = '全部负责人'
}
</script>
<template>
  <div class="filter-bar">
    <el-input v-model="f.keyword" placeholder="搜索项目名称、负责人" clearable />
    <el-select v-model="f.year" size="default">
      <el-option v-for="o in ['全部年份','2026','2025','2024']" :key="o" :label="o" :value="o" />
    </el-select>
    <el-select v-model="f.type" size="default">
      <el-option v-for="o in ['全部类型','中小数转','自研项目','自研产品','外包','售前项目','非项目']" :key="o" :label="o" :value="o" />
    </el-select>
    <el-select v-model="f.status" size="default">
      <el-option v-for="o in ['全部状态','开发中','已验收','待验收','运维','停滞','已取消','售前']" :key="o" :label="o" :value="o" />
    </el-select>
    <el-select v-model="f.owner" size="default" filterable>
      <el-option label="全部负责人" value="全部负责人" />
      <el-option v-for="o in owners" :key="o" :label="o" :value="o" />
    </el-select>
    <el-button text @click="reset">↺ 重置</el-button>
  </div>
</template>
