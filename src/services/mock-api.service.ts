/**
 * Demo/Mock API Service
 * This can be used for testing the application without a real backend
 */

export class MockApiService {
  private static instance: MockApiService;
  private users = new Map<string, { password: string; userId: string; token: string; name: string }>();
  private otpCodes = new Map<string, { otp: string; expires: number }>();

  constructor() {
    // Add a demo user for testing
    this.users.set('demo@zytrack.com', {
      password: 'demo123',
      userId: 'user-123',
      token: 'mock-token-abc123',
      name: 'Demo User'
    });
    
    this.users.set('test@example.com', {
      password: 'test123',
      userId: 'user-456',
      token: 'mock-token-def456',
      name: 'Test User'
    });
  }

  static getInstance(): MockApiService {
    if (!MockApiService.instance) {
      MockApiService.instance = new MockApiService();
    }
    return MockApiService.instance;
  }

  // OTP-based login methods
  async requestOTP(email: string): Promise<{ success: boolean; message?: string; error?: string }> {
    await new Promise(resolve => setTimeout(resolve, 800)); // Simulate network delay

    const user = this.users.get(email);
    if (!user) {
      return { success: false, error: 'Email not found' };
    }

    // Generate a simple OTP (6 digits)
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expires = Date.now() + 5 * 60 * 1000; // 5 minutes expiry

    this.otpCodes.set(email, { otp, expires });

    console.log(`📧 Mock OTP for ${email}: ${otp} (expires in 5 minutes)`);
    
    return {
      success: true,
      message: `OTP sent to ${email}. For demo purposes, the OTP is: ${otp}`
    };
  }

  async verifyOTP(email: string, otp: string): Promise<{ success: boolean; token?: string; userId?: string; error?: string }> {
    await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate network delay

    const user = this.users.get(email);
    if (!user) {
      return { success: false, error: 'Email not found' };
    }

    const otpData = this.otpCodes.get(email);
    if (!otpData) {
      return { success: false, error: 'No OTP requested for this email' };
    }

    if (Date.now() > otpData.expires) {
      this.otpCodes.delete(email);
      return { success: false, error: 'OTP has expired' };
    }

    if (otpData.otp !== otp) {
      return { success: false, error: 'Invalid OTP' };
    }

    // OTP is valid, remove it and return token
    this.otpCodes.delete(email);

    return {
      success: true,
      token: user.token,
      userId: user.userId
    };
  }

  async getCurrentUser(token: string): Promise<{ id: string; email: string; name: string } | null> {
    await new Promise(resolve => setTimeout(resolve, 500)); // Simulate network delay
    
    for (const [email, user] of this.users.entries()) {
      if (user.token === token) {
        return {
          id: user.userId,
          email: email,
          name: user.name
        };
      }
    }
    return null;
  }

  // Legacy password-based login (kept for backward compatibility)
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
    await new Promise(resolve => setTimeout(resolve, 1500)); // Simulate upload time
    
    console.log(`📤 Mock upload: ${screenshotPath} for user ${userId}`);
    console.log(`📁 File size: ${require('fs').statSync(screenshotPath).size} bytes`);
    
    // Simulate successful upload (no auth check needed for now)
    console.log('✅ Mock upload completed successfully');
    return true;
  }
}
