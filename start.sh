#!/bin/bash

# Terminate background processes on exit
cleanup() {
    echo "Stopping backend and frontend processes..."
    kill $BACKEND_PID $FRONTEND_PID 2>/dev/null
    exit
}
trap cleanup INT TERM

# Navigate to backend and start
echo "=============================="
echo "Starting NeuroVox Backend..."
echo "=============================="
cd backend
# Check if virtualenv is active or if we need to install dependencies
pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000 &
BACKEND_PID=$!

# Navigate to frontend and start
echo "=============================="
echo "Starting NeuroVox Frontend..."
echo "=============================="
cd ../frontend
npm install
npm run dev &
FRONTEND_PID=$!

echo "=============================="
echo "NeuroVox Services Started!"
echo "Backend: http://localhost:8000"
echo "Frontend: http://localhost:5173"
echo "Press Ctrl+C to stop both servers."
echo "=============================="

wait
