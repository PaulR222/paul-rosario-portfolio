// Distances are metres along the two carriageways. Work in the moving
// traffic's frame, so a passing gap stays open for the entire manoeuvre.
export const circuit = 990
export const models = ['supra', 'civic', 'wrx']
const half = circuit / 2
const inner = 2.15, outer = 5.8
const pairCount = 3, pairGap = circuit / pairCount
const firstPair = [2, 136]
const clearTurn = 8.6, clearPass = 41
const wrap = (s, length) => s - length * Math.floor(s / length)
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t)

// The cars in each group occupy one lane. The quicker pair can pass
// through the other, changing lanes in the space between groups.
const routes = [
  [94, 169, 218, 278, 369, 412],
  [116, 184, 262, 313, 370, 425],
  [87, 147, 235, 310, 361, 412],
  [104, 182, 252, 299, 354, 401],
]
function passingLane(route, s) {
  let lane = inner
  for (const turn of route) {
    if (s <= turn - 11) break
    const next = lane === inner ? outer : inner
    if (s < turn + 11) return lane + (next - lane) * ease((s - turn + 11) / 22)
    lane = next
  }
  return lane
}

// At the open stretch between packs the challenger pulls alongside and
// takes the lead. The order reverses again half a circuit later.
function racePosition(car, progress, out) {
  const section = Math.floor((progress + half / 2) / half)
  const delta = progress - section * half
  const order = (section % 2 === 0) === car.challenger ? 1 : -1
  const s = progress + order * (ease((delta + 18) / 36) - .5) * 11.5
  const route = routes[car.side * 2 + wrap(Math.floor(s / half), 2)]
  out.s = s
  out.lane = passingLane(route, wrap(s, half))
  if (car.challenger) out.lane += (outer - inner) * ease((33 - Math.abs(delta)) / 22)
}

const finishes = [
  [148, 159, 171], [49, 64, 83], [193, 198, 196], [35, 42, 55],
  [82, 93, 108], [106, 36, 41], [30, 58, 109], [41, 73, 69],
]
const racePaint = [[244, 102, 24], [246, 201, 47], [27, 98, 232]]

export function traffic() {
  let seed = 85
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const cars = []
  for (let side = 0; side < 2; side++) {
    for (let lap = 0; lap < 2; lap++) {
      const route = routes[side * 2 + lap]
      for (let i = 0; i <= route.length; i++) {
        const start = i === 0 ? clearPass : route[i-1] + clearTurn
        const end = i === route.length ? half - clearPass : route[i] - clearTurn
        const count = Math.floor((end - start) / (7.5 + random() * 1.9)) + 1
        const slack = end - start - (count - 1) * 7.45
        for (let j = 0; j < count; j++) {
          const s = start + 7.45 * j + slack * (j + random()) / count
          cars.push({
            side, model: models[Math.floor(random() * models.length)],
            paint: finishes[Math.floor(random() * finishes.length)],
            start: s + lap * half, home: i % 2 ? inner : outer,
            cruise: random() < .42 ? 54 + random()*59 : 0,
          })
        }
      }
    }
    for (let pair = 0; pair < pairCount; pair++) {
      for (const challenger of [false, true]) {
        const type = (pair + side + Number(challenger)) % models.length
        cars.push({
          side, model: models[type], paint: racePaint[type], challenger,
          start: firstPair[side] + pair * pairGap,
        })
      }
    }
  }
  const ahead = {}, behind = {}
  function advance(time) {
    for (const car of cars) {
      const direction = car.side ? -1 : 1
      const speed = car.side ? 7.4 : 6.2
      const flow = speed * time + (car.side ? 120 : 480)
      const passingSpeed = car.side ? 16.4 : 18
      if (car.challenger !== undefined) {
        const progress = car.start + passingSpeed * time + 3 * Math.sin(.56 * time + car.start)
        racePosition(car, progress, car)
        racePosition(car, progress + .5, ahead)
        racePosition(car, progress - .5, behind)
        car.turn = Math.atan2(ahead.lane - behind.lane, ahead.s - behind.s + speed/passingSpeed)
      } else {
        car.s = car.start + .67 * Math.sin(.81 * time + car.start)
        car.lane = car.home
        car.turn = 0
        // Some drivers use the passing lane between races, returning to
        // their reserved space well before the quicker cars catch up.
        if (car.cruise) {
          const distance = car.start - firstPair[car.side] - passingSpeed*time
          const d = wrap(distance + pairGap/2, pairGap) - pairGap/2
          const t = (Math.abs(d)-clearPass) / car.cruise
          const shift = car.home === inner ? outer-inner : inner-outer
          car.lane += shift * ease(t)
          if (t>0 && t<1) {
            const lateral = -Math.sign(d) * shift * 6*t*(1-t) * passingSpeed / car.cruise
            car.turn = Math.atan2(lateral,speed)
          }
        }
      }
      car.distance = wrap(direction * (flow + car.s), circuit)
    }
    return cars
  }
  return advance
}
