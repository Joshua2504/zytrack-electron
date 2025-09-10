# Zytrack Electron - Setup & Usage Guide

## 🚀 Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Development Mode (with Mock API)
```bash
npm run dev
```
**Login Credentials for Testing:**
- Email: `demo@zytrack.com`
- Password: `demo123`

### 3. Production Build
```bash
npm run build
npm start
```

## 📸 Features Overview

### ✅ Completed Features:
- **Cross-Platform Compatibility** - Works on Windows, macOS, Linux
- **System Tray Integration** - Minimalist tray-based interface
- **Secure Authentication** - Login with email/password using Keytar
- **Screenshot Capture** - Cross-platform screenshot capture with configurable intervals
- **Mock API Service** - Complete testing environment without backend
- **Auto-Updates Ready** - Electron-updater integration
- **TypeScript** - Full type safety and modern development
- **Background Operation** - Runs silently in system tray

### 🎯 Tray Menu Controls:
- **Login/Logout** - Secure authentication
- **Start/Stop Tracking** - Control screenshot capture
- **Interval Settings** - 10s, 30s, 60s, 300s options
- **Quit** - Clean application shutdown

### 🔧 Architecture:

```
src/
├── main/
│   └── index.ts          # Main Electron process & tray management
├── services/
│   ├── auth.service.ts   # Authentication (real + mock)
│   ├── screenshot.service.ts # Cross-platform screenshot capture
│   ├── upload.service.ts # API uploads (real API only)
│   └── mock-api.service.ts # Development testing API
└── index.ts              # Application entry point
```

## 🛠 Development

### Mock API Testing
The app uses mock API for authentication in development mode:
- **Email:** `demo@zytrack.com`
- **Password:** `demo123`
- **Note:** Screenshots are uploaded to the real API (not mocked)
- Authentication tokens are stored securely with Keytar

### Environment Variables
Create `.env` file:
```bash
API_BASE_URL=https://your-api.com
NODE_ENV=development
```

### Build Commands
```bash
npm run build          # TypeScript compilation
npm run dev           # Development with mock API
npm start             # Production mode
npm run pack          # Package for distribution
npm run dist          # Build & publish
```

## 📦 Distribution

### Package for Release:
```bash
npm run dist
```

Builds for current platform in `release/` directory.

### Auto-Update Configuration:

The app includes simple self-hosted auto-update functionality:

```bash
# Build the app locally
npm run dist

# Deploy to your server (use the provided script)
./deploy-updates.sh

# Or manually upload release/ folder contents to your server
```

**Configuration:**
1. Set your update server URL in `.env`:
   ```
   UPDATE_SERVER_URL=https://your-domain.com/updates
   ```

2. Upload all files from `release/` folder to your server's `/updates` directory

3. App will check for updates automatically

**Features:**
- ✅ Simple HTTP server-based updates
- ✅ Manual deployment control
- ✅ Automatic update checking
- ✅ Cross-platform support
- ✅ No complex setup required

See `AUTO_UPDATE_GUIDE.md` for detailed server setup instructions.

## 🔒 Security

- **No stored passwords** - Only secure tokens via Keytar
- **HTTPS API communication** - All requests use secure protocols
- **Local file cleanup** - Screenshots deleted after upload
- **Token validation** - Automatic token verification

## 🎮 Usage

1. **Start Application** - App appears in system tray
2. **Login** - Right-click tray → Login with credentials
3. **Configure** - Set screenshot interval (10s-300s)
4. **Start Tracking** - Begin screenshot capture
5. **Monitor** - View status in tray tooltip

## 🔧 API Endpoints Expected

### Authentication:
- `POST /auth/login` - Login with email/password
- `GET /auth/verify` - Verify token validity

### Screenshots:
- `POST /api/screenshots/upload` - Upload screenshot
  - Form fields: `screenshot` (file), `userId`, `timestamp`
  - Header: `Authorization: Bearer <token>`

## 💡 Customization

### Change Screenshot Intervals:
Edit `src/main/index.ts` → `updateTrayMenu()` → submenu options

### Update API Endpoints:
Edit `src/services/*.service.ts` files

### Add New Features:
Follow the service-oriented architecture pattern

## 🐛 Troubleshooting

### macOS Permissions:
App may request Screen Recording permissions on first screenshot.

### Build Issues:
```bash
rm -rf node_modules dist
npm install
npm run build
```

### Keytar Issues:
If authentication fails, rebuild native dependencies:
```bash
npm run postinstall
```

## 📱 Platform-Specific Notes

### macOS:
- App hides from dock automatically
- Screen recording permission required
- Native keychain integration

### Windows:
- System tray integration
- Windows Credential Manager storage

### Linux:
- System tray support varies by desktop environment
- Secure storage via libsecret

## 🚀 Ready for Production!

The application is fully functional with:
- ✅ Complete authentication system
- ✅ Screenshot capture & upload
- ✅ System tray interface
- ✅ Auto-update capability
- ✅ Cross-platform compatibility
- ✅ Secure credential storage
- ✅ Mock API for testing

Just update the API endpoints in the service files and deploy!
