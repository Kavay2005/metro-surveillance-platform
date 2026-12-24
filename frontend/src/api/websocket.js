import { WS_BASE_URL } from '../utils/constants';

class WebSocketClient {
  constructor() {
    this.socket = null;
    this.listeners = new Set();
    this.isConnecting = false;
    this.reconnectTimeout = null;
    this.isConnected = false;
    this.intentionalClose = false;
    this.failedAttempts = 0;
    this.connectionStateListeners = new Set();
  }

  connect() {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const token = localStorage.getItem('metro_token');
    if (!token) {
      this.isConnecting = false;
      this.isConnected = false;
      this.notifyConnectionState(false);
      return;
    }

    this.intentionalClose = false;
    this.isConnecting = true;
    let wasOpened = false;
    const separator = WS_BASE_URL.includes('?') ? '&' : '?';
    const wsUrl = `${WS_BASE_URL}${separator}token=${encodeURIComponent(token)}`;

    try {
      this.socket = new WebSocket(wsUrl);

      this.socket.onopen = () => {
        wasOpened = true;
        this.failedAttempts = 0;
        this.isConnected = true;
        this.isConnecting = false;
        this.notifyConnectionState(true);
      };

      this.socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.notifyListeners(data);
        } catch {
          // ignore non-json messages
        }
      };

      this.socket.onclose = (event) => {
        this.isConnected = false;
        this.isConnecting = false;
        this.socket = null;
        this.notifyConnectionState(false);

        if (this.intentionalClose || event?.code === 1008 || !localStorage.getItem('metro_token')) {
          return;
        }
        if (!wasOpened) {
          this.failedAttempts += 1;
          if (this.failedAttempts >= 3) {
            return;
          }
          this.scheduleReconnect(3000 * (2 ** (this.failedAttempts - 1)));
          return;
        }
        this.scheduleReconnect(3000);
      };

      this.socket.onerror = () => {
        if (this.socket && this.socket.readyState !== WebSocket.CLOSED) {
          this.socket.close();
        }
      };
    } catch {
      this.isConnected = false;
      this.isConnecting = false;
      this.notifyConnectionState(false);
      if (!this.intentionalClose && localStorage.getItem('metro_token')) {
        this.scheduleReconnect(3000);
      }
    }
  }

  disconnect() {
    this.intentionalClose = true;
    this.failedAttempts = 0;
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    this.isConnected = false;
    this.isConnecting = false;
    if (this.socket) {
      try {
        this.socket.close(1000, 'Client disconnect');
      } catch {
        // ignore close errors
      }
      this.socket = null;
    }
    this.notifyConnectionState(false);
  }

  scheduleReconnect(delayMs = 3000) {
    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    this.reconnectTimeout = setTimeout(() => {
      this.connect();
    }, delayMs);
  }

  subscribe(listener) {
    this.listeners.add(listener);
    if (!this.isConnected && !this.isConnecting && localStorage.getItem('metro_token')) {
      this.connect();
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  onConnectionChange(listener) {
    this.connectionStateListeners.add(listener);
    listener(this.isConnected);
    return () => {
      this.connectionStateListeners.delete(listener);
    };
  }

  notifyListeners(event) {
    this.listeners.forEach((listener) => {
      try {
        listener(event);
      } catch (err) {
        console.error('Error in websocket event listener:', err);
      }
    });
  }

  notifyConnectionState(state) {
    this.connectionStateListeners.forEach((listener) => {
      try {
        listener(state);
      } catch (err) {
        console.error('Error in connection state listener:', err);
      }
    });
  }

  getStatus() {
    return this.isConnected;
  }
}

export const wsClient = new WebSocketClient();
