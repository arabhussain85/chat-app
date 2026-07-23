// src/lib/api.ts
import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:3000',
});

// Attach token to every request automatically
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auth
export const register = (data: {
  name: string;
  email: string;
  password: string;
}) => api.post('/auth/register', data);

export const login = (data: {
  email: string;
  password: string;
}) => api.post('/auth/login', data);

// Groups
export const getGroups = () => api.get('/groups');
export const createGroup = (data: {
  name: string;
  description?: string;
}) => api.post('/groups', data);
export const getGroup = (id: number) => api.get(`/groups/${id}`);
export const joinGroup = (id: number) => api.post(`/groups/${id}/join`);

// Messages
export const getMessages = (groupId: number, page = 1) =>
  api.get(`/groups/${groupId}/messages?page=${page}&limit=50`);

export const sendMessage = (groupId: number, content: string) =>
  api.post(`/groups/${groupId}/messages`, { content });