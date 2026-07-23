'use client';
// groups/page.tsx — list all groups, create a group
//
// REACT QUERY USED HERE:
//   useQuery  → fetches the groups list (with caching)
//   useMutation → creates a new group (POST)
//
// HOW TO UPDATE:
//   - Change refetch behaviour: add refetchInterval to useQuery options
//   - Add search: filter the `groups` array before .map()
//   - Add delete group: add another useMutation for DELETE /groups/:id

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

export default function GroupsPage() {
  const router = useRouter();
  const queryClient = useQueryClient(); // gives access to the cache
  const [newGroupName, setNewGroupName] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const currentUser = typeof window !== 'undefined' ? getCurrentUser() : null;

  useEffect(() => {
    if (!isLoggedIn()) router.push('/auth');
  }, []);

  // ─── useQuery: fetch groups ──────────────────────────────────────────────
  // queryKey: ['groups'] → the cache key. React Query stores the result under this key.
  //   If another component also calls useQuery({ queryKey: ['groups'] }),
  //   it gets the SAME cached data → only ONE network request.
  //
  // queryFn: the async function that fetches the data
  //   React Query calls this automatically. You don't need useEffect.
  //
  // enabled: only run if the user is logged in
  const { data: groups = [], isLoading } = useQuery<GroupData[]>({
    queryKey: ['groups'],
    queryFn: async () => {
      const res = await getGroups();
      return res.data;
    },
    enabled: isLoggedIn(),
  });

  // ─── useMutation: create a group ────────────────────────────────────────
  // useMutation is for actions that CHANGE data (POST, PUT, DELETE).
  // mutationFn: the async function to run when mutation is triggered
  // onSuccess: runs after the mutation succeeds
  //   → invalidateQueries(['groups']) tells React Query:
  //     "the 'groups' cache is now stale → refetch it"
  //     Result: the groups list refreshes automatically after creating one.
  const createMutation = useMutation({
    mutationFn: (name: string) => createGroup({ name }),
    onSuccess: () => {
      // Invalidate = mark as stale = React Query will re-run the useQuery above
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      setNewGroupName('');
      setShowCreate(false);
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    createMutation.mutate(newGroupName.trim()); // triggers mutationFn
  };

  const handleOpen = async (groupId: number) => {
    try { await joinGroup(groupId); } catch { /* already a member */ }
    router.push(`/groups/${groupId}`);
  };

  const handleLogout = () => { logout(); router.push('/auth'); };

  // isLoading = true only on the FIRST load (no cached data yet)
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950">
      {/* Top bar */}
      <div className="border-b border-gray-800 bg-gray-900">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xl">💬</span>
            <span className="text-white font-bold text-lg">ChatApp</span>
            <span className="bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 text-xs px-2 py-0.5 rounded-full">
              Phase 2 — Polling
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-gray-400 text-sm">{currentUser?.name}</span>
            <button onClick={handleLogout} className="text-gray-500 hover:text-red-400 text-sm transition">
              Logout
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white">Groups</h1>
            <p className="text-gray-400 text-sm mt-0.5">{groups.length} groups available</p>
          </div>
          <button
            onClick={() => setShowCreate(!showCreate)}
            className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition"
          >
            + New Group
          </button>
        </div>

        {showCreate && (
          <form onSubmit={handleCreate} className="bg-gray-900 border border-gray-800 rounded-xl p-4 mb-6">
            <h3 className="text-white font-medium mb-3">Create a new group</h3>
            <div className="flex gap-2">
              <input
                value={newGroupName}
                onChange={e => setNewGroupName(e.target.value)}
                placeholder="Group name..."
                className="flex-1 bg-gray-800 border border-gray-700 text-white p-2.5 rounded-lg focus:outline-none focus:border-blue-500 text-sm"
                autoFocus
              />
              <button
                type="submit"
                disabled={createMutation.isPending || !newGroupName.trim()}
                className="bg-blue-600 hover:bg-blue-500 text-white px-4 rounded-lg text-sm disabled:opacity-50 transition"
              >
                {createMutation.isPending ? '...' : 'Create'}
              </button>
              <button type="button" onClick={() => setShowCreate(false)} className="text-gray-400 hover:text-white px-3 text-sm">
                Cancel
              </button>
            </div>
          </form>
        )}

        {groups.length === 0 ? (
          <div className="text-center py-16">
            <div className="text-4xl mb-3">💬</div>
            <p className="text-gray-400">No groups yet. Create one to get started!</p>
          </div>
        ) : (
          <div className="space-y-3">
            {groups.map(group => {
              const isMember = group.members && group.members.length > 0;
              return (
                <div key={group.id} className="bg-gray-900 border border-gray-800 hover:border-gray-700 rounded-xl p-4 flex items-center justify-between transition">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-600/20 rounded-full flex items-center justify-center text-blue-400 font-bold text-sm">
                      {group.name[0].toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-white font-medium">{group.name}</h3>
                        {isMember && (
                          <span className="text-xs bg-green-500/10 text-green-400 border border-green-500/20 px-1.5 py-0.5 rounded-full">
                            Member
                          </span>
                        )}
                      </div>
                      <p className="text-gray-500 text-xs mt-0.5">
                        {group._count.members} members · {group._count.messages} messages
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleOpen(group.id)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                      isMember ? 'bg-gray-800 hover:bg-gray-700 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'
                    }`}
                  >
                    {isMember ? 'Open' : 'Join'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
