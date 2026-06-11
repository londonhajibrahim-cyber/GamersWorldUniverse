const canvas = document.getElementById('tetris-canvas');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreElement = document.getElementById('score');
const levelElement = document.getElementById('level');
const linesElement = document.getElementById('lines');
const overlay = document.getElementById('game-overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySubtitle = document.getElementById('overlay-subtitle');

const ROWS = 20;
const COLS = 10;
const BLOCK_SIZE = 30; // 300px / 10 cols

ctx.scale(BLOCK_SIZE, BLOCK_SIZE);

// "Minecraft" Ore color mapping
const COLORS = [
    null,
    { base: '#39c5bb', spec: '#ffffff' }, // 1: Diamond (Cyan/White specs)
    { base: '#ff0000', spec: '#ff9999' }, // 2: Redstone (Red/Pink specs)
    { base: '#ffd700', spec: '#ffffff' }, // 3: Gold (Yellow/White specs)
    { base: '#222222', spec: '#000000' }, // 4: Coal (Dark Grey/Black specs)
    { base: '#00ff00', spec: '#aaffaa' }, // 5: Emerald (Green/Light Green specs)
    { base: '#0000ff', spec: '#6666ff' }, // 6: Lapis Lazuli (Blue/Light Blue specs)
    { base: '#e5e4e2', spec: '#ffffff' }, // 7: Iron (Light Grey/White specs)
    { base: '#b87333', spec: '#e6a87c' }  // 8: Copper (Bronze/Light Bronze specs)
];

// Tetromino definitions (base shapes with 1s)
const PIECES = [
    [[1,1,1,1]], // I (4-block straight horizontal)
    [[1],[1],[1],[1]], // 4-block straight vertical (y axis)
    [[1,1,1]],   // 3-block straight
    [[1]],       // 1-block single
    [[1,0,0], [1,1,1]], // J
    [[0,0,1], [1,1,1]], // L
    [[1,1,1], [1,0,0]], // Upside-down L
    [[1,1], [1,1]], // O
    [[0,1,1], [1,1,0]], // S
    [[0,1,0], [1,1,1]], // T
    [[1,1,1], [0,1,0]], // Upside-down T
    [[1,1,0], [0,1,1]]  // Z
];

let board = [];
let player = {
    pos: {x: 0, y: 0},
    matrix: null,
    shapeType: 0,
    oreType: 1,
    score: 0,
    lines: 0,
    level: 1
};
let nextPiece = null;
let dropCounter = 0;
let dropInterval = 1000;
let lastTime = 0;
let gameState = 'START'; // START, PLAYING, GAMEOVER
let animationId;

function createMatrix(w, h) {
    const matrix = [];
    while (h--) {
        matrix.push(new Array(w).fill(0));
    }
    return matrix;
}

function createPiece() {
    const shapeType = Math.floor(Math.random() * PIECES.length);
    const oreType = Math.floor(Math.random() * 8) + 1; // 1 to 8
    const baseShape = PIECES[shapeType];
    
    // Create a new matrix with the oreType color
    const matrix = [];
    for(let y=0; y<baseShape.length; y++) {
        const row = [];
        for(let x=0; x<baseShape[y].length; x++) {
            row.push(baseShape[y][x] ? oreType : 0);
        }
        matrix.push(row);
    }
    return { matrix, shapeType, oreType };
}

function drawBlock(context, x, y, value, size = 1) {
    const ore = COLORS[value];
    if (!ore) return;
    
    // Base color (Stone grey background for ores)
    context.fillStyle = '#7d7d7d';
    context.fillRect(x, y, size, size);
    
    // Top face highlight
    context.fillStyle = 'rgba(255, 255, 255, 0.4)';
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + size, y);
    context.lineTo(x + size * 0.8, y + size * 0.2);
    context.lineTo(x + size * 0.2, y + size * 0.2);
    context.fill();
    
    // Left face highlight
    context.fillStyle = 'rgba(255, 255, 255, 0.15)';
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + size * 0.2, y + size * 0.2);
    context.lineTo(x + size * 0.2, y + size * 0.8);
    context.lineTo(x, y + size);
    context.fill();
    
    // Right face shadow
    context.fillStyle = 'rgba(0, 0, 0, 0.4)';
    context.beginPath();
    context.moveTo(x + size, y);
    context.lineTo(x + size, y + size);
    context.lineTo(x + size * 0.8, y + size * 0.8);
    context.lineTo(x + size * 0.8, y + size * 0.2);
    context.fill();
    
    // Bottom face shadow
    context.fillStyle = 'rgba(0, 0, 0, 0.6)';
    context.beginPath();
    context.moveTo(x, y + size);
    context.lineTo(x + size * 0.2, y + size * 0.8);
    context.lineTo(x + size * 0.8, y + size * 0.8);
    context.lineTo(x + size, y + size);
    context.fill();

    // Ore specs
    context.fillStyle = ore.base;
    context.fillRect(x + size * 0.3, y + size * 0.3, size * 0.2, size * 0.2);
    context.fillRect(x + size * 0.6, y + size * 0.5, size * 0.2, size * 0.2);
    context.fillRect(x + size * 0.3, y + size * 0.7, size * 0.2, size * 0.2);
    
    // Spec highlights
    context.fillStyle = ore.spec;
    context.fillRect(x + size * 0.35, y + size * 0.35, size * 0.08, size * 0.08);
    context.fillRect(x + size * 0.65, y + size * 0.55, size * 0.08, size * 0.08);
    context.fillRect(x + size * 0.35, y + size * 0.75, size * 0.08, size * 0.08);
    
    // Outer border
    context.strokeStyle = 'rgba(0, 0, 0, 0.8)';
    context.lineWidth = size * 0.05;
    context.strokeRect(x, y, size, size);
}

function drawMatrix(matrix, offset, context, isNext = false) {
    matrix.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                if (isNext) {
                    // Next piece canvas uses different scaling
                    drawBlock(context, x * 30 + offset.x, y * 30 + offset.y, value, 30);
                } else {
                    drawBlock(context, x + offset.x, y + offset.y, value, 1);
                }
            }
        });
    });
}

function drawNextPiece() {
    nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    if (!nextPiece) return;
    
    // Center the piece
    const offsetX = (nextCanvas.width - nextPiece.matrix[0].length * 30) / 2;
    const offsetY = (nextCanvas.height - nextPiece.matrix.length * 30) / 2;
    
    drawMatrix(nextPiece.matrix, {x: offsetX, y: offsetY}, nextCtx, true);
}

function draw() {
    // Clear background
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw background grid lines (Neon synthwave effect)
    ctx.strokeStyle = 'rgba(188, 19, 254, 0.2)';
    ctx.lineWidth = 0.02;
    for(let i=0; i<COLS; i++) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, ROWS);
        ctx.stroke();
    }
    for(let i=0; i<ROWS; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(COLS, i);
        ctx.stroke();
    }

    drawMatrix(board, {x: 0, y: 0}, ctx);
    drawMatrix(player.matrix, player.pos, ctx);
}

function merge(board, player) {
    player.matrix.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                board[y + player.pos.y][x + player.pos.x] = value;
            }
        });
    });
}

function collide(board, player) {
    const [m, o] = [player.matrix, player.pos];
    for (let y = 0; y < m.length; ++y) {
        for (let x = 0; x < m[y].length; ++x) {
            if (m[y][x] !== 0 &&
               (board[y + o.y] && board[y + o.y][x + o.x]) !== 0) {
                return true;
            }
        }
    }
    return false;
}

function playerDrop() {
    player.pos.y++;
    if (collide(board, player)) {
        player.pos.y--;
        merge(board, player);
        
        // Sand Tetris: make all floating blocks fall to the bottom
        resolveGravity();
        
        playerReset();
        arenaSweep();
    }
    dropCounter = 0;
}

function playerMove(dir) {
    player.pos.x += dir;
    if (collide(board, player)) {
        player.pos.x -= dir;
    }
}

function playerReset() {
    if (!nextPiece) nextPiece = createPiece();
    player.matrix = nextPiece.matrix;
    player.shapeType = nextPiece.shapeType;
    player.oreType = nextPiece.oreType;
    
    nextPiece = createPiece();
    drawNextPiece();
    
    player.pos.y = 0;
    player.pos.x = (Math.floor(COLS / 2)) - (Math.floor(player.matrix[0].length / 2));
    
    if (collide(board, player)) {
        gameOver();
    }
}

function playerRotate() {
    const pos = player.pos.x;
    let offset = 1;
    rotate(player.matrix);
    while (collide(board, player)) {
        player.pos.x += offset;
        offset = -(offset + (offset > 0 ? 1 : -1));
        if (offset > player.matrix[0].length) {
            // Undo rotation
            rotate(player.matrix, -1);
            player.pos.x = pos;
            return;
        }
    }
}

function playerShiftShape() {
    if (!player.matrix) return;
    
    const oldMatrix = player.matrix;
    const oldShapeType = player.shapeType;
    
    // Cycle to next shape
    player.shapeType = (player.shapeType + 1) % PIECES.length;
    const baseShape = PIECES[player.shapeType];
    
    const matrix = [];
    for(let y=0; y<baseShape.length; y++) {
        const row = [];
        for(let x=0; x<baseShape[y].length; x++) {
            row.push(baseShape[y][x] ? player.oreType : 0);
        }
        matrix.push(row);
    }
    
    player.matrix = matrix;
    
    // Revert if collision
    if (collide(board, player)) {
        player.matrix = oldMatrix;
        player.shapeType = oldShapeType;
    }
}

function rotate(matrix, dir = 1) {
    for (let y = 0; y < matrix.length; ++y) {
        for (let x = 0; x < y; ++x) {
            [matrix[x][y], matrix[y][x]] = [matrix[y][x], matrix[x][y]];
        }
    }
    if (dir > 0) {
        matrix.forEach(row => row.reverse());
    } else {
        matrix.reverse();
    }
}

function resolveGravity() {
    let fell = false;
    for (let x = 0; x < board[0].length; x++) {
        let writeY = board.length - 1;
        for (let y = board.length - 1; y >= 0; y--) {
            if (board[y][x] !== 0) {
                if (writeY !== y) {
                    board[writeY][x] = board[y][x];
                    board[y][x] = 0;
                    fell = true;
                }
                writeY--;
            }
        }
    }
    return fell;
}

function arenaSweep() {
    let totalLines = 0;
    let keepSweeping = true;
    
    while(keepSweeping) {
        keepSweeping = false;
        let rowCount = 0;
        
        outer: for (let y = board.length - 1; y > 0; --y) {
            for (let x = 0; x < board[y].length; ++x) {
                if (board[y][x] === 0) {
                    continue outer;
                }
            }
            const row = board.splice(y, 1)[0].fill(0);
            board.unshift(row);
            ++y;
            rowCount++;
        }
        
        if (rowCount > 0) {
            totalLines += rowCount;
            // After clearing lines, resolve gravity to let floating blocks fall
            if (resolveGravity()) {
                // If blocks fell, there might be new lines formed (cascading)
                keepSweeping = true;
            }
        }
    }
    
    if (totalLines > 0) {
        player.lines += totalLines;
        
        // Calculate score safely if massive cascade happens
        const multiplier = [0, 40, 100, 300, 1200];
        const scoreToAdd = (totalLines < multiplier.length ? multiplier[totalLines] : 1200 + (totalLines - 4) * 500);
        player.score += scoreToAdd * player.level;
        
        player.level = Math.floor(player.lines / 10) + 1;
        dropInterval = Math.max(100, 1000 - (player.level - 1) * 100);
        updateScore();
    }
}

function updateScore() {
    scoreElement.innerText = player.score;
    levelElement.innerText = player.level;
    linesElement.innerText = player.lines;
}

function gameOver() {
    gameState = 'GAMEOVER';
    overlayTitle.innerText = 'GAME OVER';
    overlaySubtitle.innerText = 'Press SPACE to restart';
    overlay.classList.remove('hidden');
    cancelAnimationFrame(animationId);
}

function resetGame() {
    board = createMatrix(COLS, ROWS);
    player.score = 0;
    player.lines = 0;
    player.level = 1;
    dropInterval = 1000;
    updateScore();
    nextPiece = null;
    playerReset();
}

function startGame() {
    if (gameState === 'PLAYING') return;
    
    if (gameState === 'GAMEOVER' || gameState === 'START') {
        resetGame();
    }
    
    gameState = 'PLAYING';
    overlay.classList.add('hidden');
    lastTime = performance.now();
    update();
}

function update(time = 0) {
    if (gameState !== 'PLAYING') return;
    
    const deltaTime = time - lastTime;
    lastTime = time;
    
    dropCounter += deltaTime;
    if (dropCounter > dropInterval) {
        playerDrop();
    }
    
    draw();
    animationId = requestAnimationFrame(update);
}

// Input handling
document.addEventListener('keydown', event => {
    if (event.code === 'Space') {
        startGame();
        event.preventDefault();
        return;
    }
    
    if (gameState !== 'PLAYING') return;
    
    // Prevent default scrolling for arrow keys
    if ([37, 38, 39, 40].includes(event.keyCode)) {
        event.preventDefault();
    }
    
    switch(event.keyCode) {
        case 37: // Left
            playerMove(-1);
            break;
        case 39: // Right
            playerMove(1);
            break;
        case 40: // Down
            playerDrop();
            break;
        case 38: // Up
            playerRotate();
            break;
        case 67: // 'C' key
            playerShiftShape();
            break;
    }
});

// Initial draw (just background)
board = createMatrix(COLS, ROWS);
draw();
