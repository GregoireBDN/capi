const STIFFNESS = 120
const DAMPING = 17
/** Steps of a frame, so that a slow frame does not shake it. */
const STEPS = 4

/**
 * A value that goes to its goal on a spring, from where it is and at its
 * speed: taken or sent elsewhere half way, it never jumps. `speed` is per
 * second.
 */
export class Spring {
  at: number
  speed = 0
  private frame = 0

  constructor(
    at: number,
    private readonly draw: (at: number) => void,
  ) {
    this.at = at
  }

  /** Under the finger. */
  hold(at: number, speed = 0) {
    cancelAnimationFrame(this.frame)
    this.speed = speed
    this.at = at
    this.draw(at)
  }

  to(goal: number) {
    cancelAnimationFrame(this.frame)
    let last = performance.now()
    const step = (now: number) => {
      const seconds = Math.min(0.032, Math.max(0, now - last) / 1000) / STEPS
      last = now
      for (let i = 0; i < STEPS; i++) {
        const pull = STIFFNESS * (goal - this.at) - DAMPING * this.speed
        this.speed += pull * seconds
        this.at += this.speed * seconds
      }
      const there =
        Math.abs(goal - this.at) < 0.0005 && Math.abs(this.speed) < 0.002
      if (there) return this.hold(goal)
      this.draw(this.at)
      this.frame = requestAnimationFrame(step)
    }
    this.frame = requestAnimationFrame(step)
  }

  stop() {
    cancelAnimationFrame(this.frame)
  }
}
