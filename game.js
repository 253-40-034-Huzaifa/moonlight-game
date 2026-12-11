// =====================================================================
//  MOONLIGHT - THE LOST MEMORIES  (picture version of the C# game)
//  The game logic uses the same classes as the C# version:
//  Player, Road and Game.
// =====================================================================

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

// ----- Sizes (in pixels) -----
const W = 1600, H = 551;       // size of the game screen
const TILE = 64;               // width of one road tile
const GROUND_Y = 452;          // where the feet touch the ground
const PLAYER_X = 190;          // middle of the player on the screen
const JUMP_HEIGHT = 175;       // how high a jump goes

// ----- Pictures -----
function loadImage(name) {
  const img = new Image();
  img.src = 'assets/' + name;
  return img;
}
const backgroundImg = loadImage('background.png');
const groundImg = loadImage('ground.png');
const cliffImg = loadImage('cliff.png');
const monsterImg = loadImage('monster.png');
const orbImg = loadImage('orb.png');
const standImg = loadImage('stand.png');
const jumpUpImg = loadImage('jump_up.png');
const jumpDownImg = loadImage('jump_down.png');
const runImgs = [];                       // 8 running pictures, shown one after another
for (let i = 0; i < 8; i++) runImgs.push(loadImage('run' + i + '.png'));


// =====================================================================
//  GAME LOGIC  (same rules as the C# version)
// =====================================================================

// PLAYER: stands on one tile and can jump.
class Player {
  #jumpTime = 0;                          // # means private: frames left in the air (0 = on ground)

  constructor(position) {
    this.position = position;             // which tile the player stands on
  }

  jump()      { if (this.#jumpTime === 0) this.#jumpTime = 6; }   // only from the ground
  update()    { if (this.#jumpTime > 0) this.#jumpTime--; }       // once per frame
  isJumping() { return this.#jumpTime > 0; }

  // How far through the jump we are: 0 = take-off, 1 = landing (used for drawing)
  jumpProgress(f) { return (5 - this.#jumpTime + f) / 5; }
}

// ROAD: a row of 30 tiles that slides to the left.
// '.' = empty   '*' = memory   'M' = monster   'C' = cliff
class Road {
  #tiles = [];

  constructor() {                         // start with an empty road
    for (let i = 0; i < 30; i++) this.#tiles.push('.');
  }

  moveLeft() {                            // slide every tile one step to the left
    for (let i = 0; i < 29; i++) this.#tiles[i] = this.#tiles[i + 1];
    this.#tiles[29] = '.';
  }

  spawnItem() {                           // put a random item on the last tile
    const r = Math.floor(Math.random() * 3);   // 0, 1 or 2
    if (r === 0) this.#tiles[29] = '*';        // memory
    else if (r === 1) this.#tiles[29] = 'M';   // monster
    else this.#tiles[29] = 'C';                // cliff
  }

  getTile(pos)   { return this.#tiles[pos]; }
  clearTile(pos) { this.#tiles[pos] = '.'; }
  getTiles()     { return this.#tiles.slice(); }   // a COPY, so the real road stays safe
}

// GAME: one round. It owns the player, the road and the score.
class Game {
  constructor() {
    this.player = new Player(3);          // the player always stands on tile 3
    this.road = new Road();
    this.frame = 0;
    this.score = 0;
    this.gameOver = false;
  }

  // One game frame: the same steps as the C# version
  nextFrame(spacePressed) {
    // 1. INPUT: SPACE makes the player jump
    if (spacePressed) this.player.jump();
    this.player.update();
    const jumping = this.player.isJumping();

    // 2. MOVE: slide the road one step to the left
    this.road.moveLeft();

    // 3. SPAWN: every 12 frames add something new on the right
    this.frame++;
    if (this.frame % 12 === 0) this.road.spawnItem();

    // 4. CHECK: what reached the player's tile?
    const tile = this.road.getTile(this.player.position);
    if (tile === '*' && !jumping) {
      this.score++;                                   // collected a memory
      this.road.clearTile(this.player.position);      // so it disappears
    }
    if ((tile === 'M' || tile === 'C') && !jumping)
      this.gameOver = true;                           // hit an obstacle
    // Things you jump over stay on the road and slide away behind you.
  }

  // 6. WAIT: time between frames gets shorter as the score grows (min 60 ms)
  delay() { return Math.max(60, 150 - this.score * 5); }
}


// =====================================================================
//  MAIN LOOP AND KEYBOARD
// =====================================================================
let game = new Game();
let started = false;            // false = title screen
let spacePressed = false;
let lastFrameTime = 0;          // when the last game frame happened (in ms)

function startRound() {
  game = new Game();            // a new Game object = a fresh round
  lastFrameTime = performance.now();
}

document.addEventListener('keydown', (e) => {
  if (e.code === 'Space') e.preventDefault();               // stop the page from scrolling
  if (!started) { started = true; startRound(); }           // title screen: any key starts
  else if (game.gameOver) { if (e.code === 'KeyR') startRound(); }   // R = play again
  else if (e.code === 'Space') spacePressed = true;         // jump in the next game frame
});

function loop(now) {
  if (started && !game.gameOver) {
    if (now - lastFrameTime > 500) lastFrameTime = now;     // after a pause, don't rush
    while (!game.gameOver && now - lastFrameTime >= game.delay()) {
      lastFrameTime += game.delay();
      game.nextFrame(spacePressed);
      spacePressed = false;
    }
  }
  draw(now);
  requestAnimationFrame(loop);  // the browser calls loop again (about 60 times a second)
}
requestAnimationFrame(loop);


// =====================================================================
//  DRAWING  (about 60 times a second, so things slide smoothly
//  between game frames)
// =====================================================================

// Screen x of the middle of tile i. f (0 to 1) slides it towards the next tile.
function tileX(i, f) {
  return PLAYER_X + (i - game.player.position - f) * TILE;
}

function draw(now) {
  const playing = started && !game.gameOver;
  const f = playing ? (now - lastFrameTime) / game.delay() : 0;   // how far to the next frame
  const tiles = game.road.getTiles();

  // 1. Background: stays still
  ctx.drawImage(backgroundImg, 0, 0, W, H);

  // 2. Player (drawn before the ground, so the grass covers the feet)
  drawPlayer(now, f, tiles);

  // 3. Ground: each tile draws its own slice of the ground picture.
  //    A cliff tile has no ground: it draws the dark hole instead.
  for (let i = 0; i < tiles.length; i++) {
    const x = Math.round(tileX(i, f) - TILE / 2);
    if (tiles[i] === 'C') {
      ctx.drawImage(cliffImg, x, GROUND_Y);
    } else {
      const slice = (game.frame + i) % 8;             // which part of the ground picture
      // the ground picture is 8 tiles wide and 115 px tall; its grass sticks up 16 px
      ctx.drawImage(groundImg, slice * TILE, 0, TILE, 115, x, GROUND_Y - 16, TILE, 115);
    }
  }

  // 4. Memories and monsters
  const float = Math.sin(now / 250) * 6;              // monsters float up and down
  for (let i = 0; i < tiles.length; i++) {
    const x = tileX(i, f);
    if (tiles[i] === '*') ctx.drawImage(orbImg, x - 41, GROUND_Y - 97, 82, 84);
    if (tiles[i] === 'M') ctx.drawImage(monsterImg, x - 65, GROUND_Y - 101 + float, 130, 86);
  }

  // 5. Score, title screen and game over screen
  if (started) {
    ctx.drawImage(orbImg, 24, 14, 44, 45);
    write('Memories: ' + game.score, 76, 47, 30, 'left');
  }
  if (!started) {
    darken();
    write('MOONLIGHT', W / 2, 185, 80);
    write('THE LOST MEMORIES', W / 2, 235, 30);
    write('Collect memories. Jump over monsters and cliffs.', W / 2, 305, 24);
    write('Jumping over a memory makes you miss it!', W / 2, 340, 24);
    write('SPACE = jump      Press any key to start', W / 2, 410, 26);
  } else if (game.gameOver && now - lastFrameTime > 800) {   // wait a moment so you see what happened
    darken();
    write('GAME OVER', W / 2, 225, 76);
    write('Memories collected: ' + game.score, W / 2, 295, 34);
    write('Press R to play again', W / 2, 360, 26);
  }
}

function drawPlayer(now, f, tiles) {
  const p = game.player;
  const distance = (game.frame + f) * TILE;           // how far we have run (in pixels)
  let img = runImgs[Math.floor(distance / 25) % 8];   // a new running picture every 25 pixels
  let y = GROUND_Y;                                   // bottom of the feet

  if (!started) img = standImg;                       // title screen: just stand
  if (p.isJumping()) {
    const t = p.jumpProgress(f);                      // 0 to 1 through the jump
    y -= Math.sin(t * Math.PI) * JUMP_HEIGHT;         // go up, then come down
    img = t < 0.5 ? jumpUpImg : jumpDownImg;
  }
  if (game.gameOver) {
    const t = (now - lastFrameTime) / 1000;           // seconds since we were hit
    if (tiles[p.position] === 'C') y += t * t * 900;  // fall into the cliff
    else if (t < 1 && Math.floor(t * 8) % 2 === 0) return;   // blink after a monster hit
  }
  ctx.drawImage(img, PLAYER_X - 58, y - 130, 117, 130);
}

function write(text, x, y, size, align = 'center') {
  ctx.font = size + 'px "Trebuchet MS", "Segoe UI", sans-serif';
  ctx.textAlign = align;
  ctx.fillStyle = '#f0ecff';
  ctx.shadowColor = '#8f7bff';
  ctx.shadowBlur = 16;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}

function darken() {
  ctx.fillStyle = 'rgba(4, 5, 22, 0.6)';
  ctx.fillRect(0, 0, W, H);
}
