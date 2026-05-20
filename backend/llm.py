import os
import json
import logging
import requests
from dotenv import load_dotenv

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("NeuroVoxLLM")

# Load environment variables
load_dotenv()

OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://localhost:11434").rstrip('/')
DEFAULT_MODEL = os.getenv("DEFAULT_MODEL", "llama3.2")

def check_ollama_health():
    """Checks if the local Ollama service is reachable."""
    try:
        url = f"{OLLAMA_HOST}/api/tags"
        response = requests.get(url, timeout=2)
        if response.status_code == 200:
            return True
        return False
    except Exception:
        return False

def get_response(prompt: str, history: list, model: str = None) -> str:
    """Sends prompt and history to Ollama and returns the non-streamed text response."""
    if not model:
        model = DEFAULT_MODEL
        
    url = f"{OLLAMA_HOST}/api/chat"
    
    system_prompt = (
        "You are NeuroVox, a helpful voice AI assistant. "
        "Keep responses concise (2-3 sentences max) and conversational, "
        "since your responses will be spoken aloud."
    )
    
    messages = [{"role": "system", "content": system_prompt}]
    
    # Append last 10 messages of conversation history
    last_history = history[-10:] if history else []
    for msg in last_history:
        messages.append({
            "role": msg["role"],
            "content": msg["content"]
        })
        
    # Append user prompt
    messages.append({"role": "user", "content": prompt})
    
    payload = {
        "model": model,
        "messages": messages,
        "stream": False
    }
    
    try:
        logger.info(f"Sending prompt to Ollama model {model}...")
        response = requests.post(url, json=payload, timeout=20)
        response.raise_for_status()
        data = response.json()
        return data["message"]["content"]
    except requests.exceptions.ConnectionError:
        logger.error("Connection to Ollama failed. Ollama service may not be running.")
        raise ConnectionError("Ollama is not running. Please start Ollama locally on port 11434.")
    except Exception as e:
        logger.error(f"Error querying Ollama: {e}")
        raise Exception(f"Failed to communicate with local LLM: {str(e)}")

def get_response_stream(prompt: str, history: list, model: str = None):
    """Streams token chunks from local Ollama model."""
    if not model:
        model = DEFAULT_MODEL
        
    url = f"{OLLAMA_HOST}/api/chat"
    
    system_prompt = (
        "You are NeuroVox, a helpful voice AI assistant. "
        "Keep responses concise (2-3 sentences max) and conversational, "
        "since your responses will be spoken aloud."
    )
    
    messages = [{"role": "system", "content": system_prompt}]
    
    # Append last 10 messages of conversation history
    last_history = history[-10:] if history else []
    for msg in last_history:
        messages.append({
            "role": msg["role"],
            "content": msg["content"]
        })
        
    # Append user prompt
    messages.append({"role": "user", "content": prompt})
    
    payload = {
        "model": model,
        "messages": messages,
        "stream": True
    }
    
    try:
        logger.info(f"Initiating streaming with Ollama model {model}...")
        response = requests.post(url, json=payload, stream=True, timeout=20)
        response.raise_for_status()
        
        for line in response.iter_lines():
            if line:
                chunk = json.loads(line.decode('utf-8'))
                if "message" in chunk and "content" in chunk["message"]:
                    yield chunk["message"]["content"]
    except requests.exceptions.ConnectionError:
        logger.error("Connection to Ollama failed during streaming request.")
        raise ConnectionError("Ollama is not running. Please start Ollama locally on port 11434.")
    except Exception as e:
        logger.error(f"Error streaming from Ollama: {e}")
        raise Exception(f"Streaming failed: {str(e)}")
