// Types
export type UserState = {
  id: number;
  email: string;
  nickname: string | null;
  shipChoice: string | null;
  musicVolume?: number;
  sfxVolume?: number;
  isAdmin?: boolean;
};

type AuthState = {
  user: UserState | null;
  authLoading: boolean;
  authError: string | null;
  sessionReady: boolean;
  loadSession: () => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setNickname: (nickname: string) => Promise<void>;
};

type SetState = (
  partial: Partial<AuthState> | ((state: AuthState) => Partial<AuthState>),
  replace?: boolean
) => void;

const USER_CACHE_KEY = "kovax_user_cache";

const loadCachedUser = () => {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(USER_CACHE_KEY);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as UserState;
  } catch {
    return null;
  }
};

const saveCachedUser = (user: UserState | null) => {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (!user) {
      window.localStorage.removeItem(USER_CACHE_KEY);
    } else {
      window.localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
    }
  } catch {
    // ignore storage errors
  }
};

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
    message?: string;
  };
  if (!response.ok) {
    throw new Error(
      data.error ?? data.message ?? `Request failed with status ${response.status}`
    );
  }
  return data;
};

export const createAuthSlice = (set: SetState): AuthState => ({
  user: null,
  authLoading: false,
  authError: null,
  sessionReady: false,

  loadSession: async () => {
    set({ authLoading: true, authError: null });
    try {
      const data = await request<{ user: UserState | null }>("/api/auth/me");
      // DEBUG: log what server returned
      console.log('[loadSession] /api/auth/me response:', data);
      console.log('[loadSession] user.isAdmin:', data.user?.isAdmin);
      saveCachedUser(data.user);
      set({
        user: data.user,
        authLoading: false,
        sessionReady: true,
      });
    } catch (error) {
      const cached = loadCachedUser();
      set({
        authError: error instanceof Error ? error.message : "Auth failed.",
        authLoading: false,
        sessionReady: true,
        user: cached ?? null,
      });
    }
  },

  register: async (email: string, password: string) => {
    set({ authLoading: true, authError: null });
    try {
      const data = await request<{ user: UserState }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      saveCachedUser(data.user);
      set({ user: data.user, authLoading: false });
    } catch (error) {
      set({
        authError: error instanceof Error ? error.message : "Register failed.",
        authLoading: false,
      });
    }
  },

  login: async (email: string, password: string) => {
    set({ authLoading: true, authError: null });
    try {
      const data = await request<{ user: UserState }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      // DEBUG: log what server returned on login
      console.log('[login] /api/auth/login response:', data);
      console.log('[login] user.isAdmin:', data.user?.isAdmin);
      saveCachedUser(data.user);
      set({ user: data.user, authLoading: false });
    } catch (error) {
      set({
        authError: error instanceof Error ? error.message : "Login failed.",
        authLoading: false,
      });
    }
  },

  logout: async () => {
    set({ authLoading: true, authError: null });
    try {
      await request<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
      saveCachedUser(null);
      set({ user: null, authLoading: false });
    } catch (error) {
      set({
        authError: error instanceof Error ? error.message : "Logout failed.",
        authLoading: false,
      });
    }
  },

  setNickname: async (nickname: string) => {
    set({ authLoading: true, authError: null });
    try {
      const data = await request<{ user: UserState }>("/api/user/nickname", {
        method: "POST",
        body: JSON.stringify({ nickname }),
      });
      saveCachedUser(data.user);
      set({ user: data.user, authLoading: false });
    } catch (error) {
      set({
        authError: error instanceof Error ? error.message : "Nickname failed.",
        authLoading: false,
      });
    }
  },
});

export type AuthSlice = ReturnType<typeof createAuthSlice>;
