import { useCallback, useEffect, useMemo, useState } from 'react';

import { stageTransport, isRealtimeSyncEnabled } from '@/src/services/cuesTransport';
import type { CuePayload, StageCue } from '@/src/types/cues';

export const useCueChannel = (showCode: string | null) => {
  const [cues, setCues] = useState<StageCue[]>([]);

  useEffect(() => {
    if (!showCode) {
      setCues([]);
      return;
    }
    const unsubscribe = stageTransport.subscribe(showCode, setCues);
    return unsubscribe;
  }, [showCode]);

  const sendCue = useCallback(
    (payload: CuePayload) => {
      if (!showCode) {
        throw new Error('Show code is required before sending cues.');
      }
      return stageTransport.publish(showCode, payload);
    },
    [showCode],
  );

  const clearCues = useCallback(() => {
    if (!showCode) {
      return Promise.resolve();
    }
    return stageTransport.clear(showCode);
  }, [showCode]);

  const latestCue = useMemo(() => (cues.length ? cues[cues.length - 1] : null), [cues]);

  return {
    cues,
    latestCue,
    sendCue,
    clearCues,
    hasRemoteSync: isRealtimeSyncEnabled,
  };
};

