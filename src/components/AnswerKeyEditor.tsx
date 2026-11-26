import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { CHOICE_LETTERS, parseKey } from '../grading/answerKey';
import { emptyKey, keyProgress, resizeKey, setAnswer, type DraftKey } from '../grading/keyEditor';

export type SetName = 'A' | 'B';
export type Keys = Record<SetName, DraftKey>;

interface Props {
  items: number;
  choices: number;
  setsEnabled: boolean;
  keys: Keys;
  onChange: (keys: Keys) => void;
}

/** Tap-grid answer key: one row per item, like the printed sheet. Tap again to clear. */
export function AnswerKeyEditor({ items, choices, setsEnabled, keys, onChange }: Props) {
  const [active, setActive] = useState<SetName>('A');
  const [paste, setPaste] = useState('');
  const set: SetName = setsEnabled ? active : 'A';
  const key = resizeKey(keys[set], items, choices);
  const { set: done, total } = keyProgress(key);

  const update = (next: DraftKey) => onChange({ ...keys, [set]: next });

  function applyPaste() {
    const parsed = parseKey(paste, items, choices);
    if (!parsed.ok) {
      Alert.alert('Answer key problem', parsed.error);
      return;
    }
    update(parsed.key);
    setPaste('');
  }

  function clear() {
    Alert.alert(
      `Clear ${setsEnabled ? `Set ${set} ` : ''}answer key?`,
      'All answers will be unset.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: () => update(emptyKey(items)) },
      ],
    );
  }

  return (
    <View style={styles.box}>
      <View style={styles.headRow}>
        <Text style={styles.title}>Answer key</Text>
        <Text style={[styles.progress, done === total && styles.complete]}>
          {done}/{total} set
        </Text>
      </View>

      {setsEnabled && (
        <View style={styles.tabs}>
          {(['A', 'B'] as const).map((s) => (
            <Pressable
              key={s}
              style={[styles.tab, active === s && styles.tabOn]}
              onPress={() => setActive(s)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active === s }}
            >
              <Text style={[styles.tabText, active === s && styles.tabTextOn]}>
                Set {s} ({keyProgress(resizeKey(keys[s], items, choices)).set}/{total})
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {key.map((answer, item) => (
        <View key={item} style={styles.row}>
          <Text style={styles.num}>{item + 1}</Text>
          {Array.from({ length: choices }, (_, ch) => {
            const on = answer === ch;
            return (
              <Pressable
                key={ch}
                style={[styles.choice, on && styles.choiceOn]}
                onPress={() => update(setAnswer(key, item, ch))}
                hitSlop={4}
                accessibilityLabel={`Item ${item + 1} choice ${CHOICE_LETTERS[ch]}`}
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.choiceText, on && styles.choiceTextOn]}>
                  {CHOICE_LETTERS[ch]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}

      <Text style={styles.hint}>Or paste the whole key as letters (e.g. ABCDA…):</Text>
      <View style={styles.pasteRow}>
        <TextInput
          style={styles.input}
          value={paste}
          onChangeText={setPaste}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder={`${items} letters`}
        />
        <Pressable style={styles.small} onPress={applyPaste} disabled={paste.trim() === ''}>
          <Text style={styles.smallText}>Apply</Text>
        </Pressable>
      </View>
      <Pressable onPress={clear}>
        <Text style={styles.clear}>Clear {setsEnabled ? `Set ${set}` : 'key'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: '#ddd', borderRadius: 10, padding: 12, gap: 6, marginTop: 8 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '700' },
  progress: { fontSize: 14, color: '#9a6700', fontWeight: '600' },
  complete: { color: '#1a7f37' },
  tabs: { flexDirection: 'row', gap: 8, marginVertical: 4 },
  tab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#1f6feb',
    alignItems: 'center',
  },
  tabOn: { backgroundColor: '#1f6feb' },
  tabText: { color: '#1f6feb', fontWeight: '600' },
  tabTextOn: { color: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  num: { width: 30, textAlign: 'right', fontSize: 15, fontWeight: '600', marginRight: 4 },
  choice: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#888',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  choiceOn: { backgroundColor: '#1f6feb', borderColor: '#1f6feb' },
  choiceText: { fontSize: 15, fontWeight: '600', color: '#444' },
  choiceTextOn: { color: '#fff' },
  hint: { marginTop: 8, fontSize: 13, color: '#555' },
  pasteRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#bbb',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 15,
    backgroundColor: '#fff',
    color: '#000',
  },
  small: {
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#1f6feb',
  },
  smallText: { color: '#fff', fontWeight: '600' },
  clear: { color: '#cf222e', fontSize: 14, marginTop: 4 },
});
