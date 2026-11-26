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

import { AnswerKeyEditor, type Keys } from '../components/AnswerKeyEditor';
import { resizeKey } from '../grading/keyEditor';
import { session } from '../prototype/session';
import { computeLayout, MAX_CHOICES, MAX_ITEMS, MIN_CHOICES } from '../sheet/layout';
import {
  MAX_ITEMS_TWO_UP,
  PAPERS,
  planPrint,
  type PaperId,
  type PerPage,
} from '../sheet/printLayout';
import { encodeQr } from '../sheet/qrPayload';
import { renderSheetHtml } from '../sheet/sheetHtml';

function clampInt(s: string, min: number, max: number, fallback: number): number {
  const n = parseInt(s, 10);
  return Number.isNaN(n) ? fallback : Math.min(max, Math.max(min, n));
}

const MM_TO_PT = 72 / 25.4;

export default function Configure() {
  const [title, setTitle] = useState(session.title);
  const [items, setItems] = useState(String(session.config.items));
  const [choices, setChoices] = useState(String(session.config.choices));
  const [fourDigits, setFourDigits] = useState(session.config.idDigits === 4);
  const [sets, setSets] = useState(session.config.setsEnabled);
  const [keys, setKeys] = useState<Keys>(session.keys);
  const [paper, setPaper] = useState<PaperId>(session.paper);
  const [perPage, setPerPage] = useState<PerPage>(session.perPage);
  const [busy, setBusy] = useState(false);

  // Live numbers for the key grid and the 2-per-page limit, while the text is being edited.
  const nItems = clampInt(items, 1, MAX_ITEMS, 20);
  const nChoices = clampInt(choices, MIN_CHOICES, MAX_CHOICES, 4);
  const twoUpAllowed = nItems <= MAX_ITEMS_TWO_UP;
  const effectivePerPage: PerPage = twoUpAllowed ? perPage : 1;

  /** Stores the form in the session. */
  function save() {
    const config = {
      examId: 'proto1',
      items: nItems,
      choices: nChoices,
      idDigits: (fourDigits ? 4 : 3) as 3 | 4,
      setsEnabled: sets,
    };
    setItems(String(config.items));
    setChoices(String(config.choices));
    session.config = config;
    session.title = title.trim() || 'Untitled exam';
    session.keys = {
      A: resizeKey(keys.A, config.items, config.choices),
      B: resizeKey(keys.B, config.items, config.choices),
    };
    session.paper = paper;
    session.perPage = effectivePerPage;
  }

  async function printSheet() {
    save();
    const plan = planPrint(session.paper, session.perPage, session.config.items);
    if (!plan.ok) {
      Alert.alert('Cannot print this way', plan.error);
      return;
    }
    setBusy(true);
    try {
      const layout = computeLayout(session.config);
      const qrSvg = await QRCode.toString(encodeQr(session.config), { type: 'svg', margin: 0 });
      const html = renderSheetHtml(
        layout,
        {
          title: session.title,
          subject: `${session.config.items} items · choices A–${'ABCDEF'[session.config.choices - 1]}`,
          qrSvg,
        },
        plan,
      );
      const { uri } = await Print.printToFileAsync({
        html,
        width: Math.round(plan.pageWMm * MM_TO_PT),
        height: Math.round(plan.pageHMm * MM_TO_PT),
      });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    } catch (e) {
      Alert.alert('Could not create the sheet', String(e));
    } finally {
      setBusy(false);
    }
  }

  function scan() {
    save();
    router.push('/scan');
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

      <AnswerKeyEditor
        items={nItems}
        choices={nChoices}
        setsEnabled={sets}
        keys={keys}
        onChange={setKeys}
      />

      <Text style={[styles.label, styles.section]}>Paper</Text>
      <View style={styles.chips}>
        {(Object.keys(PAPERS) as PaperId[]).map((id) => (
          <Pressable
            key={id}
            style={[styles.chip, paper === id && styles.chipOn]}
            onPress={() => setPaper(id)}
            accessibilityState={{ selected: paper === id }}
          >
            <Text style={[styles.chipText, paper === id && styles.chipTextOn]}>
              {PAPERS[id].label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={[styles.label, styles.section]}>Sheets per page</Text>
      <View style={styles.chips}>
        {([1, 2] as const).map((n) => {
          const disabled = n === 2 && !twoUpAllowed;
          const on = effectivePerPage === n;
          return (
            <Pressable
              key={n}
              style={[styles.chip, on && styles.chipOn, disabled && styles.disabled]}
              onPress={() => setPerPage(n)}
              disabled={disabled}
              accessibilityState={{ selected: on, disabled }}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>
                {n === 1 ? '1 (portrait)' : '2 side by side (landscape)'}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {!twoUpAllowed && (
        <Text style={styles.note}>
          2 per page is available for up to {MAX_ITEMS_TWO_UP} items, so the bubbles stay big enough
          to shade.
        </Text>
      )}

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
  page: { padding: 16, gap: 8, paddingBottom: 48 },
  label: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
  section: { marginTop: 12 },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1f6feb',
  },
  chipOn: { backgroundColor: '#1f6feb' },
  chipText: { color: '#1f6feb', fontWeight: '600', fontSize: 14 },
  chipTextOn: { color: '#fff' },
  note: { fontSize: 13, color: '#555' },
  button: {
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1f6feb',
    alignItems: 'center',
  },
  primary: { backgroundColor: '#1f6feb' },
  disabled: { opacity: 0.4 },
  buttonText: { fontSize: 16, fontWeight: '600', color: '#1f6feb' },
  primaryText: { color: '#fff' },
});
