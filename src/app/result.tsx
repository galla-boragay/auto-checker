import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { CHOICE_LETTERS } from '../grading/answerKey';
import type { RowDecision } from '../omr/markDecision';
import { session } from '../prototype/session';
import { computeLayout, PAGE, type Bubble } from '../sheet/layout';

const COLOR = { single: '#1a7f37', blank: '#d97706', multiple: '#cf222e' } as const;

function describe(a: RowDecision): string {
  if (a.kind === 'single') return CHOICE_LETTERS[a.index];
  if (a.kind === 'blank') return 'blank';
  return a.indices.map((i) => CHOICE_LETTERS[i]).join('+');
}

export default function Result() {
  const scan = session.lastScan;
  const { width } = useWindowDimensions();
  const [showFills, setShowFills] = useState(false);

  if (!scan) {
    return (
      <View style={styles.center}>
        <Text>No scan yet.</Text>
      </View>
    );
  }

  const { reading, score, config } = scan;
  const layout = computeLayout(config);
  const imgW = width - 32;
  const k = imgW / PAGE.width;

  /** Circle over a bubble: green = the one mark read, orange = blank row, red = multiple marks. */
  const overlays: { b: Bubble; color: string }[] = [];
  const addRow = (row: Bubble[], d: RowDecision) => {
    if (d.kind === 'single') overlays.push({ b: row[d.index], color: COLOR.single });
    else if (d.kind === 'multiple')
      d.indices.forEach((i) => overlays.push({ b: row[i], color: COLOR.multiple }));
    else row.forEach((b) => overlays.push({ b, color: COLOR.blank }));
  };
  layout.answerBubbles.forEach((row, i) => addRow(row, reading.answers[i]));
  layout.idBubbles.forEach((col, i) => addRow(col, reading.idColumns[i]));
  if (reading.setRow) addRow(layout.setBubbles, reading.setRow);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {reading.needsReview && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>
            Needs review: some rows are blank, double-marked, or the ID/set is unclear.
          </Text>
        </View>
      )}

      <View style={styles.summary}>
        <Text style={styles.big}>
          {reading.studentId ? `Student ID ${reading.studentId}` : 'ID unreadable'}
        </Text>
        {config.setsEnabled && <Text style={styles.line}>Set: {reading.set ?? 'unreadable'}</Text>}
        <Text style={styles.line}>
          {score
            ? `Score: ${score.score} / ${score.maxScore}`
            : 'No complete answer key for this sheet (or its set) — answers only'}
        </Text>
      </View>

      <View style={{ width: imgW, height: imgW * (PAGE.height / PAGE.width) }}>
        <Image
          source={{ uri: scan.warpedImageUri }}
          style={StyleSheet.absoluteFill}
          contentFit="fill"
        />
        {overlays.map(({ b, color }, i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: (b.cx - b.r - 2) * k,
              top: (b.cy - b.r - 2) * k,
              width: (b.r + 2) * 2 * k,
              height: (b.r + 2) * 2 * k,
              borderRadius: (b.r + 2) * k,
              borderWidth: 2,
              borderColor: color,
            }}
          />
        ))}
      </View>

      <Text style={styles.heading}>Answers</Text>
      {reading.answers.map((a, i) => (
        <Text key={i} style={[styles.answer, { color: COLOR[a.kind] }]}>
          {i + 1}. {describe(a)}
          {score ? (score.correct[i] ? '  ✓' : '  ✗') : ''}
          {showFills ? `   [${scan.fills[i].map((f) => f.toFixed(2)).join(' ')}]` : ''}
        </Text>
      ))}

      <Pressable onPress={() => setShowFills((s) => !s)}>
        <Text style={styles.link}>
          {showFills ? 'Hide' : 'Show'} raw darkness values (for tuning)
        </Text>
      </Pressable>
      <Pressable style={styles.button} onPress={() => router.back()}>
        <Text style={styles.buttonText}>Scan another</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  banner: {
    backgroundColor: '#fff4e5',
    borderColor: '#d97706',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  bannerText: { color: '#7a4100', fontSize: 15 },
  summary: { gap: 4 },
  big: { fontSize: 22, fontWeight: '700' },
  line: { fontSize: 16 },
  heading: { fontSize: 18, fontWeight: '700', marginTop: 8 },
  answer: { fontSize: 15, fontVariant: ['tabular-nums'] },
  link: { color: '#1f6feb', fontSize: 15, marginTop: 8 },
  button: {
    marginTop: 12,
    backgroundColor: '#1f6feb',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
