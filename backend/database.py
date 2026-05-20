import os
import logging
from datetime import datetime
from pymongo import MongoClient, ASCENDING
from pymongo.errors import ConnectionFailure, ServerSelectionTimeoutError
from dotenv import load_dotenv

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("NeuroVoxDB")

# Load environment variables
load_dotenv()

MONGODB_URI = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
MONGODB_DB_NAME = os.getenv("MONGODB_DB_NAME", "neurovox_db")

# In-memory storage fallback
_in_memory_db = {}
_use_in_memory = False

db_client = None
db = None
conversations_col = None

def init_db():
    global db_client, db, conversations_col, _use_in_memory
    
    if _use_in_memory:
        return
        
    try:
        logger.info(f"Connecting to MongoDB at URI: {MONGODB_URI.split('@')[-1] if '@' in MONGODB_URI else MONGODB_URI}")
        # Use a short timeout of 5 seconds for connection attempt
        db_client = MongoClient(MONGODB_URI, serverSelectionTimeoutMS=5000)
        
        # Trigger connection check
        db_client.admin.command('ping')
        
        db = db_client[MONGODB_DB_NAME]
        conversations_col = db["conversations"]
        
        # Create indexes on session_id and timestamp
        conversations_col.create_index([("session_id", ASCENDING)])
        conversations_col.create_index([("timestamp", ASCENDING)])
        
        logger.info("Successfully connected to MongoDB and verified index configuration.")
        _use_in_memory = False
    except (ConnectionFailure, ServerSelectionTimeoutError, Exception) as e:
        logger.warning(f"MongoDB connection failed: {e}. Falling back to in-memory database storage.")
        _use_in_memory = True
        db_client = None
        db = None
        conversations_col = None

# Run initialization
init_db()

def check_db_health():
    """Returns True if MongoDB is active and healthy, False otherwise."""
    global _use_in_memory
    if _use_in_memory or db_client is None:
        # Try re-initializing database in case it recovered
        try:
            logger.info("Attempting to reconnect/re-verify MongoDB connection...")
            client = MongoClient(MONGODB_URI, serverSelectionTimeoutMS=2000)
            client.admin.command('ping')
            # If successful, re-initialize
            _use_in_memory = False
            init_db()
            return True
        except Exception:
            _use_in_memory = True
            return False
    try:
        db_client.admin.command('ping')
        return True
    except Exception:
        _use_in_memory = True
        return False

def is_fallback_mode():
    """Returns True if the application is using the in-memory fallback database."""
    return _use_in_memory

def save_message(session_id: str, role: str, content: str, model_used: str = "llama3.2"):
    """Saves a conversation message to MongoDB or in-memory fallback."""
    timestamp = datetime.utcnow().isoformat()
    message = {
        "session_id": session_id,
        "role": role,
        "content": content,
        "timestamp": timestamp,
        "model_used": model_used
    }
    
    # Always try to verify if DB recovered before writing, if we were in fallback mode
    if _use_in_memory:
        check_db_health()
        
    if not _use_in_memory and conversations_col is not None:
        try:
            conversations_col.insert_one(message)
            logger.info(f"Saved message to MongoDB for session {session_id}")
            return message
        except Exception as e:
            logger.error(f"Failed to write to MongoDB: {e}. Saving to in-memory store instead.")
            # Do not raise error, fall through to in-memory fallback
            pass

    # Fallback to in-memory storage
    if session_id not in _in_memory_db:
        _in_memory_db[session_id] = []
    _in_memory_db[session_id].append(message)
    logger.info(f"Saved message to In-Memory Store for session {session_id}")
    return message

def get_history(session_id: str):
    """Retrieves conversation history (ordered by timestamp) for a given session ID."""
    # Check if DB has recovered
    if _use_in_memory:
        check_db_health()
        
    if not _use_in_memory and conversations_col is not None:
        try:
            cursor = conversations_col.find({"session_id": session_id}).sort("timestamp", ASCENDING)
            history = []
            for doc in cursor:
                history.append({
                    "session_id": doc["session_id"],
                    "role": doc["role"],
                    "content": doc["content"],
                    "timestamp": doc["timestamp"],
                    "model_used": doc.get("model_used", "llama3.2")
                })
            return history
        except Exception as e:
            logger.error(f"Error fetching history from MongoDB: {e}. Falling back to in-memory history.")
            
    # Fallback to in-memory storage
    return _in_memory_db.get(session_id, [])

def clear_history(session_id: str):
    """Clears history for the given session ID."""
    if _use_in_memory:
        check_db_health()
        
    cleared_mongo = False
    if not _use_in_memory and conversations_col is not None:
        try:
            result = conversations_col.delete_many({"session_id": session_id})
            logger.info(f"Cleared MongoDB history for session {session_id}. Deleted count: {result.deleted_count}")
            cleared_mongo = True
        except Exception as e:
            logger.error(f"Error clearing history from MongoDB: {e}")
            
    if session_id in _in_memory_db:
        del _in_memory_db[session_id]
        logger.info(f"Cleared In-Memory history for session {session_id}")
        
    return cleared_mongo or (session_id in _in_memory_db)
