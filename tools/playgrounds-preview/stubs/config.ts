// The registry, answered with the local app 11 (`?api=`, default :5311).
const api = (new URLSearchParams(location.search).get('api') || 'http://127.0.0.1:5311')
    .replace(/\/$/, '');

export const serviceRegistry = {
    getRandomLabReplica: async () => api,
    getLabReplicas: async () => [api],
    // `?ai=<app 27 replica>` reaches the live AI (with `?aitoken=`, local runs only)
    getRandomAiReplica: async () => new URLSearchParams(location.search).get('ai') || api,
    getRandomReplica: async () => api,
};
