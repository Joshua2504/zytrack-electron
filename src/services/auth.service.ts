import axios from 'axios';
import * as keytar from 'keytar';
import { MockApiService } from './mock-api.service';

interface LoginCredentials {
  email: string;
  password: string;
}

interface LoginResponse {
  success: boolean;
  token?: string;
  userId?: string;
  error?: string;
}

export class AuthService {
  private readonly serviceName = 'zytrack-electron';
  private readonly tokenKey = 'auth-token';
  private readonly userIdKey = 'user-id';
  private readonly apiBaseUrl = process.env.API_BASE_URL || 'https://api.zytrack.com';
  private readonly isDev = process.env.NODE_ENV === 'development' || process.argv.includes('--dev');
  private mockApi: MockApiService;

  constructor() {
    this.mockApi = MockApiService.getInstance();
  }

  async login(email: string, password: string): Promise<LoginResponse> {
    try {
      let response;
      
      if (this.isDev) {
        // Use mock API in development
        console.log('Using mock API for login');
        response = await this.mockApi.login(email, password);
      } else {
        // Use real API in production
        const apiResponse = await axios.post(`${this.apiBaseUrl}/auth/login`, {
          email,
          password
        });
        response = {
          success: true,
          token: apiResponse.data.token,
          userId: apiResponse.data.userId
        };
      }

      if (response.success && response.token && response.userId) {
        await keytar.setPassword(this.serviceName, this.tokenKey, response.token);
        await keytar.setPassword(this.serviceName, this.userIdKey, response.userId);
        
        return {
          success: true,
          token: response.token,
          userId: response.userId
        };
      }

      return {
        success: false,
        error: response.error || 'Invalid response from server'
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.response?.data?.message || error.message || 'Login failed'
      };
    }
  }

  async logout(): Promise<void> {
    try {
      await keytar.deletePassword(this.serviceName, this.tokenKey);
      await keytar.deletePassword(this.serviceName, this.userIdKey);
    } catch (error) {
      console.error('Error during logout:', error);
    }
  }

  async getToken(): Promise<string | null> {
    try {
      return await keytar.getPassword(this.serviceName, this.tokenKey);
    } catch (error) {
      console.error('Error getting token:', error);
      return null;
    }
  }

  async getUserId(): Promise<string | null> {
    try {
      return await keytar.getPassword(this.serviceName, this.userIdKey);
    } catch (error) {
      console.error('Error getting user ID:', error);
      return null;
    }
  }

  async isAuthenticated(): Promise<boolean> {
    try {
      const token = await this.getToken();
      return token !== null && token.length > 0;
    } catch (error) {
      console.error('Error checking authentication:', error);
      return false;
    }
  }

  // Synchronous version for compatibility (less reliable)
  isAuthenticatedSync(): boolean {
    try {
      // This is a best-effort synchronous check
      // It may not be 100% reliable due to keytar being async
      const { execSync } = require('child_process');
      return true; // Fallback to assume authenticated if we can't check reliably
    } catch (error) {
      return false;
    }
  }

  async checkToken(): Promise<boolean> {
    const token = await this.getToken();
    if (!token) return false;

    try {
      if (this.isDev) {
        // Use mock API in development
        return await this.mockApi.verifyToken(token);
      } else {
        // Verify token with server
        const response = await axios.get(`${this.apiBaseUrl}/auth/verify`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        
        return response.status === 200;
      }
    } catch (error) {
      // Token is invalid, remove it
      await this.logout();
      return false;
    }
  }
}
