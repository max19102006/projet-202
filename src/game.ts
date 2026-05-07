// ════════════════════════════════════════════════════════════════
//  DINO RUN — Version Finale
//  Fonctionnalités :
//    - Saut avec son
//    - Musique de fond chiptune
//    - Son de game over
//    - Thème sombre / clair  (touche T)
//    - Pluie optionnelle demandée au démarrage
//    - Score, meilleur score, vitesse progressive
// ════════════════════════════════════════════════════════════════

const canvas = document.getElementById('canvas') as HTMLCanvasElement;
const ctx    = canvas.getContext('2d')!;

const W     = canvas.width;   // 700
const H     = canvas.height;  // 220
const SOL_Y = H - 40;         // position du sol

// ─────────────────────────────────────────────
//  AUDIO  (Web Audio API — aucun fichier externe)
// ─────────────────────────────────────────────

// On crée le contexte audio du navigateur
const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();

// --- Son du saut ---
function sonSaut(): void {
  const osc  = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.type = 'square';
  osc.frequency.setValueAtTime(280, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(560, audioCtx.currentTime + 0.12);

  gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);

  osc.start();
  osc.stop(audioCtx.currentTime + 0.18);
}

// --- Son de Game Over ---
function sonGameOver(): void {
  // Joue 3 notes descendantes
  const freqs   = [440, 330, 220];
  const delais  = [0, 0.18, 0.36];

  freqs.forEach((freq, i) => {
    const osc  = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.type = 'sawtooth';
    osc.frequency.value = freq;

    const t = audioCtx.currentTime + delais[i];
    gain.gain.setValueAtTime(0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

    osc.start(t);
    osc.stop(t + 0.16);
  });
}

// --- Musique de fond (chiptune en boucle) ---
// Mélodie : suite de fréquences jouées à intervalles réguliers
const MELODIE = [262, 294, 330, 349, 392, 349, 330, 294,
                 262, 262, 294, 330, 294, 262, 220, 220];
let   noteIdx: number        = 0;
let   musicTimer: number     = -1;   // id du setInterval

function jouerNote(): void {
  const freq = MELODIE[noteIdx % MELODIE.length];
  noteIdx++;

  const osc  = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.type = 'square';
  osc.frequency.value = freq;

  gain.gain.setValueAtTime(0.04, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);

  osc.start();
  osc.stop(audioCtx.currentTime + 0.18);
}

function demarrerMusique(): void {
  if (musicTimer !== -1) return;
  musicTimer = window.setInterval(jouerNote, 220);
}

function arreterMusique(): void {
  if (musicTimer !== -1) {
    clearInterval(musicTimer);
    musicTimer = -1;
  }
}

// ─────────────────────────────────────────────
//  THÈMES  (sombre / clair)
// ─────────────────────────────────────────────

type Theme = 'sombre' | 'clair';
let theme: Theme = 'sombre';

// Palette de couleurs pour chaque thème
const THEMES = {
  sombre: {
    bg:     '#111111',
    sol:    '#2a2a2a',
    solLn:  '#1a1a1a',
    dino:   '#00ff88',
    oeil:   '#111111',
    cactus: '#ff3c3c',
    nuage:  '#1c1c1c',
    pluie:  '#4488ff',
    score:  '#00ff88',
    hi:     '#444444',
    texte:  '#aaaaaa',
    over:   '#ff3c3c',
    barBg:  '#222222',
  },
  clair: {
    bg:     '#f5f0e8',
    sol:    '#c8b89a',
    solLn:  '#b8a88a',
    dino:   '#2d7a4f',
    oeil:   '#f5f0e8',
    cactus: '#c0392b',
    nuage:  '#dddddd',
    pluie:  '#2266cc',
    score:  '#2d7a4f',
    hi:     '#aaaaaa',
    texte:  '#555555',
    over:   '#c0392b',
    barBg:  '#dddddd',
  }
};

// Raccourci pour récupérer la palette active
function C() { return THEMES[theme]; }

function basculerTheme(): void {
  theme = theme === 'sombre' ? 'clair' : 'sombre';
  document.body.style.backgroundColor = C().bg;
}

// ─────────────────────────────────────────────
//  ÉTAT DU JEU
// ─────────────────────────────────────────────

type Etat = 'accueil' | 'demanderPluie' | 'jeu' | 'over';
let etat: Etat     = 'accueil';
let avecPluie      = false;
let score          = 0;
let hiScore        = 0;
let vitesse        = 5;
let frameGlobal    = 0;
let offsetSol      = 0;   // décalage du sol animé

// ─────────────────────────────────────────────
//  DINOSAURE
// ─────────────────────────────────────────────

const dino = {
  x:          80,
  y:          SOL_Y,
  w:          28,
  h:          36,
  vy:         0,
  auSol:      true,
  jambe:      0,         // 0 ou 1 → alterne
  frameJambe: 0,
  baisse:     false,
};

function mettreAJourDino(): void {
  // Gravité
  if (!dino.auSol) {
    dino.vy += 0.7;
    dino.y  += dino.vy;
  }
  // Atterrissage
  if (dino.y >= SOL_Y) {
    dino.y     = SOL_Y;
    dino.vy    = 0;
    dino.auSol = true;
  }
  // Animation des jambes (seulement au sol)
  if (dino.auSol) {
    dino.frameJambe++;
    if (dino.frameJambe % 8 === 0) {
      dino.jambe = dino.jambe === 0 ? 1 : 0;
    }
  }
}

function sauter(): void {
  if (dino.auSol) {
    dino.vy    = -13;
    dino.auSol = false;
    dino.jambe = 0;
    sonSaut();
  }
}

function dessinerDino(): void {
  const { x, y, w } = dino;

  // Quand baissé : dino plus large et moins haut
  const h = dino.baisse ? 18 : dino.h;

  ctx.fillStyle = C().dino;

  if (dino.baisse) {
    // Corps aplati
    ctx.fillRect(x,      y + 18, w + 10, h - 4);
    // Tête avancée
    ctx.fillRect(x + 16, y + 10, 18, 14);
    // Oeil
    ctx.fillStyle = C().oeil;
    ctx.fillRect(x + 28, y + 12, 4, 4);
    ctx.fillStyle = C().dino;
    // Queue
    ctx.fillRect(x - 12, y + 20, 16, 8);
    // Pattes
    ctx.fillRect(x + 4,  y + 30, 8, 10);
    ctx.fillRect(x + 18, y + 30, 8, 10);

  } else {
    // Dino normal (code inchangé)
    ctx.fillRect(x, y, w, h - 8);
    ctx.fillRect(x + 10, y - 14, 18, 18);
    ctx.fillRect(x - 10, y + 8,  14, 10);
    ctx.fillRect(x - 16, y + 14, 10, 6);

    ctx.fillStyle = C().oeil;
    ctx.fillRect(x + 22, y - 10, 4, 4);
    ctx.fillStyle = C().dino;

    if (dino.auSol) {
      if (dino.jambe === 0) {
        ctx.fillRect(x + 2,  y + h - 8, 8, 14);
        ctx.fillRect(x + 16, y + h - 8, 8, 8);
      } else {
        ctx.fillRect(x + 2,  y + h - 8, 8, 8);
        ctx.fillRect(x + 16, y + h - 8, 8, 14);
      }
    } else {
      ctx.fillRect(x + 2,  y + h - 8, 8, 10);
      ctx.fillRect(x + 16, y + h - 8, 8, 10);
    }
  }
}
// ─────────────────────────────────────────────
//  OBSTACLES (cactus)
// ─────────────────────────────────────────────

interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
}

let obstacles: Obstacle[] = [];
let prochainObstacle      = 90;

function spawnObstacle(): void {
  // Parfois on envoie 2 cactus côte à côte
  const double = Math.random() < 0.35;
  obstacles.push({
    x: W + 10,
    y: SOL_Y,
    w: double ? 38 : 18,
    h: 40,
  });
}

function mettreAJourObstacles(): void {
  prochainObstacle--;
  if (prochainObstacle <= 0) {
    spawnObstacle();
    // L'écart diminue quand la vitesse augmente
    prochainObstacle = Math.max(
      50,
      Math.floor(120 - vitesse * 3 + Math.random() * 50)
    );
  }
  for (let i = obstacles.length - 1; i >= 0; i--) {
    obstacles[i].x -= vitesse;
    if (obstacles[i].x + obstacles[i].w < 0) {
      obstacles.splice(i, 1);
    }
  }
}

function dessinerCactus(obs: Obstacle): void {
  ctx.fillStyle = C().cactus;
  const { x, y, w, h } = obs;

  if (w > 20) {
    // Double cactus
    for (let i = 0; i < 2; i++) {
      const ox = x + i * 20;
      ctx.fillRect(ox + 4, y - h, 10, h);
      ctx.fillRect(ox,     y - h, 18, 10);
      ctx.fillRect(ox - 8, y - h + 14, 12, 8);
      ctx.fillRect(ox + 14,y - h + 14, 12, 8);
    }
  } else {
    // Simple cactus
    ctx.fillRect(x + 4, y - h, 10, h);
    ctx.fillRect(x,     y - h, 18, 10);
    ctx.fillRect(x - 8, y - h + 14, 12, 8);
    ctx.fillRect(x + 14,y - h + 14, 12, 8);
  }
}

// ─────────────────────────────────────────────
//  COLLISION
// ─────────────────────────────────────────────

function collision(): boolean {
  // Hitbox adaptée selon si le dino est baissé ou non
  const dx = dino.x + 4;
  const dy = dino.baisse ? dino.y + 10 : dino.y + 2;
  const dw = dino.baisse ? dino.w + 6  : dino.w - 6;
  const dh = dino.baisse ? 20          : dino.h - 4;

  for (const obs of obstacles) {
    const cx = obs.x + 2,    cy = obs.y - obs.h + 2;
    const cw = obs.w - 4,    ch = obs.h - 4;

    if (dx < cx + cw && dx + dw > cx &&
        dy < cy + ch && dy + dh > cy) {
      return true;
    }
  }
  return false;
}

// ─────────────────────────────────────────────
//  PLUIE
// ─────────────────────────────────────────────

interface Goutte {
  x: number;
  y: number;
  vitesse: number;
  longueur: number;
}

let gouttes: Goutte[] = [];

function initPluie(): void {
  gouttes = [];
  for (let i = 0; i < 100; i++) {
    gouttes.push({
      x:        Math.random() * W,
      y:        Math.random() * H,
      vitesse:  6 + Math.random() * 5,
      longueur: 10 + Math.random() * 12,
    });
  }
}

function mettreAJourPluie(): void {
  for (const g of gouttes) {
    g.y += g.vitesse;
    g.x -= 1.5;
    if (g.y > H) {
      g.y = -g.longueur;
      g.x = Math.random() * W;
    }
  }
}

function dessinerPluie(): void {
  ctx.strokeStyle = C().pluie;
  ctx.lineWidth   = 1;
  ctx.globalAlpha = 0.35;
  for (const g of gouttes) {
    ctx.beginPath();
    ctx.moveTo(g.x, g.y);
    ctx.lineTo(g.x - 2, g.y + g.longueur);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ─────────────────────────────────────────────
//  NUAGES
// ─────────────────────────────────────────────

const nuages = Array.from({ length: 4 }, () => ({
  x: Math.random() * W,
  y: 18 + Math.random() * 45,
  w: 60 + Math.random() * 50,
}));

function dessinerNuages(): void {
  ctx.fillStyle = C().nuage;
  for (const n of nuages) {
    ctx.fillRect(n.x,      n.y,     n.w,      12);
    ctx.fillRect(n.x + 12, n.y - 8, n.w - 24, 10);
    n.x -= vitesse * 0.15;
    if (n.x + n.w < 0) {
      n.x = W + 20;
      n.y = 18 + Math.random() * 45;
    }
  }
}

// ─────────────────────────────────────────────
//  SOL ANIMÉ
// ─────────────────────────────────────────────

function dessinerSol(): void {
  offsetSol = (offsetSol + vitesse) % 40;

  ctx.fillStyle = C().sol;
  ctx.fillRect(0, SOL_Y + 36, W, 4);

  ctx.fillStyle = C().solLn;
  for (let x = -offsetSol; x < W; x += 40) {
    ctx.fillRect(x, SOL_Y + 38, 20, 2);
  }
}

// ─────────────────────────────────────────────
//  AFFICHAGE SCORE & HUD
// ─────────────────────────────────────────────

function pad(n: number): string {
  return String(Math.floor(n)).padStart(5, '0');
}

function dessinerHUD(): void {
  ctx.font      = '12px monospace';
  ctx.textAlign = 'left';

  // Meilleur score
  ctx.fillStyle = C().hi;
  ctx.fillText('HI  ' + pad(hiScore), 380, 26);

  // Score actuel
  ctx.fillStyle = C().score;
  ctx.fillText('SCORE ' + pad(score), 490, 26);

  // Barre de vitesse
  ctx.fillStyle = C().barBg;
  ctx.fillRect(20, 16, 100, 7);
  const pct = Math.min((vitesse - 5) / 11, 1);
  ctx.fillStyle = C().dino;
  ctx.fillRect(20, 16, 100 * pct, 7);

  ctx.fillStyle = C().hi;
  ctx.font      = '9px monospace';
  ctx.fillText('VITESSE', 20, 13);

  // Raccourci thème
  ctx.fillStyle = C().hi;
  ctx.fillText('[T] thème', 600, 13);

  // Indicateur pluie
  if (avecPluie) {
    ctx.fillStyle = C().pluie;
    ctx.fillText('🌧 pluie ON', 600, 26);
  }
}

// ─────────────────────────────────────────────
//  ÉCRANS
// ─────────────────────────────────────────────

function dessinerEcranAccueil(): void {
  ctx.textAlign = 'center';

  ctx.fillStyle = C().dino;
  ctx.font      = 'bold 24px monospace';
  ctx.fillText('🦕 DINO RUN', W / 2, 75);

  ctx.fillStyle = C().texte;
  ctx.font      = '11px monospace';
  ctx.fillText('Saute par-dessus les cactus le plus longtemps possible !', W / 2, 105);
  ctx.fillText('↑  ou  ESPACE  pour sauter', W / 2, 128);

  // Bouton clignotant
  if (Math.floor(frameGlobal / 30) % 2 === 0) {
    ctx.fillStyle = C().score;
    ctx.font      = '13px monospace';
    ctx.fillText('— Appuie sur ESPACE pour commencer —', W / 2, 160);
  }

  ctx.fillStyle = C().hi;
  ctx.font      = '9px monospace';
  ctx.fillText('[T] changer thème', W / 2, 195);
  ctx.textAlign = 'left';
}

function dessinerEcranPluie(): void {
  ctx.textAlign = 'center';

  ctx.fillStyle = C().dino;
  ctx.font      = 'bold 18px monospace';
  ctx.fillText('☁  Paramètre météo  ☁', W / 2, 80);

  ctx.fillStyle = C().texte;
  ctx.font      = '13px monospace';
  ctx.fillText('Veux-tu jouer sous la pluie ?', W / 2, 112);

  ctx.fillStyle = C().score;
  ctx.fillText('[O]  Oui', W / 2 - 60, 145);

  ctx.fillStyle = C().over;
  ctx.fillText('[N]  Non', W / 2 + 60, 145);

  ctx.textAlign = 'left';
}

function dessinerEcranGameOver(): void {
  ctx.textAlign = 'center';

  ctx.fillStyle = C().over;
  ctx.font      = 'bold 22px monospace';
  ctx.fillText('GAME OVER', W / 2, 78);

  ctx.fillStyle = C().texte;
  ctx.font      = '12px monospace';
  ctx.fillText(
    'Score : ' + pad(score) + '   Meilleur : ' + pad(hiScore),
    W / 2, 108
  );

  if (Math.floor(frameGlobal / 30) % 2 === 0) {
    ctx.fillStyle = C().score;
    ctx.font      = '11px monospace';
    ctx.fillText('ESPACE pour rejouer', W / 2, 148);
  }

  ctx.fillStyle = C().hi;
  ctx.font      = '9px monospace';
  ctx.fillText('[T] changer thème', W / 2, 170);

  ctx.textAlign = 'left';
}

// ─────────────────────────────────────────────
//  RESET
// ─────────────────────────────────────────────

function reset(): void {
  if (score > hiScore) hiScore = score;

  dino.y          = SOL_Y;
  dino.vy         = 0;
  dino.auSol      = true;
  dino.jambe      = 0;
  dino.frameJambe = 0;

  obstacles        = [];
  prochainObstacle = 90;
  score            = 0;
  vitesse          = 5;
  offsetSol        = 0;
  etat             = 'jeu';

  if (avecPluie) initPluie();
  demarrerMusique();
}

// ─────────────────────────────────────────────
//  BOUCLE PRINCIPALE
// ─────────────────────────────────────────────

function boucle(): void {
  frameGlobal++;

  // Fond
  ctx.fillStyle = C().bg;
  ctx.fillRect(0, 0, W, H);

  // Éléments de décor (toujours visibles)
  dessinerNuages();
  dessinerSol();

  // Pluie (seulement pendant le jeu)
  if (avecPluie && etat === 'jeu') {
    mettreAJourPluie();
    dessinerPluie();
  }

  // ─── Machine à états ───────────────────────
  if (etat === 'accueil') {
    dessinerDino();
    dessinerEcranAccueil();

  } else if (etat === 'demanderPluie') {
    dessinerDino();
    dessinerEcranPluie();

  } else if (etat === 'jeu') {
    // Mise à jour
    mettreAJourDino();
    mettreAJourObstacles();
    score   += 0.1;
    vitesse  = Math.min(5 + score / 100, 16);

    // Dessin
    for (const obs of obstacles) dessinerCactus(obs);
    dessinerDino();
    dessinerHUD();

    // Collision ?
    if (collision()) {
      if (score > hiScore) hiScore = score;
      etat = 'over';
      arreterMusique();
      sonGameOver();
    }

  } else if (etat === 'over') {
    // Obstacles figés
    for (const obs of obstacles) dessinerCactus(obs);
    dessinerDino();
    dessinerHUD();
    dessinerEcranGameOver();
  }

  requestAnimationFrame(boucle);
}

// ─────────────────────────────────────────────
//  CONTRÔLES CLAVIER
// ─────────────────────────────────────────────

document.addEventListener('keydown', (e: KeyboardEvent) => {
  // Débloquer l'AudioContext si suspendu (politique navigateur)
  if (audioCtx.state === 'suspended') audioCtx.resume();

  // Touche T → basculer le thème (disponible partout)
  if (e.key === 't' || e.key === 'T') {
    basculerTheme();
    return;
  }

  if (etat === 'accueil') {
    if (e.code === 'Space' || e.code === 'ArrowUp') {
      e.preventDefault();
      etat = 'demanderPluie';
    }

  } else if (etat === 'demanderPluie') {
    if (e.key === 'o' || e.key === 'O') {
      avecPluie = true;
      reset();
    } else if (e.key === 'n' || e.key === 'N') {
      avecPluie = false;
      reset();
    }

  } else if (etat === 'jeu') {
    if (e.code === 'Space' || e.code === 'ArrowUp') {
      e.preventDefault();
      sauter();
    }
       if (e.code === 'ArrowDown') {   // ← AJOUTE ces 3 lignes
      e.preventDefault();
      dino.baisse = true;
    }

  } else if (etat === 'over') {
    if (e.code === 'Space') {
      etat = 'demanderPluie';
    }
  }
}
);
document.addEventListener('keyup', (e: KeyboardEvent) => {
  if (e.code === 'ArrowDown') {
    dino.baisse = false;
  }
});


// ─────────────────────────────────────────────
//  DÉMARRAGE
// ─────────────────────────────────────────────

document.body.style.backgroundColor = C().bg;
boucle();