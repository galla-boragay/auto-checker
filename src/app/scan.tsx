import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Camera, useCameraPermission, usePhotoOutput } from 'react-native-vision-camera';

import { scoreSheet } from '../grading/score';
import { readSheet } from '../omr/readSheet';
import { processPhoto } from '../omr/vision';
import { session } from '../prototype/session';
import { computeLayout } from '../sheet/layout';
import { decodeQr } from '../sheet/qrPayload';

const MESSAGES = {
  'markers-not-found': "Couldn't find the sheet corners. Fit all 4 black squares in view.",
  'image-unreadable': "Couldn't read the photo. Please try again.",
  'qr-unreadable': "Couldn't read sheet code, rescan.",
} as const;

export default function Scan() {
  const { hasPermission, requestPermission } = useCameraPermission();
  const photoOutput = usePhotoOutput({ qualityPrioritization: 'quality' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!hasPermission) requestPermission();
  }, [hasPermission, requestPermission]);

  async function capture() {
    setBusy(true);
    setMessage(null);
    try {
      const { filePath } = await photoOutput.capturePhotoToFile({}, {});
      const vision = await processPhoto(filePath);
      if (!vision.ok) {
        setMessage(MESSAGES[vision.reason]);
        return;
      }
      // The sheet's own QR code says which layout it uses. Never fall back to a default.
      const qr = vision.qrText ? decodeQr(vision.qrText) : null;
      if (!qr) {
        setMessage(MESSAGES['qr-unreadable']);
        return;
      }
      const layout = computeLayout(qr);
      const reading = readSheet(layout, vision.sample);
      const key = session.key;
      const score = key && key.length === qr.items ? scoreSheet(reading.answers, key) : null;
      session.lastScan = {
        config: qr,
        reading,
        score,
        warpedImageUri: vision.warpedImageUri,
        fills: layout.answerBubbles.map((row) => row.map(vision.sample)),
      };
      router.push('/result');
    } catch (e) {
      setMessage(`Something went wrong: ${String(e)}`);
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
      <Camera style={styles.fill} isActive device="back" outputs={[photoOutput]} />
      <View style={styles.guide} pointerEvents="none">
        <Text style={styles.guideText}>Fit the whole sheet, with all 4 black squares, in view</Text>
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
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  info: { fontSize: 16, textAlign: 'center' },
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
    fontSize: 15,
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
