import axios from 'axios';

const AI_BASE_URL = import.meta.env.VITE_AI_BASE_URL || 'http://localhost:8000';

const aiClient = axios.create({
  baseURL: AI_BASE_URL,
  timeout: 20000,
});

aiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isCancel(error) || error.code === 'ERR_CANCELED') {
      return Promise.reject(error);
    }
    const rawDetail = error.response?.data?.detail;
    let detailMessage = '';
    if (typeof rawDetail === 'string') {
      detailMessage = rawDetail;
    } else if (Array.isArray(rawDetail) && rawDetail.length > 0) {
      detailMessage = rawDetail
        .map((item) => (typeof item === 'string' ? item : item?.msg || 'Invalid request input.'))
        .join(' ');
    }
    const message =
      detailMessage ||
      (error.code === 'ERR_NETWORK'
        ? 'Smart travel services are temporarily unavailable. Please try again in a moment.'
        : error.message || 'Request could not be completed. Please try again.');
    const err = new Error(message);
    err.status = error.response?.status;
    err.response = error.response;
    return Promise.reject(err);
  }
);

export { AI_BASE_URL };
export default aiClient;
