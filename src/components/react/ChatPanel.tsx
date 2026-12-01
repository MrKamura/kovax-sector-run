import { useState } from "react";
import { useGameStore } from "../../store/gameStore";

/**
 * React ChatPanel component - placeholder for now
 * Chat functionality will be added later through native components
 */
export function ChatPanel() {
  const [isOpen, setIsOpen] = useState(true);
  const user = useGameStore((state) => state.user);

  return (
    <div className="chat-panel">
      <div className="chat-notice">
        Chat functionality will be implemented in native components. 
        {user ? "Welcome, " + user.email + "!" : "Please log in."}
      </div>
    </div>
  );
}
