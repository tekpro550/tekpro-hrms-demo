import React, { useEffect } from 'react';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, useApi, Loading, Empty } from '../ui.jsx';

const ago = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 60000); if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`; const h = Math.round(m / 60); if (h < 24) return `${h} h ago`; const d = Math.round(h / 24); return `${d} day${d === 1 ? '' : 's'} ago`; };

export default function Notifications() {
  const { go, refresh } = useApp(); const { data } = useApi('/notifications');
  useEffect(() => { if (data?.some((n) => !n.read)) api.post('/notifications/read').then(refresh).catch(() => {}); }, [data, refresh]);
  return <div className="stack" style={{ gap: 16 }}>
    <h1>Notifications</h1>
    <Card flush>{!data ? <Loading /> : data.length === 0 ? <Empty>You are all caught up</Empty> : data.map((n) => <div key={n.id} className="list-item" style={{ padding: '12px 18px', background: n.read ? undefined : 'var(--accent-soft, rgba(47,125,225,.07))' }}>
      <div style={{ flex: 1 }}><b>{n.title}</b><div className="small">{n.body}</div><div className="small muted">{ago(n.created_at)}</div></div>
      {n.view && <Btn size="sm" kind="ghost" onClick={() => go(n.view === 'exit' ? 'profile' : n.view)}>Open</Btn>}
    </div>)}</Card>
  </div>;
}
