import { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Device from 'expo-device';

import { useCueChannel } from '@/src/hooks/useCueChannel';
import { useSpeechCapture } from '@/src/hooks/useSpeechCapture';
import type { StageCue, StageRole } from '@/src/types/cues';
import { generateShowCode, normalizeShowCode } from '@/src/utils/session';

const ACCENT = '#38F2AF';
const CARD_BG = '#111827';
const SURFACE = '#0B1120';
const TEXT_MUTED = '#9CA3AF';

type SessionState = 'idle' | 'ready';

export default function HomeScreen() {
  const [role, setRole] = useState<StageRole | null>(null);
  const [sessionState, setSessionState] = useState<SessionState>('idle');
  const [sessionCode, setSessionCode] = useState(generateShowCode());
  const [listenerCodeInput, setListenerCodeInput] = useState('');
  const [activeShowCode, setActiveShowCode] = useState<string | null>(null);

  const deviceLabel = Device.deviceName ?? Device.modelName ?? 'Unknown device';

  const locale = Platform.select({ ios: 'sr-RS', android: 'sr-RS', default: 'en-US' });
  const speech = useSpeechCapture(locale);
  const { cues, latestCue, sendCue, clearCues, hasRemoteSync } = useCueChannel(activeShowCode);

  const isCaller = role === 'caller';
  const isListener = role === 'listener';

  const statusLabel = hasRemoteSync ? 'cloud sync' : 'local-only mode';

  const handleRoleSelect = (selected: StageRole) => {
    setRole(selected);
    if (selected === 'caller') {
      const newCode = generateShowCode();
      setSessionCode(newCode);
      setActiveShowCode(newCode);
      setSessionState('ready');
    } else {
      setActiveShowCode(null);
      setSessionState('idle');
    }
  };

  const regenerateCode = () => {
    const code = generateShowCode();
    setSessionCode(code);
    setActiveShowCode(code);
  };

  const handleCopyCode = async () => {
    const code = activeShowCode ?? sessionCode;
    await Clipboard.setStringAsync(code);
    Alert.alert('Kod kopiran', `Podeli ${code} sa bendom.`);
  };

  const handleJoinAsListener = () => {
    const normalized = normalizeShowCode(listenerCodeInput);
    if (normalized.length < 3) {
      Alert.alert('Pogrešan kod', 'Unesi važeći kod (min 3 karaktera).');
      return;
    }
    setActiveShowCode(normalized);
    setSessionState('ready');
  };

  const handleSendCue = async () => {
    const text = speech.transcript.trim();
    if (!text) {
      Alert.alert('Nema teksta', 'Najpre izgovori ili upiši naziv pesme.');
      return;
    }
    if (!activeShowCode) {
      Alert.alert('Nema sesije', 'Prvo pokreni sesiju.');
      return;
    }
    await sendCue({
      text,
      createdAt: Date.now(),
      author: role ?? 'caller',
      deviceName: deviceLabel,
    });
    speech.resetTranscript();
  };

  const handleClearHistory = () => {
    Alert.alert('Obriši istoriju', 'Da li sigurno brišeš listu pesama?', [
      { text: 'Otkaži', style: 'cancel' },
      {
        text: 'Obriši',
        style: 'destructive',
        onPress: () => clearCues(),
      },
    ]);
  };

  const history = useMemo<StageCue[]>(() => [...cues].sort((a, b) => b.createdAt - a.createdAt), [cues]);

  const codeForDisplay = isCaller
    ? activeShowCode ?? sessionCode
    : (activeShowCode ?? listenerCodeInput) || '----';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: SURFACE }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <Text style={{ color: 'white', fontSize: 24, fontWeight: '700' }}>BHB Song Port</Text>
        <Text style={{ color: TEXT_MUTED }}>
          Brza veza između pevača na bini i ostatka benda. Izgovori sledeću pesmu, svi je vide u sekundi.
        </Text>

        <RoleSelector selectedRole={role} onSelect={handleRoleSelect} />

        {role && (
          <SessionCard
            isCaller={isCaller}
            status={sessionState}
            sessionCode={codeForDisplay}
            listenerCode={listenerCodeInput}
            onChangeListenerCode={(value) => setListenerCodeInput(normalizeShowCode(value))}
            onCopyCode={handleCopyCode}
            onRegenerateCode={regenerateCode}
            onJoinAsListener={handleJoinAsListener}
          />
        )}

        <StatusBadge hasRemoteSync={hasRemoteSync} />

        {isCaller && sessionState === 'ready' && (
          <CallerConsole
            speech={speech}
            onSend={handleSendCue}
            onClearHistory={handleClearHistory}
            history={history}
          />
        )}

        {isListener && sessionState === 'ready' && (
          <ListenerConsole latestCue={latestCue?.text ?? ''} history={history} />
        )}

        <Text style={{ color: TEXT_MUTED, fontSize: 12, textAlign: 'center', marginVertical: 16 }}>
          {statusLabel.toUpperCase()} • {deviceLabel}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const RoleSelector = ({
  selectedRole,
  onSelect,
}: {
  selectedRole: StageRole | null;
  onSelect: (role: StageRole) => void;
}) => (
  <View style={{ flexDirection: 'row', gap: 12 }}>
    <RoleButton label="Caller" description="Pevač / voditelj" active={selectedRole === 'caller'} onPress={() => onSelect('caller')} />
    <RoleButton label="Listener" description="Muzičar" active={selectedRole === 'listener'} onPress={() => onSelect('listener')} />
  </View>
);

const RoleButton = ({
  label,
  description,
  active,
  onPress,
}: {
  label: string;
  description: string;
  active: boolean;
  onPress: () => void;
}) => (
  <TouchableOpacity
    onPress={onPress}
    style={{
      flex: 1,
      padding: 16,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: active ? ACCENT : CARD_BG,
      backgroundColor: CARD_BG,
    }}
  >
    <Text style={{ color: 'white', fontSize: 18, fontWeight: '600' }}>{label}</Text>
    <Text style={{ color: TEXT_MUTED }}>{description}</Text>
  </TouchableOpacity>
);

const SessionCard = ({
  isCaller,
  status,
  sessionCode,
  listenerCode,
  onChangeListenerCode,
  onCopyCode,
  onRegenerateCode,
  onJoinAsListener,
}: {
  isCaller: boolean;
  status: SessionState;
  sessionCode: string;
  listenerCode: string;
  onChangeListenerCode: (value: string) => void;
  onCopyCode: () => void;
  onRegenerateCode: () => void;
  onJoinAsListener: () => void;
}) => (
  <View style={{ backgroundColor: CARD_BG, padding: 20, borderRadius: 20, gap: 12 }}>
    <Text style={{ color: 'white', fontSize: 18, fontWeight: '600' }}>Sesija</Text>
    <Text style={{ color: TEXT_MUTED }}>Status: {status === 'ready' ? 'Spreman' : 'Nisi spojen'}</Text>

    <View
      style={{
        padding: 16,
        borderRadius: 16,
        backgroundColor: '#1F2937',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <View>
        <Text style={{ color: TEXT_MUTED, fontSize: 12 }}>Kod</Text>
        <Text style={{ color: 'white', fontSize: 28, fontWeight: '700', letterSpacing: 4 }}>{sessionCode}</Text>
      </View>
      <View style={{ gap: 8 }}>
        <SmallButton label="Kopiraj" onPress={onCopyCode} />
        {isCaller && <SmallButton label="Novi kod" onPress={onRegenerateCode} />}
      </View>
    </View>

    {!isCaller && (
      <View style={{ gap: 8 }}>
        <Text style={{ color: 'white', fontWeight: '600' }}>Unesi kod benda</Text>
        <TextInput
          value={listenerCode}
          onChangeText={onChangeListenerCode}
          placeholder="npr. 4SLX"
          placeholderTextColor={TEXT_MUTED}
          autoCapitalize="characters"
          style={{
            backgroundColor: '#111827',
            borderRadius: 12,
            padding: 14,
            color: 'white',
            fontSize: 18,
            letterSpacing: 4,
          }}
        />
        <TouchableOpacity
          onPress={onJoinAsListener}
          style={{
            backgroundColor: ACCENT,
            padding: 14,
            borderRadius: 12,
            alignItems: 'center',
          }}
        >
          <Text style={{ color: '#041B11', fontWeight: '700' }}>Priključi se</Text>
        </TouchableOpacity>
      </View>
    )}
  </View>
);

const StatusBadge = ({ hasRemoteSync }: { hasRemoteSync: boolean }) => (
  <View
    style={{
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: '#1F2937',
      padding: 12,
      borderRadius: 999,
    }}
  >
    <View
      style={{
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: hasRemoteSync ? '#34D399' : '#FBBF24',
      }}
    />
    <Text style={{ color: 'white', fontSize: 14 }}>
      {hasRemoteSync ? 'Firebase cloud veza aktivna' : 'Offline mod (lokalni test)'}
    </Text>
  </View>
);

const CallerConsole = ({
  speech,
  onSend,
  onClearHistory,
  history,
}: {
  speech: ReturnType<typeof useSpeechCapture>;
  onSend: () => void;
  onClearHistory: () => void;
  history: StageCue[];
}) => (
  <View style={{ backgroundColor: CARD_BG, borderRadius: 20, padding: 20, gap: 16 }}>
    <Text style={{ color: 'white', fontSize: 18, fontWeight: '600' }}>Caller konzola</Text>
    <Text style={{ color: TEXT_MUTED }}>Drži dugme i reci naziv pesme. Po potrebi ispravi ručno.</Text>

    <View style={{ backgroundColor: '#111827', borderRadius: 16, padding: 16 }}>
      <Text style={{ color: TEXT_MUTED, marginBottom: 8 }}>Transkript</Text>
      <TextInput
        multiline
        value={speech.transcript}
        placeholder="Recimo: 'Tamo daleko'"
        placeholderTextColor={TEXT_MUTED}
        onChangeText={speech.setTranscript}
        style={{ minHeight: 90, color: 'white', fontSize: 20 }}
      />
      {speech.errorMessage && (
        <Text style={{ color: '#F87171', marginTop: 8 }}>{speech.errorMessage}</Text>
      )}
    </View>

    <View style={{ flexDirection: 'row', gap: 12 }}>
      <TouchableOpacity
        onPress={speech.isRecording ? speech.stopRecording : speech.startRecording}
        style={{
          flex: 1,
          backgroundColor: speech.isRecording ? '#F87171' : ACCENT,
          padding: 16,
          borderRadius: 14,
          alignItems: 'center',
        }}
      >
        <Text style={{ color: '#041B11', fontWeight: '700' }}>
          {speech.isRecording ? 'Zaustavi snimanje' : 'Snimaj govor'}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={speech.resetTranscript}
        style={{
          padding: 16,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: '#1F2937',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: 'white' }}>Resetuj</Text>
      </TouchableOpacity>
    </View>

    <TouchableOpacity
      onPress={onSend}
      style={{ backgroundColor: '#2563EB', padding: 18, borderRadius: 16, alignItems: 'center' }}
    >
      <Text style={{ color: 'white', fontSize: 18, fontWeight: '700' }}>Pošalji bendu</Text>
    </TouchableOpacity>

    <HistoryList history={history} onClear={onClearHistory} />
  </View>
);

const ListenerConsole = ({ latestCue, history }: { latestCue: string; history: StageCue[] }) => (
  <View style={{ backgroundColor: CARD_BG, borderRadius: 20, padding: 20, gap: 16 }}>
    <Text style={{ color: 'white', fontSize: 18, fontWeight: '600' }}>Sledeća pesma</Text>
    <View
      style={{
        backgroundColor: '#111827',
        borderRadius: 20,
        padding: 24,
        minHeight: 140,
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: 'white', fontSize: 36, fontWeight: '800', textAlign: 'center' }}>
        {latestCue || 'Čekam signal...'}
      </Text>
    </View>
    <HistoryList history={history} />
  </View>
);

const HistoryList = ({ history, onClear }: { history: StageCue[]; onClear?: () => void }) => (
  <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text style={{ color: 'white', fontWeight: '600' }}>Istorija</Text>
      {onClear && (
        <TouchableOpacity onPress={onClear}>
          <Text style={{ color: '#F87171' }}>Obriši</Text>
        </TouchableOpacity>
      )}
    </View>
    {history.length === 0 && <Text style={{ color: TEXT_MUTED }}>Još nema pesama.</Text>}
    {history.map((cue) => (
      <View
        key={cue.id}
        style={{
          backgroundColor: '#111827',
          borderRadius: 12,
          padding: 12,
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <Text style={{ color: 'white', fontSize: 16, flex: 1 }}>{cue.text}</Text>
        <Text style={{ color: TEXT_MUTED, marginLeft: 12 }}>
          {new Date(cue.createdAt).toLocaleTimeString()}
        </Text>
      </View>
    ))}
  </View>
);

const SmallButton = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <TouchableOpacity
    onPress={onPress}
    style={{ backgroundColor: '#2563EB', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999 }}
  >
    <Text style={{ color: 'white', fontWeight: '600' }}>{label}</Text>
  </TouchableOpacity>
);

