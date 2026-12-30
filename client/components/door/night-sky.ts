/**
 * The night sky on the password screen. Each letter lights a star, and two lines
 * climb from the same star towards each other. They only meet when the password
 * is right; the heart then fills, beats, and opens onto the site behind it.
 */

interface Point {
  x: number;
  y: number;
}

interface HeartStar extends Point {
  /** The star its line starts from. */
  from: number | null;
  glow: number;
  lit: boolean;
}

interface SkyStar extends Point {
  size: number;
  depth: number;
  phase: number;
  speed: number;
  color: number;
}

interface Spark {
  start: Point;
  bend: Point;
  end: Point;
  delay: number;
  duration: number;
  size: number;
  phase: number;
  color: number;
}

interface FallingStar extends Point {
  vx: number;
  vy: number;
  age: number;
  life: number;
}

type Phase = "typing" | "filling" | "beating" | "opening";

const COLORS = ["#fff3ea", "#ff9aa6", "#ffd8ae"];
const ROSE = "240, 118, 134";

const LIGHT_EVERY_S = 0.05;
const FILL_S = 1.8;
/** She sees it beat at least once before it opens. */
const FIRST_BEAT_S = 0.75;
const BEAT_EVERY_S = 1.2;
const OPEN_S = 1.9;
/** From the middle of the heart to its nearest edge, the dip at the top. */
const NEAREST_EDGE = 0.22;

/** The classic heart curve, one unit wide around 0,0. The dip is at 0, the tip at PI. */
function heartAt(t: number): Point {
  const x = 16 * Math.sin(t) ** 3;
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return { x: x / 33, y: (-y - 2.55) / 33 };
}

const OUTLINE = Array.from({ length: 121 }, (_, i) => heartAt((i / 120) * Math.PI * 2));

/** The point this far up the right-hand side, from the tip (0) to the dip (1). */
function upTheSide(fraction: number): Point {
  const side = OUTLINE.slice(0, 61).reverse();
  const steps = side.slice(1).map((point, i) => Math.hypot(point.x - side[i].x, point.y - side[i].y));
  let left = fraction * steps.reduce((sum, step) => sum + step, 0);
  const index = steps.findIndex((step) => (left -= step) <= 0);
  return side[index < 0 ? side.length - 1 : index + 1];
}

/** Unevenly spaced and a little off the curve, the way real constellations are. */
const RIGHT_SIDE = [0.17, 0.31, 0.45, 0.58, 0.7, 0.82, 0.92];
const LEFT_SIDE = [0.14, 0.3, 0.42, 0.56, 0.69, 0.79, 0.93];
const OFF_CURVE = [1.02, 0.97, 1.03, 0.98, 1.02, 0.97, 1.0];

export function createHeartStars(): HeartStar[] {
  const star = (point: Point, from: number | null): HeartStar => ({ ...point, from, glow: 0, lit: false });
  const stars = [star(heartAt(Math.PI), null)];
  RIGHT_SIDE.forEach((_, i) => {
    const right = upTheSide(RIGHT_SIDE[i]);
    const left = upTheSide(LEFT_SIDE[i]);
    const off = OFF_CURVE[i];
    stars.push(star({ x: right.x * off, y: right.y * off }, i ? stars.length - 2 : 0));
    stars.push(star({ x: -left.x * off, y: left.y * off }, i ? stars.length - 2 : 0));
  });
  // Where the two lines meet. No amount of typing lights this one.
  stars.push(star(heartAt(0), stars.length - 1));
  return stars;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];
const between = (from: number, to: number) => from + Math.random() * (to - from);

/** A soft round light, drawn once and stamped many times. */
function createGlow(color: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  const light = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  light.addColorStop(0, "#ffffff");
  light.addColorStop(0.12, color);
  light.addColorStop(0.35, `${color}40`);
  light.addColorStop(1, `${color}00`);
  context.fillStyle = light;
  context.fillRect(0, 0, 64, 64);
  return canvas;
}

export class NightSky {
  private readonly context: CanvasRenderingContext2D;
  private readonly glows = COLORS.map(createGlow);
  private readonly heartStars = createHeartStars();
  private backdrop = document.createElement("canvas");
  private stars: SkyStar[] = [];
  private sparks: Spark[] = [];
  private falling: FallingStar[] = [];
  private shooting: { from: Point; angle: number; age: number } | null = null;
  private nextShootingAt = 3;

  private width = 0;
  private height = 0;
  private heart = { x: 0, y: 0, size: 0 };
  private pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };

  private phase: Phase = "typing";
  private phaseTime = 0;
  private time = 0;
  private typed = 0;
  /** The next press of a full row still answers, with a small pulse. */
  private pulse = 0;
  private onPhaseDone: (() => void) | null = null;

  private frame = 0;
  private lastFrameMs = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    /** Follows the heartbeat, for whatever is written inside the heart. */
    private readonly onBeat: (scale: number) => void,
    private readonly calm: boolean,
  ) {
    this.context = canvas.getContext("2d")!;
    window.addEventListener("pointermove", this.followPointer);
    this.frame = requestAnimationFrame(this.tick);
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    window.removeEventListener("pointermove", this.followPointer);
  }

  /** Fits the sky to the screen, with the heart where the page has made room for it. */
  resize(width: number, height: number, heart: { x: number; y: number; size: number }): void {
    if (width !== this.width || height !== this.height) {
      // Sharp, but never more pixels than a phone or a big monitor can redraw smoothly.
      const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3_600_000 / (width * height)));
      this.canvas.width = Math.round(width * scale);
      this.canvas.height = Math.round(height * scale);
      this.width = width;
      this.height = height;
      this.stars = Array.from({ length: Math.min(320, Math.round((width * height) / 3600)) }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        size: 0.6 + Math.random() ** 4 * 2.2,
        depth: between(0.2, 1),
        phase: between(0, Math.PI * 2),
        speed: between(0.4, 1.6),
        color: Math.random() < 0.72 ? 0 : pick([1, 1, 2]),
      }));
    }
    this.heart = heart;
    this.paintBackdrop();
    this.draw();
  }

  setTyped(count: number): void {
    if (this.phase !== "typing") return;
    const most = this.heartStars.length - 1;
    if (count > this.typed && count > most) this.pulse = 1;
    this.typed = count;
    this.heartStars.forEach((star, i) => {
      star.lit = i < Math.min(count, most);
    });
  }

  /** Not the password: what she drew falls out of the sky. */
  refuse(): void {
    for (const star of this.heartStars) {
      if (star.glow > 0.2 && !this.calm) {
        const place = this.place(star);
        this.falling.push({ ...place, vx: between(-40, 40), vy: between(-90, -10), age: 0, life: between(0.9, 1.5) });
      }
      star.lit = false;
    }
    this.typed = 0;
  }

  /** The two lines meet and the heart fills. Then it beats until it is opened. */
  fill(): Promise<void> {
    if (!this.calm) this.sparks = this.createSparks();
    return this.enter("filling");
  }

  open(): Promise<void> {
    return this.enter("opening");
  }

  private enter(phase: Phase): Promise<void> {
    this.phase = phase;
    this.phaseTime = 0;
    return new Promise((resolve) => {
      this.onPhaseDone = resolve;
    });
  }

  private finishPhase(): void {
    const done = this.onPhaseDone;
    this.onPhaseDone = null;
    done?.();
  }

  private readonly followPointer = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    this.pointer.targetX = event.clientX / this.width - 0.5;
    this.pointer.targetY = event.clientY / this.height - 0.5;
  };

  private readonly tick = (nowMs: number) => {
    const seconds = Math.min(0.1, (nowMs - (this.lastFrameMs || nowMs)) / 1000);
    this.lastFrameMs = nowMs;
    if (this.width) {
      this.advance(seconds);
      this.draw();
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  private advance(seconds: number): void {
    this.phaseTime += seconds;
    if (!this.calm) this.time += seconds;
    this.pulse = Math.max(0, this.pulse - seconds * 4);
    this.pointer.x += (this.pointer.targetX - this.pointer.x) * Math.min(1, seconds * 3);
    this.pointer.y += (this.pointer.targetY - this.pointer.y) * Math.min(1, seconds * 3);

    if (this.phase === "filling") {
      const reached = Math.min(this.typed, this.heartStars.length - 1) + this.phaseTime / LIGHT_EVERY_S;
      this.heartStars.forEach((star, i) => {
        if (i < reached || this.calm) star.lit = true;
      });
      if (this.phaseTime >= (this.calm ? 0.6 : FILL_S)) {
        this.phase = "beating";
        this.phaseTime = 0;
      }
    } else if (this.phase === "beating" && (this.calm || this.phaseTime >= FIRST_BEAT_S)) {
      this.finishPhase();
    } else if (this.phase === "opening" && this.phaseTime >= OPEN_S) {
      this.finishPhase();
    }

    for (const star of this.heartStars) {
      const target = star.lit ? 1 : 0;
      star.glow = this.calm ? target : star.glow + (target - star.glow) * Math.min(1, seconds * 10);
    }

    for (const star of this.falling) {
      star.age += seconds;
      star.vy += 620 * seconds;
      star.x += star.vx * seconds;
      star.y += star.vy * seconds;
    }
    this.falling = this.falling.filter((star) => star.age < star.life);

    if (this.shooting) {
      this.shooting.age += seconds;
      if (this.shooting.age > 1.1) this.shooting = null;
    } else if (!this.calm && this.phase === "typing" && this.time > this.nextShootingAt) {
      this.nextShootingAt = this.time + between(6, 12);
      this.shooting = {
        from: { x: between(0.05, 0.7) * this.width, y: between(0.02, 0.3) * this.height },
        angle: between(0.3, 0.6),
        age: 0,
      };
    }
  }

  private createSparks(): Spark[] {
    return Array.from({ length: 420 }, (_, i) => {
      // Two in three gather along the edge, the rest fill the inside.
      const inwards = i % 3 ? between(0.93, 1.03) : Math.sqrt(Math.random()) * 0.92;
      const edge = heartAt(Math.random() * Math.PI * 2);
      const start = { x: Math.random() * this.width, y: Math.random() * this.height };
      return {
        start,
        bend: { x: start.x + between(-160, 160), y: start.y + between(-200, 80) },
        end: { x: edge.x * inwards, y: edge.y * inwards },
        delay: 0.35 + Math.random() * 0.45,
        duration: between(0.75, 1.1),
        size: i % 3 ? between(1.6, 4.4) : between(1.2, 3),
        phase: between(0, Math.PI * 2),
        color: pick([0, 1, 1, 1, 2]),
      };
    });
  }

  /** Two quick beats and a rest, like a real heart. */
  private beat(): number {
    if (this.calm || this.phase === "typing" || this.phase === "filling") return 1;
    const t = this.phase === "beating" ? this.phaseTime % BEAT_EVERY_S : BEAT_EVERY_S;
    const bump = (at: number, width: number) => Math.exp(-(((t - at) / width) ** 2));
    return 1 + 0.085 * bump(0.14, 0.075) + 0.05 * bump(0.4, 0.09);
  }

  /** How far the heart has opened: 1 until it starts, then until it is past every corner. */
  private openScale(): number {
    if (this.phase !== "opening") return 1;
    const { x, y, size } = this.heart;
    const farthest = Math.hypot(Math.max(x, this.width - x), Math.max(y, this.height - y));
    const last = (farthest * 1.08) / (size * NEAREST_EDGE);
    // Grows by the same share each moment, which looks like flying towards it.
    return last ** (clamp((this.phaseTime - 0.45) / (OPEN_S - 0.45)) ** 1.7);
  }

  private place(point: Point, scale = 1): Point {
    return { x: this.heart.x + point.x * this.heart.size * scale, y: this.heart.y + point.y * this.heart.size * scale };
  }

  private paintBackdrop(): void {
    const { width, height, heart } = this;
    this.backdrop.width = this.canvas.width;
    this.backdrop.height = this.canvas.height;
    const context = this.backdrop.getContext("2d")!;
    context.scale(this.canvas.width / width, this.canvas.height / height);

    const night = context.createLinearGradient(0, 0, 0, height);
    night.addColorStop(0, "#0b0709");
    night.addColorStop(0.55, "#120a0d");
    night.addColorStop(1, "#160b0f");
    context.fillStyle = night;
    context.fillRect(0, 0, width, height);

    const light = (x: number, y: number, radius: number, color: string) => {
      const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(${color})`);
      gradient.addColorStop(1, `rgba(${color.replace(/[\d.]+$/, "0")})`);
      context.fillStyle = gradient;
      context.fillRect(0, 0, width, height);
    };
    const reach = Math.max(width, height);
    light(heart.x, heart.y, heart.size * 1.5, "168, 62, 80, 0.27");
    light(width * 0.12, height * 0.2, reach * 0.42, "92, 42, 78, 0.18");
    light(width * 0.92, height * 0.82, reach * 0.45, "128, 48, 56, 0.13");
  }

  private stamp(point: Point, size: number, alpha: number, color = 0): void {
    if (alpha <= 0.01) return;
    this.context.globalAlpha = Math.min(1, alpha);
    this.context.drawImage(this.glows[color], point.x - size, point.y - size, size * 2, size * 2);
  }

  private traceHeart(scale: number): void {
    this.context.beginPath();
    for (const point of OUTLINE) {
      const { x, y } = this.place(point, scale);
      this.context.lineTo(x, y);
    }
    this.context.closePath();
  }

  private strokeGlow(strength: number): void {
    const { context } = this;
    for (const [width, alpha] of [[22, 0.07], [10, 0.16], [2, 0.95]]) {
      context.lineWidth = width;
      context.strokeStyle = `rgba(${width === 2 ? "255, 206, 210" : ROSE}, ${alpha * strength})`;
      context.stroke();
    }
  }

  private draw(): void {
    const { context, width, height } = this;
    context.setTransform(this.canvas.width / width, 0, 0, this.canvas.height / height, 0, 0);
    context.globalCompositeOperation = "source-over";
    context.globalAlpha = 1;
    context.drawImage(this.backdrop, 0, 0, width, height);
    context.lineCap = context.lineJoin = "round";
    context.globalCompositeOperation = "lighter";

    const opened = this.openScale();
    const beat = this.beat();
    this.onBeat(beat);

    this.drawStars(opened);
    this.drawShootingStar();
    if (this.phase !== "opening") this.drawConstellation(beat);
    if (this.phase !== "typing") this.drawFullHeart(beat, opened);
    for (const star of this.falling) this.stamp(star, 9, 1 - star.age / star.life, 1);

    if (this.phase === "opening") {
      // Cut the heart out of the night: the site is already waiting behind it.
      this.traceHeart(opened);
      context.globalAlpha = clamp(this.phaseTime / 0.45);
      context.globalCompositeOperation = "destination-out";
      context.fillStyle = "#000";
      context.fill();
      context.globalAlpha = 1;
      context.globalCompositeOperation = "source-over";
      this.strokeGlow(1);
    }
  }

  private drawStars(opened: number): void {
    // The sky rushes past while the heart opens.
    const rush = 1 + Math.log(opened) * 0.35;
    for (const star of this.stars) {
      const x = star.x - this.pointer.x * 26 * star.depth;
      const y = star.y - this.pointer.y * 26 * star.depth;
      const near = 1 + (rush - 1) * star.depth;
      const twinkle = 0.62 + 0.38 * Math.sin(star.phase + this.time * star.speed);
      this.stamp(
        { x: this.heart.x + (x - this.heart.x) * near, y: this.heart.y + (y - this.heart.y) * near },
        star.size * 2.6,
        twinkle * (0.35 + star.depth * 0.6),
        star.color,
      );
    }
  }

  private drawShootingStar(): void {
    if (!this.shooting) return;
    const { from, angle, age } = this.shooting;
    const travelled = easeInOut(clamp(age / 1.1)) * Math.min(520, this.width * 0.8);
    const alpha = Math.sin(clamp(age / 1.1) * Math.PI);
    const head = { x: from.x + Math.cos(angle) * travelled, y: from.y + Math.sin(angle) * travelled };
    const tail = { x: head.x - Math.cos(angle) * 130 * alpha, y: head.y - Math.sin(angle) * 130 * alpha };
    const trail = this.context.createLinearGradient(head.x, head.y, tail.x, tail.y);
    trail.addColorStop(0, `rgba(255, 236, 226, ${0.85 * alpha})`);
    trail.addColorStop(1, "rgba(255, 236, 226, 0)");
    this.context.globalAlpha = 1;
    this.context.strokeStyle = trail;
    this.context.lineWidth = 1.6;
    this.context.beginPath();
    this.context.moveTo(head.x, head.y);
    this.context.lineTo(tail.x, tail.y);
    this.context.stroke();
    this.stamp(head, 7, alpha);
  }

  private drawConstellation(beat: number): void {
    const { context, heartStars } = this;
    // Once the full heart is drawn its first, straight lines have done their job.
    const fading = this.phase === "typing" ? 1 : this.phase === "filling" ? 1 - clamp((this.phaseTime - 1.1) / 0.6) : 0;
    const line = (from: HeartStar, to: HeartStar, grown: number) => {
      if (grown <= 0.02 || fading <= 0) return;
      const a = this.place(from, beat);
      const b = this.place(to, beat);
      context.globalAlpha = fading;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(a.x + (b.x - a.x) * grown, a.y + (b.y - a.y) * grown);
      for (const [lineWidth, alpha] of [[7, 0.1], [1.4, 0.75]]) {
        context.lineWidth = lineWidth;
        context.strokeStyle = `rgba(${ROSE}, ${alpha * grown})`;
        context.stroke();
      }
    };
    for (const star of heartStars) if (star.from !== null) line(heartStars[star.from], star, star.glow);
    // The dip has a line arriving from each side.
    const top = heartStars[heartStars.length - 1];
    line(heartStars[heartStars.length - 3], top, top.glow);

    heartStars.forEach((star, i) => {
      const at = this.place(star, beat);
      const twinkle = 0.5 + 0.5 * Math.sin(i * 1.7 + this.time * 1.3);
      // Unlit, they are already there, waiting to be noticed.
      this.stamp(at, 6.5, (0.42 + 0.3 * twinkle) * (1 - star.glow), 1);
      this.stamp(at, 9 + 5 * star.glow + 4 * this.pulse, star.glow * (0.8 + 0.2 * twinkle) * Math.max(fading, 0.35), 0);
      this.stamp(at, 22 + 10 * this.pulse, star.glow * 0.45 * fading, 1);
    });
  }

  private drawFullHeart(beat: number, opened: number): void {
    const { context } = this;
    const filling = this.phase === "filling";
    const shape = filling && !this.calm ? clamp((this.phaseTime - 0.9) / 0.8) : 1;
    const leaving = this.phase === "opening" ? 1 - clamp(this.phaseTime / 0.9) : 1;

    if (shape > 0) {
      this.traceHeart(beat * opened);
      const { x, y } = this.heart;
      const inside = context.createRadialGradient(x, y, 0, x, y, this.heart.size * 0.6 * opened);
      inside.addColorStop(0, `rgba(${ROSE}, ${0.3 * shape * leaving})`);
      inside.addColorStop(1, `rgba(${ROSE}, ${0.1 * shape * leaving})`);
      context.globalAlpha = 1;
      context.fillStyle = inside;
      context.fill();
      this.strokeGlow(shape);
    }

    if (this.phase === "beating" && !this.calm) {
      // Each beat sends one ring out into the sky.
      const ring = clamp((this.phaseTime % BEAT_EVERY_S) / BEAT_EVERY_S - 0.1) / 0.9;
      this.traceHeart(1 + ring * 0.9);
      context.lineWidth = 2;
      context.strokeStyle = `rgba(${ROSE}, ${0.4 * (1 - ring) ** 2})`;
      context.stroke();
    }

    for (const spark of this.sparks) {
      const arrived = filling ? easeInOut(clamp((this.phaseTime - spark.delay) / spark.duration)) : 1;
      if (filling && this.phaseTime < spark.delay) continue;
      const end = this.place(spark.end, beat * (1 + (opened - 1) * 0.85));
      const back = 1 - arrived;
      const at = {
        x: back * back * spark.start.x + 2 * back * arrived * spark.bend.x + arrived * arrived * end.x,
        y: back * back * spark.start.y + 2 * back * arrived * spark.bend.y + arrived * arrived * end.y,
      };
      const sparkle = 0.55 + 0.45 * Math.sin(spark.phase + this.time * 5);
      this.stamp(at, spark.size * 1.9, (0.35 + 0.65 * arrived) * sparkle * leaving, spark.color);
    }
  }
}
