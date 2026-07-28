'use client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getGroups, createGroup, joinGroup } from '@/lib/api';
import { isLoggedIn, getCurrentUser, logout } from '@/lib/auth';

interface GroupData {
  id: number;
  name: string;
  description?: string;
  ownerId: number;
  _count: { members: number; messages: number };
  members: { id: number; role: string }[];
}

const COLORS = [
  { bg: '#ede9fe', text: '#5b21b6', dot: '#7c3aed' },
  { bg: '#dbeafe', text: '#1e40af', dot: '#3b82f6' },
  { bg: '#d1fae5', text: '#065f46', dot: '#10b981' },
  { bg: '#fce7f3', text: '#9d174d', dot: '#ec4899' },
  { bg: '#fef3c7', text: '#92400e', dot: '#f59e0b' },
  { bg: '#fee2e2', text: '#991b1b', dot: '#ef4444' },
  { bg: '#e0f2fe', text: '#075985', dot: '#0284c7' },
  { bg: '#f0fdf4', text: '#14532d', dot: '#16a34a' },
];

function getColor(name: string) {
  return COLORS[name.charCodeAt(0) % COLORS.length];
}

export default function GroupsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [newGroupName, setNewGroupName] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState('');
  const currentUser = typeof window !== 'undefined' ? getCurrentUser() : null;

  useEffect(() => {
    if (!isLoggedIn()) router.push('/auth');
  }, [router]);

  const { data: groups = [], isLoading } = useQuery<GroupData[]>({
    queryKey: ['groups'],
    queryFn: async () => (await getGroups()).data,
    enabled: isLoggedIn(),
  });

  const createMutation = useMutation({
    mutationFn: (name: string) => createGroup({ name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      setNewGroupName('');
      setShowCreate(false);
    },
  });

  const handleOpen = async (groupId: number) => {
    try { await joinGroup(groupId); } catch { /* already member */ }
    router.push(`/groups/${groupId}`);
  };

  const filtered = groups.filter(g =>
    g.name.toLowerCase().includes(search.toLowerCase()),
  );

  const initial = currentUser?.name?.[0]?.toUpperCase() ?? '?';

  return (
    <div style={{ minHeight: '100vh', background: '#f1f5f9' }}>

      {/* ── NAVBAR ── */}
      <header style={{
        background: 'white',
        borderBottom: '1px solid #e2e8f0',
        position: 'sticky', top: 0, zIndex: 100,
      }}>
        <div style={{
          maxWidth: 1100, margin: '0 auto',
          padding: '0 24px', height: 60,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 32, height: 32, borderRadius: 9,
              background: '#6366f1',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="white">
                <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
              </svg>
            </div>
            <span style={{ fontWeight: 700, fontSize: 16, color: '#0f172a' }}>ChatApp</span>

            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              fontSize: 12, fontWeight: 600,
              padding: '4px 10px', borderRadius: 99,
              background: '#ede9fe', color: '#6d28d9',
            }}>
              <span style={{
                width: 6, height: 6, borderRadius: '50%',
                background: '#7c3aed',
                animation: 'pulse 2s infinite',
              }} />
              <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}`}</style>
              Phase 3 · WebSocket
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 32, height: 32, borderRadius: '50%',
                background: '#6366f1',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'white', fontSize: 13, fontWeight: 700,
              }}>
                {initial}
              </div>
              <span style={{ fontSize: 14, color: '#374151', fontWeight: 500 }}>
                {currentUser?.name}
              </span>
            </div>
            <button
              onClick={() => { logout(); router.push('/auth'); }}
              style={{
                fontSize: 13, color: '#94a3b8',
                background: 'none', border: 'none', cursor: 'pointer',
                padding: '6px 10px', borderRadius: 8,
              }}
              onMouseEnter={e => { (e.target as HTMLElement).style.background = '#fee2e2'; (e.target as HTMLElement).style.color = '#dc2626'; }}
              onMouseLeave={e => { (e.target as HTMLElement).style.background = 'none'; (e.target as HTMLElement).style.color = '#94a3b8'; }}
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 1100, margin: '0 auto', padding: '40px 24px' }}>

        {/* ── PAGE HEADER ── */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 32, flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>
              Groups
            </h1>
            <p style={{ color: '#64748b', fontSize: 14 }}>
              {groups.length} {groups.length === 1 ? 'group' : 'groups'} available — click any to join and chat
            </p>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              background: '#6366f1', color: 'white',
              padding: '10px 18px', borderRadius: 12,
              border: 'none', cursor: 'pointer',
              fontSize: 14, fontWeight: 700,
              boxShadow: '0 2px 8px rgba(99,102,241,0.35)',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = '#4f46e5')}
            onMouseLeave={e => (e.currentTarget.style.background = '#6366f1')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/>
            </svg>
            New Group
          </button>
        </div>

        {/* ── SEARCH ── */}
        <div style={{ position: 'relative', marginBottom: 28, maxWidth: 400 }}>
          <svg style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
            width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
          </svg>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search groups..."
            style={{
              width: '100%',
              paddingLeft: 38, paddingRight: 14, paddingTop: 10, paddingBottom: 10,
              border: '1.5px solid #e2e8f0',
              borderRadius: 12, fontSize: 14, color: '#0f172a',
              background: 'white', outline: 'none',
              transition: 'border-color 0.15s, box-shadow 0.15s',
            }}
            onFocus={e => { e.target.style.borderColor = '#6366f1'; e.target.style.boxShadow = '0 0 0 3px rgba(99,102,241,0.1)'; }}
            onBlur={e => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
          />
        </div>

        {/* ── CREATE MODAL ── */}
        {showCreate && (
          <div
            style={{
              position: 'fixed', inset: 0, zIndex: 200,
              background: 'rgba(15,23,42,0.45)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              padding: 16,
              backdropFilter: 'blur(4px)',
            }}
            onClick={e => { if (e.target === e.currentTarget) setShowCreate(false); }}
          >
            <div style={{
              background: 'white', borderRadius: 20,
              padding: 32, width: '100%', maxWidth: 440,
              boxShadow: '0 20px 60px rgba(0,0,0,0.15)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
                <h2 style={{ fontSize: 18, fontWeight: 700, color: '#0f172a' }}>Create a group</h2>
                <button
                  onClick={() => setShowCreate(false)}
                  style={{
                    width: 32, height: 32, borderRadius: 8,
                    background: '#f1f5f9', border: 'none', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#64748b',
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                  </svg>
                </button>
              </div>

              <form onSubmit={e => { e.preventDefault(); if (newGroupName.trim()) createMutation.mutate(newGroupName.trim()); }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 8 }}>
                  Group name
                </label>
                <input
                  value={newGroupName}
                  onChange={e => setNewGroupName(e.target.value)}
                  placeholder="e.g. Engineering, Marketing..."
                  autoFocus
                  style={{
                    width: '100%', padding: '11px 14px',
                    border: '1.5px solid #e2e8f0', borderRadius: 10,
                    fontSize: 14, color: '#0f172a', background: '#f8fafc',
                    outline: 'none', marginBottom: 24,
                  }}
                  onFocus={e => { e.target.style.borderColor = '#6366f1'; e.target.style.boxShadow = '0 0 0 3px rgba(99,102,241,0.1)'; }}
                  onBlur={e => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
                />
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    style={{
                      flex: 1, padding: '11px',
                      border: '1.5px solid #e2e8f0', borderRadius: 10,
                      background: 'white', color: '#374151',
                      fontSize: 14, fontWeight: 600, cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createMutation.isPending || !newGroupName.trim()}
                    style={{
                      flex: 1, padding: '11px',
                      background: '#6366f1', color: 'white',
                      border: 'none', borderRadius: 10,
                      fontSize: 14, fontWeight: 700,
                      cursor: createMutation.isPending ? 'not-allowed' : 'pointer',
                      opacity: (!newGroupName.trim() || createMutation.isPending) ? 0.6 : 1,
                    }}
                  >
                    {createMutation.isPending ? 'Creating...' : 'Create group'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── GRID ── */}
        {isLoading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
            {[1,2,3,4,5,6].map(i => (
              <div key={i} style={{
                background: 'white', borderRadius: 16,
                border: '1px solid #f1f5f9', padding: 24,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
                  <div style={{ width: 44, height: 44, borderRadius: 12, background: '#f1f5f9' }} />
                  <div>
                    <div style={{ width: 120, height: 14, borderRadius: 6, background: '#f1f5f9', marginBottom: 8 }} />
                    <div style={{ width: 80, height: 12, borderRadius: 6, background: '#f8fafc' }} />
                  </div>
                </div>
                <div style={{ width: '100%', height: 1, background: '#f8fafc', margin: '16px 0' }} />
                <div style={{ width: 60, height: 12, borderRadius: 6, background: '#f8fafc' }} />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '80px 0' }}>
            <div style={{
              width: 56, height: 56, borderRadius: 16,
              background: '#ede9fe',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 16px',
            }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="#7c3aed">
                <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
              </svg>
            </div>
            <h3 style={{ fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>
              {search ? 'No groups found' : 'No groups yet'}
            </h3>
            <p style={{ color: '#94a3b8', fontSize: 14 }}>
              {search ? `Nothing matched "${search}"` : 'Create the first group to get started'}
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
            {filtered.map(g => {
              const col = getColor(g.name);
              const isMember = g.members?.length > 0;
              return (
                <GroupCard key={g.id} group={g} col={col} isMember={isMember} onOpen={handleOpen} />
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

function GroupCard({
  group, col, isMember, onOpen,
}: {
  group: GroupData;
  col: { bg: string; text: string; dot: string };
  isMember: boolean;
  onOpen: (id: number) => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onClick={() => onOpen(group.id)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: 'white',
        borderRadius: 16,
        border: `1.5px solid ${hovered ? '#c7d2fe' : '#f1f5f9'}`,
        padding: '20px 22px',
        cursor: 'pointer',
        transition: 'border-color 0.15s, box-shadow 0.15s, transform 0.1s',
        transform: hovered ? 'translateY(-2px)' : 'none',
        boxShadow: hovered ? '0 8px 24px rgba(99,102,241,0.1)' : '0 1px 3px rgba(0,0,0,0.04)',
      }}
    >
      {/* Top row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{
          width: 44, height: 44, borderRadius: 12,
          background: col.bg,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 18, fontWeight: 800, color: col.text,
        }}>
          {group.name[0].toUpperCase()}
        </div>
        {isMember && (
          <span style={{
            fontSize: 11, fontWeight: 700,
            padding: '3px 8px', borderRadius: 99,
            background: '#d1fae5', color: '#065f46',
          }}>
            ✓ Member
          </span>
        )}
      </div>

      {/* Name & stats */}
      <h3 style={{
        fontSize: 15, fontWeight: 700,
        color: hovered ? '#4f46e5' : '#0f172a',
        marginBottom: 4,
        transition: 'color 0.15s',
      }}>
        {group.name}
      </h3>
      <p style={{ fontSize: 13, color: '#94a3b8' }}>
        {group._count.members} members · {group._count.messages} messages
      </p>

      {/* Footer */}
      <div style={{
        marginTop: 16, paddingTop: 14,
        borderTop: '1px solid #f8fafc',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <span style={{ fontSize: 12, color: '#94a3b8' }}>
          {isMember ? 'Open chat →' : 'Join & chat →'}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{
            width: 6, height: 6, borderRadius: '50%',
            background: col.dot,
          }} />
        </div>
      </div>
    </div>
  );
}
