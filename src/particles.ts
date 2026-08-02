// Système de particules pour les effets visuels — Crokinole
// Créé par Hylst - Geoffroy

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  type: 'spark' | 'dust' | 'ring' | 'star';
  rotation?: number;
  vr?: number;
}

export class ParticleSystem {
  particles: Particle[] = [];

  // Étincelles lors d'une collision
  burst(x: number, y: number, intensity: number, color = '#ffd28a') {
    const count = Math.min(18, 5 + Math.floor(intensity * 8));
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (1 + Math.random() * 3) * (0.6 + intensity * 0.5);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 0.4 + Math.random() * 0.4,
        size: 1.5 + Math.random() * 2.5,
        color,
        type: Math.random() < 0.4 ? 'dust' : 'spark',
      });
    }
  }

  // Poussière au lancer
  dust(x: number, y: number, dirX: number, dirY: number) {
    for (let i = 0; i < 8; i++) {
      const spread = (Math.random() - 0.5) * 1.2;
      this.particles.push({
        x, y,
        vx: -dirX * (0.5 + Math.random()) + spread,
        vy: -dirY * (0.5 + Math.random()) + spread,
        life: 1,
        maxLife: 0.5 + Math.random() * 0.5,
        size: 2 + Math.random() * 3,
        color: 'rgba(200, 170, 120, 0.6)',
        type: 'dust',
      });
    }
  }

  // Onde de choc circulaire
  shockwave(x: number, y: number, color = 'rgba(255,255,255,0.6)') {
    this.particles.push({
      x, y, vx: 0, vy: 0,
      life: 1, maxLife: 0.5,
      size: 4, color, type: 'ring',
    });
  }

  // Explosion d'étoiles pour le 20 (centre)
  celebrate(x: number, y: number, color: string) {
    for (let i = 0; i < 24; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 4;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 0.8 + Math.random() * 0.6,
        size: 3 + Math.random() * 4,
        color,
        type: 'star',
        rotation: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.4,
      });
    }
  }

  update(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.type !== 'ring') {
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.vy += 0.04; // légère gravité
      }
      if (p.rotation !== undefined && p.vr !== undefined) {
        p.rotation += p.vr;
      }
      p.life -= dt / p.maxLife;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    this.particles.forEach((p) => {
      const alpha = Math.max(0, p.life);
      ctx.save();
      ctx.globalAlpha = alpha;

      if (p.type === 'ring') {
        const r = (1 - p.life) * 40 + 4;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5 * p.life;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.type === 'star') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation || 0);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
        this.drawStar(ctx, 0, 0, 5, p.size, p.size * 0.45);
        ctx.fill();
      } else if (p.type === 'spark') {
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // dust
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  private drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, spikes: number, outer: number, inner: number) {
    let rot = -Math.PI / 2;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outer);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outer, cy + Math.sin(rot) * outer);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * inner, cy + Math.sin(rot) * inner);
      rot += step;
    }
    ctx.closePath();
  }

  clear() {
    this.particles = [];
  }
}
