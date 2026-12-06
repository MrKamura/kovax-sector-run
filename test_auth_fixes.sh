#!/bin/bash

# Test script to validate authentication fixes
# Usage: ./test_auth_fixes.sh

echo "Testing Authentication Fixes..."
echo "================================"

# Start server in background
echo "Starting server..."
cd "$(dirname "$0")"
yarn dev > /tmp/server_test.log 2>&1 &
SERVER_PID=$!

# Wait for server to start
sleep 8

echo "Server PID: $SERVER_PID"
echo "Checking server status..."
if curl -s http://localhost:3000 > /dev/null; then
    echo "✅ Server is running"
else
    echo "❌ Server failed to start"
    echo "Server logs:"
    cat /tmp/server_test.log
    kill $SERVER_PID 2>/dev/null || true
    exit 1
fi

# Test 1: Register a new user
echo ""
echo "Test 1: Register new user"
REGISTER_RESPONSE=$(curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test_fix@example.com","password":"test1234"}')

if echo "$REGISTER_RESPONSE" | grep -q "email already used" || echo "$REGISTER_RESPONSE" | grep -q "user"; then
    echo "✅ Registration works (or user already exists)"
    echo "Response: $REGISTER_RESPONSE" | head -1
else
    echo "❌ Registration failed"
    echo "Response: $REGISTER_RESPONSE"
fi

# Test 2: Login with registered user
echo ""
echo "Test 2: Login with registered user"
LOGIN_RESPONSE=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test_fix@example.com","password":"test1234"}')

if echo "$LOGIN_RESPONSE" | grep -q "user" && ! echo "$LOGIN_RESPONSE" | grep -q "error"; then
    echo "✅ Login works"
    echo "Response: $LOGIN_RESPONSE" | head -1
else
    echo "❌ Login failed"
    echo "Response: $LOGIN_RESPONSE"
fi

# Test 3: Check session
echo ""
echo "Test 3: Check session (me endpoint)"
ME_RESPONSE=$(curl -s http://localhost:3000/api/auth/me \
  -H "Cookie: session=$(echo "$LOGIN_RESPONSE" | grep -oP '"session":"\K[^"]+')")

if echo "$ME_RESPONSE" | grep -q "user" && ! echo "$ME_RESPONSE" | grep -q "null"; then
    echo "✅ Session works"
    echo "Response: $ME_RESPONSE" | head -1
else
    echo "❌ Session check failed"
    echo "Response: $ME_RESPONSE"
fi

# Cleanup
echo ""
echo "Stopping server..."
kill $SERVER_PID 2>/dev/null || true
wait $SERVER_PID 2>/dev/null || true

echo ""
echo "================================"
echo "All tests completed!"
