import { useCallback, useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import Voice, { SpeechErrorEvent, SpeechResultsEvent } from '@react-native-voice/voice';

const ANDROID_MIC_PERMISSION = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;

const requestAndroidPermission = async () => {
  if (Platform.OS !== 'android') {
    return true;
  }
  const status = await PermissionsAndroid.request(ANDROID_MIC_PERMISSION);
  return status === PermissionsAndroid.RESULTS.GRANTED;
};

export const useSpeechCapture = (locale = 'en-US') => {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const permissionGrantedRef = useRef(false);

  useEffect(() => {
    Voice.onSpeechResults = (event: SpeechResultsEvent) => {
      const value = event.value?.[0];
      if (value) {
        setTranscript(value);
      }
    };
    Voice.onSpeechPartialResults = (event: SpeechResultsEvent) => {
      const value = event.value?.[0];
      if (value) {
        setTranscript(value);
      }
    };
    Voice.onSpeechError = (event: SpeechErrorEvent) => {
      setErrorMessage(event.error?.message ?? 'Greška u prepoznavanju govora.');
      setIsRecording(false);
    };
    Voice.onSpeechEnd = () => {
      setIsRecording(false);
    };

    return () => {
      Voice.destroy().then(Voice.removeAllListeners);
    };
  }, []);

  const ensurePermission = useCallback(async () => {
    if (permissionGrantedRef.current) {
      return true;
    }
    const granted = await requestAndroidPermission();
    permissionGrantedRef.current = granted;
    if (!granted) {
      setErrorMessage('Potrebna je dozvola za mikrofon.');
    }
    return granted;
  }, []);

  const startRecording = useCallback(async () => {
    const permissionGranted = await ensurePermission();
    if (!permissionGranted) {
      return;
    }
    setTranscript('');
    setErrorMessage(null);
    await Voice.start(locale);
    setIsRecording(true);
  }, [ensurePermission, locale]);

  const stopRecording = useCallback(async () => {
    try {
      await Voice.stop();
      setIsRecording(false);
    } catch {
      setIsRecording(false);
      setErrorMessage('Nije moguće zaustaviti snimanje.');
    }
  }, []);

  const resetTranscript = useCallback(() => setTranscript(''), []);

  return {
    transcript,
    setTranscript,
    resetTranscript,
    isRecording,
    errorMessage,
    startRecording,
    stopRecording,
  };
};

