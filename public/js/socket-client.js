/**
 * Socket.io Client Wrapper for WebQuest Arena
 * Provides a clean abstraction layer with event constants, connection management,
 * error handling, and automatic reconnection with exponential backoff.
 */

// Event name constants to avoid magic strings
const SocketEvents = {
    // Host events (emit)
    SESSION_CREATE: 'session:create',
    SESSION_START: 'session:start',
    SESSION_PAUSE: 'session:pause',
    SESSION_RESUME: 'session:resume',
    SESSION_END: 'session:end',
    PLAYER_KICK: 'player:kick',

    // Player events (emit)
    PLAYER_JOIN: 'player:join',
    PLAYER_ANSWER: 'player:answer',
    PLAYER_REALM_COMPLETE: 'player:realm:complete',
    PLAYER_FINISH: 'player:finish',
    PLAYER_RECONNECT: 'player:reconnect',
    PLAYER_LEAVE: 'player:leave',

    // Race position events (emit)
    RACE_POSITIONS_REQUEST: 'race:positions:request',

    // Server broadcast events (listen)
    GAME_START: 'game:start',
    GAME_PAUSE: 'game:pause',
    GAME_RESUME: 'game:resume',
    GAME_END: 'game:end',
    LEADERBOARD_UPDATE: 'leaderboard:update',
    PLAYER_XP: 'player:xp',
    PLAYER_JOINED: 'player:joined',
    PLAYER_PROGRESS: 'player:progress',
    PLAYER_FINISHED: 'player:finished',
    PLAYER_DISCONNECTED: 'player:disconnected',
    PLAYER_RECONNECTED: 'player:reconnected',
    PLAYER_TIMEOUT: 'player:timeout',
    PLAYER_KICKED: 'player:kicked',
    PLAYER_LEFT: 'player:left',
    LOBBY_PLAYERS: 'lobby:players',
    REALM_COMPLETE: 'realm:complete',

    // Race position sync events (listen)
    RACE_POSITION_UPDATE: 'race:position:update',
    RACE_REALM_COMPLETE: 'race:realm:complete',
    RACE_PLAYER_FINISHED: 'race:player:finished'
};

// Connection states
const ConnectionState = {
    DISCONNECTED: 'disconnected',
    CONNECTING: 'connecting',
    CONNECTED: 'connected',
    RECONNECTING: 'reconnecting'
};

/**
 * WebQuest Socket Client
 * Wraps Socket.io with additional features for the game
 */
class WebQuestSocket {
    constructor(options = {}) {
        this.socket = null;
        this.connectionState = ConnectionState.DISCONNECTED;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = options.maxReconnectAttempts || 10;
        this.baseReconnectDelay = options.baseReconnectDelay || 1000;
        this.maxReconnectDelay = options.maxReconnectDelay || 30000;
        this.connectionListeners = [];
        this.pendingCallbacks = new Map();
        this.callbackTimeout = options.callbackTimeout || 10000;
        this.debug = options.debug || false;
    }

    /**
     * Initialize the socket connection
     * @param {Object} socketOptions - Options to pass to socket.io
     * @returns {WebQuestSocket} this instance for chaining
     */
    connect(socketOptions = {}) {
        if (this.socket && this.socket.connected) {
            this.log('Already connected');
            return this;
        }

        this.connectionState = ConnectionState.CONNECTING;
        this.notifyConnectionListeners();

        this.socket = io(socketOptions);

        this.socket.on('connect', () => {
            this.log('Connected to server');
            this.connectionState = ConnectionState.CONNECTED;
            this.reconnectAttempts = 0;
            this.notifyConnectionListeners();
        });

        this.socket.on('disconnect', (reason) => {
            this.log('Disconnected:', reason);
            this.connectionState = ConnectionState.DISCONNECTED;
            this.notifyConnectionListeners();

            // Socket.io handles automatic reconnection, but we track the state
            if (reason === 'io server disconnect') {
                // Server initiated disconnect, need manual reconnect
                this.scheduleReconnect();
            }
        });

        this.socket.on('connect_error', (error) => {
            this.log('Connection error:', error.message);
            this.connectionState = ConnectionState.RECONNECTING;
            this.reconnectAttempts++;
            this.notifyConnectionListeners();
        });

        this.socket.io.on('reconnect', (attemptNumber) => {
            this.log('Reconnected after', attemptNumber, 'attempts');
            this.connectionState = ConnectionState.CONNECTED;
            this.reconnectAttempts = 0;
            this.notifyConnectionListeners();
        });

        this.socket.io.on('reconnect_attempt', (attemptNumber) => {
            this.log('Reconnect attempt', attemptNumber);
            this.connectionState = ConnectionState.RECONNECTING;
            this.notifyConnectionListeners();
        });

        this.socket.io.on('reconnect_failed', () => {
            this.log('Reconnection failed after max attempts');
            this.connectionState = ConnectionState.DISCONNECTED;
            this.notifyConnectionListeners();
        });

        return this;
    }

    /**
     * Manually trigger a reconnection attempt
     */
    scheduleReconnect() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            this.log('Max reconnect attempts reached');
            return;
        }

        const delay = Math.min(
            this.baseReconnectDelay * Math.pow(2, this.reconnectAttempts),
            this.maxReconnectDelay
        );

        this.log('Scheduling reconnect in', delay, 'ms');

        setTimeout(() => {
            if (this.connectionState === ConnectionState.DISCONNECTED) {
                this.socket.connect();
            }
        }, delay);
    }

    /**
     * Disconnect from the server
     */
    disconnect() {
        if (this.socket) {
            this.socket.disconnect();
            this.connectionState = ConnectionState.DISCONNECTED;
            this.notifyConnectionListeners();
        }
    }

    /**
     * Check if currently connected
     * @returns {boolean}
     */
    isConnected() {
        return this.socket && this.socket.connected;
    }

    /**
     * Get current connection state
     * @returns {string} ConnectionState value
     */
    getConnectionState() {
        return this.connectionState;
    }

    /**
     * Register a connection state listener
     * @param {Function} listener - Callback receiving (state, socket) args
     * @returns {Function} Unsubscribe function
     */
    onConnectionChange(listener) {
        this.connectionListeners.push(listener);
        // Immediately notify of current state
        listener(this.connectionState, this.socket);

        return () => {
            const index = this.connectionListeners.indexOf(listener);
            if (index > -1) {
                this.connectionListeners.splice(index, 1);
            }
        };
    }

    /**
     * Notify all connection listeners of state change
     */
    notifyConnectionListeners() {
        this.connectionListeners.forEach(listener => {
            try {
                listener(this.connectionState, this.socket);
            } catch (e) {
                console.error('[WebQuestSocket] Connection listener error:', e);
            }
        });
    }

    /**
     * Emit an event to the server
     * @param {string} event - Event name
     * @param {Object} data - Data to send
     * @param {Function} callback - Optional callback for acknowledgment
     * @param {number} timeout - Optional custom timeout in ms
     * @returns {Promise} Resolves with server response or rejects on timeout/error
     */
    emit(event, data = {}, callback = null, timeout = null) {
        if (!this.socket) {
            const error = new Error('Socket not initialized');
            if (callback) callback({ success: false, error: error.message });
            return Promise.reject(error);
        }

        if (!this.isConnected()) {
            const error = new Error('Socket not connected');
            if (callback) callback({ success: false, error: error.message });
            return Promise.reject(error);
        }

        this.log('Emitting:', event, data);

        return new Promise((resolve, reject) => {
            const timeoutMs = timeout || this.callbackTimeout;
            let timeoutId = null;
            let resolved = false;

            const handleResponse = (response) => {
                if (resolved) return;
                resolved = true;

                if (timeoutId) clearTimeout(timeoutId);

                this.log('Response for', event, ':', response);

                if (callback) callback(response);

                if (response && response.success === false) {
                    reject(new Error(response.error || 'Request failed'));
                } else {
                    resolve(response);
                }
            };

            // Set up timeout
            timeoutId = setTimeout(() => {
                if (!resolved) {
                    resolved = true;
                    const error = new Error(`Request timeout for ${event}`);
                    this.log('Timeout:', event);
                    if (callback) callback({ success: false, error: error.message });
                    reject(error);
                }
            }, timeoutMs);

            // Emit with callback
            this.socket.emit(event, data, handleResponse);
        });
    }

    /**
     * Emit an event without expecting a response
     * @param {string} event - Event name
     * @param {Object} data - Data to send
     */
    emitFire(event, data = {}) {
        if (!this.socket || !this.isConnected()) {
            this.log('Cannot emit (not connected):', event);
            return;
        }
        this.log('Emitting (fire):', event, data);
        this.socket.emit(event, data);
    }

    /**
     * Listen for an event from the server
     * @param {string} event - Event name
     * @param {Function} handler - Event handler
     * @returns {Function} Unsubscribe function
     */
    on(event, handler) {
        if (!this.socket) {
            console.error('[WebQuestSocket] Cannot listen - socket not initialized');
            return () => {};
        }

        const wrappedHandler = (data) => {
            this.log('Received:', event, data);
            try {
                handler(data);
            } catch (e) {
                console.error(`[WebQuestSocket] Handler error for ${event}:`, e);
            }
        };

        this.socket.on(event, wrappedHandler);

        return () => {
            this.socket.off(event, wrappedHandler);
        };
    }

    /**
     * Listen for an event once
     * @param {string} event - Event name
     * @param {Function} handler - Event handler
     */
    once(event, handler) {
        if (!this.socket) {
            console.error('[WebQuestSocket] Cannot listen - socket not initialized');
            return;
        }

        const wrappedHandler = (data) => {
            this.log('Received (once):', event, data);
            try {
                handler(data);
            } catch (e) {
                console.error(`[WebQuestSocket] Handler error for ${event}:`, e);
            }
        };

        this.socket.once(event, wrappedHandler);
    }

    /**
     * Remove all listeners for an event
     * @param {string} event - Event name (optional, removes all if not specified)
     */
    off(event = null) {
        if (!this.socket) return;

        if (event) {
            this.socket.off(event);
        } else {
            this.socket.removeAllListeners();
        }
    }

    /**
     * Get the underlying socket.io instance
     * @returns {Socket} Socket.io socket instance
     */
    getSocket() {
        return this.socket;
    }

    /**
     * Log message if debug is enabled
     */
    log(...args) {
        if (this.debug) {
            console.log('[WebQuestSocket]', ...args);
        }
    }

    // =============================================
    // CONVENIENCE METHODS FOR GAME EVENTS
    // =============================================

    // --- Host Methods ---

    /**
     * Create/join a session as host
     * @param {string} sessionId - Session ID
     * @param {Object} settings - Session settings
     */
    hostCreateSession(sessionId, settings = {}) {
        return this.emitFire(SocketEvents.SESSION_CREATE, { sessionId, settings });
    }

    /**
     * Start the game
     * @param {string} sessionId - Session ID
     */
    hostStartGame(sessionId) {
        return this.emit(SocketEvents.SESSION_START, { sessionId });
    }

    /**
     * Pause the game
     * @param {string} sessionId - Session ID
     */
    hostPauseGame(sessionId) {
        return this.emit(SocketEvents.SESSION_PAUSE, { sessionId });
    }

    /**
     * Resume the game
     * @param {string} sessionId - Session ID
     */
    hostResumeGame(sessionId) {
        return this.emit(SocketEvents.SESSION_RESUME, { sessionId });
    }

    /**
     * End the game
     * @param {string} sessionId - Session ID
     */
    hostEndGame(sessionId) {
        return this.emit(SocketEvents.SESSION_END, { sessionId });
    }

    /**
     * Kick a player
     * @param {string} playerId - Player ID to kick
     */
    hostKickPlayer(playerId) {
        return this.emit(SocketEvents.PLAYER_KICK, { playerId });
    }

    // --- Player Methods ---

    /**
     * Join a session as a player
     * @param {Object} data - { sessionId, playerId, nickname, avatar }
     */
    playerJoin(data) {
        return this.emit(SocketEvents.PLAYER_JOIN, data);
    }

    /**
     * Submit an answer
     * @param {Object} data - { questionId, answer, timeTaken }
     */
    playerAnswer(data) {
        return this.emit(SocketEvents.PLAYER_ANSWER, data);
    }

    /**
     * Notify realm completion
     * @param {Object} data - { realm, score }
     */
    playerRealmComplete(data) {
        return this.emit(SocketEvents.PLAYER_REALM_COMPLETE, data);
    }

    /**
     * Notify quest completion
     * @param {Object} data - { sessionId, playerId, finalScore }
     */
    playerFinish(data) {
        return this.emit(SocketEvents.PLAYER_FINISH, data);
    }

    /**
     * Reconnect to a session
     * @param {Object} data - { playerId, sessionId }
     */
    playerReconnect(data) {
        return this.emit(SocketEvents.PLAYER_RECONNECT, data);
    }

    /**
     * Leave the session
     * @param {Object} data - { sessionId, playerId }
     */
    playerLeave(data) {
        return this.emitFire(SocketEvents.PLAYER_LEAVE, data);
    }

    // =============================================
    // RACE POSITION SYNC METHODS
    // =============================================

    /**
     * Request current race positions of all players in a session
     * @param {Object} data - { sessionId }
     * @returns {Promise} Resolves with { positions, sessionStatus }
     */
    requestRacePositions(data) {
        return this.emit(SocketEvents.RACE_POSITIONS_REQUEST, data);
    }

    /**
     * Subscribe to race position updates
     * @param {Function} callback - Called with { playerId, nickname, avatar, currentRealm, currentQuestion, totalXp, status }
     */
    onRacePositionUpdate(callback) {
        this.on(SocketEvents.RACE_POSITION_UPDATE, callback);
    }

    /**
     * Subscribe to race realm completion events
     * @param {Function} callback - Called with { playerId, nickname, avatar, completedRealm, completedRealmName, newRealm, newRealmName, totalXp, isFinished }
     */
    onRaceRealmComplete(callback) {
        this.on(SocketEvents.RACE_REALM_COMPLETE, callback);
    }

    /**
     * Subscribe to race player finished events
     * @param {Function} callback - Called with { playerId, nickname, avatar, finalScore, finishedAt }
     */
    onRacePlayerFinished(callback) {
        this.on(SocketEvents.RACE_PLAYER_FINISHED, callback);
    }
}

// Export for module systems if available
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { WebQuestSocket, SocketEvents, ConnectionState };
}
