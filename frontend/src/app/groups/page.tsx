// src/app/groups/page.tsx
'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getGroups, createGroup, joinGroup } from '@/lib/api';
import { isLoggedIn } from '@/lib/auth';
import { Group } from '@/types';

export default function GroupsPage() {
  const router = useRouter();
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [newGroupName, setNewGroupName] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!isLoggedIn()) {
      router.push('/auth');
      return;
    }
    fetchGroups();
  }, []);

  const fetchGroups = async () => {
    try {
      const res = await getGroups();
      setGroups(res.data);
    } catch {
      router.push('/auth');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    setCreating(true);
    try {
      await createGroup({ name: newGroupName });
      setNewGroupName('');
      fetchGroups();
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (groupId: number) => {
    try {
      await joinGroup(groupId);
      router.push(`/groups/${groupId}`);
    } catch {
      router.push(`/groups/${groupId}`);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <p className="text-white">Loading...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 p-6">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-2xl font-bold text-white mb-6">Chat Groups</h1>

        {/* Create Group */}
        <form onSubmit={handleCreate} className="flex gap-2 mb-6">
          <input
            value={newGroupName}
            onChange={e => setNewGroupName(e.target.value)}
            placeholder="New group name..."
            className="flex-1 bg-gray-700 text-white p-3 rounded-lg"
          />
          <button
            type="submit"
            disabled={creating}
            className="bg-blue-600 text-white px-6 rounded-lg disabled:opacity-50"
          >
            Create
          </button>
        </form>

        {/* Groups List */}
        <div className="space-y-3">
          {groups.map(group => (
            <div
              key={group.id}
              className="bg-gray-800 p-4 rounded-xl flex items-center justify-between"
            >
              <div>
                <h3 className="text-white font-medium">{group.name}</h3>
                <p className="text-gray-400 text-sm">
                  {group._count.members} members •{' '}
                  {group._count.messages} messages
                </p>
              </div>
              <button
                onClick={() => handleJoin(group.id)}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm"
              >
                Open
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}