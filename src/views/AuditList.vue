<script setup>
import { computed } from 'vue'
import { state, settlement, groupIssues, groupExpenseRecords } from '../utils/store.js'
import { money, sum } from '../utils/format.js'

const s = computed(() => settlement.value)
const issues = computed(() => groupIssues.value)
const progress = computed(() => [
  { status: '未核对', count: groupExpenseRecords.value.length, amount: sum(groupExpenseRecords.value, 'amount'), tag: 'tag-gray' },
  { status: '待确认', count: 0, amount: 0, tag: 'tag-orange' },
  { status: '已核对', count: 0, amount: 0, tag: 'tag-green' }
])
function actionPage(action) {
  const map = { '查看差异': 'hr-check', '查看人力': 'hr-check', '核对收入': 'income-detail',
    '核对账单': 'expense-detail', '查看公式': 'performance-review' }
  return map[action] || 'quarter-overview'
}
</script>
<template>
  <div v-if="s">
    <div class="card">
      <div class="card-header">
        <div class="card-title">系统核对项 <span class="tag-soft tag-orange">{{ issues.length }} 项</span></div>
        <span class="card-extra">按当前规则检测，核对记录不改动原始台账</span>
      </div>
      <el-table :data="issues" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="type" label="核对项" width="190" />
        <el-table-column prop="detail" label="缺陷" min-width="480" />
        <el-table-column label="操作" width="100">
          <template #default="{ row }"><span class="link-btn" @click="state.activePage = actionPage(row.action)">{{ row.action }}</span></template>
        </el-table-column>
      </el-table>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">支出核对进度</div>
        <span class="card-extra">仅保存在本机当前浏览状态，可随季度报表导出</span>
      </div>
      <el-table :data="progress" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column label="状态" width="120"><template #default="{ row }"><span class="tag-soft" :class="row.tag">{{ row.status }}</span></template></el-table-column>
        <el-table-column prop="count" label="记录数" width="120" />
        <el-table-column label="金额（元）" width="160"><template #default="{ row }"><span class="num">{{ money(row.amount) }}</span></template></el-table-column>
        <el-table-column label="操作" width="110"><template #default><span class="link-btn" @click="state.activePage = 'expense-detail'">查看支出</span></template></el-table-column>
      </el-table>
    </div>

    <div class="card">
      <div class="card-header"><div class="card-title">核对意见</div></div>
      <el-table :data="[]" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="date" label="日期" width="120" />
        <el-table-column prop="category" label="类别" width="120" />
        <el-table-column prop="amount" label="金额（元）" width="130" />
        <el-table-column prop="mark" label="标记" width="100" />
        <el-table-column prop="opinion" label="意见" min-width="320" />
        <el-table-column label="操作" width="90" />
        <template #empty><div style="padding:24px;color:#94a3b8">暂无匹配记录</div></template>
      </el-table>
    </div>
    <div class="foot-note"><span>🔗 {{ state.group }} · {{ state.quarter }} · 飞书季度结算</span><span>按照表记录日期归季，未记录的月份显示「—」</span></div>
  </div>
</template>
