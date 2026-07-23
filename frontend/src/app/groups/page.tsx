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

// Generate a consistent color from a string (for group avatars)
function avatarColor(name: string) {
  const colors = [
    ['#dbeafe', '#3b82f6'], ['#ede9fe', '#7c3aed'], ['#fce7f3', '#db2777'],
    ['#d1fae5', '#059669'], ['#fef3c7', '#d97706'], ['#fee2e2', '#ef4444'],
    ['#e0f2fe', '#0284c7'], ['#f0fdf4', '#16a34a'],
  ];
  const i = name.charCodeAt(0) % colors.length;
  return colors[i];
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
  }, []);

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

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (newGroupName.trim()) createMutation.mutate(newGroupName.trim());
  };

  const handleOpen = async (groupId: number) => {
    try { await joinGroup(groupId); } catch { /* already member */ }
    router.push(`/groups/${groupId}`);
  };

  const filtered = groups.filter(g =>
    g.name.toLowerCase().includes(search.toLowerCase()),
  );

  const userInitial = currentUser?.name?.[0]?.toUpperCase() ?? '?';

  return (
    <div className="min-h-screen" style={{ background: '#f8fafc' }}>

      {/* Top navbar */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: '#6366f1' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="white">
                <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
              </svg>
            </div>
            <span className="font-semibold text-gray-900">ChatApp</span>

            {/* Phase badge */}
            <span className="hidden sm:inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full"
              style={{ background: '#ede9fe', color: '#6d28d9' }}>
              <span className="w-1.5 h-1.5 rounded-full bg-violet-500 animate-pulse" />
              Phase 3 — WebSocket
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold text-white"
                style={{ background: '#6366f1' }}>
                {userInitial}
              </div>
              <span className="hidden sm:block text-sm text-gray-700 font-medium">{currentUser?.name}</span>
            </div>
            <button
              onClick={() => { logout(); router.push('/auth'); }}
              className="text-sm text-gray-400 hover:text-red-500 transition px-3 py-1.5 rounded-lg hover:bg-red-50"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8">

        {/* Page header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Groups</h1>
            <p className="text-gray-500 text-sm mt-0.5">
              {groups.length} {groups.length === 1 ? 'group' : 'groups'} available
            </p>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition hover:opacity-90 shrink-0"
            style={{ background: '#6366f1' }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/>
            </svg>
            New Group
          </button>
        </div>

        {/* Search */}
        <div className="relative mb-6">
          <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round"/>
          </svg>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search groups..."
            className="w-full bg-white border border-gray-200 text-gray-900 pl-10 pr-4 py-2.5 rounded-xl text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
          />
        </div>

        {/* Create group modal */}
        {showCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: 'rgba(15,23,42,0.4)', backdropFilter: 'blur(4px)' }}>
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-semibold text-gray-900">Create a new group</h2>
                <button onClick={() => setShowCreate(false)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                  </svg>
                </button>
              </div>
              <form onSubmit={handleCreate}>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Group name</label>
                <input
                  value={newGroupName}
                  onChange={e => setNewGroupName(e.target.value)}
                  placeholder="e.g. Engineering, Marketing..."
                  className="w-full border border-gray-200 bg-white text-gray-900 px-4 py-3 rounded-xl text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent mb-5"
                  autoFocus
                />
                <div className="flex gap-3">
                  <button type="button" onClick={() => setShowCreate(false)}
                    className="flex-1 py-2.5 border border-gray-200 text-gray-600 text-sm font-medium rounded-xl hover:bg-gray-50 transition">
                    Cancel
                  </button>
                  <button type="submit" disabled={createMutation.isPending || !newGroupName.trim()}
                    className="flex-1 py-2.5 text-white text-sm font-semibold rounded-xl transition disabled:opacity-50"
                    style={{ background: '#6366f1' }}>
                    {createMutation.isPending ? 'Creating...' : 'Create group'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Groups grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className="bg-white rounded-2xl border border-gray-100 p-5 animate-pulse">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-gray-100" />
                  <div className="flex-1">
                    <div className="h-4 bg-gray-100 rounded w-3/4 mb-1.5" />
                    <div className="h-3 bg-gray-100 rounded w-1/2" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4"
              style={{ background: '#ede9fe' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="#7c3aed">
                <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
              </svg>
            </div>
            <h3 className="text-gray-900 font-semibold mb-1">
              {search ? 'No groups found' : 'No groups yet'}
            </h3>
            <p className="text-gray-400 text-sm">
              {search ? `No results for "${search}"` : 'Create the first group to get started'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map(group => {
              const isMember = group.members?.length > 0;
              const [bgColor, textColor] = avatarColor(group.name);
              return (
                <div key={group.id}
                  className="bg-white rounded-2xl border border-gray-100 p-5 hover:border-indigo-200 hover:shadow-sm transition-all cursor-pointer group"
                  onClick={() => handleOpen(group.id)}>

                  <div className="flex items-start justify-between mb-4">
                    <div className="w-11 h-11 rounded-xl flex items-center justify-center font-bold text-base"
                      style={{ background: bgColor, color: textColor }}>
                      {group.name[0].toUpperCase()}
                    </div>
                    {isMember && (
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full"
                        style={{ background: '#d1fae5', color: '#065f46' }}>
                        Member
                      </span>
                    )}
                  </div>

                  <h3 className="font-semibold text-gray-900 mb-1 group-hover:text-indigo-600 transition">
                    {group.name}
                  </h3>
                  <p className="text-gray-400 text-xs">
                    {group._count.members} members · {group._count.messages} messages
                  </p>

                  <div className="mt-4 pt-4 border-t border-gray-50 flex items-center justify-between">
                    <span className="text-xs text-gray-400">
                      {isMember ? 'Click to open' : 'Click to join'}
                    </span>
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center transition"
                      style={{ background: isMember ? '#f1f5f9' : '#ede9fe' }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill={isMember ? '#64748b' : '#7c3aed'}>
                        <path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6z"/>
                      </svg>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
