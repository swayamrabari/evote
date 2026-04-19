const defaultBaseUrl = import.meta.env.DEV ? 'http://localhost:4000' : '';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? defaultBaseUrl
).replace(/\/$/, '');

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, token, headers = {} } = options;

  const isFormData =
    typeof FormData !== 'undefined' && body instanceof FormData;

  const requestHeaders = {
    ...headers,
  };

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  if (body && !isFormData) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: requestHeaders,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new Error(data?.message || `Request failed with ${response.status}`);
  }

  return data;
}

export async function uploadCandidateImage(file, token) {
  const formData = new FormData();
  formData.append('image', file);

  return apiRequest('/api/uploads/candidate-image', {
    method: 'POST',
    token,
    body: formData,
  });
}
