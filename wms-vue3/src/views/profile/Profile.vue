<template>
  <div class="profile-page">
    <div class="page-header">
      <span class="page-title">个人中心</span>
      <div class="header-tabs">
        <span class="header-tab active">个人信息</span>
        <span class="header-tab" @click="goChangePassword">修改密码</span>
        <span class="header-tab" @click="goMyVisitTask">负责拜访任务</span>
      </div>
    </div>

    <div class="profile-card">
      <!-- 左侧：头像区域 -->
      <div class="avatar-panel">
        <div class="avatar-wrap">
          <img :src="currentAvatar" class="avatar-img" alt="头像" />
        </div>
        <div class="user-display-name">{{ form.user_name || operatorName }}</div>
        <!-- 角色属性：只展示角色名（可点击跳详情），不再另挂类型标签——
             系统角色常见「角色名 = 类型名」（如均为「管理员」），并排会重复。 -->
        <div class="user-role-row">
          <span class="user-role-label">角色</span>
          <template v-if="roleId">
            <a
              class="user-role-link"
              :title="roleLinkTitle"
              @click="goRoleDetail"
            >{{ roleName || '查看角色详情' }}</a>
          </template>
          <span v-else class="user-role-empty">未分配角色</span>
        </div>
        <div class="user-gender-row">
          <el-radio-group v-model="selectedGender" size="small" @change="handleGenderChange">
            <el-radio value="male">男</el-radio>
            <el-radio value="female">女</el-radio>
          </el-radio-group>
        </div>
        <el-upload
          class="avatar-upload"
          action=""
          :auto-upload="false"
          :show-file-list="false"
          accept="image/*"
          :on-change="handleAvatarChange"
        >
          <el-button size="small" class="upload-btn">自定义头像</el-button>
        </el-upload>
        <div class="avatar-upload-tip">仅支持图片文件，大小不超过 10MB</div>
      </div>

      <!-- 右侧：个人信息表单 -->
      <div class="info-panel">
        <el-form :model="form" label-width="110px" size="default" class="info-form">
          <el-form-item label="用户昵称：">
            <el-input v-model="form.user_name" placeholder="请输入用户昵称">
              <template #suffix><el-icon><User /></el-icon></template>
            </el-input>
          </el-form-item>
          <el-form-item label="员工代号：" :error="externalCodeError">
            <el-input
              v-model="form.external_code"
              placeholder="请输入员工代号"
              maxlength="64"
              show-word-limit
              :disabled="!profileReady || saving"
              @input="externalCodeError = ''"
            />
          </el-form-item>
          <el-form-item label="电子邮箱：">
            <el-input v-model="form.email" placeholder="请输入电子邮箱">
              <template #suffix><el-icon><Message /></el-icon></template>
            </el-input>
          </el-form-item>
          <el-form-item label="手机号码：">
            <el-input v-model="form.mobile" placeholder="请输入手机号码">
              <template #suffix><el-icon><Cellphone /></el-icon></template>
            </el-input>
          </el-form-item>
          <el-alert
            v-if="hasMultipleSecureChanges"
            title="邮箱和手机号属于敏感信息，请一次修改一项并分别完成验证"
            type="warning"
            :closable="false"
            show-icon
            class="secure-change-alert"
          />
          <template v-else-if="requiresSensitiveVerification">
            <el-form-item label="图形验证码：">
              <div class="verify-row">
                <el-input
                  v-model="captchaCode"
                  placeholder="请输入图形验证码"
                  maxlength="4"
                />
                <img
                  v-if="captchaImg"
                  :src="captchaImg"
                  class="captcha-img"
                  title="点击刷新"
                  @click="refreshCaptcha"
                />
                <el-button v-else link @click="refreshCaptcha">加载验证码</el-button>
              </div>
            </el-form-item>
            <el-form-item v-if="channelOptions.length > 1" label="发送通道：">
              <el-radio-group v-model="sendChannel">
                <el-radio-button
                  v-for="opt in channelOptions"
                  :key="opt.value"
                  :value="opt.value"
                >{{ opt.label }}</el-radio-button>
              </el-radio-group>
            </el-form-item>
            <el-form-item :label="`验证码：`">
              <div class="verify-row">
                <el-input
                  v-model="verificationCode"
                  :placeholder="codeInputPlaceholder"
                  maxlength="10"
                />
                <el-button
                  :disabled="countdown > 0"
                  :loading="sendingCode"
                  @click="handleSendCode"
                >
                  {{ countdown > 0 ? `${countdown}s 后重发` : '发送验证码' }}
                </el-button>
              </div>
            </el-form-item>
          </template>
          <el-form-item label="办公电话：">
            <el-input v-model="form.office_phone" placeholder="请输入办公电话" maxlength="64">
              <template #suffix><el-icon><Phone /></el-icon></template>
            </el-input>
          </el-form-item>
          <!-- <el-form-item label="个性签名：">
            <el-input
              v-model="form.signature"
              type="textarea"
              :rows="3"
              placeholder="请输入个性签名"
            />
          </el-form-item> -->

          <div class="last-login-info">
            最近登录：时间：{{ lastLoginTime }}　IP：{{ lastLoginIp }}
          </div>

          <el-alert v-if="partialSaveMessage" :title="partialSaveMessage" type="warning" :closable="false" show-icon />

          <el-form-item class="form-actions">
            <el-button type="primary" :loading="saving" :disabled="!profileReady" @click="handleSave">
              <el-icon><Check /></el-icon>保存
            </el-button>
            <el-button :disabled="saving || !profileReady" @click="handleReset">
              <el-icon><RefreshLeft /></el-icon>还原
            </el-button>
          </el-form-item>
        </el-form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { showErrorDialog } from '@/utils/errorFeedback'
import { selfExternalCodeChange } from '@/utils/selfProfile'
import { ref, reactive, onMounted, computed, onBeforeUnmount, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { User, Message, Cellphone, Phone, Check, RefreshLeft } from '@element-plus/icons-vue'
import { updateMyProfile, updateMyExternalCode, updateUserSecure, getMyProfile, uploadUserAvatar } from '@/api'
import type { VerificationChannel } from '@/api'
import { useVerificationCode } from '@/composables/useVerificationCode'
import { useUserStore } from '@/stores/user'
import maleAvatarImg from '@/static/man.png'
import femaleAvatarImg from '@/static/women.png'

const router = useRouter()
const userStore = useUserStore()

const operatorName = localStorage.getItem('operator_name') || ''
// 保存对象只取身份接口返回的本人 ID，不能使用路由参数或可过期的账号展示缓存。
const profileUserId = ref('')
const profileSession = localStorage.getItem('token') || ''
const externalCodeError = ref('')
const partialSaveMessage = ref('')
const isCurrentProfileSession = () => !!profileSession && localStorage.getItem('token') === profileSession

const maleAvatar = maleAvatarImg
const femaleAvatar = femaleAvatarImg
const AVATAR_MAX_SIZE_MB = 10

const selectedGender = ref<'male' | 'female'>('male')
const customAvatarUrl = ref<string>('')
const pendingAvatarFile = ref<File | null>(null)
const avatarChanged = ref(false)
const originalAvatarUrl = ref(userStore.avatarUrl || '')
const currentAvatar = ref(originalAvatarUrl.value || maleAvatar)

function getDefaultAvatar() {
  return selectedGender.value === 'female' ? femaleAvatar : maleAvatar
}

function syncCurrentAvatar(avatarUrl?: string | null) {
  currentAvatar.value = String(avatarUrl || '').trim() || getDefaultAvatar()
}

function revokePreviewAvatar() {
  if (customAvatarUrl.value.startsWith('blob:')) {
    URL.revokeObjectURL(customAvatarUrl.value)
  }
  customAvatarUrl.value = ''
}

syncCurrentAvatar(originalAvatarUrl.value)

const form = reactive({
  user_name: operatorName,
  external_code: '',
  email: '',
  mobile: '',
  office_phone: '',
  signature: '',
})

/* —— 角色属性（/tenant-users/me 返回 role_id=role_code、role_name、is_system_role）——
 * 只读展示，不参与 profilePayload 提交：角色不在这里改，改角色走角色管理页。 */
const roleId = ref('')
const roleName = ref('')
const isSystemRole = ref(false)

/** 悬浮说明：系统角色为内置只读角色，提示一下避免用户以为是权限异常 */
const roleLinkTitle = computed(() =>
  isSystemRole.value ? '系统内置角色，点击查看只读详情' : '点击查看角色详情')

/**
 * 跳转角色详情。
 * 详情页复用 /common/add（公共页，任何登录用户可进）：
 *   type=role + id=role_code + mode=edit；系统角色额外带 readonly=1 走只读渲染。
 * 与「角色管理」页 handleEdit 的跳转口径保持一致。
 */
function goRoleDetail() {
  if (!roleId.value) return
  const query: Record<string, string> = { type: 'role', id: roleId.value, mode: 'edit' }
  if (isSystemRole.value) query.readonly = '1'
  router.push({ path: '/common/add', query })
}

// 原始数据用于还原
const originalForm = { ...form }

const lastLoginTime = ref('暂无记录')
const lastLoginIp = ref('暂无记录')
const saving = ref(false), profileReady = ref(false)

function handleGenderChange(val: string) {
  if (!pendingAvatarFile.value && !originalAvatarUrl.value) {
    currentAvatar.value = val === 'female' ? femaleAvatar : maleAvatar
  }
}

function handleAvatarChange(file: any) {
  const rawFile = file.raw as File | undefined
  if (!rawFile) return
  if (rawFile.size > AVATAR_MAX_SIZE_MB * 1024 * 1024) {
    ElMessage.warning(`头像图片大小不能超过 ${AVATAR_MAX_SIZE_MB}MB`)
    return
  }
  revokePreviewAvatar()
  const url = URL.createObjectURL(rawFile)
  customAvatarUrl.value = url
  pendingAvatarFile.value = rawFile
  currentAvatar.value = url
  avatarChanged.value = true
}

// 记录从服务器加载的原始 email/mobile，用于判断是否有变更
const serverEmail = ref('')
const serverMobile = ref('')
const verificationCode = ref('')
// 验证码发送公共逻辑（图形码/冷却/双通道发送）——2026-09-29 双通道批次抽公共 composable
const { captchaId, captchaImg, captchaCode, sendingCode, countdown, supportedChannels,
        refreshCaptcha, loadSupportedChannels, sendCode, resetState } = useVerificationCode()

const normalizedFormEmail = computed(() => form.email.trim().toLowerCase())
const normalizedServerEmail = computed(() => serverEmail.value.trim().toLowerCase())
const emailChanged = computed(() => !!normalizedFormEmail.value && normalizedFormEmail.value !== normalizedServerEmail.value)
const requiresEmailVerification = computed(() => emailChanged.value && !!normalizedServerEmail.value)
const normalizedFormMobile = computed(() => form.mobile.trim())
const normalizedServerMobile = computed(() => serverMobile.value.trim())
const mobileChanged = computed(() => !!normalizedFormMobile.value && normalizedFormMobile.value !== normalizedServerMobile.value)
const requiresMobileVerification = computed(() => mobileChanged.value && !!normalizedServerMobile.value)
const hasMultipleSecureChanges = computed(() => requiresEmailVerification.value && requiresMobileVerification.value)
const secureField = computed<'email' | 'mobile' | null>(() => {
  if (hasMultipleSecureChanges.value) return null
  if (requiresEmailVerification.value) return 'email'
  if (requiresMobileVerification.value) return 'mobile'
  return null
})
const requiresSensitiveVerification = computed(() => secureField.value !== null)
const sensitiveFieldLabel = computed(() => secureField.value === 'mobile' ? '手机号' : '邮箱')
const verificationPurpose = computed(() => secureField.value === 'mobile' ? 'USER_UPDATE_PHONE' : 'USER_UPDATE_EMAIL')

// ── 发送通道（2026-09-29 双通道批次）──
// 可用通道 = 服务端支持（purposes.supported_channels）∩ 账号绑定情况：
// EMAIL 发当前绑定邮箱（需已绑邮箱）、SMS 发当前绑定手机号（需已绑手机，响应为脱敏号）
const sendChannel = ref<VerificationChannel>('EMAIL')
const channelOptions = computed<Array<{ value: VerificationChannel; label: string }>>(() => {
  const list: Array<{ value: VerificationChannel; label: string }> = []
  if (normalizedServerEmail.value && supportedChannels.value.includes('EMAIL')) {
    list.push({ value: 'EMAIL', label: '邮箱' })
  }
  if (normalizedServerMobile.value && supportedChannels.value.includes('SMS')) {
    list.push({ value: 'SMS', label: '短信' })
  }
  return list
})
const codeInputPlaceholder = computed(() =>
  sendChannel.value === 'SMS' ? '请输入短信验证码' : '请输入邮箱验证码')

// 可选项变化（切换验证目标/账号信息加载完成）时把通道收敛到可用项
watch(channelOptions, (options) => {
  if (options.length && !options.some((opt) => opt.value === sendChannel.value)) {
    sendChannel.value = options[0].value
  }
}, { immediate: true })

async function handleSendCode() {
  if (!requiresSensitiveVerification.value) return
  if (!channelOptions.value.length) {
    showErrorDialog('当前账号未绑定邮箱和手机号，无法接收验证码')
    return
  }
  await sendCode(verificationPurpose.value, sendChannel.value)
}

async function handleSave() {
  if (saving.value || !profileReady.value) return
  if (!isCurrentProfileSession() || !profileUserId.value) {
    showErrorDialog('当前账号已变化或本人信息未加载，请重新打开个人中心')
    return
  }
  if (hasMultipleSecureChanges.value) {
    ElMessage.warning('邮箱和手机号需要分别修改并完成验证')
    return
  }
  const profilePayload: Parameters<typeof updateMyProfile>[0] = { target_user_id: profileUserId.value }
  let externalCode: string | undefined
  try {
    externalCode = selfExternalCodeChange(form.external_code, originalForm.external_code)
  } catch (error) {
    externalCodeError.value = error instanceof Error ? error.message : '员工代号格式不正确'
    return
  }
  const normalizedName = form.user_name.trim()
  const normalizedMobile = normalizedFormMobile.value
  const normalizedEmail = normalizedFormEmail.value

  if (normalizedName && normalizedName !== originalForm.user_name.trim()) {
    profilePayload.user_name = normalizedName
  }
  if (mobileChanged.value && !requiresMobileVerification.value) {
    // 首次绑定手机号仍走基础资料接口。
    profilePayload.mobile = normalizedMobile
  }
  if (emailChanged.value && !requiresEmailVerification.value) {
    // 首次绑定邮箱仍走基础资料接口。
    profilePayload.email = normalizedEmail
  }
  const normalizedOfficePhone = form.office_phone.trim()
  if (normalizedOfficePhone !== originalForm.office_phone.trim()) profilePayload.office_phone = normalizedOfficePhone

  const shouldUpdateProfile = Object.keys(profilePayload).length > 1
  const shouldUpdateSecure = requiresSensitiveVerification.value
  const hasAvatarChanged = !!pendingAvatarFile.value
  if (externalCode === undefined && !shouldUpdateProfile && !shouldUpdateSecure && !hasAvatarChanged) {
    ElMessage.info('未检测到可保存的变更')
    return
  }
  if (shouldUpdateSecure && !verificationCode.value.trim()) {
    ElMessage.warning('请输入验证码')
    return
  }

  saving.value = true
  partialSaveMessage.value = ''
  let externalCodeSaved = false
  let savingExternalCode = false
  try {
    if (externalCode !== undefined) {
      savingExternalCode = true
      const res = await updateMyExternalCode(externalCode)
      if (!isCurrentProfileSession()) return
      form.external_code = res.data.external_code
      originalForm.external_code = res.data.external_code
      externalCodeSaved = true
      savingExternalCode = false
    }
    if (shouldUpdateProfile) {
      await updateMyProfile(profilePayload)
      if (!isCurrentProfileSession()) return
      if (profilePayload.office_phone !== undefined) originalForm.office_phone = profilePayload.office_phone
      if (profilePayload.user_name !== undefined) originalForm.user_name = profilePayload.user_name
    }
    if (shouldUpdateSecure && secureField.value) {
      if (!isCurrentProfileSession()) return
      const secureValue = secureField.value === 'email' ? normalizedEmail : normalizedMobile
      await updateUserSecure({
        field_name: secureField.value,
        value: secureValue,
        verification_code: verificationCode.value.trim(),
      })
      if (!isCurrentProfileSession()) return
      if (secureField.value === 'email') {
        serverEmail.value = normalizedEmail
        form.email = normalizedEmail
      } else {
        serverMobile.value = normalizedMobile
        form.mobile = normalizedMobile
      }
      verificationCode.value = ''
      captchaCode.value = ''
    } else if (profilePayload.email) {
      serverEmail.value = profilePayload.email
    }
    if (profilePayload.user_name) {
      localStorage.setItem('operator_name', profilePayload.user_name)
    }
    if (profilePayload.mobile) {
      serverMobile.value = profilePayload.mobile
    }
    if (hasAvatarChanged) {
      if (!isCurrentProfileSession()) return
      const avatarRes = await uploadUserAvatar(pendingAvatarFile.value as File)
      if (!isCurrentProfileSession()) return
      const savedAvatarUrl = avatarRes.data?.avatar_url || ''
      originalAvatarUrl.value = savedAvatarUrl
      userStore.setAvatar(savedAvatarUrl)
      syncCurrentAvatar(savedAvatarUrl)
      pendingAvatarFile.value = null
      revokePreviewAvatar()
      avatarChanged.value = false
    }
    form.user_name = normalizedName; form.office_phone = normalizedOfficePhone
    Object.assign(originalForm, form)
    ElMessage.success('保存成功')
  } catch (error: any) {
    if (!isCurrentProfileSession()) return
    if (externalCodeSaved) partialSaveMessage.value = '员工代号已保存；其他资料未全部保存，请核对提示后重试'
    if (savingExternalCode) {
      const body = error?.response?.data
      const errors = Array.isArray(body?.data) ? body.data : Array.isArray(body?.detail) ? body.detail : []
      const fieldError = errors.find((item: any) => Array.isArray(item.loc) && item.loc.at(-1) === 'external_code')
      if (fieldError?.msg) externalCodeError.value = fieldError.msg
      else if (error?.response?.status === 400 && typeof body?.data === 'string' && /(?:外部编号|员工代号)已存在/.test(body.data)) {
        externalCodeError.value = '该员工代号已被使用，请更换'
      }
    }
    if (!error?.__handledMessage) showErrorDialog(error?.message || '保存失败')
    // 错误已由 request 拦截器统一处理
  } finally { saving.value = false }
}

function handleReset() {
  externalCodeError.value = ''
  partialSaveMessage.value = ''
  Object.assign(form, originalForm)
  form.email = serverEmail.value
  form.mobile = serverMobile.value
  verificationCode.value = ''
  captchaCode.value = ''
  selectedGender.value = 'male'
  pendingAvatarFile.value = null
  revokePreviewAvatar()
  syncCurrentAvatar(originalAvatarUrl.value)
  avatarChanged.value = false
  userStore.setAvatar(originalAvatarUrl.value)
}

function goChangePassword() {
  router.push('/profile/change-password')
}

function goMyVisitTask() {
  router.push('/profile/my-visit-task')
}

onMounted(async () => {
  const storedName = localStorage.getItem('operator_name') || ''
  form.user_name = storedName
  void loadSupportedChannels()

  try {
    // 自身信息走身份级接口（仅验登录，无需员工管理接口权限）；此前误用
    // tenant-users/search，导致无员工管理权限的账号进个人中心必弹「权限不足」
    const res = await getMyProfile()
    if (!isCurrentProfileSession()) return
    const user = res.data
    if (user?.user_id) {
      profileUserId.value = user.user_id
      form.user_name = user.user_name || storedName
      form.external_code = user.external_code || ''
      form.office_phone = user.office_phone || ''
      form.email = user.email || ''
      form.mobile = user.mobile || ''
      serverEmail.value = user.email || ''
      serverMobile.value = user.mobile || ''
      originalAvatarUrl.value = String(user.avatar_url || '').trim()
      userStore.setAvatar(originalAvatarUrl.value)
      syncCurrentAvatar(originalAvatarUrl.value)
      // 角色属性：role_id 实为 sys_role.role_code（跳转详情页的 id）
      roleId.value = String(user.role_id || '').trim()
      roleName.value = String(user.role_name || '').trim()
      isSystemRole.value = Number(user.is_system_role) === 1
      lastLoginTime.value = user.last_login_time ? user.last_login_time.replace('T', ' ').slice(0, 19) : '暂无记录'
      lastLoginIp.value = user.last_login_ip || '暂无记录'
      Object.assign(originalForm, form)
      profileReady.value = true
    }
  } catch {
    // 加载失败不阻塞页面
  }
})

watch(secureField, (field, previousField) => {
  if (field === previousField) return
  resetState()
  verificationCode.value = ''
  if (field) void refreshCaptcha()
})

onBeforeUnmount(() => {
  revokePreviewAvatar()
})
</script>

<style scoped>
/* ── Page shell ── */
.profile-page { padding: 0; }

/* ── Header ── */
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.page-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
}

/* Segmented tab switcher */
.header-tabs {
  display: flex;
  gap: 0;
  background: var(--bg-page);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
  padding: 3px;
}

.header-tab {
  padding: 5px 16px;
  font-size: 13px;
  cursor: pointer;
  color: var(--text-secondary);
  border-radius: var(--radius-xs);
  background: transparent;
  border: none;
  transition: color var(--transition-fast), background var(--transition-fast);
  user-select: none;
  font-weight: 500;
}

.header-tab:hover { color: var(--text-primary); }

.header-tab.active {
  color: var(--primary);
  background: var(--bg-white);
  box-shadow: var(--shadow-xs);
}

/* ── Profile Card ── */
.profile-card {
  background: var(--bg-white);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-color);
  box-shadow: var(--shadow-xs);
  display: flex;
  min-height: 400px;
  overflow: hidden;
}

/* ── Avatar Panel (left) ── */
.avatar-panel {
  flex: 1;
  padding: 36px 24px 28px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.avatar-wrap {
  width: 120px;
  height: 120px;
  border-radius: 50%;
  overflow: hidden;
  border: 3px solid var(--bg-white);
  box-shadow: var(--shadow-md);
}

.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.user-display-name {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
  text-align: center;
  margin-top: 2px;
}

.user-gender-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

/* 角色属性：一行展示，角色名可点击跳详情 */
.user-role-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex-wrap: wrap;
  max-width: 220px;
  font-size: 13px;
}

.user-role-label {
  color: var(--text-tertiary);
}

.user-role-link {
  color: var(--primary);
  cursor: pointer;
  text-decoration: none;
  border-bottom: 1px dashed transparent;
  transition: border-color var(--transition-fast);
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-role-link:hover {
  border-bottom-color: var(--primary);
}

.user-role-empty {
  color: var(--text-tertiary);
}

.upload-btn {
  width: 120px !important;
  font-size: 13px !important;
  border-radius: var(--radius-sm) !important;
}

.avatar-upload-tip {
  font-size: 12px;
  color: var(--text-tertiary);
  text-align: center;
}

/* ── Info Panel (right) ── */
.info-panel {
  flex: 1;
  padding: 28px 36px 28px 32px;
}

.info-form { max-width: 460px; }

.verify-row {
  width: 100%;
  display: flex;
  gap: 10px;
}

.verify-row .el-input {
  flex: 1;
}

.secure-change-alert {
  margin: 0 0 18px 110px;
  width: calc(100% - 110px);
}

/* 图形/邮箱验证码标签较长，避免在 110px label-width 下换行 */
.info-form :deep(.el-form-item) .verify-label {
  white-space: nowrap;
}

.info-form :deep(.el-form-item):has(.verify-row) .el-form-item__label {
  white-space: nowrap;
}

.captcha-img {
  width: 110px;
  height: 32px;
  cursor: pointer;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-xs);
  object-fit: cover;
  background: var(--bg-page);
}

.last-login-info {
  font-size: 11px;
  color: var(--text-tertiary);
  background: var(--bg-page);
  border-radius: var(--radius-xs);
  padding: 6px 10px;
  margin: 0 0 20px 110px;
  border: 1px solid var(--border-light);
}

.form-actions { margin-top: 4px; }

:deep(.form-actions .el-form-item__content) {
  display: flex;
  gap: 10px;
}
</style>
