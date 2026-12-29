// This module has no 3D dependencies. Install the controls as soon as the
// HTML is parsed so a gesture on the opening image is never lost to loading.
const byId = id => document.getElementById(id)
const canvas = byId('scene'), tools = byId('desk-tools')
const picker = byId('picker'), browse = byId('browse')
const choices = () => [...picker.querySelectorAll('#choices button:not([hidden])')]
const notice = byId('notice'), preparing = byId('preparing'), label = byId('object-label')
const fingers = new Map()
let scene, noticeTimer, hoverFrame, origin, moved, lastEmptyTap = -Infinity

export function announce(message, duration = 1450) {
  clearTimeout(noticeTimer)
  byId('status').textContent = message
  notice.textContent = message
  notice.hidden = !message || !picker.hidden
  if (duration) noticeTimer = setTimeout(() => { notice.hidden = true }, duration)
}

function hideLabel() {
  cancelAnimationFrame(hoverFrame)
  hoverFrame = 0
  label.hidden = true
  scene?.prepare(null)
}
function panel(open, focus = true) {
  hideLabel()
  notice.hidden = true
  preparing.hidden = open || !pending || !Object.keys(pending).length
  picker.hidden = !open
  browse.setAttribute('aria-expanded', String(open))
  if (open) {
    picker.scrollTop = 0
    if (focus) choices()[0]?.focus({preventScroll:true})
  } else if (focus) browse.focus({preventScroll:true})
}

export function inspect(item) {
  hideLabel()
  notice.hidden = true
  byId('objects').hidden = !!item
  byId('inspection').hidden = !item
  byId('item-name').textContent = item?.btn.textContent || ''
  byId('status').textContent = item
    ? item.label + '. Drag to rotate. Tap outside or press Escape to return.'
    : 'Back at the desk'
  if (!item || !byId('inspection').contains(document.activeElement)) canvas.focus({preventScroll:true})
}

// Coalesce a long drag or pinch into a single camera change. A second tap
// replaces the first while loading so we never open several items in a row.
let pending = {}
function act(type, ...args) {
  hideLabel()
  if (scene) return scene[type](...args)
  if (type === 'reset' || type === 'back') {
    pending = {}
    preparing.hidden = true
    return
  }
  if (type === 'move') {
    pending.dx = (pending.dx || 0) + args[0]
    pending.dy = (pending.dy || 0) + args[1]
    delete pending.tap
  } else if (type === 'zoom') {
    pending.zoom = (pending.zoom || 1) * args[0]
    delete pending.tap
  } else if (type === 'weather' || type === 'height' || type === 'collection') {
    pending[type] = ((pending[type] || 0) + 1) % (type === 'height' ? 2 : 4)
  } else {
    pending.tap = [type, args]
  }
  preparing.hidden = false
}

export function connect(handlers) {
  scene = handlers
  if (Object.keys(pending).length) {
    preparing.hidden = true
    if (pending.zoom) scene.zoom(pending.zoom)
    if (pending.dx || pending.dy) scene.move(pending.dx, pending.dy)
    for (const key of ['height','weather','collection']) {
      for (let i=0; i<pending[key]; i++) scene[key]()
    }
    if (pending.tap) scene[pending.tap[0]](...pending.tap[1])
  }
  pending = null
}

browse.onclick = () => panel(picker.hidden)
byId('close-picker').onclick = () => panel(false)
picker.addEventListener('keydown', e => {
  const buttons = choices()
  const at = buttons.indexOf(e.target)
  if (at < 0) return
  const columns = getComputedStyle(e.target.parentElement).gridTemplateColumns.split(' ').length
  const to = { ArrowLeft: at-1, ArrowRight: at+1, ArrowUp: at-columns, ArrowDown: at+columns,
    Home: 0, End: buttons.length-1 }[e.key]
  if (to === undefined) return
  e.preventDefault()
  buttons[Math.max(0, Math.min(to, buttons.length-1))].focus()
})
picker.addEventListener('pointerover', e => {
  if (e.pointerType === 'mouse') scene?.prepare(e.target.dataset.item)
})
picker.addEventListener('pointerleave', () => scene?.prepare(null))
tools.addEventListener('click', e => {
  const btn = e.target.closest('button')
  if (!btn) return
  if (btn.dataset.item) {
    panel(false)
    act('open', btn.dataset.item)
  } else if (btn.dataset.action) {
    if (!picker.hidden) panel(false, false)
    act(btn.dataset.action)
  }
})
document.addEventListener('pointerdown', e => {
  if (!picker.hidden && !tools.contains(e.target)) {
    panel(false, false)
    if (e.target === canvas) e.stopPropagation()
  }
}, true)
document.addEventListener('focusin', e => {
  if (!picker.hidden && !tools.contains(e.target)) panel(false, false)
})

// Clicking the active Desk tab can return to the opening view instantly.
document.querySelector('nav a[aria-current="page"][href="/desk"]')?.addEventListener('click', e => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0 || canvas.hidden) return
  e.preventDefault()
  if (!picker.hidden) panel(false, false)
  if (!byId('inspection').hidden) act('back')
  act('reset')
})

function hover(e) {
  if (hoverFrame || !scene || !picker.hidden) return
  hoverFrame = requestAnimationFrame(() => {
    hoverFrame = 0
    if (fingers.size) return
    const name = scene.hover(e)
    canvas.style.cursor = name ? 'pointer' : 'grab'
    label.hidden = !name
    if (name) {
      label.textContent = name
      const x = e.clientX < innerWidth / 2 ? e.clientX + 14 : e.clientX - 14
      const y = e.clientY < innerHeight - 56 ? e.clientY + 18 : e.clientY - 44
      label.style.transform = 'translate('+x+'px,'+y+'px)' + (e.clientX < innerWidth / 2 ? '' : ' translateX(-100%)')
    }
  })
}
function span() {
  const [a,b] = fingers.values()
  return Math.hypot(a.x-b.x, a.y-b.y)
}
function cancel() {
  fingers.clear()
  moved = true
  hideLabel()
  canvas.style.cursor = 'grab'
}
canvas.onpointerdown = e => {
  if (e.button !== 0 || fingers.size >= 2) return
  hideLabel()
  canvas.setPointerCapture(e.pointerId)
  origin = {x:e.clientX, y:e.clientY}
  fingers.set(e.pointerId, origin)
  moved = fingers.size > 1
  canvas.style.cursor = 'grabbing'
}
canvas.onpointermove = e => {
  if (!fingers.has(e.pointerId)) {
    if (e.pointerType === 'mouse') hover(e)
    return
  }
  const old = fingers.get(e.pointerId), before = fingers.size === 2 ? span() : 0
  fingers.set(e.pointerId, {x:e.clientX, y:e.clientY})
  if (fingers.size === 2) {
    const after = span()
    if (before && after) act('zoom', after / before)
    return
  }
  const from = moved ? old : origin
  if (Math.hypot(origin.x-e.clientX, origin.y-e.clientY) > (e.pointerType === 'touch' ? 8 : 4)) moved = true
  if (moved) act('move', e.clientX-from.x, e.clientY-from.y)
}
canvas.onpointerup = e => {
  if (!fingers.delete(e.pointerId) || fingers.size) return
  canvas.style.cursor = 'grab'
  if (moved) return
  const empty = act('tap', {clientX:e.clientX, clientY:e.clientY, pointerType:e.pointerType})
  if (empty && e.timeStamp-lastEmptyTap < 320) act('reset')
  lastEmptyTap = empty ? e.timeStamp : -Infinity
}
canvas.onpointerleave = hideLabel
canvas.onpointercancel = cancel
canvas.onlostpointercapture = e => { if (fingers.has(e.pointerId)) cancel() }
canvas.onwheel = e => {
  e.preventDefault()
  if (!picker.hidden) panel(false, false)
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1
  act('zoom', Math.exp(-e.deltaY * unit * (e.ctrlKey ? .01 : .001)))
}
canvas.oncontextmenu = e => e.preventDefault()
window.addEventListener('blur', cancel)
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || canvas.hidden) return
  if (!picker.hidden) {
    if (e.key === 'Escape') { e.preventDefault(); panel(false) }
    return
  }
  if (e.key === 'Escape') { act('back'); return }
  if (e.target.closest?.('nav,input,textarea,select')) return
  if (e.key === 'Enter' && e.target === canvas && byId('inspection').hidden) {
    e.preventDefault()
    panel(true)
    return
  }
  const delta = {ArrowLeft:[34,0],ArrowRight:[-34,0],ArrowUp:[0,34],ArrowDown:[0,-34]}[e.key]
  if (delta) { e.preventDefault(); act('move', ...delta) }
  if (e.key === '+' || e.key === '=') act('zoom', 1.17)
  if (e.key === '-') act('zoom', .85)
  if (!e.repeat && byId('inspection').hidden) {
    const command = {h:'height',w:'weather',n:'collection'}[e.key.toLowerCase()]
    if (command) act(command)
  }
})
performance.mark('desk-input')
