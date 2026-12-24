import { useEffect, useState } from 'react'
import './App.css'
import { apiFetch } from './services/api'
import Receiving from './Receiving'
import { socket } from './socket'


type HealthResponse = {
  status: string
  database: string
}

type ConnectionStatus = 'checking' | 'connected' | 'unavailable'

type Profile = {
  id: string
  email: string
  role: string
  company: {
    id: string
    name: string
  } | null
}

type LoginResponse = {
  token: string
  user: Profile
}

type SummaryRow = {
  itemId: string
  sku: string
  itemName: string
  unit: string
  grade: string | null
  quantity: number
  companyId: string
  companyName: string
  siteId: string
  siteName: string
  location: string
}

type SummaryResponse = {
  rows: SummaryRow[]
}

const tokenStorageKey = 'stockroom-token'

function App() {
  const [status, setStatus] = useState<ConnectionStatus>('checking')
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [token, setToken] = useState(() =>
    window.localStorage.getItem(tokenStorageKey),
  )
  const [profile, setProfile] = useState<Profile | null>(null)
  const [rows, setRows] = useState<SummaryRow[]>([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loading, setLoading] = useState(false)
  const [inventoryError, setInventoryError] = useState('')
  
    useEffect(() => {
    const refreshStock = async () => {
      if (!token) return
      try {
        const summary = await apiFetch<SummaryResponse>('/api/inventory/summary', {
          headers: { Authorization: `Bearer ${token}` },
        })
        setRows(summary.rows)
      } catch (error) {
        console.error('Stock refresh failed', error)
      }
    }

    socket.on('test:event', (data) => console.log(data))
    socket.on('stock:changed', refreshStock)

    return () => {
      socket.off('test:event')
      socket.off('stock:changed', refreshStock)
    }
  }, [token])

  useEffect(() => {
    const checkBackend = async () => {
      try {
        const response = await apiFetch<HealthResponse>('/health')
        setHealth(response)
        setStatus(response.status === 'ok' ? 'connected' : 'unavailable')
      } catch (error) {
        console.error('Health check failed', error)
        setStatus('unavailable')
      }
    }

    void checkBackend()
  }, [])

  useEffect(() => {
    if (!token) {
      return
    }

    const loadInventory = async () => {
      setLoading(true)
      setInventoryError('')

      try {
        const authorization = { Authorization: `Bearer ${token}` }
        const [profileResponse, summaryResponse] = await Promise.all([
          apiFetch<Profile>('/api/me', { headers: authorization }),
          apiFetch<SummaryResponse>('/api/inventory/summary', {
            headers: authorization,
          }),
        ])

        setProfile(profileResponse)
        setRows(summaryResponse.rows)
      } catch (error) {
        console.error('Inventory load failed', error)
        setInventoryError(
          error instanceof Error ? error.message : 'Unable to load inventory',
        )
        window.localStorage.removeItem(tokenStorageKey)
        setToken(null)
      } finally {
        setLoading(false)
      }
    }

    void loadInventory()
  }, [token])

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoginError('')
    setLoading(true)

    try {
      const response = await apiFetch<LoginResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })

      window.localStorage.setItem(tokenStorageKey, response.token)
      setProfile(response.user)
      setToken(response.token)
    } catch (error) {
      setLoginError(
        error instanceof Error ? error.message : 'Unable to log in',
      )
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = () => {
    window.localStorage.removeItem(tokenStorageKey)
    setToken(null)
    setProfile(null)
    setRows([])
  }

  const fillDemoCredentials = () => {
    setEmail('staff@kovaibuildmart.com')
    setPassword('StockRoom123!')
  }

  return (
    <main className="dashboard">
      <section className="dashboard-card">
        <p className="eyebrow">StockRoom Phase 1</p>
        <h1>Inventory Core</h1>
        <p className="description">
          Staging verification for Kovai Build Mart.
        </p>

        <div className={`status status-${status}`} role="status">
          <span className="status-dot" aria-hidden="true" />
          <div>
            <strong>Backend connection</strong>
            <span>
              {status === 'checking' && 'Checking /health...'}
              {status === 'connected' && 'Connected'}
              {status === 'unavailable' && 'Unavailable'}
            </span>
          </div>
        </div>

        {health && (
          <dl className="health-details">
            <div>
              <dt>Database</dt>
              <dd>{health.database}</dd>
            </div>
          </dl>
        )}

        {!token ? (
          <form className="login-form" onSubmit={handleLogin}>
            <h2>Staff login</h2>
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button type="submit" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
            {!import.meta.env.PROD && (
              <button
                className="secondary-button"
                type="button"
                onClick={fillDemoCredentials}
              >
                Fill demo credentials
              </button>
            )}
            <p className="credential-hint">
              Staging: staff@kovaibuildmart.com / StockRoom123!
            </p>
            {loginError && <p className="error-message">{loginError}</p>}
          </form>
        ) : (
          <div className="inventory-panel">
            <div className="profile-row">
              <div>
                <strong>{profile?.email ?? 'Signed-in staff'}</strong>
                <span>
                  {profile?.role ?? 'STAFF'}
                  {profile?.company ? ` · ${profile.company.name}` : ''}
                </span>
              </div>
              <button type="button" onClick={handleLogout}>
                Log out
              </button>
            </div>

            {loading && <p>Loading inventory...</p>}
            {inventoryError && (
              <p className="error-message">{inventoryError}</p>
            )}
            {!loading && !inventoryError && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Company / Site</th>
                      <th>Item</th>
                      <th>Unit / Grade</th>
                      <th>Quantity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.itemId}>
                        <td>
                          <strong>{row.companyName}</strong>
                          <span>
                            {row.siteName} · {row.location}
                          </span>
                        </td>
                        <td>
                          <strong>{row.itemName}</strong>
                          <span>{row.sku}</span>
                        </td>
                        <td>
                          {row.unit}
                          {row.grade ? ` · ${row.grade}` : ''}
                        </td>
                        <td>{row.quantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Receiving token={token} items={rows} companyId={profile?.company?.id} />
          </div>
        )}
      </section>
    </main>
  )
}

export default App