import { doc, onSnapshot } from "firebase/firestore";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { db } from "../firebase";

const AudioContext = createContext();

export const AudioProvider = ({ children }) => {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [bgMusicUrl, setBgMusicUrl] = useState(null);

  if (!audioRef.current) {
    audioRef.current = new Audio();
  }

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      audio.pause();
      audio.src = "";
    };
  }, []);

  // 1. Fetch the music URL globally from Firebase
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, "birthdayContent", "phase3"),
      (snapshot) => {
        if (snapshot.exists()) {
          setBgMusicUrl(snapshot.data().bgMusic || null);
        }
      },
      (error) => {
        console.warn("Failed to load background audio from Firestore:", error.message);
      }
    );
    return () => unsub();
  }, []);

  // 2. Attach the URL to the persistent audio element
  useEffect(() => {
    if (bgMusicUrl && audioRef.current) {
      audioRef.current.src = bgMusicUrl;
      audioRef.current.loop = true;
      audioRef.current.volume = 0.4;
    }
  }, [bgMusicUrl]);

  const playAudio = useCallback(() => {
    if (bgMusicUrl && audioRef.current?.paused) {
      const playPromise = audioRef.current.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
    }
  }, [bgMusicUrl]);

  const stopAudio = useCallback(() => {
    if (!audioRef.current) return;
    audioRef.current.pause();
    audioRef.current.currentTime = 0;
    setIsPlaying(false);
  }, []);

  const toggleAudio = useCallback(() => {
    if (!audioRef.current) return;
    if (audioRef.current.paused) {
      playAudio();
    } else {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  }, [playAudio]);

  return (
    <AudioContext.Provider value={{ isPlaying, playAudio, stopAudio, toggleAudio, hasAudio: !!bgMusicUrl }}>
      {children}
    </AudioContext.Provider>
  );
};

export const useGlobalAudio = () => useContext(AudioContext);
