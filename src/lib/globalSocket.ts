/**
 * Global WebSocket management
 * Single source of truth for accessing the WebSocket connection across the UI
 */

let globalSocket: WebSocket | null = null;

/**
 * Set the global WebSocket instance
 * @param socket WebSocket instance or null to clear
 */
export function setGlobalSocket(socket: WebSocket | null) {
  globalSocket = socket;
  
  if (typeof window !== "undefined") {
    (window as any).kovaxGlobalSocket = socket;
  }
}

/**
 * Get the global WebSocket if it's open
 * @returns Open WebSocket or null if not available
 */
export function getGlobalSocket(): WebSocket | null {
  if (globalSocket?.readyState === WebSocket.OPEN) {
    return globalSocket;
  }
  
  if (typeof window !== "undefined" && (window as any).kovaxGlobalSocket) {
    const windowSocket = (window as any).kovaxGlobalSocket as WebSocket;
    if (windowSocket.readyState === WebSocket.OPEN) {
      globalSocket = windowSocket;
      return windowSocket;
    }
  }
  
  return null;
}

/**
 * Get current socket with fallback to window if needed
 * @returns Open WebSocket or null if not available
 */
export function getCurrentSocket(): WebSocket | null {
  return getGlobalSocket();
}

/**
 * Check if WebSocket is available and open
 * @returns true if WebSocket is available and open
 */
export function isSocketAvailable(): boolean {
  return !!getGlobalSocket();
}

/**
 * Send a message through the global WebSocket
 * @param message Message to send
 * @throws Error if WebSocket is not available
 */
export function sendSocketMessage(message: any): void {
  const socket = getGlobalSocket();
  if (!socket) {
    throw new Error("WebSocket not available");
  }
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  } else {
    console.warn("WebSocket not open, message not sent");
  }
}
