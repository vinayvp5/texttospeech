import os
import queue
import logging
import threading
import subprocess
import tempfile
import asyncio
import pyttsx3
import edge_tts

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("NeuroVoxTTS")

class TTSWorker(threading.Thread):
    def __init__(self):
        super().__init__()
        self.queue = queue.Queue()
        self.daemon = True
        self.running = True
        self.engine = None

    def run(self):
        logger.info("Initializing TTS background worker thread...")
        # Initialize pyttsx3 engine INSIDE the worker thread to prevent thread-safety issues
        try:
            self.engine = pyttsx3.init()
            self.engine.setProperty("rate", 175)
            
            # Find best voice (English preferred)
            voices = self.engine.getProperty("voices")
            selected_voice = None
            for voice in voices:
                voice_name = voice.name.lower()
                voice_id = voice.id.lower()
                if "english" in voice_name or "en-" in voice_id or "zira" in voice_name or "david" in voice_name:
                    selected_voice = voice
                    break
            if not selected_voice and voices:
                selected_voice = voices[0]
                
            if selected_voice:
                self.engine.setProperty("voice", selected_voice.id)
                logger.info(f"pyttsx3 initialized with voice: {selected_voice.name}")
            else:
                logger.info("pyttsx3 initialized with default voice.")
        except Exception as e:
            logger.warning(f"Failed to initialize pyttsx3 local engine: {e}. Will fall back to edge-tts.")
            self.engine = None

        while self.running:
            try:
                # Block for up to 1 second waiting for text
                text = self.queue.get(timeout=1)
                if not text:
                    self.queue.task_done()
                    continue
                
                logger.info(f"Speaking text from queue: '{text}'")
                
                # Speak
                if self.engine:
                    try:
                        self.engine.say(text)
                        self.engine.runAndWait()
                    except Exception as e:
                        logger.error(f"pyttsx3 playback failed: {e}. Attempting edge-tts fallback...")
                        self._speak_edge_tts(text)
                else:
                    self._speak_edge_tts(text)
                    
                self.queue.task_done()
            except queue.Empty:
                continue
            except Exception as e:
                logger.error(f"Unexpected error in TTS worker thread: {e}")

    def _speak_edge_tts(self, text: str):
        """Fallback TTS using edge-tts. Saves speech to file and plays it via Windows Media Player API."""
        try:
            asyncio.run(self._edge_tts_save_and_play(text))
        except Exception as e:
            logger.error(f"edge-tts fallback speaker failed: {e}")

    async def _edge_tts_save_and_play(self, text: str):
        temp_dir = tempfile.gettempdir()
        temp_mp3 = os.path.join(temp_dir, f"neurovox_{int(asyncio.get_event_loop().time())}.mp3")
        
        try:
            logger.info("Generating fallback audio file via edge-tts...")
            communicate = edge_tts.Communicate(text, "en-US-AriaNeural", rate="+0%")
            await communicate.save(temp_mp3)
            
            # Since the host is Windows, we can use PowerShell presentationCore to play the audio
            # Estimate sleep duration based on words count (approx 175 wpm -> ~3 words per second)
            word_count = len(text.split())
            sleep_duration = max(3, int(word_count / 2.5) + 1)
            
            safe_path = temp_mp3.replace("'", "''")
            ps_script = (
                f"Add-Type -AssemblyName PresentationCore; "
                f"$player = New-Object system.windows.media.mediaplayer; "
                f"$player.open('{safe_path}'); "
                f"$player.play(); "
                f"Start-Sleep -s {sleep_duration}"
            )
            
            logger.info("Executing PowerShell audio player...")
            subprocess.run(["powershell", "-Command", ps_script], capture_output=True)
        finally:
            # Cleanup audio file
            if os.path.exists(temp_mp3):
                try:
                    os.remove(temp_mp3)
                except Exception as e:
                    logger.error(f"Failed to clean up temp fallback mp3 file: {e}")

# Create and start the worker thread
_worker = TTSWorker()
_worker.start()

def speak(text: str):
    """Enqueues text into the TTS queue to play sequentially without overlaps."""
    if text and text.strip():
        _worker.queue.put(text)
