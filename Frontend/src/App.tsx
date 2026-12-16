import axios from 'axios'
import { useEffect, useState } from 'react'
import './App.css'

type HealthResponse = {
  status: string
  database: string
  redis: string
}

type ConnectionStatus = 'checking' | 'connected' | 'unavailable'

function App() {
  const [status, setStatus] = useState<ConnectionStatus>('checking')
  const [health, setHealth] = useState<HealthResponse | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    const checkBackend = async () => {
      try {
        const response = await axios.get<HealthResponse>(
          `${import.meta.env.VITE_API_URL ?? 'http://localhost:4000'}/health`,
          { signal: controller.signal },
        )

        setHealth(response.data)
        setStatus(response.data.status === 'ok' ? 'connected' : 'unavailable')
      } catch {
        if (!controller.signal.aborted) {
          setStatus('unavailable')
        }
      }
    }

    void checkBackend()

    return () => controller.abort()
  }, [])

  return (
    <main className="dashboard">
      <section className="dashboard-card">
        <p className="eyebrow">StockRoom Phase 1</p>
        <h1>Inventory Core</h1>
        <p className="description">
          The foundation for inventory management is ready.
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
            <div>
              <dt>Redis</dt>
              <dd>{health.redis}</dd>
            </div>
          </dl>
        )}
      </section>
    </main>
  )
}

export default App
