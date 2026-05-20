import os
import logging
import tempfile
import speech_recognition as sr

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("NeuroVoxSTT")

def listen_from_mic() -> str:
    """
    Uses the server-side microphone to capture audio and convert it to text.
    Adjusts for ambient noise for 1 second, with a 5-second listening timeout
    and 10-second phrase limit.
    """
    r = sr.Recognizer()
    try:
        # Note: Microphone require PyAudio to be installed.
        with sr.Microphone() as source:
            logger.info("Calibrating for ambient noise (1s)...")
            r.adjust_for_ambient_noise(source, duration=1.0)
            logger.info("Listening (timeout=5s, phrase_limit=10s)...")
            
            # listen() blocks until speech is detected, or timeout is reached
            audio = r.listen(source, timeout=5, phrase_time_limit=10)
            logger.info("Speech captured. Sending to Google Web Speech API...")
            
            text = r.recognize_google(audio)
            logger.info(f"Microphone transcription result: '{text}'")
            return text
    except sr.WaitTimeoutError:
        logger.warning("Listening timed out. No speech detected within 5 seconds.")
        return None
    except sr.UnknownValueError:
        logger.warning("Google Speech Recognition could not understand the local mic audio.")
        return None
    except sr.RequestError as e:
        logger.error(f"Google Speech Recognition service error: {e}")
        return None
    except OSError as e:
        logger.error(f"Microphone not available on backend server host: {e}")
        return None
    except Exception as e:
        logger.error(f"Unexpected error in listen_from_mic: {e}")
        return None

def transcribe_wav(file_bytes: bytes) -> str:
    """
    Transcribes a WAV file uploaded from the frontend browser.
    """
    r = sr.Recognizer()
    tmp_path = None
    try:
        # SpeechRecognition's AudioFile requires a file path on disk
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp_file:
            tmp_file.write(file_bytes)
            tmp_path = tmp_file.name
            
        logger.info(f"Temporary WAV saved to {tmp_path}. Beginning transcription...")
        
        with sr.AudioFile(tmp_path) as source:
            # We record the whole file
            audio = r.record(source)
            
        text = r.recognize_google(audio)
        logger.info(f"File transcription result: '{text}'")
        return text
        
    except sr.UnknownValueError:
        logger.warning("Google Speech Recognition could not understand the uploaded audio file.")
        return None
    except sr.RequestError as e:
        logger.error(f"Google Speech Recognition service error: {e}")
        return None
    except Exception as e:
        logger.error(f"Error transcribing WAV file: {e}")
        return None
    finally:
        # Clean up temporary file
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except Exception as e:
                logger.error(f"Failed to remove temp file {tmp_path}: {e}")
