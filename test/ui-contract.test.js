import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (relative) => readFileSync(new URL(relative, import.meta.url), 'utf8')
const pkg = JSON.parse(read('../package.json'))
const client = read('../lib/client.js')

test('清单把客户端入口声明为 conversation UI 的参与者，不再依赖右侧栏', () => {
  assert.match(pkg.version, /^0\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
  assert.ok(pkg.files.includes('lib/client.js'))
  assert.ok(pkg.files.includes('cordis.patch.yml'))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation'))
  assert.ok(!pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar-right'))
  assert.deepEqual(pkg.dsh.bundle, { patch: './cordis.patch.yml' })
  assert.match(pkg.scripts.test, /test\/ui-contract\.test\.js/)
})

test('客户端只注册顶部 conversation.view，并交还给 effect 清理', () => {
  assert.match(client, /ctx\.slots\.inject\(\s*['"]conversation\.view['"]\s*,\s*\(\)\s*=>\s*ctx\.slots\.register\(/)
  assert.match(client, /name:\s*['"]conversation\.view['"]/)
  assert.match(client, /id:\s*VIEW_ID/)
  assert.match(client, /order:\s*VIEW_ORDER/)
  assert.match(client, /label:\s*\(\)\s*=>\s*TITLE/)
  assert.match(client, /VIEW_ORDER\s*=\s*40\b/)
  assert.match(client, /return\s*\(\)\s*=>\s*\{\s*removeSlot\(\)/)
  for (const removed of ['sidebarRightTabs', 'sidebar.right.pane.tab', 'openTab(', 'tabsIn', 'tryOpen']) {
    assert.ok(!client.includes(removed), `旧右侧栏生命周期残留：${removed}`)
  }
})

test('顶部视图适配共享滚动区、输入框留白和宽窄布局', () => {
  assert.match(client, /['"]data-conversation-composer-overlay['"]\s*:\s*['"]{2}/)
  assert.match(client, /container-type:\s*inline-size/)
  assert.match(client, /container-name:\s*dtc/)
  assert.match(client, /@container\s+dtc\s*\(min-width:\s*800px\)/)
  assert.match(client, /var\(--dsh-composer-height,\s*152px\)/)
  assert.match(client, /className:\s*['"]dtc-dashboard['"]/)
  assert.match(client, /className:\s*['"]dtc-col dtc-col-side['"]/)
  assert.match(client, /className:\s*['"]dtc-col dtc-col-main['"]/)
})

test('宿主补丁注释已同步为顶部视图入口', () => {
  const patch = read('../cordis.patch.yml')
  assert.match(patch, /conversation top views/)
  assert.ok(!/right-sidebar tab/i.test(patch))
})

test('界面文案体现默认单代理、按条件分派，而非每次自动拆解', () => {
  assert.match(client, /先判断任务是否值得并行：符合条件的才拆分指派队友/)
  assert.match(client, /理解需求 · 按需分派 · 汇总验收/)
  assert.match(client, /空闲待命，有合适委派时响应/)
  assert.match(client, /先按全局规则判断是否适合并行：默认独立完成，确有并行收益时才拆解、分派/)
  assert.ok(!client.includes('主智能体会自动拆解、分派'))
  assert.ok(!client.includes('拆解指令 · 分派任务 · 汇总回传'))
})

test('插件不再提供上下文压缩入口或触发逻辑，交给用户自己的自动压缩插件', () => {
  const orchestrator = read('../lib/orchestrator.js')
  for (const removed of [
    '压缩上下文', '原生压缩', '压缩中', 'tokenMeter', 'useCompaction',
    'compactMember', 'compactIfNeeded', 'compactNow', 'agentPresets',
    '/compact', 'team_native_compaction', 'lastCompactionTokens',
    'nativeCompactions', 'contextTokens', 'dtc-compact-btn', 'dtc-feedback-retry',
  ]) {
    assert.ok(!client.includes(removed), `客户端仍包含已移除的压缩能力：${removed}`)
  }
  for (const removed of [
    'compactMember', 'compactIfNeeded', 'compactNow', 'tokenMeter',
    'agentPresets', "action === 'compact'", '/compact', 'routeCompact',
    'team_native_compaction', 'lastCompactionTokens', 'nativeCompactions',
  ]) {
    assert.ok(!orchestrator.includes(removed), `服务端仍包含已移除的压缩能力：${removed}`)
  }
  assert.ok(client.includes('协作连续性'))
  assert.ok(orchestrator.includes('/api/dsh-team-console/seats'))
})
