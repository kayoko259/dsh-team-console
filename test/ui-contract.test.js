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

test('顶部视图适配共享滚动区、输入框留白和响应式布局', () => {
  assert.match(client, /['"]data-conversation-composer-overlay['"]\s*:\s*['"]{2}/)
  assert.match(client, /container-type:\s*inline-size/)
  assert.match(client, /container-name:\s*dtc/)
  assert.match(client, /@container\s+dtc\s*\(min-width:\s*800px\)/)
  assert.match(client, /var\(--dsh-composer-height,\s*152px\)/)
  assert.match(client, /className:\s*['"]dtc-scroll['"]/)
  assert.match(client, /className:\s*['"]dtc-inner['"]/)
})

test('团队页只保留实时席位控件，下面直接桥接原编队的完整界面', () => {
  assert.match(client, /window\.__DSH_FLEET_BRIDGE__/)
  assert.match(client, /addEventListener\(['"]dsh-fleet-bridge-change['"],\s*syncFleet\)/)
  assert.match(client, /removeEventListener\(['"]dsh-fleet-bridge-change['"],\s*syncFleet\)/)
  const start = client.indexOf('function TeamConsole(')
  const end = client.indexOf('function apply(', start)
  assert.ok(start > 0 && end > start)
  const teamRender = client.slice(start, end)
  assert.equal((teamRender.match(/h\(SeatEditor,/g) || []).length, 1, '席位面板应只渲染一次')
  const seatAt = teamRender.indexOf("className: 'dtc-seat-primary'")
  const fleetAt = teamRender.indexOf("'aria-label': '编队洞察'")
  assert.ok(seatAt >= 0 && fleetAt > seatAt, '实时席位控件必须在编队界面前面')
  assert.match(teamRender, /className:\s*'dtc-seat-primary'\s*\},\s*h\(SeatEditor,\s*\{/)
  assert.match(teamRender, /FleetView\s*\?\s*h\(FleetView,\s*\{\s*sessionId\s*\}\)/)
  assert.match(teamRender, /正在载入编队洞察…/)
  for (const removed of [
    'h(Header,', 'h(Welcome,', 'h(TeamOverview,', 'h(LeadCard,', 'h(RosterCard,',
    'h(ReserveCard,', 'h(TaskCard,', 'h(JobsView,', 'h(Timeline,', 'dtc-dashboard',
    'dtc-col-side', 'dtc-coordination', 'dtc-footnote',
  ]) {
    assert.ok(!teamRender.includes(removed), `团队页不应继续渲染 Team Console 的旧模块：${removed}`)
  }
})

test('桥接的编队界面保留原头图，只移除事件检查与文件活动', () => {
  assert.match(client, /\.dtc-fleet-host \.lc-root\s*\{[^}]*overflow:\s*visible/)
  assert.ok(!client.includes('lc-pulse-header'), '原编队的头图与概览必须保留')
  for (const retired of ['lc-pulse-events', 'lc-pulse-events-skel', 'lc-pulse-files-slot', 'lc-pulse-files-skel']) {
    assert.match(client, new RegExp(`\\.dtc-fleet-host \\.${retired}[\\s,{]`), `缺少对已移除板块的隐藏规则：${retired}`)
  }
  assert.match(client, /\.dtc-fleet-host \.lc-pulse-events,\s*\.dtc-fleet-host \.lc-pulse-events-skel,\s*\.dtc-fleet-host \.lc-pulse-files-slot,\s*\.dtc-fleet-host \.lc-pulse-files-skel\s*\{\s*display:\s*none\s*!important;/)
})

test('主代理始终带金色王冠标识：席位按钮、编队头像与用量账本一致', () => {
  const start = client.indexOf('function SeatEditor(')
  const end = client.indexOf('function TaskCard(', start)
  assert.ok(start > 0 && end > start)
  const seatEditor = client.slice(start, end)
  assert.match(seatEditor, /n === 1 \? h\(Glyph, \{ name: 'crown', size: 12/)
  assert.match(seatEditor, /第 1 席属于主代理（王冠标识）/)

  const fleetCss = client.slice(
    client.indexOf('/* Main agent identity:'),
    client.indexOf('const ICONS ='),
  )
  assert.match(fleetCss, /\.dtc-fleet-host \.lc-comms-avatar-self\s*\{[^}]*overflow:\s*visible/)
  assert.match(fleetCss, /\.dtc-fleet-host \.lc-comms-avatar-self::after\s*\{[^}]*content:\s*["']👑["']/)
  assert.match(fleetCss, /\.dtc-fleet-host \.lc-agent-self-badge::before\s*\{[^}]*content:\s*["']👑["']/)
  assert.match(fleetCss, /\.dtc-fleet-host \.lc-inc-ledger > \.lc-inc-row:first-child \.lc-inc-row-name::before\s*\{[^}]*content:\s*["']👑["']/)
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
