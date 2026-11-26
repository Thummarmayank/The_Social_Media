import axios from 'axios'

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api', timeout: import.meta.env.PROD ? 90000 : 10000 })
api.interceptors.request.use((config) => { const token = localStorage.getItem('socialconnect_token'); if (token) config.headers.Authorization = `Bearer ${token}`; return config })
export default api
