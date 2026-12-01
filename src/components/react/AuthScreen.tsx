import { useState } from "react";
import { useGameStore } from "../../store/gameStore";

/**
 * React AuthScreen component - handles login and registration
 */
export function AuthScreen() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const login = useGameStore((state) => state.login);
  const register = useGameStore((state) => state.register);
  const authError = useGameStore((state) => state.authError);

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        // Registration
        await register(email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-screen">
      <h1>Kovax Game</h1>
      <div className="auth-container">
        <div className="auth-tabs">
          <button
            className={mode === "login" ? "active" : ""}
            onClick={() => setMode("login")}
          >
            Login
          </button>
          <button
            className={mode === "register" ? "active" : ""}
            onClick={() => setMode("register")}
          >
            Register
          </button>
        </div>
        {error && <div className="auth-error">{error}</div>}
        <input
          type="text"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button
          onClick={handleSubmit}
          disabled={loading || !email || !password}
          className="auth-submit"
        >
          {loading ? "Loading..." : mode === "login" ? "Login" : "Register"}
        </button>
      </div>
    </div>
  );
}
