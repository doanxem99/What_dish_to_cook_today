<script setup>
import { computed, onMounted, ref } from 'vue'
import adminApi from '../../api/admin'
import { useAuthStore } from '../../assets/store/auth_store'
import { useI18n } from '../../i18n'
import { errorKind, filterQuery, reportReasonLabel, reportTypeLabel } from '../../components/admin/admin_format.js'

const { t } = useI18n()
const auth = useAuthStore()

const status = ref('open')
const rows = ref([])
const total = ref(0)
const loading = ref(true)
const error = ref(null)
const actionError = ref(false)
const actingId = ref('')

const STATUSES = ['open', 'hidden', 'dismissed']

const failure = computed(() => {
  const kind = errorKind(error.value)
  if (kind === 'unauthorized') return t('admin.status.signIn')
  if (kind === 'forbidden') return t('admin.forbidden.body')
  if (kind === 'server') return t('admin.request.server')
  return t('admin.reports.error')
})

function when(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
}

async function load() {
  loading.value = rows.value.length === 0
  actionError.value = false
  try {
    const answer = await adminApi.reports(filterQuery({ status: status.value }))
    rows.value = answer && Array.isArray(answer.rows) ? answer.rows : []
    total.value = answer && Number.isFinite(answer.total) ? answer.total : 0
    error.value = null
  } catch (caught) {
    error.value = caught
    if (errorKind(caught) === 'unauthorized') {
      await auth.signOut()
    }
  } finally {
    loading.value = false
  }
}

async function resolve(row, action) {
  const question = action === 'hide' ? t('admin.reports.hideConfirm') : t('admin.reports.dismissConfirm')
  if (!window.confirm(question)) return
  actingId.value = row.id
  actionError.value = false
  try {
    if (action === 'hide') {
      await adminApi.hideReport(row.id)
    } else {
      await adminApi.dismissReport(row.id)
    }
    await load()
  } catch (caught) {
    actionError.value = true
    if (errorKind(caught) === 'unauthorized') {
      await auth.signOut()
    }
  } finally {
    actingId.value = ''
  }
}

onMounted(load)
</script>

<template>
  <div class="admin-view">
    <form class="admin-toolbar" @submit.prevent="load">
      <label class="field admin-filter">
        <span class="eyebrow">{{ t('admin.reports.filterStatus') }}</span>
        <select v-model="status" class="input" @change="load">
          <option value="">{{ t('admin.common.all') }}</option>
          <option v-for="value in STATUSES" :key="value" :value="value">
            {{ t(`admin.reports.status.${value}`) }}
          </option>
        </select>
      </label>
      <p v-if="actionError" class="admin-failure" role="alert">{{ t('admin.reports.actionFailed') }}</p>
    </form>

    <div v-if="error" class="ruled admin-failure" role="alert">
      <p>{{ failure }}</p>
      <router-link v-if="errorKind(error) === 'unauthorized'" class="link" to="/signin">
        {{ t('admin.status.signInLink') }}
      </router-link>
      <router-link v-else-if="errorKind(error) === 'forbidden'" class="link" to="/">
        {{ t('admin.forbidden.home') }}
      </router-link>
      <button v-else class="btn" type="button" @click="load">{{ t('admin.common.retry') }}</button>
    </div>

    <div v-else class="ruled admin-table-wrap">
      <p v-if="loading" class="state text-sm">{{ t('admin.reports.loading') }}</p>
      <p v-else-if="rows.length === 0" class="state text-sm">
        {{ status ? t('admin.reports.emptyFiltered') : t('admin.reports.empty') }}
      </p>
      <table v-else class="admin-table">
        <caption class="sr-only">{{ t('admin.reports.title') }}</caption>
        <thead>
          <tr>
            <th scope="col">{{ t('admin.reports.time') }}</th>
            <th scope="col">{{ t('admin.reports.target') }}</th>
            <th scope="col">{{ t('admin.reports.reason') }}</th>
            <th scope="col">{{ t('admin.reports.reporters') }}</th>
            <th scope="col">{{ t('admin.reports.status') }}</th>
            <th scope="col" class="admin-actions-col">{{ t('admin.common.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td class="is-num" :data-label="t('admin.reports.time')">{{ when(row.created_at) }}</td>
            <td :data-label="t('admin.reports.target')">
              <span class="admin-mono">{{ reportTypeLabel(row.target_type, t) }}</span>
              <p class="admin-ellipsis" :title="row.target_label">{{ row.target_label }}</p>
              <p v-if="row.note" class="admin-report-note">{{ row.note }}</p>
            </td>
            <td :data-label="t('admin.reports.reason')">{{ reportReasonLabel(row.reason, t) }}</td>
            <td class="is-num" :data-label="t('admin.reports.reporters')">{{ row.reporters }}</td>
            <td :data-label="t('admin.reports.status')">{{ t(`admin.reports.status.${row.status}`) }}</td>
            <td class="admin-actions-col" :data-label="t('admin.common.actions')">
              <div class="admin-report-actions">
                <button
                  class="btn btn-danger"
                  type="button"
                  :disabled="actingId === row.id"
                  @click="resolve(row, 'hide')"
                >{{ t('admin.reports.hide') }}</button>
                <button
                  class="btn"
                  type="button"
                  :disabled="actingId === row.id"
                  @click="resolve(row, 'dismiss')"
                >{{ t('admin.reports.dismiss') }}</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-if="total > 0" class="admin-hint">{{ t('admin.common.total', { total }) }}</p>
  </div>
</template>

<style>
.admin-report-note {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--board-dim);
  overflow-wrap: anywhere;
}

.admin-report-actions {
  display: inline-flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  justify-content: flex-end;
}

.admin-table td .admin-report-actions .btn {
  position: relative;
}

.admin-table td .admin-report-actions .btn::after {
  content: '';
  position: absolute;
  inset: -10px 0;
}
</style>
