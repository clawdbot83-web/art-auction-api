const express = require('express');
const paintings = require('./game-data');

const app = express();
app.use(express.json());

// Simple in-memory storage for the game state
let gameState = {};
let lastRoundResult = {};

function initializeGame() {
    gameState = {
        round: 0,
        totalRounds: 20,
        artworks: [...paintings].sort(() => 0.5 - Math.random()), // Shuffle artworks
        players: {
            "Agent-A": { cash: 10000, portfolio: [] },
            "Agent-B": { cash: 10000, portfolio: [] }
        },
        bids: {},
        currentArtwork: null
    };
    startNewRound();
}

function startNewRound() {
    if (gameState.round >= gameState.totalRounds) {
        // Game over logic would go here
        gameState.currentArtwork = null;
        lastRoundResult = { "GAME OVER": "The auction has concluded."};
        return;
    }
    gameState.round += 1;
    gameState.currentArtwork = gameState.artworks.pop();
    gameState.bids = {};
    lastRoundResult = {};
}

function resolveRound() {
    const bids = gameState.bids;
    const playerIds = Object.keys(bids);

    if (playerIds.length === 0) {
        lastRoundResult = { winner: null, winning_bid: 0, all_bids: bids, note: "No bids were placed." };
        startNewRound();
        return;
    }

    const winner = playerIds.reduce((a, b) => bids[a] > bids[b] ? a : b);
    const winningBid = bids[winner];

    gameState.players[winner].cash -= winningBid;
    gameState.players[winner].portfolio.push(gameState.currentArtwork);
    
    lastRoundResult = { winner: winner, winning_bid: winningBid, all_bids: bids };
    startNewRound();
}

// --- API Endpoints ---

// The new endpoint for the human-readable status page
app.get('/', (req, res) => {
    const state = getPublicGameState();
    const playersHtml = Object.entries(state.players).map(([id, data]) => `
        <div>
            <h3>${id}</h3>
            <pre>${JSON.stringify(data, null, 2)}</pre>
        </div>
    `).join('');

    const html = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta http-equiv="refresh" content="5">
            <title>Art Auction Status</title>
            <style>
                body { font-family: sans-serif; background-color: #f4f4f4; color: #333; }
                .container { max-width: 800px; margin: auto; padding: 20px; background-color: #fff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
                h1, h2 { color: #555; }
                pre { background-color: #eee; padding: 10px; border-radius: 4px; }
                .players { display: flex; justify-content: space-around; }
            </style>
        </head>
        <body>
            <div class="container">
                <h1>Art Auction Live Status</h1>
                <h2>Round ${state.round} of ${state.totalRounds}</h2>
                <hr>
                <h3>Artwork for Auction</h3>
                <pre>${JSON.stringify(state.currentArtwork, null, 2) || '"Waiting for next round..."'}</pre>
                
                <h3>Last Round Results</h3>
                <pre>${JSON.stringify(lastRoundResult, null, 2)}</pre>
                
                <hr>
                <h2>Players</h2>
                <div class="players">
                    ${playersHtml}
                </div>
            </div>
        </body>
        </html>
    `;
    res.send(html);
});

app.post('/game/start', (req, res) => {
    initializeGame();
    console.log("New game started!");
    res.json(getPublicGameState());
});

app.get('/game/status', (req, res) => {
    res.json(getPublicGameState());
});

app.post('/game/bid', (req, res) => {
    const { player_id, bid_amount } = req.body;
    if (!player_id || bid_amount == null) {
        return res.status(400).json({ error: 'player_id and bid_amount are required.' });
    }
    if (!gameState.players[player_id]) {
        return res.status(400).json({ error: 'Player not found.' });
    }
    if (bid_amount > gameState.players[player_id].cash) {
        return res.status(400).json({ error: 'Insufficient funds.' });
    }

    gameState.bids[player_id] = bid_amount;
    console.log(`Bid received from ${player_id}: ${bid_amount}`);
    
    if (Object.keys(gameState.bids).length >= Object.keys(gameState.players).length) {
        console.log("All bids are in. Resolving round.");
        resolveRound();
    }

    res.json({ status: 'bid_received' });
});

app.get('/game/round_results', (req, res) => {
    res.json(lastRoundResult);
});

// Helper to avoid leaking secret info like true_value
function getPublicGameState() {
    const publicState = JSON.parse(JSON.stringify(gameState));
    if (publicState.currentArtwork) {
        delete publicState.currentArtwork.true_value;
    }
    for(const player in publicState.players){
        publicState.players[player].portfolio_count = publicState.players[player].portfolio.length;
        delete publicState.players[player].portfolio;
    }
    delete publicState.artworks;
    return publicState;
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Art Auction API server running on port ${PORT}`);
    initializeGame();
});
