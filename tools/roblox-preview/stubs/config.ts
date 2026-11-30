// Stand-in for src/services/config.ts: app 31 is the local backend from ?api=.
const api = new URLSearchParams(location.search).get('api') || 'http://127.0.0.1:5000';
export const serviceRegistry = {
  getRandomRobloxReplica: async () => api,
  getServiceReplicas: async () => [api],
  getRandomReplica: (r: string[]) => r[0],
  dropReplica: () => {},
};
export default serviceRegistry;
