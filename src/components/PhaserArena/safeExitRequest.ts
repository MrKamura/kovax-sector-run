/**
 * Context for safe exit request handling.
 */
export interface SafeExitRequestContext {
  socket: WebSocket | undefined | null;
  exitRequested: boolean;
  onExitRequestSent: () => void;
}

/**
 * Send request_exit once when user clicked Exit and start countdown.
 */
export function handleSafeExitRequest(context: SafeExitRequestContext): void {
  const { socket, exitRequested, onExitRequestSent } = context;

  if (!exitRequested || socket?.readyState !== WebSocket.OPEN) {
    return;
  }

  try {
    socket.send(JSON.stringify({ type: "request_exit" } as const));
  } catch {
    // ignore
  }

  onExitRequestSent();
}