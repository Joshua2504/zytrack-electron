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

interface OTPRequestResponse {
  success: boolean;
  message?: string;
  error?: string;
}

interface OTPVerifyResponse {
  success: boolean;
  token?: string;
  userId?: string;
  error?: string;
}

interface UserInfo {
  id: string;
  email: string;
  name?: string;
}

export class AuthService {
  private readonly serviceName = 'zytrack-electron';
  private readonly tokenKey = 'auth-token';
  private readonly userIdKey = 'user-id';
  private readonly apiBaseUrl = process.env.API_BASE_URL || 'https://api.zytrack.com';
  private readonly isDev = process.env.NODE_ENV === 'development' || process.argv.includes('--dev');
  private readonly useRealApi = process.env.USE_REAL_API === 'true';
  private mockApi: MockApiService;
  private tokenValidationInterval: NodeJS.Timeout | null = null;

  constructor() {
    console.log(`🔗 API Base URL: ${this.apiBaseUrl}`);
    console.log(`🔧 Development mode: ${this.isDev}`);
    console.log(`🌐 Use real API: ${this.useRealApi}`);
    this.mockApi = MockApiService.getInstance();
    // Disabled automatic token validation to prevent session expiration issues
    // this.startTokenValidation();
  }

  // Start automatic token validation every 5 minutes (less aggressive)
  private startTokenValidation(): void {
    this.tokenValidationInterval = setInterval(async () => {
      const token = await this.getToken();
      if (token) {
        console.log('Performing token validation check...');
        const isValid = await this.checkToken();
        if (!isValid) {
          console.log('Token validation failed, user logged out');
          // Token is invalid, clear stored credentials
          await this.logout();
        } else {
          console.log('Token validation successful');
        }
      }
    }, 300000); // Check every 5 minutes instead of 10 seconds
  }

  // Stop token validation (cleanup)
  destroy(): void {
    if (this.tokenValidationInterval) {
      clearInterval(this.tokenValidationInterval);
      this.tokenValidationInterval = null;
    }
  }

  // Request OTP for login
  async requestLoginOTP(email: string): Promise<OTPRequestResponse> {
    try {
      let response;
      
      if (this.isDev && !this.useRealApi) {
        // Use mock API in development (unless real API is forced)
        console.log('Using mock API for OTP request');
        response = await this.mockApi.requestOTP(email);
      } else {
        // Use real API in production or when forced
        console.log('Using real API for OTP request: ' + this.apiBaseUrl);
        console.log('API request:', { email });
        
        const apiResponse = await axios.post(`${this.apiBaseUrl}/api/auth/login/request`, {
          email
        });
        
        console.log('API response status:', apiResponse.status);
        console.log('API response data:', apiResponse.data);
        
        response = {
          success: true,
          message: apiResponse.data.message || 'OTP sent successfully'
        };
      }

      return response;
    } catch (error: any) {
      console.error('OTP request error:', error);
      console.error('Error response data:', error.response?.data);
      console.error('Error status:', error.response?.status);
      
      return {
        success: false,
        error: error.response?.data?.message || error.message || 'Failed to send OTP'
      };
    }
  }

  // Verify OTP and get token
  async verifyOTP(email: string, otp: string): Promise<OTPVerifyResponse> {
    try {
      let response;
      
      if (this.isDev && !this.useRealApi) {
        // Use mock API in development (unless real API is forced)
        console.log('Using mock API for OTP verification');
        response = await this.mockApi.verifyOTP(email, otp);
      } else {
        // Use real API in production or when forced
        console.log('Using real API for OTP verification');
        console.log('API request:', { email, otp });
        
        const apiResponse = await axios.post(`${this.apiBaseUrl}/api/auth/login/verify`, {
          email,
          otp
        });
        
        console.log('API response status:', apiResponse.status);
        console.log('API response data:', apiResponse.data);
        
        // Handle various response structures the API might return
        // Check if data is nested under a 'data' property
        const responseData = apiResponse.data.data || apiResponse.data;
        
        let token = responseData.token;
        let userId = responseData.userId || responseData.user?.id || responseData.id;
        
        // If token or userId is missing, try alternative field names
        if (!token) {
          token = responseData.access_token || responseData.accessToken || apiResponse.data.token;
        }
        
        if (!userId) {
          userId = responseData.user_id || responseData.userID || responseData.sub || apiResponse.data.userId || apiResponse.data.user?.id;
        }
        
        console.log('Extracted token:', token ? 'present' : 'missing');
        console.log('Extracted userId:', userId);
        
        response = {
          success: true,
          token: token,
          userId: userId ? String(userId) : undefined
        };
      }

      if (response.success && response.token && response.userId) {
        await keytar.setPassword(this.serviceName, this.tokenKey, response.token);
        await keytar.setPassword(this.serviceName, this.userIdKey, response.userId);
        
        console.log('OTP verification successful, credentials stored');
        return {
          success: true,
          token: response.token,
          userId: response.userId
        };
      }

      console.log('OTP verification failed - missing required fields');
      console.log('Response:', { success: response.success, hasToken: !!response.token, hasUserId: !!response.userId });
      
      return {
        success: false,
        error: response.error || 'Invalid OTP verification response - missing token or user ID'
      };
    } catch (error: any) {
      console.error('OTP verification error:', error);
      console.error('Error response data:', error.response?.data);
      console.error('Error status:', error.response?.status);
      
      return {
        success: false,
        error: error.response?.data?.message || error.message || 'OTP verification failed'
      };
    }
  }

  // Get current user info (requires valid token)
  async getCurrentUser(): Promise<UserInfo | null> {
    const token = await this.getToken();
    if (!token) return null;

    try {
      if (this.isDev) {
        // Use mock API in development
        return await this.mockApi.getCurrentUser(token);
      } else {
        // Use real API in production
        const response = await axios.get(`${this.apiBaseUrl}/api/auth/me`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        
        return response.data.user || response.data;
      }
    } catch (error) {
      console.error('Error getting current user:', error);
      return null;
    }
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
      const token = await this.getToken();
      
      if (token) {
        try {
          if (this.isDev) {
            // Use mock API in development
            console.log('Using mock API for logout');
            // Mock API doesn't need actual logout call
          } else {
            // Call real API logout endpoint
            await axios.post(`${this.apiBaseUrl}/api/auth/logout`, {}, {
              headers: {
                Authorization: `Bearer ${token}`
              }
            });
          }
        } catch (error) {
          console.error('Error calling logout API:', error);
          // Continue with local cleanup even if API call fails
        }
      }
      
      // Clear local storage regardless of API call result
      await keytar.deletePassword(this.serviceName, this.tokenKey);
      await keytar.deletePassword(this.serviceName, this.userIdKey);
      console.log('Logout completed');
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
      if (!token) return false;
      
      // In development mode, trust any stored token for simplicity
      if (this.isDev) {
        return true;
      }
      
      // In production, verify the token with the server
      return await this.checkToken();
    } catch (error) {
      return false;
    }
  }

  async checkToken(): Promise<boolean> {
    const token = await this.getToken();
    if (!token) {
      console.log('checkToken: No token found');
      return false;
    }

    try {
      if (this.isDev && !this.useRealApi) {
        // Use mock API in development
        console.log('checkToken: Using mock API for token verification');
        const isValid = await this.mockApi.verifyToken(token);
        console.log('checkToken: Mock API result:', isValid);
        return isValid;
      } else {
        // Verify token with server using /api/auth/me endpoint
        console.log('checkToken: Using real API for token verification');
        console.log('checkToken: API Base URL:', this.apiBaseUrl);
        console.log('checkToken: Token present:', token ? 'yes' : 'no');
        
        const response = await axios.get(`${this.apiBaseUrl}/api/auth/me`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        
        console.log('checkToken: API response status:', response.status);
        console.log('checkToken: API response data:', response.data);
        
        // Check if response contains user data (id and email)
        const userData = response.data;
        const isValid = response.status === 200 && userData && userData.id && userData.email;
        console.log('checkToken: Real API result:', isValid);
        return isValid;
      }
    } catch (error: any) {
      console.error('checkToken: Error during token verification:', error.response?.status, error.response?.data || error.message);
      // Don't automatically logout on network errors - let the interval retry
      return false;
    }
  }
}
