const config = {
    type: Phaser.AUTO,
    width: 400,
    height: 520, // Increased height to accommodate the reset UI comfortably
    parent: 'game-container',
    backgroundColor: '#b0b0b0', // Retro gray Windows UI
    scene: { create: create }
};

const game = new Phaser.Game(config);

const GRID_ROWS = 8;
const GRID_COLS = 8;
const TILE_SIZE = 45;
const TOTAL_MINES = 10;

let matrix = [];
let gameOver = false;
let statusText;
let gridContainer;
let audioContext;

function create() {
    // Initialize Web Audio API for synthetic sound generation
    audioContext = new (window.AudioContext || window.webkitAudioContext)();

    // --- 1. DRAW WINDOWS RETRO INTERFACE HUD ---
    let header = this.add.graphics();
    header.fillStyle(0x707070, 1);
    header.fillRect(10, 10, 380, 50);
    
    statusText = this.add.text(200, 35, '😊 PLAYING', { 
        font: 'bold 16px Arial', 
        fill: '#ffffff' 
    }).setOrigin(0.5);

    // --- 2. ADD INTERACTIVE PLAY AGAIN BUTTON ---
    // Draw a raised button box below the grid header
    let btnG = this.add.graphics();
    btnG.fillStyle(0xc0c0c0, 1);
    btnG.fillRect(0, 0, 140, 35);
    btnG.lineStyle(2, 0xffffff, 1); // Highlight border
    btnG.strokeLineShape(new Phaser.Geom.Line(0, 0, 140, 0));
    btnG.strokeLineShape(new Phaser.Geom.Line(0, 0, 0, 35));
    btnG.lineStyle(2, 0x555555, 1); // Shadow border
    btnG.strokeLineShape(new Phaser.Geom.Line(140, 0, 140, 35));
    btnG.strokeLineShape(new Phaser.Geom.Line(0, 35, 140, 35));
    btnG.generateTexture('restartBtn', 140, 35);
    btnG.destroy();

    // Render the interactive button object
    let restartBtn = this.add.image(200, 485, 'restartBtn').setInteractive();
    let restartText = this.add.text(200, 485, '🔄 Play Again', { 
        font: 'bold 14px Arial', 
        fill: '#000000' 
    }).setOrigin(0.5);

    // Make the button hover & click responsive
    restartBtn.on('pointerover', () => restartBtn.setTint(0xe0e0e0));
    restartBtn.on('pointerout', () => restartBtn.clearTint());
    restartBtn.on('pointerdown', () => {
        playSound('click');
        this.scene.restart(); // Seamless engine room reset
        gameOver = false;
    });

    // Create a container to center our grid block safely
    gridContainer = this.add.container(20, 80);

    // --- 3. INITIALIZE LOGIC GRID MATRIX ---
    for (let r = 0; r < GRID_ROWS; r++) {
        matrix[r] = [];
        for (let c = 0; c < GRID_COLS; c++) {
            matrix[r][c] = {
                row: r,
                col: c,
                isMine: false,
                isRevealed: false,
                neighborMineCount: 0,
                tileGraphics: null
            };
        }
    }

    // --- 4. PLANT MINES RANDOMLY ---
    let plantedMines = 0;
    while (plantedMines < TOTAL_MINES) {
        let randomRow = Phaser.Math.Between(0, GRID_ROWS - 1);
        let randomCol = Phaser.Math.Between(0, GRID_COLS - 1);
        
        if (!matrix[randomRow][randomCol].isMine) {
            matrix[randomRow][randomCol].isMine = true;
            plantedMines++;
        }
    }

    // --- 5. CALCULATE ADJACENT NEIGHBOR COUNTS ---
    for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
            if (matrix[r][c].isMine) continue;
            matrix[r][c].neighborMineCount = countSurroundingMines(r, c);
        }
    }

    // --- 6. RENDER GAME BOARD VISUAL TILE SHAPES ---
    for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
            let cell = matrix[r][c];
            let x = c * TILE_SIZE;
            let y = r * TILE_SIZE;

            let tileG = this.add.graphics();
            tileG.fillStyle(0xd8d8d8, 1);
            tileG.fillRect(2, 2, TILE_SIZE - 4, TILE_SIZE - 4);
            tileG.lineStyle(2, 0xffffff, 1);
            tileG.strokeLineShape(new Phaser.Geom.Line(0, 0, TILE_SIZE, 0));
            tileG.strokeLineShape(new Phaser.Geom.Line(0, 0, 0, TILE_SIZE));
            tileG.lineStyle(2, 0x808080, 1);
            tileG.strokeLineShape(new Phaser.Geom.Line(TILE_SIZE, 0, TILE_SIZE, TILE_SIZE));
            tileG.strokeLineShape(new Phaser.Geom.Line(0, TILE_SIZE, TILE_SIZE, TILE_SIZE));

            let key = `tile_${r}_${c}`;
            tileG.generateTexture(key, TILE_SIZE, TILE_SIZE);
            tileG.destroy();

            let tileSprite = this.add.image(x + TILE_SIZE/2, y + TILE_SIZE/2, key).setInteractive();
            cell.tileGraphics = tileSprite;

            tileSprite.on('pointerdown', () => handleCellClick(this, cell));
            gridContainer.add(tileSprite);
        }
    }
}

// --- 7. CORE RECURSIVE SWEEP LOGIC ---
function handleCellClick(scene, cell) {
    if (gameOver || cell.isRevealed) return;

    cell.isRevealed = true;
    cell.tileGraphics.setTint(0x999999); // Sunken aesthetic look

    if (cell.isMine) {
        gameOver = true;
        statusText.setText('💥 GAME OVER! YOU HIT A MINE');
        playSound('explosion'); // Trigger failure audio node
        revealAllMines(scene);
        return;
    }

    // Trigger standard safety click blip audio
    playSound('reveal');

    if (cell.neighborMineCount > 0) {
        let colors = ['#0000ff', '#007b00', '#ff0000', '#00007b', '#7b0000', '#007b7b', '#000000', '#7b7b7b'];
        let choiceColor = colors[cell.neighborMineCount - 1] || '#ffffff';
        
        scene.add.text(cell.tileGraphics.x + 10, cell.tileGraphics.y + 60, cell.neighborMineCount, {
            font: 'bold 20px Courier New',
            fill: choiceColor
        }).setOrigin(0.5);
    } else {
        // Cascade expansion algorithm
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                let nr = cell.row + dr;
                let nc = cell.col + dc;
                if (nr >= 0 && nr < GRID_ROWS && nc >= 0 && nc < GRID_COLS) {
                    handleCellClick(scene, matrix[nr][nc]);
                }
            }
        }
    }

    checkWinCondition();
}

// --- 8. SYNTHETIC PROCEDURAL SOUND EFFECTS CHIPS ---
function playSound(type) {
    if (!audioContext) return;
    
    // Resume audio context if the browser put it to sleep to save battery power
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }

    let osc = audioContext.createOscillator();
    let gain = audioContext.createGain();
    osc.connect(gain);
    gain.connect(audioContext.destination);

    if (type === 'reveal') {
        // High crisp procedural pop blip sound
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, audioContext.currentTime);
        osc.frequency.exponentialRampToValueAtTime(150, audioContext.currentTime + 0.08);
        gain.gain.setValueAtTime(0.15, audioContext.currentTime);
        gain.gain.linearRampToValueAtTime(0, audioContext.currentTime + 0.08);
        osc.start();
        osc.stop(audioContext.currentTime + 0.08);
    } 
    else if (type === 'explosion') {
        // Deep low frequency noise distortion wave simulation
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(120, audioContext.currentTime);
        osc.frequency.linearRampToValueAtTime(10, audioContext.currentTime + 0.5);
        gain.gain.setValueAtTime(0.4, audioContext.currentTime);
        gain.gain.linearRampToValueAtTime(0, audioContext.currentTime + 0.5);
        osc.start();
        osc.stop(audioContext.currentTime + 0.5);
    } 
    else if (type === 'win') {
        // Upward arpeggio chord chime sequence
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(300, audioContext.currentTime);
        osc.frequency.setValueAtTime(450, audioContext.currentTime + 0.1);
        osc.frequency.setValueAtTime(600, audioContext.currentTime + 0.2);
        gain.gain.setValueAtTime(0.2, audioContext.currentTime);
        gain.gain.linearRampToValueAtTime(0, audioContext.currentTime + 0.35);
        osc.start();
        osc.stop(audioContext.currentTime + 0.35);
    }
    else if (type === 'click') {
        // Tiny structural clean mechanical tactile click blip
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, audioContext.currentTime);
        gain.gain.setValueAtTime(0.1, audioContext.currentTime);
        gain.gain.linearRampToValueAtTime(0, audioContext.currentTime + 0.03);
        osc.start();
        osc.stop(audioContext.currentTime + 0.03);
    }
}

// --- 9. HELPER GRID SYSTEM ARITHMETIC ---
function countSurroundingMines(row, col) {
    let count = 0;
    for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
            let nr = row + dr;
            let nc = col + dc;
            if (nr >= 0 && nr < GRID_ROWS && nc >= 0 && nc < GRID_COLS) {
                if (matrix[nr][nc].isMine) count++;
            }
        }
    }
    return count;
}

function revealAllMines(scene) {
    for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
            if (matrix[r][c].isMine) {
                matrix[r][c].tileGraphics.setTint(0xff3333);
                scene.add.text(matrix[r][c].tileGraphics.x + 12, matrix[r][c].tileGraphics.y + 62, '💣', { font: '14px Arial' }).setOrigin(0.5);
            }
        }
    }
}

function checkWinCondition() {
    let unrevealedSafeCells = 0;
    for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
            if (!matrix[r][c].isMine && !matrix[r][c].isRevealed) {
                unrevealedSafeCells++;
            }
        }
    }
    if (unrevealedSafeCells === 0 && !gameOver) {
        gameOver = true;
        statusText.setText('😎 CONGRATULATIONS! YOU WIN');
        playSound('win');
    }
}