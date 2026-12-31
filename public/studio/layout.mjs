// Blender uses 10 cm per unit. Only the room shell stretches, about its floor.
export const floorY = -10.8
const originalCeilingY = 17.8
export const ceilingY = originalCeilingY + 5
export const seatedDrop = 3.4

// Offsets from the Blender export, in desk coordinates. Keep the typing
// area clear and move the pen and notebook together as a single stack.
export const coasterHeight = .09
const writing = [1.08,0,-.49]
export const deskOffsets = {
  keyboard: [.28,0,-.23],
  mouse: [.47,0,-.29],
  notebook: writing,
  pen: writing,
  coffee: [.26,coasterHeight,-1.4],
  bull: [-4.01,0,-.8],
  golf: [-6.91,0,-.57],
  jarvis: [-6.68,-.353,1.58],
}

export function expandRoom(shell) {
  shell.scale.y = (ceilingY - floorY) / (originalCeilingY - floorY)
  shell.position.y = floorY * (1 - shell.scale.y)
}

// The Blender feet mesh includes the lead and its guides. Above the fixed
// lower sleeve only the wiring extends up to the power strip. Let that end
// travel with the tray and take up the slack inside the telescoping column.
export function bindPowerLead(positions) {
  const sleeve = -6.85, topGuide = -2.25
  const moving = []
  for (let i = 1; i < positions.length; i += 3) {
    const y = positions[i]
    if (y <= sleeve) continue
    // Move each rigid clip as a unit, preserving its shape at every height.
    const guide = [-3.6, -5.2].find(center => Math.abs(center - y) < .15)
    const travel = Math.min(1, ((guide ?? y) - sleeve) / (topGuide - sleeve))
    moving.push({i, y, travel})
  }
  return drop => {
    for (const {i, y, travel} of moving) positions[i] = y - drop * travel
  }
}

export function limitZoom(zoom, portrait) {
  return portrait ? Math.min(3.3, Math.max(.76, zoom)) : Math.min(2.15, Math.max(.48, zoom))
}

// Keep the full orbit radius when backing up. Once the camera approaches
// the ceiling, let it travel along it with space for the near clipping plane.
export function orbit(eye, target, portrait, zoom, yaw, pitch, drop) {
  if (portrait) {
    target.set(-.2, -1, 0)
    eye.set(19.5, 6.3, 37)
  } else {
    target.set(-.5, 2.25, .8)
    eye.set(3.2, 6.1, 19.2)
  }
  eye.sub(target)
  const distance = eye.length()
  const radius = distance / zoom
  const azimuth = Math.max(-.76, Math.min(.8, Math.atan2(eye.x, eye.z) + yaw))
  const base = Math.asin(eye.y / distance)
  target.y -= drop * .72
  const maxAngle = Math.asin(Math.min(1, (ceilingY - 1 - target.y) / radius))
  const angle = Math.max(.08, Math.min(base + pitch, maxAngle, 1.1))
  const horizontal = Math.cos(angle) * radius
  eye.set(Math.sin(azimuth) * horizontal, Math.sin(angle) * radius, Math.cos(azimuth) * horizontal).add(target)
  // Discard any excess drag so reversing direction responds immediately.
  return angle - base
}
