/**
 * Demo/Mock API Service
 * This can be used for testing the application without a real backend
 */

import { AuthService } from './auth.service';

export class MockApiService {
  private static instance: MockApiService;
  private users = new Map<string, { password: string; userId: string; token: string }>();

  constructor() {
    // Add a demo user for testing
    this.users.set('demo@zytrack.com', {
      password: 'demo123',
      userId: 'user-123',
      token: 'mock-token-abc123'
    });
  }

  static getInstance(): MockApiService {
    if (!MockApiService.instance) {
      MockApiService.instance = new MockApiService();
    }
    return MockApiService.instance;
  }

  async login(email: string, password: string): Promise<{ success: boolean; token?: string; userId?: string; error?: string }> {
    await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate network delay

    const user = this.users.get(email);
    if (!user || user.password !== password) {
      return { success: false, error: 'Invalid email or password' };
    }

    return {
      success: true,
      token: user.token,
      userId: user.userId
    };
  }

  async verifyToken(token: string): Promise<boolean> {
    await new Promise(resolve => setTimeout(resolve, 500)); // Simulate network delay
    
    for (const user of this.users.values()) {
      if (user.token === token) {
        return true;
      }
    }
    return false;
  }

  async uploadScreenshot(screenshotPath: string, userId: string, token: string): Promise<boolean> {
    await new Promise(resolve => setTimeout(resolve, 2000)); // Simulate upload time
    
    console.log(`Mock upload: ${screenshotPath} for user ${userId}`);
    
    // Verify token
    const isValidToken = await this.verifyToken(token);
    if (!isValidToken) {
      throw new Error('Invalid token');
    }

    // Simulate successful upload
    return true;
  }
}
