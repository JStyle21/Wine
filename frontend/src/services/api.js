const API_URL = process.env.REACT_APP_API_URL || '/api';

const authenticatedFetch = async (url, options = {}) => {
  const token = localStorage.getItem('token');
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers, ...(token && { Authorization: `Bearer ${token}` }) },
  });
  if (response.status === 401 && localStorage.getItem('token') === token) {
    localStorage.removeItem('token');
    window.dispatchEvent(new Event('wine-session-expired'));
  }
  return response;
};

export const api = {
  async changePassword(values) {
    const response = await authenticatedFetch(`${API_URL}/auth/change-password`, { method: 'POST', body: JSON.stringify(values) });
    if (!response.ok) {
      const data = await response.json();
      const error = new Error('Unable to change password');
      error.code = data.code;
      error.status = response.status;
      throw error;
    }
    return response.json();
  },
  // Auth endpoints
  async register(username, email, password) {
    const response = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Registration failed');
    return data;
  },

  async login(username, password) {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.message || 'Login failed');
      error.status = response.status;
      throw error;
    }
    return data;
  },

  async getMe() {
    const requestedToken = localStorage.getItem('token');
    const response = await authenticatedFetch(`${API_URL}/auth/me`);
    if (!response.ok) {
      const error = new Error('Unable to load account');
      error.status = response.status;
      throw error;
    }
    const { token, ...user } = await response.json();
    if (token && localStorage.getItem('token') === requestedToken) localStorage.setItem('token', token);
    return user;
  },

  // Product endpoints
  async getProjectImage(id, { signal } = {}) {
    const response = await authenticatedFetch(`${API_URL}/projects/images/${encodeURIComponent(id)}`, { signal });
    if (!response.ok) throw new Error('Unable to load project image');
    return response.blob();
  },
  async getProductFamily(id, { signal } = {}) {
    const response = await authenticatedFetch(`${API_URL}/products/${encodeURIComponent(id)}/family`, { signal });
    if (!response.ok) throw new Error('Unable to load wine records');
    return (await response.json()).products;
  },
  async compareProject(url, { signal } = {}) {
    const response = await authenticatedFetch(`${API_URL}/projects/compare`, {
      method: 'POST', body: JSON.stringify({ url }), signal,
    });
    if (!response.ok) {
      const error = new Error('Unable to compare project');
      error.code = (await response.json()).code;
      throw error;
    }
    return response.json();
  },

  async getProduct(id, { signal } = {}) {
    const response = await authenticatedFetch(`${API_URL}/products/${encodeURIComponent(id)}`, { signal });
    if (!response.ok) throw new Error('Unable to load product');
    return response.json();
  },

  async getProducts(filters = {}, { signal } = {}) {
    const params = new URLSearchParams();

    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== '' && value !== null) {
        params.append(key, value);
      }
    });

    const response = await authenticatedFetch(`${API_URL}/products?${params}`, { signal });
    if (!response.ok) {
      if (response.status === 401) throw new Error('Unauthorized');
      throw new Error('Failed to fetch products');
    }
    return response.json();
  },

  async getProductImage(id, { size = 'thumb', version = '', signal } = {}) {
    const params = new URLSearchParams({ size, v: version });
    const response = await authenticatedFetch(`${API_URL}/products/${encodeURIComponent(id)}/image?${params}`, { signal });
    if (!response.ok) {
      const error = new Error('Unable to load image');
      error.status = response.status;
      throw error;
    }
    return response.blob();
  },

  async createProduct(product) {
    const response = await authenticatedFetch(`${API_URL}/products?compact=true`, {
      method: 'POST',
      body: JSON.stringify(product),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Failed to create product');
    }
    return response.json();
  },

  async updateProduct(id, product) {
    const response = await authenticatedFetch(`${API_URL}/products/${id}?compact=true`, {
      method: 'PUT',
      body: JSON.stringify(product),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Failed to update product');
    }
    return response.json();
  },

  async deleteProduct(id) {
    const response = await authenticatedFetch(`${API_URL}/products/${id}`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete product');
    return response.json();
  },

  async getSuggestions(query) {
    const response = await authenticatedFetch(`${API_URL}/products/suggestions?q=${encodeURIComponent(query)}`);
    if (!response.ok) return [];
    return response.json();
  },

  async getGrapeTypes() {
    const response = await authenticatedFetch(`${API_URL}/products/grape-types`);
    if (!response.ok) return [];
    return response.json();
  },
};
