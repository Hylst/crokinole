import React, { useRef, useEffect, useState, useCallback } from 'react';
import { audio } from './audio';
import { ParticleSystem } from './particles';

interface Disc {
  id: number;
  player: 1 | 2;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  spawnTime: number; // pour animation d'apparition
}

type GameMode = '2joueurs' | 'ia';

interface GameState {
  discs: Disc[];
  currentPlayer: 1 | 2;
  scores: { 1: number; 2: number };
  round: number;
  discsRemaining: { 1: number; 2: number };
  phase: 'menu' | 'ready' | 'flicking' | 'settling' | 'roundEnd' | 'gameEnd';
  readyDisc: Disc | null;
  lastScore: { 1: number; 2: number } | null;
  mode: GameMode;
}

const CANVAS_SIZE = 620;
const CENTER = CANVAS_SIZE / 2;
const BOARD_RADIUS = 275;
const DISC_RADIUS = 13;
const VALID_RADIUS = 168;

const RINGS = [
  { max: 38, points: 20 },
  { max: 76, points: 15 },
  { max: 115, points: 10 },
  { max: 155, points: 5 },
];

const MAX_DISCS_PER_ROUND = 8;
const TOTAL_ROUNDS = 5;
const FRICTION = 0.986;
const MIN_SPEED = 0.12;
const MAX_FLICK_POWER = 18;

const PLAYER_COLORS = { 1: '#e11d48', 2: '#2563eb' };
const PLAYER_GLOW = { 1: '#fb7185', 2: '#60a5fa' };
const PLAYER_NAMES = { 1: 'ROUGE', 2: 'BLEU' };

function getScore(dist: number): number {
  if (dist < RINGS[0].max) return RINGS[0].points;
  if (dist < RINGS[1].max) return RINGS[1].points;
  if (dist < RINGS[2].max) return RINGS[2].points;
  if (dist < RINGS[3].max) return RINGS[3].points;
  return 0;
}

function distance(x1: number, y1: number, x2: number, y2: number): number {
  return Math.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2);
}

// Base de depart de chaque joueur (cote oppose sur le cercle) et repositionnement limite
// a +-90deg autour de cette base : sans ca, glisser sur le bord permet de placer son
// palet n'importe ou sur tout le cercle, y compris carrement du cote adverse.
function basePlayerAngle(player: 1 | 2): number {
  return player === 1 ? Math.PI * 1.5 : Math.PI * 0.5;
}

function clampAngleToOwnHalf(angle: number, player: 1 | 2): number {
  const base = basePlayerAngle(player);
  const delta = Math.atan2(Math.sin(angle - base), Math.cos(angle - base));
  const clamped = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, delta));
  return base + clamped;
}

function createInitialState(mode: GameMode): GameState {
  return {
    discs: [],
    currentPlayer: 1,
    scores: { 1: 0, 2: 0 },
    round: 1,
    discsRemaining: { 1: MAX_DISCS_PER_ROUND, 2: MAX_DISCS_PER_ROUND },
    phase: 'menu',
    readyDisc: null,
    lastScore: null,
    mode,
  };
}

export default function Crokinole() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number | null>(null);
  const particlesRef = useRef(new ParticleSystem());
  const shakeRef = useRef({ intensity: 0, x: 0, y: 0 });
  const lastFrameRef = useRef(performance.now());
  const flashRef = useRef<{ text: string; color: string; life: number } | null>(null);

  const dragRef = useRef<{
    type: 'none' | 'flick' | 'place';
    startX: number;
    startY: number;
    discId?: number;
  }>({ type: 'none', startX: 0, startY: 0 });

  const [game, setGame] = useState<GameState>(createInitialState('2joueurs'));
  const [showInstructions, setShowInstructions] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [musicOn, setMusicOn] = useState(true);
  const [sfxOn, setSfxOn] = useState(true);

  const gameRef = useRef(game);
  gameRef.current = game;

  // ===== AUDIO =====
  useEffect(() => {
    audio.setSfxEnabled(sfxOn);
  }, [sfxOn]);

  useEffect(() => {
    audio.setMusicEnabled(musicOn);
  }, [musicOn]);

  const calculateDiscScore = (disc: Disc): number => {
    const dist = distance(disc.x, disc.y, CENTER, CENTER);
    if (dist > VALID_RADIUS) return 0;
    return getScore(dist);
  };

  const createReadyDisc = useCallback((player: 1 | 2): Disc => {
    const angle = player === 1 ? Math.PI * 1.5 : Math.PI * 0.5;
    const dist = 222;
    return {
      id: Date.now() + Math.random(),
      player,
      x: CENTER + Math.cos(angle) * dist,
      y: CENTER + Math.sin(angle) * dist,
      vx: 0, vy: 0,
      radius: DISC_RADIUS,
      spawnTime: performance.now(),
    };
  }, []);

  const initReadyDisc = useCallback((state: GameState): GameState => {
    if (state.discsRemaining[state.currentPlayer] <= 0) return state;
    return { ...state, readyDisc: createReadyDisc(state.currentPlayer), phase: 'ready' };
  }, [createReadyDisc]);

  const areAllSettled = (discs: Disc[]): boolean =>
    discs.every(d => Math.abs(d.vx) < MIN_SPEED && Math.abs(d.vy) < MIN_SPEED);

  // ===== PHYSIQUE =====
  const physicsStep = (discs: Disc[]) => {
    const newDiscs = discs.map(d => ({ ...d }));
    let maxCollision = 0;
    const collisionPoints: { x: number; y: number; force: number; color: string }[] = [];

    for (const d of newDiscs) {
      if (Math.abs(d.vx) < MIN_SPEED) d.vx = 0;
      if (Math.abs(d.vy) < MIN_SPEED) d.vy = 0;
      d.vx *= FRICTION;
      d.vy *= FRICTION;
      d.x += d.vx;
      d.y += d.vy;
    }

    for (let i = 0; i < newDiscs.length; i++) {
      for (let j = i + 1; j < newDiscs.length; j++) {
        const a = newDiscs[i], b = newDiscs[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const distSq = dx * dx + dy * dy;
        const minDist = a.radius + b.radius;
        if (distSq < minDist * minDist && distSq > 0.001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist, ny = dy / dist;
          const overlap = minDist - dist;
          a.x -= nx * overlap * 0.5; b.x += nx * overlap * 0.5;
          a.y -= ny * overlap * 0.5; b.y += ny * overlap * 0.5;
          const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal > 0) continue;
          const restitution = 0.88;
          const impulse = -(1 + restitution) * velAlongNormal / 2;
          a.vx -= impulse * nx; a.vy -= impulse * ny;
          b.vx += impulse * nx; b.vy += impulse * ny;
          a.vx *= 0.985; a.vy *= 0.985; b.vx *= 0.985; b.vy *= 0.985;
          const force = Math.abs(velAlongNormal);
          maxCollision = Math.max(maxCollision, force);
          collisionPoints.push({
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            force,
            color: PLAYER_GLOW[a.player],
          });
        }
      }
    }

    for (const d of newDiscs) {
      const dx = d.x - CENTER, dy = d.y - CENTER;
      const dc = Math.sqrt(dx * dx + dy * dy);
      const maxD = BOARD_RADIUS - d.radius - 1.5;
      if (dc > maxD) {
        const nx = dx / dc, ny = dy / dc;
        d.x = CENTER + nx * maxD; d.y = CENTER + ny * maxD;
        const dot = d.vx * nx + d.vy * ny;
        const force = Math.abs(dot);
        d.vx = (d.vx - 2 * dot * nx) * 0.86;
        d.vy = (d.vy - 2 * dot * ny) * 0.86;
        if (force > 1.5) {
          collisionPoints.push({ x: d.x, y: d.y, force: force * 0.6, color: 'rgba(220,190,140,0.9)' });
          maxCollision = Math.max(maxCollision, force * 0.5);
        }
      }
    }

    return { discs: newDiscs, maxCollision, collisionPoints };
  };

  const processEndOfShot = useCallback((currentDiscs: Disc[], currentState: GameState) => {
    const validDiscs = currentDiscs.filter(d => distance(d.x, d.y, CENTER, CENTER) <= VALID_RADIUS + 2);

    let roundScore1 = 0, roundScore2 = 0;
    let scoredTwenty = false;
    validDiscs.forEach(d => {
      const pts = calculateDiscScore(d);
      if (pts === 20) scoredTwenty = true;
      if (d.player === 1) roundScore1 += pts; else roundScore2 += pts;
    });

    const newScores = {
      1: currentState.scores[1] + roundScore1,
      2: currentState.scores[2] + roundScore2,
    };

    const justPlayed = currentState.currentPlayer;
    const playerScored = justPlayed === 1 ? roundScore1 : roundScore2;

    if (scoredTwenty) {
      audio.play('twenty');
      particlesRef.current.celebrate(CENTER, CENTER, PLAYER_GLOW[justPlayed]);
      flashRef.current = { text: '20 ! AU CENTRE !', color: PLAYER_GLOW[justPlayed], life: 1 };
    } else if (playerScored > 0) {
      audio.play('score');
    } else {
      audio.play('settle');
    }

    const nextPlayer = justPlayed === 1 ? 2 : 1;
    const nextRemaining = { ...currentState.discsRemaining };
    nextRemaining[justPlayed] = Math.max(0, nextRemaining[justPlayed] - 1);
    const roundOver = nextRemaining[1] <= 0 && nextRemaining[2] <= 0;

    let newPhase: GameState['phase'] = 'ready';
    let newRound = currentState.round;
    let newReady: Disc | null = null;

    if (roundOver) {
      newRound = currentState.round + 1;
      if (newRound > TOTAL_ROUNDS) {
        newPhase = 'gameEnd';
        audio.play('win');
      } else {
        newPhase = 'roundEnd';
        nextRemaining[1] = MAX_DISCS_PER_ROUND;
        nextRemaining[2] = MAX_DISCS_PER_ROUND;
      }
    } else {
      if (nextRemaining[nextPlayer] > 0) {
        newReady = createReadyDisc(nextPlayer);
      } else {
        newPhase = 'roundEnd';
      }
    }

    return {
      ...currentState,
      discs: validDiscs,
      currentPlayer: roundOver ? 1 : nextPlayer,
      scores: newScores,
      round: newRound,
      discsRemaining: nextRemaining,
      phase: newPhase,
      readyDisc: newReady,
      lastScore: { 1: roundScore1, 2: roundScore2 },
    } as GameState;
  }, [createReadyDisc]);

  // ===== EXÉCUTION D'UN LANCER =====
  const executeFlick = useCallback((ready: Disc, dirX: number, dirY: number, power: number) => {
    const flicked: Disc = { ...ready, vx: dirX * power, vy: dirY * power };
    particlesRef.current.dust(ready.x, ready.y, dirX, dirY);
    audio.play('flick', Math.min(1.4, power / 10));
    setGame(prev => ({ ...prev, discs: [...prev.discs, flicked], readyDisc: null, phase: 'settling' }));
  }, []);

  // ===== IA =====
  const aiThinking = useRef(false);
  useEffect(() => {
    if (game.phase === 'ready' && game.mode === 'ia' && game.currentPlayer === 2 && game.readyDisc && !aiThinking.current) {
      aiThinking.current = true;
      const ready = game.readyDisc;
      const timer = setTimeout(() => {
        // Cible : viser le centre, ou un palet adverse bien placé
        const oppDiscs = gameRef.current.discs.filter(d => d.player === 1);
        let targetX = CENTER, targetY = CENTER;
        const scoringOpp = oppDiscs
          .map(d => ({ d, score: calculateDiscScore(d) }))
          .filter(o => o.score > 0)
          .sort((a, b) => b.score - a.score)[0];
        if (scoringOpp && Math.random() < 0.6) {
          targetX = scoringOpp.d.x; targetY = scoringOpp.d.y;
        }
        // Imprécision de l'IA
        targetX += (Math.random() - 0.5) * 55;
        targetY += (Math.random() - 0.5) * 55;
        const dx = targetX - ready.x, dy = targetY - ready.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const dist = distance(ready.x, ready.y, targetX, targetY);
        const power = Math.min(MAX_FLICK_POWER, Math.max(8, dist / 18 + 6 + Math.random() * 2));
        executeFlick(ready, dx / len, dy / len, power);
        aiThinking.current = false;
      }, 900);
      return () => { clearTimeout(timer); aiThinking.current = false; };
    }
  }, [game.phase, game.mode, game.currentPlayer, game.readyDisc, executeFlick]);

  // ===== BOUCLE DE JEU & RENDU =====
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) { animationRef.current = requestAnimationFrame(render); return; }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const now = performance.now();
    const dt = Math.min(0.05, (now - lastFrameRef.current) / 1000);
    lastFrameRef.current = now;

    const g = gameRef.current;
    const parts = particlesRef.current;

    let currentDiscs = [...g.discs];
    let didSettle = false;

    if (g.phase === 'settling' && g.discs.length > 0) {
      // Plusieurs sous-étapes pour stabilité
      let maxColl = 0;
      const allColl: { x: number; y: number; force: number; color: string }[] = [];
      for (let s = 0; s < 2; s++) {
        const result = physicsStep(currentDiscs);
        currentDiscs = result.discs;
        maxColl = Math.max(maxColl, result.maxCollision);
        allColl.push(...result.collisionPoints);
      }
      allColl.forEach(c => {
        if (c.force > 1.2) {
          parts.burst(c.x, c.y, Math.min(2, c.force / 4), c.color);
          if (c.force > 3) parts.shockwave(c.x, c.y);
        }
      });
      if (maxColl > 1.5) {
        audio.play(maxColl > 4 ? 'hit' : 'rimHit', Math.min(1.5, maxColl / 4));
        shakeRef.current.intensity = Math.min(8, maxColl * 0.8);
      }
      if (areAllSettled(currentDiscs)) {
        didSettle = true;
      }
    }

    parts.update(dt);

    // Screen shake
    const shake = shakeRef.current;
    shake.intensity *= 0.85;
    if (shake.intensity < 0.1) shake.intensity = 0;
    shake.x = (Math.random() - 0.5) * shake.intensity;
    shake.y = (Math.random() - 0.5) * shake.intensity;

    ctx.save();
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.translate(shake.x, shake.y);

    drawBoard(ctx, now);

    // Halo des zones de score pendant le jeu
    const allDiscs = [...currentDiscs, ...(g.readyDisc ? [g.readyDisc] : [])];

    // Aperçu de trajectoire pendant le drag
    if (g.phase === 'ready' && g.readyDisc && dragRef.current.type === 'flick') {
      drawTrajectory(ctx, g.readyDisc, dragRef.current);
    }

    allDiscs.forEach(disc => {
      const isReady = g.readyDisc && disc.id === g.readyDisc.id;
      drawDisc(ctx, disc, !!isReady, now);
    });

    // Anneau de surbrillance du palet prêt
    if (g.readyDisc && g.phase === 'ready') {
      const r = g.readyDisc;
      const pulse = 0.5 + Math.sin(now / 300) * 0.5;
      ctx.strokeStyle = `rgba(255,255,255,${0.4 + pulse * 0.5})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = now / 60;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius + 9 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    parts.draw(ctx);
    ctx.restore();

    // Flash texte (20 points etc.)
    if (flashRef.current) {
      const f = flashRef.current;
      f.life -= dt * 0.8;
      if (f.life <= 0) flashRef.current = null;
      else {
        ctx.save();
        const scale = 1 + (1 - f.life) * 0.3;
        ctx.globalAlpha = Math.min(1, f.life * 2);
        ctx.translate(CENTER, CENTER - 40);
        ctx.scale(scale, scale);
        ctx.font = 'bold 38px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = f.color;
        ctx.shadowColor = f.color;
        ctx.shadowBlur = 20;
        ctx.fillText(f.text, 0, 0);
        ctx.restore();
      }
    }

    // Mise à jour de l'état
    if (g.phase === 'settling') {
      setGame(prev => ({ ...prev, discs: currentDiscs }));
      if (didSettle) {
        const newState = processEndOfShot(currentDiscs, gameRef.current);
        setGame(newState);
      }
    }

    animationRef.current = requestAnimationFrame(render);
  }, [processEndOfShot]);

  useEffect(() => {
    animationRef.current = requestAnimationFrame(render);
    return () => { if (animationRef.current) cancelAnimationFrame(animationRef.current); };
  }, [render]);

  useEffect(() => {
    if (!game.readyDisc && game.phase === 'ready' && game.discsRemaining[game.currentPlayer] > 0) {
      setGame(prev => initReadyDisc(prev));
    }
  }, [game.phase, game.currentPlayer, game.readyDisc, game.discsRemaining, initReadyDisc]);

  // ===== FONCTIONS DE DESSIN =====
  function drawBoard(ctx: CanvasRenderingContext2D, t: number) {
    // Fond / table
    ctx.fillStyle = '#1a140e';
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, BOARD_RADIUS + 42, 0, Math.PI * 2);
    ctx.fill();

    // Rebord boisé
    const rimGrad = ctx.createRadialGradient(CENTER - 40, CENTER - 40, 80, CENTER + 60, CENTER + 60, BOARD_RADIUS + 34);
    rimGrad.addColorStop(0, '#7a5c43');
    rimGrad.addColorStop(0.35, '#4a3726');
    rimGrad.addColorStop(0.65, '#34271c');
    rimGrad.addColorStop(1, '#1f1812');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, BOARD_RADIUS + 26, 0, Math.PI * 2);
    ctx.fill();

    // Liseré doré du rebord
    ctx.strokeStyle = 'rgba(212,180,138,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, BOARD_RADIUS + 14, 0, Math.PI * 2);
    ctx.stroke();

    // Surface de jeu
    const boardGrad = ctx.createRadialGradient(CENTER - 70, CENTER - 90, 60, CENTER + 90, CENTER + 110, BOARD_RADIUS + 8);
    boardGrad.addColorStop(0, '#e0c197');
    boardGrad.addColorStop(0.22, '#c29a6f');
    boardGrad.addColorStop(0.48, '#9a7350');
    boardGrad.addColorStop(0.8, '#65503b');
    boardGrad.addColorStop(1, '#443527');
    ctx.fillStyle = boardGrad;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, BOARD_RADIUS, 0, Math.PI * 2);
    ctx.fill();

    // Grain du bois
    ctx.strokeStyle = 'rgba(60, 42, 26, 0.18)';
    ctx.lineWidth = 1.5;
    for (let r = 48; r < BOARD_RADIUS - 6; r += 22) {
      ctx.beginPath();
      ctx.arc(CENTER + Math.sin(r) * 3, CENTER + Math.cos(r) * 3, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Zones de score
    const ringColors = ['#3a2f22', '#4a3a29', '#5b4832', '#6d5840'];
    RINGS.forEach((ring, idx) => {
      ctx.fillStyle = ringColors[idx];
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, ring.max, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = idx === 0 ? '#2f2419' : 'rgba(255,235,190,0.18)';
      ctx.lineWidth = idx === 0 ? 3.5 : 2;
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, ring.max, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Trou central 20 : avec lueur animée
    const glowPulse = 0.5 + Math.sin(t / 600) * 0.5;
    ctx.save();
    ctx.shadowColor = `rgba(255, 210, 130, ${0.3 + glowPulse * 0.4})`;
    ctx.shadowBlur = 18;
    const centerGrad = ctx.createRadialGradient(CENTER - 9, CENTER - 9, 5, CENTER + 8, CENTER + 9, 39);
    centerGrad.addColorStop(0, '#2a231c');
    centerGrad.addColorStop(0.4, '#1f1812');
    centerGrad.addColorStop(1, '#0f0c08');
    ctx.fillStyle = centerGrad;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, RINGS[0].max, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = `rgba(212, 180, 138, ${0.4 + glowPulse * 0.4})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, RINGS[0].max, 0, Math.PI * 2);
    ctx.stroke();

    // Quadrants (lignes de division)
    ctx.strokeStyle = 'rgba(60,42,26,0.25)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(CENTER + Math.cos(a) * RINGS[1].max, CENTER + Math.sin(a) * RINGS[1].max);
      ctx.lineTo(CENTER + Math.cos(a) * RINGS[3].max, CENTER + Math.sin(a) * RINGS[3].max);
      ctx.stroke();
    }

    // 20 picots
    const pegDist = RINGS[3].max + 11;
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2 - Math.PI / 2;
      const px = CENTER + Math.cos(angle) * pegDist;
      const py = CENTER + Math.sin(angle) * pegDist;
      ctx.fillStyle = '#3f2c1f';
      ctx.strokeStyle = '#2a2118';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#6b5440';
      ctx.beginPath();
      ctx.arc(px - 1.5, py - 1.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ligne valide (pointillés animés)
    ctx.setLineDash([5, 6]);
    ctx.lineDashOffset = -t / 100;
    ctx.strokeStyle = 'rgba(255, 235, 180, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, VALID_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;

    // Labels de score
    ctx.fillStyle = 'rgba(255,245,220,0.95)';
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('20', CENTER, CENTER);
    ctx.font = '700 11px system-ui';
    ctx.fillText('15', CENTER, CENTER + 56);
    ctx.fillText('10', CENTER, CENTER + 95);
    ctx.fillText('5', CENTER, CENTER + 135);
  }

  function drawDisc(ctx: CanvasRenderingContext2D, disc: Disc, isReady: boolean, now: number) {
    // Animation d'apparition
    const age = (now - disc.spawnTime) / 1000;
    const spawnScale = age < 0.3 ? Math.min(1, age / 0.3) : 1;
    const r = disc.radius * (0.7 + spawnScale * 0.3);

    const dist = distance(disc.x, disc.y, CENTER, CENTER);
    const score = dist <= VALID_RADIUS ? getScore(dist) : 0;

    // Lueur pour les palets qui marquent (immobiles)
    const moving = Math.abs(disc.vx) > 0.3 || Math.abs(disc.vy) > 0.3;
    if (score > 0 && !moving && !isReady) {
      ctx.save();
      const glowPulse = 0.5 + Math.sin(now / 400) * 0.5;
      ctx.shadowColor = PLAYER_GLOW[disc.player];
      ctx.shadowBlur = 6 + glowPulse * 8 + score * 0.4;
      ctx.fillStyle = PLAYER_GLOW[disc.player] + '00';
      ctx.beginPath();
      ctx.arc(disc.x, disc.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Traînée de mouvement
    if (moving) {
      const speed = Math.sqrt(disc.vx ** 2 + disc.vy ** 2);
      const trailLen = Math.min(28, speed * 2.2);
      const tx = disc.x - (disc.vx / speed) * trailLen;
      const ty = disc.y - (disc.vy / speed) * trailLen;
      const grad = ctx.createLinearGradient(disc.x, disc.y, tx, ty);
      grad.addColorStop(0, PLAYER_GLOW[disc.player] + '66');
      grad.addColorStop(1, PLAYER_GLOW[disc.player] + '00');
      ctx.strokeStyle = grad;
      ctx.lineWidth = r * 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(disc.x, disc.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }

    // Ombre
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 2.5;
    ctx.shadowOffsetY = 3.5;

    const discGrad = ctx.createRadialGradient(disc.x - 5, disc.y - 5, 3, disc.x + 4, disc.y + 6, r + 1);
    const base = PLAYER_COLORS[disc.player];
    discGrad.addColorStop(0, PLAYER_GLOW[disc.player]);
    discGrad.addColorStop(0.4, base);
    discGrad.addColorStop(0.75, disc.player === 1 ? '#7f1d2e' : '#1e3a8a');
    discGrad.addColorStop(1, disc.player === 1 ? '#4c1018' : '#172554');
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(disc.x, disc.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;

    ctx.strokeStyle = PLAYER_GLOW[disc.player];
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(disc.x, disc.y, r - 1.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(disc.x, disc.y, r - 5.5, 0, Math.PI * 2);
    ctx.stroke();

    // Reflet brillant
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(disc.x - r * 0.3, disc.y - r * 0.35, r * 0.3, r * 0.2, -0.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8f1e3';
    ctx.beginPath();
    ctx.arc(disc.x, disc.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTrajectory(ctx: CanvasRenderingContext2D, disc: Disc, drag: typeof dragRef.current) {
    const dx = drag.startX - disc.x;
    const dy = drag.startY - disc.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const ux = dx / len, uy = dy / len;
    const power = Math.min(len / 5.2, MAX_FLICK_POWER);
    const previewLen = power * 14;

    // Pointillés de trajectoire
    ctx.save();
    for (let i = 1; i <= 8; i++) {
      const d = (i / 8) * previewLen;
      const px = disc.x - ux * d;
      const py = disc.y - uy * d;
      if (distance(px, py, CENTER, CENTER) > BOARD_RADIUS - disc.radius) break;
      ctx.globalAlpha = (1 - i / 9) * 0.7;
      ctx.fillStyle = PLAYER_GLOW[disc.player];
      ctx.beginPath();
      ctx.arc(px, py, 3 + (1 - i / 9) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Flèche de puissance
    const arrowLen = Math.min(len * 0.7, 80);
    const powerRatio = power / MAX_FLICK_POWER;
    const arrowColor = `rgb(${255}, ${Math.floor(255 - powerRatio * 180)}, ${Math.floor(120 - powerRatio * 120)})`;
    ctx.strokeStyle = arrowColor;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    const endX = disc.x - ux * arrowLen;
    const endY = disc.y - uy * arrowLen;
    ctx.beginPath();
    ctx.moveTo(disc.x, disc.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.fillStyle = arrowColor;
    const hs = 8;
    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(endX + uy * hs - ux * hs * 0.6, endY - ux * hs - uy * hs * 0.6);
    ctx.lineTo(endX - uy * hs - ux * hs * 0.6, endY + ux * hs - uy * hs * 0.6);
    ctx.closePath();
    ctx.fill();
  }

  // ===== INTERACTIONS =====
  const getCanvasPos = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    let clientX: number, clientY: number;
    if ('touches' in e) {
      clientX = e.touches[0]?.clientX ?? 0;
      clientY = e.touches[0]?.clientY ?? 0;
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }
    return {
      x: (clientX - rect.left) * (CANVAS_SIZE / rect.width),
      y: (clientY - rect.top) * (CANVAS_SIZE / rect.height),
    };
  };

  const isHumanTurn = () => game.phase === 'ready' && game.readyDisc &&
    !(game.mode === 'ia' && game.currentPlayer === 2);

  const handlePointerDown = (e: React.MouseEvent | React.TouchEvent) => {
    audio.resume();
    if (!isHumanTurn() || !game.readyDisc) return;
    const { x, y } = getCanvasPos(e);
    const ready = game.readyDisc;
    if (distance(x, y, ready.x, ready.y) < ready.radius + 22) {
      dragRef.current = { type: 'flick', startX: x, startY: y, discId: ready.id };
      e.preventDefault();
    } else {
      const dc = distance(x, y, CENTER, CENTER);
      if (dc > 175 && dc < BOARD_RADIUS + 4) {
        const angle = clampAngleToOwnHalf(Math.atan2(y - CENTER, x - CENTER), game.currentPlayer);
        setGame(prev => prev.readyDisc ? {
          ...prev,
          readyDisc: { ...prev.readyDisc, x: CENTER + Math.cos(angle) * 218, y: CENTER + Math.sin(angle) * 218 },
        } : prev);
        dragRef.current = { type: 'place', startX: x, startY: y };
        audio.play('ui');
      }
    }
  };

  const handlePointerMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (dragRef.current.type === 'none' || !game.readyDisc) return;
    const { x, y } = getCanvasPos(e);
    if (dragRef.current.type === 'place') {
      const dc = distance(x, y, CENTER, CENTER);
      const angle = clampAngleToOwnHalf(Math.atan2(y - CENTER, x - CENTER), game.currentPlayer);
      const placeDist = Math.max(190, Math.min(228, dc));
      setGame(prev => prev.readyDisc ? {
        ...prev,
        readyDisc: { ...prev.readyDisc, x: CENTER + Math.cos(angle) * placeDist, y: CENTER + Math.sin(angle) * placeDist },
      } : prev);
    } else if (dragRef.current.type === 'flick') {
      dragRef.current.startX = x;
      dragRef.current.startY = y;
    }
  };

  const handlePointerUp = () => {
    if (!game.readyDisc || dragRef.current.type === 'none') {
      dragRef.current = { type: 'none', startX: 0, startY: 0 };
      return;
    }
    const ready = game.readyDisc;
    if (dragRef.current.type === 'flick') {
      const dx = dragRef.current.startX - ready.x;
      const dy = dragRef.current.startY - ready.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len > 8) {
        const power = Math.min(len / 5.2, MAX_FLICK_POWER);
        executeFlick(ready, dx / len, dy / len, power);
      }
    }
    dragRef.current = { type: 'none', startX: 0, startY: 0 };
  };

  // ===== CONTRÔLES DE PARTIE =====
  const startGame = (mode: GameMode) => {
    audio.resume();
    audio.play('ui');
    if (musicOn) audio.startMusic();
    const fresh = { ...createInitialState(mode), phase: 'ready' as const };
    setGame(initReadyDisc(fresh));
  };

  const startNextRound = () => {
    audio.play('ui');
    if (game.phase === 'gameEnd') {
      const fresh = { ...createInitialState(game.mode), phase: 'ready' as const };
      setGame(initReadyDisc(fresh));
    } else {
      const next: GameState = {
        discs: [], currentPlayer: 1, scores: game.scores, round: game.round,
        discsRemaining: { 1: MAX_DISCS_PER_ROUND, 2: MAX_DISCS_PER_ROUND },
        phase: 'ready', readyDisc: null, lastScore: null, mode: game.mode,
      };
      setGame(initReadyDisc(next));
    }
  };

  const resetGame = () => {
    audio.play('ui');
    particlesRef.current.clear();
    setGame(createInitialState(game.mode));
    dragRef.current = { type: 'none', startX: 0, startY: 0 };
  };

  const currentColor = PLAYER_COLORS[game.currentPlayer];
  const totalDiscsPlayed = (MAX_DISCS_PER_ROUND * 2) - (game.discsRemaining[1] + game.discsRemaining[2]);
  const currentRoundPoints = {
    1: game.discs.filter(d => d.player === 1).reduce((s, d) => s + calculateDiscScore(d), 0),
    2: game.discs.filter(d => d.player === 2).reduce((s, d) => s + calculateDiscScore(d), 0),
  };
  const isAITurn = game.mode === 'ia' && game.currentPlayer === 2 && game.phase === 'ready';

  return (
    <div className="min-h-screen bg-[#17110c] text-[#f4e9d8] flex flex-col items-center py-6 px-4"
      style={{ backgroundImage: 'radial-gradient(circle at 50% 0%, #2a2018 0%, #17110c 60%)' }}>
      {/* En-tête */}
      <div className="w-full max-w-[940px] flex flex-wrap items-center justify-between gap-y-2 mb-4 px-1">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-600 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-900/40">
            <span className="text-2xl">🎯</span>
          </div>
          <div>
            <h1 className="text-4xl font-black tracking-tighter bg-gradient-to-r from-amber-200 via-amber-100 to-orange-300 bg-clip-text text-transparent">CROKINOLE</h1>
            <p className="text-[#c5a67e] text-xs -mt-1 tracking-wide">Le Tournoi des Doigts Agiles</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button onClick={() => setMusicOn(m => !m)}
            className="px-3 py-1.5 rounded-lg bg-[#3a2f22] hover:bg-[#463828] text-sm flex items-center gap-1.5 active:scale-95 transition-all">
            {musicOn ? '🎵' : '🔇'} Musique
          </button>
          <button onClick={() => setSfxOn(s => !s)}
            className="px-3 py-1.5 rounded-lg bg-[#3a2f22] hover:bg-[#463828] text-sm flex items-center gap-1.5 active:scale-95 transition-all">
            {sfxOn ? '🔊' : '🔕'} Effets
          </button>
          <button onClick={() => setShowInstructions(true)}
            className="px-3 py-1.5 rounded-lg bg-[#3a2f22] hover:bg-[#463828] text-sm transition-all">
            Règles
          </button>
          <button onClick={() => setShowInfo(true)} title="Comment ce jeu a été fait"
            className="px-3 py-1.5 rounded-lg bg-[#3a2f22] hover:bg-[#463828] text-sm transition-all">
            ℹ️ Infos
          </button>
          {game.phase !== 'menu' && (
            <button onClick={resetGame}
              className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#5c4633] to-[#6f533d] hover:brightness-110 font-medium text-sm active:scale-95 transition-all">
              Menu
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 w-full max-w-[940px]">
        {/* Plateau */}
        <div className="flex flex-col items-center">
          <div className="canvas-container relative">
            <canvas
              ref={canvasRef}
              width={CANVAS_SIZE}
              height={CANVAS_SIZE}
              className="rounded-[999px] touch-none cursor-crosshair select-none max-w-full h-auto"
              style={{ width: 'min(620px, 86vw)' }}
              onMouseDown={handlePointerDown}
              onMouseMove={handlePointerMove}
              onMouseUp={handlePointerUp}
              onMouseLeave={handlePointerUp}
              onTouchStart={handlePointerDown}
              onTouchMove={handlePointerMove}
              onTouchEnd={handlePointerUp}
            />

            {/* Bannière de statut */}
            {game.phase === 'settling' && (
              <div className="absolute top-5 left-1/2 -translate-x-1/2 px-5 py-1 bg-black/60 rounded-full text-xs tracking-[2px] font-medium backdrop-blur animate-pulse">
                PALET EN MOUVEMENT
              </div>
            )}
            {game.phase === 'ready' && !isAITurn && (
              <div className="absolute top-5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full text-xs tracking-widest font-semibold shadow-lg"
                style={{ backgroundColor: currentColor, color: '#fff' }}>
                JOUEUR {PLAYER_NAMES[game.currentPlayer]} : À VOUS DE JOUER
              </div>
            )}
            {isAITurn && (
              <div className="absolute top-5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full text-xs tracking-widest font-semibold shadow-lg bg-blue-700 text-white flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-white animate-ping" />
                L'IA RÉFLÉCHIT…
              </div>
            )}

            {/* Menu de démarrage */}
            {game.phase === 'menu' && (
              <div className="absolute inset-3 rounded-[999px] bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center text-center px-8 modal">
                <div className="text-6xl mb-3">🎯</div>
                <h2 className="text-3xl font-black mb-1 bg-gradient-to-r from-amber-200 to-orange-300 bg-clip-text text-transparent">CROKINOLE</h2>
                <p className="text-[#c5a67e] text-sm mb-6 max-w-[260px]">Lancez vos palets, visez le centre et déjouez l'adversaire !</p>
                <button onClick={() => startGame('2joueurs')}
                  className="w-56 py-3 mb-3 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 font-bold text-white shadow-lg active:scale-95 transition-all">
                  👥 2 Joueurs
                </button>
                <button onClick={() => startGame('ia')}
                  className="w-56 py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-110 font-bold text-white shadow-lg active:scale-95 transition-all">
                  🤖 Contre l'IA
                </button>
                <p className="text-[#7d6a54] text-[11px] mt-6">Conçu par Geoffroy Streit (Hylst) avec l'aide d'une IA. Graphismes générés par IA.</p>
              </div>
            )}
          </div>

          {game.phase !== 'menu' && (
            <div className="mt-3 text-center text-[#c5a67e] text-[12px] tracking-wide max-w-[480px]">
              GLISSEZ DEPUIS VOTRE PALET POUR LE LANCER • CLIQUEZ SUR LE BORD POUR LE REPOSITIONNER • DÉLOGEZ LES PALETS ADVERSES
            </div>
          )}
        </div>

        {/* Panneau latéral */}
        <div className="flex-1 flex flex-col gap-4 max-w-[300px] lg:pt-1">
          {/* Manche & progression */}
          <div className="score-card rounded-2xl p-4">
            <div className="flex items-baseline justify-between mb-1.5">
              <div>
                <span className="text-xs tracking-[2px] text-[#c5a67e]">MANCHE</span>
                <span className="text-4xl font-bold tabular-nums ml-1.5">{Math.min(game.round, TOTAL_ROUNDS)}</span>
                <span className="text-[#c5a67e] text-lg"> / {TOTAL_ROUNDS}</span>
              </div>
              <div className="text-right">
                <div className="text-xs tracking-[1.5px] text-[#c5a67e]">PALETS</div>
                <div className="font-mono text-xl tabular-nums">{game.discsRemaining[1] + game.discsRemaining[2]}</div>
              </div>
            </div>
            <div className="h-1.5 bg-[#2a2219] rounded mt-1 overflow-hidden">
              <div className="h-1.5 bg-gradient-to-r from-rose-500 to-amber-500 rounded transition-all duration-500"
                style={{ width: `${(totalDiscsPlayed / (MAX_DISCS_PER_ROUND * 2)) * 100}%` }} />
            </div>
          </div>

          {/* Tableau des scores */}
          <div className="score-card rounded-2xl p-4 space-y-3">
            <div className="uppercase text-xs tracking-[2.5px] text-[#c5a67e] mb-1">SCORE TOTAL</div>
            {([1, 2] as const).map(p => (
              <div key={p} className={`flex items-center gap-3 rounded-xl p-2 -mx-1 transition-all duration-300 ${game.currentPlayer === p && game.phase === 'ready' ? 'bg-white/5 ring-1' : ''}`}
                style={{ ['--tw-ring-color' as any]: game.currentPlayer === p ? PLAYER_GLOW[p] : 'transparent' }}>
                <div className="w-9 h-9 rounded-xl flex-shrink-0 shadow-lg"
                  style={{ background: `radial-gradient(circle at 30% 30%, ${PLAYER_GLOW[p]}, ${PLAYER_COLORS[p]})` }} />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold text-sm">
                      {p === 1 ? 'JOUEUR ROUGE' : (game.mode === 'ia' ? 'IA BLEUE 🤖' : 'JOUEUR BLEU')}
                    </div>
                    <div className="font-mono text-3xl tabular-nums font-bold tracking-tighter">{game.scores[p]}</div>
                  </div>
                  {(game.phase === 'settling' || game.phase === 'ready') && (
                    <div className="text-[11px] text-[#c5a67e] -mt-0.5">Sur le plateau&nbsp;: +{currentRoundPoints[p]}</div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Tour en cours / statut */}
          <div className="wood-panel rounded-2xl p-4 text-sm">
            <div className="flex justify-between items-center">
              <div>
                <div className="text-[#c5a67e] text-xs tracking-widest">TOUR ACTUEL</div>
                <div className="text-2xl font-bold" style={{ color: currentColor }}>
                  {isAITurn ? "L'IA JOUE" : `JOUEUR ${PLAYER_NAMES[game.currentPlayer]}`}
                </div>
              </div>
              <div className="text-right text-xs leading-tight text-[#c5a67e]">
                {game.discsRemaining[game.currentPlayer]}<br />palets restants
              </div>
            </div>

            {game.phase === 'ready' && !isAITurn && (
              <div className="mt-3 pt-3 border-t border-[#463828] text-[#d4b48a] text-xs">
                Glissez depuis le palet surligné pour le lancer.<br />Cliquez sur le bord pour le repositionner.
              </div>
            )}

            {game.phase === 'roundEnd' && (
              <div className="mt-3">
                <div className="text-[#c5a67e] text-xs mb-1 tracking-widest">MANCHE TERMINÉE</div>
                <button onClick={startNextRound}
                  className="w-full mt-1 py-2.5 rounded-xl bg-gradient-to-r from-[#d4b48a] to-[#c9a16f] hover:brightness-110 active:scale-95 text-[#1f1812] font-bold text-sm transition-all">
                  MANCHE {game.round} →
                </button>
              </div>
            )}

            {game.phase === 'gameEnd' && (
              <div className="mt-3">
                <div className="text-[#c5a67e] text-xs mb-1 tracking-widest">🏆 PARTIE TERMINÉE</div>
                <div className="mb-2 text-xl font-bold">
                  {game.scores[1] === game.scores[2] ? 'ÉGALITÉ !'
                    : game.scores[1] > game.scores[2]
                      ? 'LE ROUGE GAGNE !'
                      : (game.mode === 'ia' ? "L'IA GAGNE !" : 'LE BLEU GAGNE !')}
                </div>
                <button onClick={startNextRound}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-[#1f1812] font-bold text-sm active:scale-95 hover:brightness-110 transition-all">
                  REJOUER
                </button>
              </div>
            )}
          </div>

          {/* Dernier lancer */}
          {game.lastScore && (game.lastScore[1] > 0 || game.lastScore[2] > 0) && (
            <div className="wood-panel rounded-2xl px-4 py-3 text-xs">
              <div className="text-[#c5a67e] uppercase tracking-[1.5px] mb-1 text-[10px]">DERNIER LANCER</div>
              <div className="flex justify-between text-sm font-semibold">
                <div style={{ color: PLAYER_GLOW[1] }}>ROUGE +{game.lastScore[1]}</div>
                <div style={{ color: PLAYER_GLOW[2] }}>BLEU +{game.lastScore[2]}</div>
              </div>
            </div>
          )}

          {/* Légende des scores */}
          <div className="wood-panel rounded-2xl p-4 text-xs">
            <div className="uppercase text-[#c5a67e] tracking-[1.5px] text-[10px] mb-2">ZONES DE POINTS</div>
            <div className="grid grid-cols-4 gap-1 text-center font-medium">
              {RINGS.map((r, i) => (
                <div key={i} className="bg-[#2a2219] rounded py-1.5">
                  <div className="text-lg tabular-nums leading-none font-bold">{r.points}</div>
                  <div className="text-[9px] text-[#c5a67e]">pts</div>
                </div>
              ))}
            </div>
            <div className="text-center mt-2 text-[#c5a67e] text-[10px]">Les palets doivent s'arrêter dans le cercle pointillé</div>
          </div>

          <div className="text-[10px] text-center text-[#685c4e] leading-relaxed">
            Physique de palets • Collisions élastiques • Particules<br />
            Conçu par <span className="text-[#a08a6e] font-semibold">Hylst&nbsp;-&nbsp;Geoffroy</span>
          </div>
        </div>
      </div>

      {/* Modale des règles */}
      {showInstructions && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur flex items-center justify-center z-50 p-4" onClick={() => setShowInstructions(false)}>
          <div className="modal wood-panel max-w-md w-full rounded-3xl p-7" onClick={e => e.stopPropagation()}>
            <h3 className="font-bold text-2xl mb-4">Comment jouer au Crokinole</h3>
            <div className="space-y-3.5 text-sm leading-relaxed text-[#d9c7a8]">
              <p><strong className="text-amber-200">1. Lancez vos palets :</strong> à votre tour, glissez le doigt (ou la souris) vers l'arrière depuis votre palet, puis relâchez pour le projeter sur le plateau. Plus vous tirez loin, plus le lancer est puissant.</p>
              <p><strong className="text-amber-200">2. Marquez des points :</strong> vos palets doivent s'immobiliser à l'intérieur du cercle pointillé. Plus c'est proche du centre, plus vous marquez (5 / 10 / 15 / 20).</p>
              <p><strong className="text-amber-200">3. Délogez l'adversaire :</strong> percutez ses palets pour les éjecter de la zone de score.</p>
              <p><strong className="text-amber-200">4. Tours de jeu :</strong> chaque joueur lance 8 palets par manche, sur 5 manches. Le meilleur score total l'emporte.</p>
              <p><strong className="text-amber-200">💡 Astuce :</strong> repositionnez votre palet sur le bord avant de tirer pour choisir votre angle d'attaque.</p>
            </div>
            <button onClick={() => { setShowInstructions(false); audio.play('ui'); }}
              className="mt-6 w-full py-3 rounded-2xl bg-gradient-to-r from-[#d4b48a] to-[#c9a16f] active:scale-95 font-bold text-[#1f1812] transition-all">
              C'EST PARTI !
            </button>
          </div>
        </div>
      )}

      {/* Modale « Comment ce jeu a été fait » */}
      {showInfo && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur flex items-center justify-center z-50 p-4" onClick={() => setShowInfo(false)}>
          <div className="modal wood-panel max-w-md w-full rounded-3xl p-7 max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h3 className="font-bold text-2xl mb-4">Comment ce jeu a été fait</h3>
            <div className="space-y-3.5 text-sm leading-relaxed text-[#d9c7a8]">
              <p><strong className="text-amber-200">Stack :</strong> React 19, TypeScript 5.9, Tailwind CSS 4, Vite 7 — compilé en un seul fichier HTML, aucune dépendance chargée depuis l'extérieur.</p>
              <p><strong className="text-amber-200">Graphismes :</strong> tout est dessiné en Canvas 2D à chaque image (dégradés radiaux pour le bois du plateau et les palets), aucune image ni sprite.</p>
              <p><strong className="text-amber-200">Musique &amp; sons :</strong> synthétisés en direct avec l'API Web Audio, aucun fichier audio téléchargé.</p>
              <p><strong className="text-amber-200">Interactions :</strong> souris et tactile — glisser-relâcher depuis le palet pour le lancer, glisser sur le bord pour le repositionner avant le tir (limité à votre propre moitié du plateau).</p>
              <p><strong className="text-amber-200">Architecture :</strong> une seule boucle <code>requestAnimationFrame</code> gère la physique et le dessin ; l'état du jeu est lu via une référence pour rester à jour dans la boucle sans avoir à la relancer à chaque rendu.</p>
              <p><strong className="text-amber-200">Physique :</strong> friction exponentielle sur chaque palet, collisions cercle-cercle avec correction du chevauchement et restitution élastique, rebond sur le bord circulaire par réflexion du vecteur vitesse.</p>
            </div>
            <button onClick={() => { setShowInfo(false); audio.play('ui'); }}
              className="mt-6 w-full py-3 rounded-2xl bg-gradient-to-r from-[#d4b48a] to-[#c9a16f] active:scale-95 font-bold text-[#1f1812] transition-all">
              FERMER
            </button>
          </div>
        </div>
      )}

      <div className="mt-8 text-[#685c4e] text-xs tracking-widest">JEU DE TABLE CLASSIQUE CANADIEN • © Geoffroy Streit (Hylst) avec l'aide d'une IA</div>
    </div>
  );
}
