#!/bin/bash

# Simple deployment script for self-hosted updates
# Usage: ./deploy-updates.sh [server-path]

set -e

echo "🏗️  Building Electron app..."
npm run dist

if [ $? -ne 0 ]; then
    echo "❌ Build failed!"
    exit 1
fi

echo "✅ Build completed successfully"

RELEASE_DIR="./release"
SERVER_PATH="${1:-user@your-server.com:/var/www/html/updates/}"

echo "📦 Files to deploy:"
ls -la $RELEASE_DIR

echo ""
echo "🚀 Ready to deploy to: $SERVER_PATH"
echo ""
echo "Choose deployment method:"
echo "1) rsync (recommended)"
echo "2) scp"
echo "3) Show files only (no deploy)"
echo ""
read -p "Enter choice (1-3): " choice

case $choice in
    1)
        echo "📤 Deploying with rsync..."
        rsync -av --progress $RELEASE_DIR/ $SERVER_PATH
        echo "✅ Deployment completed with rsync"
        ;;
    2)
        echo "📤 Deploying with scp..."
        scp -r $RELEASE_DIR/* $SERVER_PATH
        echo "✅ Deployment completed with scp"
        ;;
    3)
        echo "📋 Files ready for manual deployment:"
        echo "Source: $RELEASE_DIR"
        echo "Upload all files to your update server"
        ;;
    *)
        echo "❌ Invalid choice"
        exit 1
        ;;
esac

echo ""
echo "🎯 Post-deployment checklist:"
echo "  - Verify files are accessible at https://your-server.com/updates/"
echo "  - Check that latest.yml files are present"
echo "  - Test update check in your app"
echo ""
echo "🔗 Test URLs:"
echo "  https://your-server.com/updates/latest.yml"
echo "  https://your-server.com/updates/latest-mac.yml"
echo "  https://your-server.com/updates/latest-linux.yml"
