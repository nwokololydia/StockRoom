import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from './services/api'

type Item = { itemId: string; itemName: string; sku: string; companyId: string }
type Order = {
  id: string
  orderedQty: number
  receivedQty: number
  openQty: number
  item: { sku: string; name: string; unit: string }
}
type Props = { token: string; items: Item[]; companyId?: string }

function Receiving({ token, items, companyId }: Props) {
  const [orders, setOrders] = useState<Order[]>([])
  const [itemId, setItemId] = useState('')
  const [orderedQty, setOrderedQty] = useState('')
  const [quantities, setQuantities] = useState<Record<string, string>>({})
  const [error, setError] = useState('')

  const send = useCallback(
    <T,>(path: string, body?: object) =>
      apiFetch<T>(path, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
      }),
    [token],
  )

  const load = useCallback(async () => {
    try {
      setOrders(await send<Order[]>('/api/purchase-orders'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load orders')
    }
  }, [send])

  useEffect(() => {
    void load()
  }, [load])

  const submit = async (path: string, body: object) => {
    setError('')
    try {
      await send(path, body)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    }
  }

  return (
    <div>
      <h2>Receiving</h2>
      <form
        className="login-form"
        onSubmit={(e) => {
          e.preventDefault()
          void submit('/api/purchase-orders', { itemId, orderedQty: Number(orderedQty) })
        }}
      >
        <select value={itemId} onChange={(e) => setItemId(e.target.value)} required>
          <option value="">Select item</option>
          {items
            .filter((i) => i.companyId === companyId)
            .map((i) => (
              <option key={i.itemId} value={i.itemId}>
                {i.itemName} ({i.sku})
              </option>
            ))}
        </select>
        <input type="number" min="1" placeholder="Ordered quantity" value={orderedQty}
          onChange={(e) => setOrderedQty(e.target.value)} required />
        <button type="submit">Create order</button>
      </form>

      {error && <p className="error-message">{error}</p>}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Item</th><th>Ordered</th><th>Received</th><th>Open</th><th>Receive</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td><strong>{o.item.name}</strong><span>{o.item.sku}</span></td>
                <td>{o.orderedQty}</td>
                <td>{o.receivedQty}</td>
                <td>{o.openQty}</td>
                <td>
                  <input type="number" min="1" value={quantities[o.id] ?? ''}
                    onChange={(e) => setQuantities({ ...quantities, [o.id]: e.target.value })} />
                  <button type="button"
                    onClick={() =>
                      void submit(`/api/purchase-orders/${o.id}/receive`, {
                        quantity: Number(quantities[o.id]),
                      })
                    }>
                    Receive
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default Receiving