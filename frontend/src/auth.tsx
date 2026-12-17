import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, getToken, setToken, type User } from './api'

interface AuthState {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(!!getToken())

  useEffect(() => {
    if (!getToken()) return
    api<{ user: User }>('/me')
      .then((r) => setUser(r.user))
      .catch(() => setToken(null))
      .finally(() => setLoading(false))
  }, [])

  const finish = (r: { user: User; token: string }) => {
    setToken(r.token)
    setUser(r.user)
  }

  const value: AuthState = {
    user,
    loading,
    login: async (email, password) => finish(await api('/login', { method: 'POST', body: { email, password } })),
    register: async (name, email, password) =>
      finish(await api('/register', { method: 'POST', body: { name, email, password } })),
    logout: async () => {
      try {
        await api('/logout', { method: 'POST' })
      } finally {
        setToken(null)
        setUser(null)
      }
    },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth має використовуватись всередині AuthProvider')
  return ctx
}
