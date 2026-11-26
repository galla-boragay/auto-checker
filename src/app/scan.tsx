import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Camera, useCameraPermission, usePhotoOutput } from 'react-native-vision-camera';

import { keyForScan } from '../grading/keyEditor';
import { scoreSheet } from '../grading/score';
import { readSheet } from '../omr/readSheet';
import { processPhoto } from '../omr/vision';
import { session } from '../prototype/session';
import { computeLayout, markerCenters, PAGE } from '../sheet/layout';
import { decodeQr, isOtherVersionSheet } from '../sheet/qrPayload';

const MESSAGES = {
  'image-unreadable': "Couldn't read the photo. Please try again.",
  'too-dark': 'Too dark to read reliably. Add more light and retake.',
  'qr-unreadable': "Couldn't read sheet code, rescan.",
  'old-sheet': 'This sheet was printed by a different version of the app. Please print a new one.',
} as const;

const markersMessage = (found: number, debug: string) =>
  (found < 4
    ? `Found only ${found} of 4 corner squares. Bring all 4 near the green boxes.`
    : "Couldn't pick out the sheet's 4 corner squares. Please try again.") + `\n[debug] ${debug}`;

/**
 * Alignment boxes drawn where the sheet's corner markers sit, from the same layout module the
 * printed sheet uses. Each box is 9% of the frame wide (about twice a marker), centred on it.
 */
const TARGET_W = 16; // % of frame width: big, easy targets (the detector searches the whole photo anyway)
const TARGET_H = TARGET_W * (PAGE.width / PAGE.height); // same size in % of frame height
const TARGETS = markerCenters().map((c) => ({
  left: `${(c.x / PAGE.width) * 100 - TARGET_W / 2}%` as const,
  top: `${(c.y / PAGE.height) * 100 - TARGET_H / 2}%` as const,
  width: `${TARGET_W}%` as const,
  height: `${TARGET_H}%` as const,
}));

/** Keeps native error text short; the full message is still useful while prototyping. */
const failureMessage = (e: unknown) =>
  `Scan failed, please try again.\n(${String(e).slice(0, 200)})`;

export default function Scan() {
  const { hasPermission, requestPermission } = useCameraPermission();
  const photoOutput = usePhotoOutput({
    qualityPrioritization: 'quality',
    // ~5 MP is plenty for the bubbles and much faster to load than the full 12 MP.
    targetResolution: { width: 2592, height: 1944 },
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /** The captured photo, shown frozen while it's read so the phone can be put down. */
  const [shot, setShot] = useState<string | null>(null);

  useEffect(() => {
    if (!hasPermission) requestPermission();
  }, [hasPermission, requestPermission]);

  async function capture() {
    setBusy(true);
    setMessage(null);
    try {
      const { filePath } = await photoOutput.capturePhotoToFile({}, {});
      setShot(`file://${filePath}`);
      // Let the frozen photo paint before the heavy work starts on the JS thread.
      await new Promise((r) => setTimeout(r, 50));
      const vision = await processPhoto(filePath);
      if (!vision.ok) {
        setMessage(
          vision.reason === 'markers-not-found'
            ? markersMessage(vision.found, vision.debug)
            : MESSAGES[vision.reason],
        );
        return;
      }
      // The sheet's own QR code says which layout it uses. Never fall back to a default.
      const qr = vision.qrText ? decodeQr(vision.qrText) : null;
      if (!qr) {
        const old = vision.qrText !== null && isOtherVersionSheet(vision.qrText);
        setMessage(MESSAGES[old ? 'old-sheet' : 'qr-unreadable']);
        return;
      }
      const layout = computeLayout(qr);
      const reading = readSheet(layout, vision.sample);
      const key = keyForScan(session.keys, session.config, qr, reading.set);
      const score = key ? scoreSheet(reading.answers, key) : null;
      session.lastScan = {
        config: qr,
        reading,
        score,
        warpedImageUri: vision.warpedImageUri,
        fills: layout.answerBubbles.map((row) => row.map(vision.sample)),
      };
      console.log(
        '@@OK',
        JSON.stringify({
          id: reading.studentId,
          set: reading.set,
          answers: reading.answers,
          fills: session.lastScan.fills.map((r) => r.map((f) => Math.round(f * 100) / 100)),
          idFills: layout.idBubbles.map((c) =>
            c.map((b) => Math.round(vision.sample(b) * 100) / 100),
          ),
        }),
      );
      router.push('/result');
      setShot(null);
    } catch (e) {
      console.log('@@ERR scan', String(e), e instanceof Error ? e.stack : '');
      setMessage(failureMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (!hasPermission) {
    return (
      <View style={styles.center}>
        <Text style={styles.info}>Auto Checker needs the camera to scan answer sheets.</Text>
        <Pressable style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Allow camera</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <Camera style={styles.fill} isActive={shot === null} device="back" outputs={[photoOutput]} />
      <View style={styles.frameWrap} pointerEvents="none">
        <View style={styles.frame}>
          {TARGETS.map((t, i) => (
            <View key={i} style={[styles.target, t]} />
          ))}
        </View>
      </View>
      <View style={styles.guide} pointerEvents="none">
        <Text style={styles.guideText}>
          Lay the sheet flat and hold the phone straight above it. Line up the 4 black squares with
          the 4 boxes.
        </Text>
      </View>
      <View style={styles.bottom}>
        {message && <Text style={styles.message}>{message}</Text>}
        <View style={styles.controls}>
          <Pressable style={styles.small} onPress={() => router.back()}>
            <Text style={styles.smallText}>Back</Text>
          </Pressable>
          <Pressable
            style={[styles.shutter, busy && styles.disabled]}
            onPress={capture}
            disabled={busy}
            accessibilityLabel="Capture sheet"
          >
            {busy ? <ActivityIndicator color="#000" /> : null}
          </Pressable>
          <View style={styles.small} />
        </View>
      </View>

      {shot && (
        <View style={styles.shotLayer}>
          <Image source={{ uri: shot }} style={styles.fill} contentFit="contain" />
          <View style={styles.shotPanel}>
            {busy ? (
              <>
                <ActivityIndicator color="#fff" size="large" />
                <Text style={styles.shotText}>Reading the sheet… you can put the phone down.</Text>
              </>
            ) : (
              <>
                {message && <Text style={styles.message}>{message}</Text>}
                <Pressable
                  style={styles.button}
                  onPress={() => {
                    setShot(null);
                    setMessage(null);
                  }}
                >
                  <Text style={styles.buttonText}>Retake</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  shotLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#000',
  },
  shotPanel: {
    position: 'absolute',
    bottom: 32,
    left: 16,
    right: 16,
    gap: 12,
    alignItems: 'center',
  },
  shotText: {
    color: '#fff',
    fontSize: 16,
    textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  info: { fontSize: 16, textAlign: 'center' },
  frameWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Page outline in the sheet's own proportions, 94% of the screen width. */
  frame: {
    width: '94%',
    aspectRatio: PAGE.width / PAGE.height,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
    borderStyle: 'dashed',
    borderRadius: 4,
  },
  target: {
    position: 'absolute',
    borderWidth: 3,
    borderColor: '#3fb950',
    borderRadius: 3,
    backgroundColor: 'rgba(63,185,80,0.15)',
  },
  guide: { position: 'absolute', top: 48, left: 16, right: 16, alignItems: 'center' },
  guideText: {
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    fontSize: 14,
  },
  bottom: { position: 'absolute', bottom: 32, left: 16, right: 16, gap: 12 },
  message: {
    color: '#fff',
    backgroundColor: 'rgba(200,40,40,0.9)',
    padding: 10,
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 13,
  },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#fff',
    borderWidth: 5,
    borderColor: '#ccc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.6 },
  small: { width: 64, alignItems: 'center' },
  smallText: { color: '#fff', fontSize: 16 },
  button: {
    backgroundColor: '#1f6feb',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
