import os
import json
import logging
from datetime import datetime
from fastapi import FastAPI, UploadFile, File, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

import database
import llm
import stt
import tts

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("NeuroVoxMain")

# Load environment variables
load_dotenv()

app = FastAPI(title="NeuroVox API", version="1.0.0")

# Enable CORS for frontend development server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ChatRequest(BaseModel):
    message: str
    session_id: str
    model: str = "llama3.2"

@app.get("/api/health")
def get_health():
    """Checks the status of backend connections to Ollama and MongoDB."""
    mongodb_ok = database.check_db_health()
    ollama_ok = llm.check_ollama_health()
    
    status_code = 200
    if not mongodb_ok or not ollama_ok:
        # We still return 200 but report the states so frontend can show banners
        pass
        
    return {
        "status": "healthy" if mongodb_ok and ollama_ok else "degraded",
        "mongodb": mongodb_ok,
        "ollama": ollama_ok,
        "fallback_mode": database.is_fallback_mode()
    }

@app.post("/api/chat")
def post_chat(request: ChatRequest):
    """
    Standard chat endpoint. Save user message, query Ollama,
    save AI message, speak the response, and return JSON payload.
    """
    try:
        # 1. Fetch historical conversation context from DB
        history = database.get_history(request.session_id)
        
        # 2. Save user message to database
        database.save_message(
            session_id=request.session_id,
            role="user",
            content=request.message,
            model_used=request.model
        )
        
        # 3. Query LLM
        logger.info(f"Querying LLM with model: {request.model}")
        response_text = llm.get_response(request.message, history, request.model)
        
        # 4. Save LLM response to database
        database.save_message(
            session_id=request.session_id,
            role="assistant",
            content=response_text,
            model_used=request.model
        )
        
        # 5. Play response aloud
        tts.speak(response_text)
        
        return {
            "response": response_text,
            "session_id": request.session_id,
            "timestamp": datetime.utcnow().isoformat()
        }
    except ConnectionError as ce:
        logger.error(f"Ollama offline: {ce}")
        raise HTTPException(status_code=503, detail=str(ce))
    except Exception as e:
        logger.error(f"Chat error: {e}")
        raise HTTPException(status_code=500, detail=f"Internal Server Error: {str(e)}")

@app.post("/api/voice")
async def post_voice(file: UploadFile = File(...)):
    """Transcribes an uploaded audio file and returns the transcribed text."""
    try:
        logger.info(f"Received audio file upload: name={file.filename}, type={file.content_type}")
        file_bytes = await file.read()
        
        # Transcribe audio file using stt module
        text = stt.transcribe_wav(file_bytes)
        
        if not text:
            raise HTTPException(status_code=400, detail="Didn't catch that, try again")
            
        return {"text": text}
    except HTTPException as he:
        raise he
    except Exception as e:
        logger.error(f"Voice transcription error: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to process audio file: {str(e)}")

@app.get("/api/history/{session_id}")
def get_session_history(session_id: str):
    """Fetches the conversation logs for the specified session ID."""
    try:
        history = database.get_history(session_id)
        return {"history": history}
    except Exception as e:
        logger.error(f"History retrieval error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/history/{session_id}")
def delete_session_history(session_id: str):
    """Clears conversation logs for the specified session ID."""
    try:
        success = database.clear_history(session_id)
        return {"status": "success" if success else "not_found", "session_id": session_id}
    except Exception as e:
        logger.error(f"History clearance error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.websocket("/ws/voice")
async def websocket_voice(websocket: WebSocket):
    """
    WebSocket endpoint for real-time streaming operations.
    Supports receiving audio chunks (binary) or text payloads (JSON),
    queries Ollama with streaming tokens, writes back to DB, and speaks.
    """
    await websocket.accept()
    logger.info("WebSocket connection established on /ws/voice")
    
    audio_buffer = bytearray()
    
    try:
        while True:
            # Wait for text or binary frames
            message = await websocket.receive()
            
            # 1. Handle Binary Frames (Streaming Audio bytes)
            if "bytes" in message:
                audio_buffer.extend(message["bytes"])
                
            # 2. Handle Text Frames (JSON instructions or messages)
            elif "text" in message:
                text_data = message["text"]
                
                # Check for control signals
                if text_data == "PROCESS_AUDIO":
                    if not audio_buffer:
                        await websocket.send_json({"type": "error", "message": "No audio received"})
                        continue
                        
                    # Process and transcribe the accumulated audio
                    logger.info(f"Processing accumulated audio buffer of size: {len(audio_buffer)} bytes")
                    transcription = stt.transcribe_wav(bytes(audio_buffer))
                    # Clear buffer for next turn
                    audio_buffer.clear()
                    
                    if not transcription:
                        await websocket.send_json({"type": "error", "message": "Didn't catch that, try again"})
                        continue
                        
                    await websocket.send_json({"type": "transcription", "text": transcription})
                    
                elif text_data == "CLEAR_AUDIO":
                    audio_buffer.clear()
                    logger.info("Cleared WebSocket audio buffer")
                    await websocket.send_json({"type": "status", "message": "Audio buffer cleared"})
                    
                else:
                    # Normal Chat message payload (JSON)
                    try:
                        data = json.loads(text_data)
                        prompt = data.get("message")
                        session_id = data.get("session_id")
                        model = data.get("model", "llama3.2")
                        
                        if not prompt or not session_id:
                            await websocket.send_json({"type": "error", "message": "Invalid message structure"})
                            continue
                            
                        # Save User Message to DB
                        database.save_message(session_id, "user", prompt, model)
                        
                        # Retrieve context
                        history = database.get_history(session_id)
                        
                        # Stream response back
                        await websocket.send_json({"type": "stream_start"})
                        
                        accumulated_response = []
                        
                        try:
                            # Stream from LLM
                            for chunk in llm.get_response_stream(prompt, history, model):
                                accumulated_response.append(chunk)
                                await websocket.send_json({"type": "stream_chunk", "text": chunk})
                                
                            full_response = "".join(accumulated_response)
                            
                            # Save Assistant response to DB
                            database.save_message(session_id, "assistant", full_response, model)
                            
                            # Play response aloud (offline/pyttsx3)
                            tts.speak(full_response)
                            
                            await websocket.send_json({
                                "type": "stream_end",
                                "full_text": full_response,
                                "timestamp": datetime.utcnow().isoformat()
                            })
                            
                        except ConnectionError as ce:
                            await websocket.send_json({"type": "error", "message": "Ollama is offline. Start Ollama."})
                        except Exception as e:
                            await websocket.send_json({"type": "error", "message": f"LLM error: {str(e)}"})
                            
                    except json.JSONDecodeError:
                        await websocket.send_json({"type": "error", "message": "JSON decoding error"})
                        
    except WebSocketDisconnect:
        logger.info("WebSocket disconnected.")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
    finally:
        audio_buffer.clear()

if __name__ == "__main__":
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
