import { WS_BASE_URL } from '../utils/constants';

class WebSocketClient {
  constructor() {
    this.socket = null;
    this.listeners = new Set();
    this.isConnecting = false;
    this.reconnectTimeout = null;
    this.isConnected = false;
    this.connectionStateListeners = new Set();
  }

  connect() {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.isConnecting = true;
    try {
      this.socket = new WebSocket(WS_BASE_URL);

      this.socket.onopen = () => {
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

      this.socket.onclose = () => {
        this.isConnected = false;
        this.isConnecting = false;
        this.notifyConnectionState(false);
        this.scheduleReconnect();
      };

      this.socket.onerror = () => {
        if (this.socket) {
          this.socket.close();
        }
      };
    } catch {
      this.isConnected = false;
      this.isConnecting = false;
      this.notifyConnectionState(false);
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    this.reconnectTimeout = setTimeout(() => {
      this.connect();
    }, 3000);
  }

  subscribe(listener) {
    this.listeners.add(listener);
    if (!this.isConnected && !this.isConnecting) {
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
