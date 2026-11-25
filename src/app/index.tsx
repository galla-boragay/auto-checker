import * as Print from 'expo-print';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import QRCode from 'qrcode';
import { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { parseKey } from '../grading/answerKey';
import { session } from '../prototype/session';
import { computeLayout, MAX_CHOICES, MAX_ITEMS, MIN_CHOICES } from '../sheet/layout';
import { encodeQr } from '../sheet/qrPayload';
import { renderSheetHtml } from '../sheet/sheetHtml';

function clampInt(s: string, min: number, max: number, fallback: number): number {
  const n = parseInt(s, 10);
  return Number.isNaN(n) ? fallback : Math.min(max, Math.max(min, n));
}

export default function Configure() {
  const [title, setTitle] = useState(session.title);
  const [items, setItems] = useState(String(session.config.items));
  const [choices, setChoices] = useState(String(session.config.choices));
  const [fourDigits, setFourDigits] = useState(session.config.idDigits === 4);
  const [sets, setSets] = useState(session.config.setsEnabled);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);

  /** Validates the form and stores it in the session. Returns false (after alerting) if invalid. */
  function save(): boolean {
    const config = {
      examId: 'proto1',
      items: clampInt(items, 1, MAX_ITEMS, 20),
      choices: clampInt(choices, MIN_CHOICES, MAX_CHOICES, 4),
      idDigits: (fourDigits ? 4 : 3) as 3 | 4,
      setsEnabled: sets,
    };
    setItems(String(config.items));
    setChoices(String(config.choices));
    session.config = config;
    session.title = title.trim() || 'Untitled exam';

    if (key.trim() === '') {
      session.key = null;
      return true;
    }
    const parsed = parseKey(key, config.items, config.choices);
    if (!parsed.ok) {
      Alert.alert('Answer key problem', parsed.error);
      return false;
    }
    session.key = parsed.key;
    return true;
  }

  async function printSheet() {
    if (!save()) return;
    setBusy(true);
    try {
      const layout = computeLayout(session.config);
      const qrSvg = await QRCode.toString(encodeQr(session.config), { type: 'svg', margin: 0 });
      const html = renderSheetHtml(layout, {
        title: session.title,
        subject: `${session.config.items} items · choices A–${'ABCDEF'[session.config.choices - 1]}`,
        qrSvg,
      });
      const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    } catch (e) {
      Alert.alert('Could not create the sheet', String(e));
    } finally {
      setBusy(false);
    }
  }

  function scan() {
    if (save()) router.push('/scan');
  }

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>Exam title</Text>
      <TextInput style={styles.input} value={title} onChangeText={setTitle} />

      <View style={styles.row}>
        <View style={styles.half}>
          <Text style={styles.label}>Items (1–{MAX_ITEMS})</Text>
          <TextInput
            style={styles.input}
            value={items}
            onChangeText={setItems}
            keyboardType="number-pad"
          />
        </View>
        <View style={styles.half}>
          <Text style={styles.label}>
            Choices ({MIN_CHOICES}–{MAX_CHOICES})
          </Text>
          <TextInput
            style={styles.input}
            value={choices}
            onChangeText={setChoices}
            keyboardType="number-pad"
          />
        </View>
      </View>

      <View style={styles.switchRow}>
        <Text style={styles.label}>4-digit student ID (otherwise 3)</Text>
        <Switch value={fourDigits} onValueChange={setFourDigits} />
      </View>
      <View style={styles.switchRow}>
        <Text style={styles.label}>Set A / Set B</Text>
        <Switch value={sets} onValueChange={setSets} />
      </View>

      <Text style={styles.label}>Answer key (optional, e.g. ABCDA…)</Text>
      <TextInput
        style={styles.input}
        value={key}
        onChangeText={setKey}
        autoCapitalize="characters"
        autoCorrect={false}
      />

      <Pressable
        style={[styles.button, busy && styles.disabled]}
        onPress={printSheet}
        disabled={busy}
      >
        <Text style={styles.buttonText}>{busy ? 'Creating…' : 'Print / share answer sheet'}</Text>
      </Pressable>
      <Pressable style={[styles.button, styles.primary]} onPress={scan}>
        <Text style={[styles.buttonText, styles.primaryText]}>Scan a sheet</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 8 },
  label: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
  input: {
    borderWidth: 1,
    borderColor: '#bbb',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    backgroundColor: '#fff',
    color: '#000',
  },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, gap: 8 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  button: {
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1f6feb',
    alignItems: 'center',
  },
  primary: { backgroundColor: '#1f6feb' },
  disabled: { opacity: 0.5 },
  buttonText: { fontSize: 16, fontWeight: '600', color: '#1f6feb' },
  primaryText: { color: '#fff' },
});
