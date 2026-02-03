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
        lastRoundResult = { winner: null, winning_bid: 0, all_bids: bids };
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
    
    // If all players have bid, resolve the round
    if (Object.keys(gameState.bids).length === Object.keys(gameState.players).length) {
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
    // Don't leak other players' portfolios, just the count
     for(const player in publicState.players){
        publicState.players[player].portfolio_count = publicState.players[player].portfolio.length;
        delete publicState.players[player].portfolio;
    }
    delete publicState.artworks; // Don't leak the upcoming artworks
    return publicState;
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Art Auction API server running on port ${PORT}`);
    initializeGame(); // Start a game by default when the server boots
});
